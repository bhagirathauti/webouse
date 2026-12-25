import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import { domains, establishments } from "@/db/schema";
import { BusinessRuleError, ConflictError, NotFoundError } from "@/lib/errors";
import { normalizeHostname, RESERVED_SUBDOMAINS } from "@/lib/validation";
import { hashToken, randomToken, timingSafeEqualStr } from "@/lib/security";
import type { EstablishmentScope } from "@/lib/authz";
import { getProviders } from "@/providers";
import type { DnsResolver } from "@/providers/contracts";
import { recordAudit } from "@/modules/audit";

const COOLDOWN_DAYS_AFTER_RELEASE = 7;

export function buildTxtChallengeRecordName(hostname: string): string {
  return `_niventra-verify.${hostname}`;
}

export async function initiateCustomDomain(
  scope: EstablishmentScope,
  rawHostname: string,
  options?: { db?: DbClient; allowLocalhost?: boolean; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const allowLocalhost = options?.allowLocalhost ?? process.env.APP_ENV !== "production";
  const norm = normalizeHostname(rawHostname, { allowLocalhost });
  if (!norm.ok) {
    throw new BusinessRuleError("INVALID_HOSTNAME", norm.reason);
  }

  const baseDomain = (process.env.PUBLIC_BASE_DOMAIN || "localhost").trim().toLowerCase();
  if (norm.hostname === baseDomain || norm.hostname.endsWith(`.${baseDomain}`)) {
    const sub = norm.hostname.slice(0, -(baseDomain.length + 1));
    if (norm.hostname === baseDomain || RESERVED_SUBDOMAINS.has(sub)) {
      throw new BusinessRuleError("RESERVED_HOSTNAME", "This hostname is reserved by the platform");
    }
    throw new BusinessRuleError(
      "PLATFORM_SUBDOMAIN",
      "Use the establishment subdomain settings for platform subdomains; custom domain is for externally owned domains."
    );
  }

  const existingRows = await db
    .select()
    .from(domains)
    .where(eq(domains.normalizedHostname, norm.hostname))
    .limit(1);
  const existing = existingRows[0];

  if (existing) {
    if (existing.verificationState !== "released") {
      throw new ConflictError("This domain is already claimed by another establishment");
    }
    if (existing.cooldownUntil && existing.cooldownUntil.getTime() > Date.now()) {
      throw new BusinessRuleError(
        "DOMAIN_COOLDOWN",
        "This domain was recently released and is in a safety cooldown window before reuse."
      );
    }
  }

  const rawToken = `niventra-verify=${randomToken(18)}`;
  const tokenHash = hashToken(rawToken, process.env.INTERNAL_TLS_AUTH_SECRET || "dev-domain-secret");

  let domainRow;
  if (existing) {
    const [updated] = await db
      .update(domains)
      .set({
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        verificationTokenHash: tokenHash,
        verificationTokenPreview: `${rawToken.slice(0, 22)}...`,
        verificationState: "pending_dns",
        tlsState: "pending_tls",
        isPrimary: false,
        lastError: null,
        releasedAt: null,
        cooldownUntil: null,
      })
      .where(eq(domains.id, existing.id))
      .returning();
    domainRow = updated!;
  } else {
    const [created] = await db
      .insert(domains)
      .values({
        id: `dom_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        normalizedHostname: norm.hostname,
        kind: "custom",
        verificationTokenHash: tokenHash,
        verificationTokenPreview: `${rawToken.slice(0, 22)}...`,
        verificationState: "pending_dns",
        tlsState: "pending_tls",
        isPrimary: false,
      })
      .returning();
    domainRow = created!;
  }

  await recordAudit(db, {
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    actorId: scope.user.id,
    actorType: "user",
    action: "domain.custom_initiated",
    targetType: "domain",
    targetId: domainRow.id,
    after: { hostname: norm.hostname },
    requestId: options?.requestId,
  });

  const target = process.env.CUSTOM_DOMAIN_TARGET || "edge.your-domain.in";
  return {
    domain: domainRow,
    challenge: {
      txtRecordName: buildTxtChallengeRecordName(norm.hostname),
      txtRecordValue: rawToken,
      routingInstruction: `Point a CNAME record from ${norm.hostname} to ${target} (or A record to your origin IP for apex domains).`,
    },
  };
}

export async function verifyCustomDomain(
  scope: EstablishmentScope,
  domainId: string,
  options?: { db?: DbClient; dns?: DnsResolver; expectedTarget?: string; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const dns = options?.dns ?? getProviders().dns;
  const expectedTarget = (options?.expectedTarget ?? process.env.CUSTOM_DOMAIN_TARGET ?? "custom.localhost")
    .trim()
    .toLowerCase();

  const rows = await db
    .select()
    .from(domains)
    .where(
      and(
        eq(domains.id, domainId),
        eq(domains.tenantId, scope.tenantId),
        eq(domains.establishmentId, scope.establishmentId)
      )
    )
    .limit(1);
  const dom = rows[0];
  if (!dom) throw new NotFoundError("Domain not found");
  if (dom.kind !== "custom") {
    return { domain: dom, verified: dom.verificationState === "active" };
  }
  if (!dom.verificationTokenHash) {
    throw new BusinessRuleError("NO_CHALLENGE", "Domain has no active verification challenge");
  }

  const secret = process.env.INTERNAL_TLS_AUTH_SECRET || "dev-domain-secret";
  const txtRecords = await dns.lookupTxt(buildTxtChallengeRecordName(dom.normalizedHostname));
  const txtMatched = txtRecords.some((rec) =>
    timingSafeEqualStr(hashToken(rec.trim(), secret), dom.verificationTokenHash!)
  );

  if (!txtMatched) {
    const [failed] = await db
      .update(domains)
      .set({
        checkedAt: new Date(),
        lastError: "TXT ownership verification record not found or mismatched.",
      })
      .where(eq(domains.id, dom.id))
      .returning();
    return { domain: failed!, verified: false, error: failed!.lastError };
  }

  const routing = await dns.lookupRouting(dom.normalizedHostname);
  const routingOk =
    routing.cnameRecords.some((c) => c.toLowerCase().replace(/\.$/, "") === expectedTarget) ||
    routing.aRecords.length > 0;

  if (!routingOk) {
    const [pendingRouting] = await db
      .update(domains)
      .set({
        verificationState: "verified",
        checkedAt: new Date(),
        lastError: `Ownership verified, but routing record (CNAME -> ${expectedTarget} or A) was not found yet.`,
      })
      .where(eq(domains.id, dom.id))
      .returning();
    return { domain: pendingRouting!, verified: false, error: pendingRouting!.lastError };
  }

  const [active] = await db
    .update(domains)
    .set({
      verificationState: "active",
      tlsState: process.env.APP_ENV === "production" ? "pending_tls" : "active",
      checkedAt: new Date(),
      lastError: null,
    })
    .where(eq(domains.id, dom.id))
    .returning();

  await recordAudit(db, {
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    actorId: scope.user.id,
    actorType: "user",
    action: "domain.verified",
    targetType: "domain",
    targetId: dom.id,
    after: { hostname: dom.normalizedHostname, verificationState: "active" },
    requestId: options?.requestId,
  });

  return { domain: active!, verified: true };
}

export async function setPrimaryDomain(
  scope: EstablishmentScope,
  domainId: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const targetRows = await tx
      .select()
      .from(domains)
      .where(
        and(
          eq(domains.id, domainId),
          eq(domains.tenantId, scope.tenantId),
          eq(domains.establishmentId, scope.establishmentId)
        )
      )
      .limit(1);
    const target = targetRows[0];
    if (!target) throw new NotFoundError("Domain not found");
    if (target.verificationState !== "active") {
      throw new BusinessRuleError("DOMAIN_NOT_ACTIVE", "Only active verified domains can be set as primary");
    }

    await tx
      .update(domains)
      .set({ isPrimary: false })
      .where(and(eq(domains.tenantId, scope.tenantId), eq(domains.establishmentId, scope.establishmentId)));

    const [updated] = await tx
      .update(domains)
      .set({ isPrimary: true })
      .where(eq(domains.id, domainId))
      .returning();

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "domain.primary_switched",
      targetType: "domain",
      targetId: domainId,
      after: { hostname: target.normalizedHostname },
      requestId: options?.requestId,
    });

    return updated!;
  });
}

export async function detachCustomDomain(
  scope: EstablishmentScope,
  domainId: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const targetRows = await tx
      .select()
      .from(domains)
      .where(
        and(
          eq(domains.id, domainId),
          eq(domains.tenantId, scope.tenantId),
          eq(domains.establishmentId, scope.establishmentId)
        )
      )
      .limit(1);
    const target = targetRows[0];
    if (!target) throw new NotFoundError("Domain not found");
    if (target.kind === "subdomain") {
      throw new BusinessRuleError("CANNOT_DETACH_SUBDOMAIN", "The default platform subdomain cannot be detached.");
    }

    const cooldownUntil = new Date(Date.now() + COOLDOWN_DAYS_AFTER_RELEASE * 24 * 60 * 60 * 1000);
    const [released] = await tx
      .update(domains)
      .set({
        verificationState: "released",
        tlsState: "revoked",
        isPrimary: false,
        releasedAt: new Date(),
        cooldownUntil,
      })
      .where(eq(domains.id, domainId))
      .returning();

    // Safe fallback to platform subdomain if this was primary
    if (target.isPrimary) {
      const subRows = await tx
        .select()
        .from(domains)
        .where(
          and(
            eq(domains.establishmentId, scope.establishmentId),
            eq(domains.kind, "subdomain")
          )
        )
        .limit(1);
      if (subRows[0]) {
        await tx
          .update(domains)
          .set({ isPrimary: true })
          .where(eq(domains.id, subRows[0].id));
      }
    }

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "domain.detached",
      targetType: "domain",
      targetId: domainId,
      after: { hostname: target.normalizedHostname, cooldownUntil },
      requestId: options?.requestId,
    });

    return released!;
  });
}

/**
 * Private Caddy on-demand TLS authorization check.
 * Allows issuance ONLY for verified active domains belonging to non-suspended establishments.
 */
export async function authorizeTlsForHostname(
  rawHostname: string,
  db: DbClient = getDb()
): Promise<{ allowed: boolean; reason: string }> {
  const norm = normalizeHostname(rawHostname, { allowLocalhost: false });
  if (!norm.ok) {
    return { allowed: false, reason: "invalid_hostname" };
  }
  const rows = await db
    .select({
      verificationState: domains.verificationState,
      siteState: establishments.siteState,
    })
    .from(domains)
    .innerJoin(establishments, eq(domains.establishmentId, establishments.id))
    .where(eq(domains.normalizedHostname, norm.hostname))
    .limit(1);

  const row = rows[0];
  if (!row) return { allowed: false, reason: "unknown_hostname" };
  if (row.verificationState !== "active") return { allowed: false, reason: "domain_not_active" };
  if (row.siteState === "suspended" || row.siteState === "archived") {
    return { allowed: false, reason: "establishment_inactive" };
  }
  return { allowed: true, reason: "ok" };
}

export async function listDomains(scope: EstablishmentScope, db: DbClient = getDb()) {
  return db
    .select()
    .from(domains)
    .where(
      and(
        eq(domains.tenantId, scope.tenantId),
        eq(domains.establishmentId, scope.establishmentId)
      )
    );
}
