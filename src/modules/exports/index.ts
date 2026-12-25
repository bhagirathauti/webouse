import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import {
  closureRequests,
  doctorProfiles,
  domains,
  establishments,
  establishmentTranslations,
  facilities,
  invoices,
  operatingHours,
  rateCategories,
  rates,
  siteRevisions,
  siteSettings,
  subscriptions,
  verificationDocuments,
} from "@/db/schema";
import type { EstablishmentScope } from "@/lib/authz";
import { recordAudit } from "@/modules/audit";

export async function buildScopedEstablishmentExport(
  scope: EstablishmentScope,
  db: DbClient = getDb()
) {
  const [
    estRows,
    transRows,
    settingsRows,
    hoursRows,
    doctors,
    facRows,
    catRows,
    rateRows,
    domainRows,
    revisions,
    subRows,
    invRows,
  ] = await Promise.all([
    db.select().from(establishments).where(and(eq(establishments.id, scope.establishmentId), eq(establishments.tenantId, scope.tenantId))),
    db.select().from(establishmentTranslations).where(and(eq(establishmentTranslations.establishmentId, scope.establishmentId), eq(establishmentTranslations.tenantId, scope.tenantId))),
    db.select().from(siteSettings).where(and(eq(siteSettings.establishmentId, scope.establishmentId), eq(siteSettings.tenantId, scope.tenantId))),
    db.select().from(operatingHours).where(and(eq(operatingHours.establishmentId, scope.establishmentId), eq(operatingHours.tenantId, scope.tenantId))),
    db.select().from(doctorProfiles).where(and(eq(doctorProfiles.establishmentId, scope.establishmentId), eq(doctorProfiles.tenantId, scope.tenantId))),
    db.select().from(facilities).where(and(eq(facilities.establishmentId, scope.establishmentId), eq(facilities.tenantId, scope.tenantId))),
    db.select().from(rateCategories).where(and(eq(rateCategories.establishmentId, scope.establishmentId), eq(rateCategories.tenantId, scope.tenantId))),
    db.select().from(rates).where(and(eq(rates.establishmentId, scope.establishmentId), eq(rates.tenantId, scope.tenantId))),
    db.select({
      hostname: domains.normalizedHostname,
      kind: domains.kind,
      verificationState: domains.verificationState,
      isPrimary: domains.isPrimary,
    }).from(domains).where(and(eq(domains.establishmentId, scope.establishmentId), eq(domains.tenantId, scope.tenantId))),
    db.select({
      revisionNo: siteRevisions.revisionNo,
      hash: siteRevisions.hash,
      publishedAt: siteRevisions.publishedAt,
    }).from(siteRevisions).where(and(eq(siteRevisions.establishmentId, scope.establishmentId), eq(siteRevisions.tenantId, scope.tenantId))),
    db.select({
      plan: subscriptions.plan,
      state: subscriptions.state,
      periodEnd: subscriptions.periodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
    }).from(subscriptions).where(and(eq(subscriptions.establishmentId, scope.establishmentId), eq(subscriptions.tenantId, scope.tenantId))),
    db.select({
      providerInvoiceId: invoices.providerInvoiceId,
      currency: invoices.currency,
      netPaise: invoices.netPaise,
      taxPaise: invoices.taxPaise,
      totalPaise: invoices.totalPaise,
      state: invoices.state,
      billedAt: invoices.billedAt,
    }).from(invoices).where(and(eq(invoices.establishmentId, scope.establishmentId), eq(invoices.tenantId, scope.tenantId))),
  ]);

  return {
    exportSchemaVersion: 1,
    exportedAt: new Date().toISOString(),
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    establishment: estRows[0] ?? null,
    translations: transRows,
    siteSettings: settingsRows[0] ?? null,
    operatingHours: hoursRows,
    doctors,
    facilities: facRows,
    rateCategories: catRows,
    rates: rateRows,
    domains: domainRows,
    revisions,
    subscription: subRows[0] ?? null,
    invoices: invRows,
  };
}

export async function requestEstablishmentClosure(
  scope: EstablishmentScope,
  reason: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const retentionDays = Number(process.env.RETENTION_DAYS_CLOSED || 90);
  const retentionUntil = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

  return db.transaction(async (tx) => {
    // Check if any verification document has an active dispute hold or retention window
    const docs = await tx
      .select({ disputeHold: verificationDocuments.disputeHold, retentionUntil: verificationDocuments.retentionUntil })
      .from(verificationDocuments)
      .where(eq(verificationDocuments.establishmentId, scope.establishmentId));

    const hasHold = docs.some(
      (d) => d.disputeHold || (d.retentionUntil && d.retentionUntil.getTime() > Date.now())
    );

    const [req] = await tx
      .insert(closureRequests)
      .values({
        id: `cls_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        requestedBy: scope.user.id,
        reason: reason.trim().slice(0, 1000),
        state: hasHold ? "retention_review" : "pending",
        retentionUntil,
        disputeHold: hasHold,
      })
      .returning();

    // Unpublish immediately on closure request
    await tx
      .update(establishments)
      .set({ siteState: "unpublished", updatedAt: new Date() })
      .where(
        and(
          eq(establishments.id, scope.establishmentId),
          eq(establishments.tenantId, scope.tenantId)
        )
      );

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "establishment.closure_requested",
      targetType: "closure_request",
      targetId: req!.id,
      after: { state: req!.state, retentionUntil, disputeHold: hasHold },
      requestId: options?.requestId,
    });

    return req!;
  });
}
