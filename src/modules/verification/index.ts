import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbClient } from "@/db";
import {
  establishments,
  mediaAssets,
  verificationDocuments,
  verificationReviews,
} from "@/db/schema";
import { BusinessRuleError, NotFoundError } from "@/lib/errors";
import type { EstablishmentScope, StaffAuthContext } from "@/lib/authz";
import { recordAudit } from "@/modules/audit";

export const submitVerificationSchema = z.object({
  assetIds: z.array(z.string().min(1)).min(1, "Attach at least one private document").max(5),
  docType: z
    .enum(["registration_certificate", "licence", "identity_proof", "other"])
    .default("registration_certificate"),
  attestationAccepted: z.literal(true, {
    errorMap: () => ({ message: "You must accept the accuracy attestation" }),
  }),
  attestationText: z.string().trim().min(10).max(500),
});

export const reviewDecisionSchema = z.object({
  outcome: z.enum(["approved", "rejected", "expired", "suspended"]),
  reason: z.string().trim().min(5, "Provide a clear review reason").max(1000),
});

export async function submitVerificationEvidence(
  scope: EstablishmentScope,
  rawInput: z.input<typeof submitVerificationSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = submitVerificationSchema.parse(rawInput);

  if (!["unsubmitted", "rejected", "expired"].includes(scope.establishment.verificationState)) {
    if (scope.establishment.verificationState === "suspended") {
      throw new BusinessRuleError(
        "ESTABLISHMENT_SUSPENDED",
        "Suspended establishments cannot resubmit without platform reinstatement."
      );
    }
    if (scope.establishment.verificationState === "pending") {
      throw new BusinessRuleError(
        "ALREADY_PENDING",
        "A verification submission is already pending review."
      );
    }
  }

  return db.transaction(async (tx) => {
    const assets = await tx
      .select()
      .from(mediaAssets)
      .where(
        and(
          inArray(mediaAssets.id, parsed.assetIds),
          eq(mediaAssets.tenantId, scope.tenantId),
          eq(mediaAssets.establishmentId, scope.establishmentId),
          eq(mediaAssets.visibility, "private")
        )
      );

    if (assets.length !== parsed.assetIds.length) {
      throw new BusinessRuleError(
        "INVALID_EVIDENCE_ASSET",
        "One or more evidence assets do not exist, belong to another tenant, or are not private."
      );
    }

    for (const a of assets) {
      if (a.status !== "ready" && a.status !== "quarantined") {
        throw new BusinessRuleError(
          "ASSET_NOT_READY",
          `Evidence file ${a.originalFilename} has status '${a.status}' and cannot be submitted.`
        );
      }
    }

    const retentionUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    const createdDocs = [];
    for (const a of assets) {
      const [doc] = await tx
        .insert(verificationDocuments)
        .values({
          id: `vdoc_${crypto.randomUUID()}`,
          tenantId: scope.tenantId,
          establishmentId: scope.establishmentId,
          assetId: a.id,
          docType: parsed.docType,
          attestationText: parsed.attestationText,
          submittedBy: scope.user.id,
          retentionUntil,
        })
        .returning();
      createdDocs.push(doc!);
    }

    const [updatedEst] = await tx
      .update(establishments)
      .set({
        verificationState: "pending",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(establishments.id, scope.establishmentId),
          eq(establishments.tenantId, scope.tenantId)
        )
      )
      .returning();

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "verification.submitted",
      targetType: "establishment",
      targetId: scope.establishmentId,
      after: {
        documentCount: createdDocs.length,
        docType: parsed.docType,
        verificationState: "pending",
      },
      requestId: options?.requestId,
    });

    return { establishment: updatedEst!, documents: createdDocs };
  });
}

export async function decideVerification(
  staff: StaffAuthContext,
  establishmentId: string,
  rawInput: z.input<typeof reviewDecisionSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = reviewDecisionSchema.parse(rawInput);

  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(establishments)
      .where(eq(establishments.id, establishmentId))
      .for("update")
      .limit(1);
    const est = rows[0];
    if (!est) throw new NotFoundError("Establishment not found");

    const [review] = await tx
      .insert(verificationReviews)
      .values({
        id: `vrev_${crypto.randomUUID()}`,
        tenantId: est.tenantId,
        establishmentId: est.id,
        outcome: parsed.outcome,
        reason: parsed.reason,
        reviewerId: staff.user.id,
        reviewedAt: new Date(),
      })
      .returning();

    const nextSiteState =
      parsed.outcome === "suspended"
        ? "suspended"
        : parsed.outcome === "rejected" || parsed.outcome === "expired"
          ? est.siteState === "published"
            ? "unpublished"
            : est.siteState
          : est.siteState;

    const [updated] = await tx
      .update(establishments)
      .set({
        verificationState: parsed.outcome,
        siteState: nextSiteState,
        suspendedReason: parsed.outcome === "suspended" ? parsed.reason : est.suspendedReason,
        updatedAt: new Date(),
      })
      .where(eq(establishments.id, establishmentId))
      .returning();

    await recordAudit(tx as unknown as DbClient, {
      tenantId: est.tenantId,
      establishmentId: est.id,
      actorId: staff.user.id,
      actorType: "staff",
      action: `verification.${parsed.outcome}`,
      targetType: "establishment",
      targetId: est.id,
      before: { verificationState: est.verificationState, siteState: est.siteState },
      after: {
        verificationState: parsed.outcome,
        siteState: nextSiteState,
        reason: parsed.reason,
      },
      requestId: options?.requestId,
    });

    return { establishment: updated!, review: review! };
  });
}

export async function listVerificationQueue(db: DbClient = getDb()) {
  const ests = await db
    .select()
    .from(establishments)
    .where(eq(establishments.verificationState, "pending"))
    .orderBy(desc(establishments.updatedAt));
  return ests;
}

export async function listEvidenceForEstablishment(
  establishmentId: string,
  db: DbClient = getDb()
) {
  return db
    .select({
      docId: verificationDocuments.id,
      assetId: verificationDocuments.assetId,
      docType: verificationDocuments.docType,
      attestationText: verificationDocuments.attestationText,
      createdAt: verificationDocuments.createdAt,
      originalFilename: mediaAssets.originalFilename,
      mimeType: mediaAssets.mimeType,
      sizeBytes: mediaAssets.sizeBytes,
      status: mediaAssets.status,
      scanResult: mediaAssets.scanResult,
    })
    .from(verificationDocuments)
    .innerJoin(mediaAssets, eq(verificationDocuments.assetId, mediaAssets.id))
    .where(eq(verificationDocuments.establishmentId, establishmentId))
    .orderBy(desc(verificationDocuments.createdAt));
}
