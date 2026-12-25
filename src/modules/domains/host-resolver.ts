import { eq } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import { domains, establishments } from "@/db/schema";
import {
  classifyIncomingHost,
  getCentralAppHostname,
} from "@/lib/validation/host-classifier";

export { classifyIncomingHost, getCentralAppHostname };

export type HostResolution =
  | { kind: "central_app"; hostname: string }
  | { kind: "reserved"; hostname: string }
  | { kind: "unknown"; hostname: string }
  | {
      kind: "site_unavailable";
      hostname: string;
      reason: "suspended" | "unpublished" | "draft" | "archived" | "domain_inactive";
      establishmentId: string;
    }
  | {
      kind: "site_active";
      hostname: string;
      establishmentId: string;
      tenantId: string;
      slug: string;
      publishedRevisionId: string;
      primaryHostname: string;
      isCanonical: boolean;
    };

export async function resolveTenantHost(
  hostname: string,
  options?: { db?: DbClient; appUrl?: string; publicBaseDomain?: string }
): Promise<HostResolution> {
  const db = options?.db ?? getDb();
  const appUrl = options?.appUrl ?? process.env.APP_URL ?? "http://app.localhost:3000";
  const baseDomain = options?.publicBaseDomain ?? process.env.PUBLIC_BASE_DOMAIN ?? "localhost";

  const classified = classifyIncomingHost(hostname, appUrl, baseDomain);
  if (classified.kind === "invalid") {
    return { kind: "unknown", hostname: "" };
  }
  if (classified.kind === "central_app") {
    return { kind: "central_app", hostname: classified.hostname };
  }
  if (classified.kind === "reserved") {
    return { kind: "reserved", hostname: classified.hostname };
  }

  const normalized = classified.hostname;
  const rows = await db
    .select({
      domainId: domains.id,
      normalizedHostname: domains.normalizedHostname,
      verificationState: domains.verificationState,
      isPrimary: domains.isPrimary,
      establishmentId: establishments.id,
      tenantId: establishments.tenantId,
      slug: establishments.slug,
      siteState: establishments.siteState,
      publishedRevisionId: establishments.publishedRevisionId,
    })
    .from(domains)
    .innerJoin(establishments, eq(domains.establishmentId, establishments.id))
    .where(eq(domains.normalizedHostname, normalized))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return { kind: "unknown", hostname: normalized };
  }

  if (row.verificationState !== "active") {
    return {
      kind: "site_unavailable",
      hostname: normalized,
      reason: "domain_inactive",
      establishmentId: row.establishmentId,
    };
  }

  if (row.siteState === "suspended") {
    return {
      kind: "site_unavailable",
      hostname: normalized,
      reason: "suspended",
      establishmentId: row.establishmentId,
    };
  }

  if (row.siteState !== "published" || !row.publishedRevisionId) {
    const reason =
      row.siteState === "unpublished"
        ? "unpublished"
        : row.siteState === "archived"
          ? "archived"
          : "draft";
    return {
      kind: "site_unavailable",
      hostname: normalized,
      reason,
      establishmentId: row.establishmentId,
    };
  }

  // Find primary active domain for canonical link generation
  const estDomains = await db
    .select({
      normalizedHostname: domains.normalizedHostname,
      isPrimary: domains.isPrimary,
      verificationState: domains.verificationState,
    })
    .from(domains)
    .where(eq(domains.establishmentId, row.establishmentId));

  const primary =
    estDomains.find((d) => d.isPrimary && d.verificationState === "active") ??
    estDomains.find((d) => d.verificationState === "active");

  const primaryHostname = primary?.normalizedHostname ?? row.normalizedHostname;

  return {
    kind: "site_active",
    hostname: normalized,
    establishmentId: row.establishmentId,
    tenantId: row.tenantId,
    slug: row.slug,
    publishedRevisionId: row.publishedRevisionId,
    primaryHostname,
    isCanonical: normalized === primaryHostname,
  };
}
