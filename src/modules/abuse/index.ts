import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbClient } from "@/db";
import { abuseReports, domains, establishments, outboxEvents } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";
import { buildPublicCacheTag, buildPublicCacheUrls } from "@/lib/cache";
import type { StaffAuthContext } from "@/lib/authz";
import { recordAudit } from "@/modules/audit";

export const createAbuseReportSchema = z.object({
  hostname: z.string().trim().min(3).max(253),
  category: z.enum(["misleading_rates", "impersonation", "inappropriate", "other"]),
  details: z.string().trim().min(10).max(1000),
  reporterContact: z.string().trim().email().optional().or(z.literal("")),
});

export async function submitAbuseReport(
  rawInput: z.input<typeof createAbuseReportSchema>,
  db: DbClient = getDb()
) {
  const parsed = createAbuseReportSchema.parse(rawInput);
  const host = parsed.hostname.toLowerCase();
  const domRows = await db
    .select({ establishmentId: domains.establishmentId })
    .from(domains)
    .where(eq(domains.normalizedHostname, host))
    .limit(1);

  if (!domRows[0]) {
    // Return generic accepted message without leaking tenant existence
    return { submitted: true };
  }

  await db.insert(abuseReports).values({
    id: `ab_${crypto.randomUUID()}`,
    establishmentId: domRows[0].establishmentId,
    hostname: host,
    category: parsed.category,
    details: parsed.details,
    reporterContact: parsed.reporterContact || null,
    status: "open",
  });

  return { submitted: true };
}

export async function suspendEstablishmentByStaff(
  staff: StaffAuthContext,
  establishmentId: string,
  reason: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(establishments)
      .where(eq(establishments.id, establishmentId))
      .for("update")
      .limit(1);
    const est = existingRows[0];
    if (!est) throw new NotFoundError("Establishment not found");

    const [updated] = await tx
      .update(establishments)
      .set({
        siteState: "suspended",
        verificationState: "suspended",
        suspendedReason: reason.trim().slice(0, 1000),
        updatedAt: new Date(),
      })
      .where(eq(establishments.id, establishmentId))
      .returning();

    const estDomains = await tx
      .select()
      .from(domains)
      .where(eq(domains.establishmentId, establishmentId));

    await tx.insert(outboxEvents).values({
      id: `obx_${crypto.randomUUID()}`,
      tenantId: est.tenantId,
      establishmentId: est.id,
      kind: "cache_purge",
      payload: {
        establishmentId: est.id,
        urls: buildPublicCacheUrls(
          estDomains.map((d) => d.normalizedHostname),
          ["en", "mr", "hi"]
        ),
        tags: [buildPublicCacheTag(est.id)],
      },
      dedupeKey: `purge:suspend:${est.id}:${Date.now()}`,
      state: "pending",
    });

    await recordAudit(tx as unknown as DbClient, {
      tenantId: est.tenantId,
      establishmentId: est.id,
      actorId: staff.user.id,
      actorType: "staff",
      action: "platform.establishment_suspended",
      targetType: "establishment",
      targetId: est.id,
      before: { siteState: est.siteState, verificationState: est.verificationState },
      after: { siteState: "suspended", verificationState: "suspended", reason },
      requestId: options?.requestId,
    });

    return updated!;
  });
}

export async function reinstateEstablishmentByStaff(
  staff: StaffAuthContext,
  establishmentId: string,
  reason: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(establishments)
      .where(eq(establishments.id, establishmentId))
      .for("update")
      .limit(1);
    const est = existingRows[0];
    if (!est) throw new NotFoundError("Establishment not found");

    // Reinstatement resets to unpublished draft & pending review (must re-verify & republish safely)
    const [updated] = await tx
      .update(establishments)
      .set({
        siteState: "unpublished",
        verificationState: "pending",
        suspendedReason: null,
        updatedAt: new Date(),
      })
      .where(eq(establishments.id, establishmentId))
      .returning();

    await recordAudit(tx as unknown as DbClient, {
      tenantId: est.tenantId,
      establishmentId: est.id,
      actorId: staff.user.id,
      actorType: "staff",
      action: "platform.establishment_reinstated",
      targetType: "establishment",
      targetId: est.id,
      before: { siteState: est.siteState, verificationState: est.verificationState },
      after: { siteState: "unpublished", verificationState: "pending", reason },
      requestId: options?.requestId,
    });

    return updated!;
  });
}

export async function listAbuseReports(db: DbClient = getDb()) {
  return db.select().from(abuseReports).orderBy(desc(abuseReports.createdAt)).limit(100);
}
