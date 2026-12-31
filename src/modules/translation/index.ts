import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import {
  doctorProfiles,
  doctorTranslations,
  establishments,
  establishmentTranslations,
  facilities,
  facilityTranslations,
  outboxEvents,
  rateCategories,
  rateCategoryTranslations,
  rates,
  rateTranslations,
  siteSettings,
} from "@/db/schema";
import {
  INDIAN_SCHEDULED_LOCALES,
  isSupportedLocale,
  type Locale,
} from "@/lib/i18n/locales";
import { sha256Hex } from "@/lib/security";
import type { EstablishmentScope } from "@/lib/authz";
import { getProviders } from "@/providers";
import type { TranslationProvider } from "@/providers/contracts";
import { recordAudit } from "@/modules/audit";

export function computeSourceHash(parts: Array<string | null | undefined>): string {
  const normalized = parts.map((p) => (p ?? "").trim()).join("\u001f");
  return sha256Hex(normalized);
}

export interface AutoTranslateJobPayload {
  tenantId: string;
  establishmentId: string;
  targetLocales?: Locale[];
  force?: boolean;
  reason?: string;
}

/**
 * Enqueue an idempotent background auto-translation job into `outbox_events`.
 * Skips silently when AUTO_TRANSLATE_ENABLED is false or TRANSLATION_PROVIDER is disabled.
 */
export async function enqueueAutoTranslate(
  db: DbClient,
  params: {
    tenantId: string;
    establishmentId: string;
    targetLocales?: Locale[];
    force?: boolean;
    reason?: string;
    dedupeKey?: string;
  }
): Promise<{ queued: boolean; eventId?: string; dedupeKey?: string }> {
  const autoEnabled = (process.env.AUTO_TRANSLATE_ENABLED ?? "true").toLowerCase();
  if (autoEnabled === "false" || autoEnabled === "0") {
    return { queued: false };
  }
  if ((process.env.TRANSLATION_PROVIDER ?? "mock") === "disabled") {
    return { queued: false };
  }

  const dedupeKey =
    params.dedupeKey ??
    (params.force
      ? `auto_translate:force:${params.establishmentId}:${crypto.randomUUID()}`
      : `auto_translate:${params.establishmentId}:${params.reason ?? "update"}:${Math.floor(Date.now() / 10000)}`);

  const eventId = `obx_${crypto.randomUUID()}`;
  const inserted = await db
    .insert(outboxEvents)
    .values({
      id: eventId,
      tenantId: params.tenantId,
      establishmentId: params.establishmentId,
      kind: "auto_translate",
      payload: {
        tenantId: params.tenantId,
        establishmentId: params.establishmentId,
        ...(params.targetLocales?.length ? { targetLocales: params.targetLocales } : {}),
        ...(params.force ? { force: true } : {}),
        ...(params.reason ? { reason: params.reason } : {}),
      } satisfies AutoTranslateJobPayload,
      dedupeKey,
      state: "pending",
    })
    .onConflictDoNothing({ target: outboxEvents.dedupeKey })
    .returning({ id: outboxEvents.id });

  if (!inserted[0]) {
    return { queued: false, dedupeKey };
  }
  return { queued: true, eventId: inserted[0].id, dedupeKey };
}

interface PendingField {
  apply: (translated: string) => void;
  sourceText: string;
}

interface PendingEntityUpdate {
  kind: "establishment" | "doctor" | "facility" | "rate_category" | "rate";
  entityId: string;
  sourceHash: string;
  existingId: string | null;
  values: Record<string, string>;
}

/**
 * Translate all stale/missing fields from English (`en`) into the requested target locales
 * using the configured TranslationProvider (IndicTrans2 self-hosted sidecar in prod).
 *
 * Guarantees:
 * - Strictly tenant-scoped (`tenantId` + `establishmentId`).
 * - Hash-cached per row via `source_hash`: unchanged English strings trigger zero calls.
 * - Never overwrites manual human-reviewed translations (`is_auto_translated = false`) unless `force = true`.
 * - Single batched provider call per target locale.
 */
export async function runAutoTranslateEstablishment(params: {
  tenantId: string;
  establishmentId: string;
  targetLocales?: Locale[];
  force?: boolean;
  db?: DbClient;
  provider?: TranslationProvider;
}): Promise<{
  translatedLocales: number;
  translatedFields: number;
  updatedRows: number;
  skippedRows: number;
  provider: string;
  model: string;
}> {
  const db = params.db ?? getDb();
  const provider = params.provider ?? getProviders().translation;
  const force = Boolean(params.force);

  const [estRows, settingsRows] = await Promise.all([
    db
      .select()
      .from(establishments)
      .where(
        and(
          eq(establishments.id, params.establishmentId),
          eq(establishments.tenantId, params.tenantId)
        )
      )
      .limit(1),
    db
      .select()
      .from(siteSettings)
      .where(
        and(
          eq(siteSettings.establishmentId, params.establishmentId),
          eq(siteSettings.tenantId, params.tenantId)
        )
      )
      .limit(1),
  ]);

  const est = estRows[0];
  if (!est) {
    return {
      translatedLocales: 0,
      translatedFields: 0,
      updatedRows: 0,
      skippedRows: 0,
      provider: provider.name,
      model: "none",
    };
  }

  const configuredEnabled = ((settingsRows[0]?.enabledLocales as string[] | undefined) ?? [])
    .filter(isSupportedLocale)
    .filter((l): l is Exclude<Locale, "en"> => l !== "en");

  const targets = (
    params.targetLocales?.length
      ? params.targetLocales.filter(isSupportedLocale).filter((l) => l !== "en")
      : configuredEnabled.length > 0
        ? configuredEnabled
        : [...INDIAN_SCHEDULED_LOCALES]
  ) as Exclude<Locale, "en">[];

  if (targets.length === 0) {
    return {
      translatedLocales: 0,
      translatedFields: 0,
      updatedRows: 0,
      skippedRows: 0,
      provider: provider.name,
      model: "none",
    };
  }

  // Load English sources + all existing translations strictly within tenant & establishment scope
  const [
    estTrans,
    docRows,
    docTrans,
    facRows,
    facTrans,
    catRows,
    catTrans,
    rateRows,
    rateTrans,
  ] = await Promise.all([
    db
      .select()
      .from(establishmentTranslations)
      .where(
        and(
          eq(establishmentTranslations.tenantId, params.tenantId),
          eq(establishmentTranslations.establishmentId, params.establishmentId)
        )
      ),
    db
      .select()
      .from(doctorProfiles)
      .where(
        and(
          eq(doctorProfiles.tenantId, params.tenantId),
          eq(doctorProfiles.establishmentId, params.establishmentId),
          eq(doctorProfiles.active, true)
        )
      ),
    db
      .select()
      .from(doctorTranslations)
      .where(
        and(
          eq(doctorTranslations.tenantId, params.tenantId),
          eq(doctorTranslations.establishmentId, params.establishmentId)
        )
      ),
    db
      .select()
      .from(facilities)
      .where(
        and(
          eq(facilities.tenantId, params.tenantId),
          eq(facilities.establishmentId, params.establishmentId),
          eq(facilities.active, true)
        )
      ),
    db
      .select()
      .from(facilityTranslations)
      .where(
        and(
          eq(facilityTranslations.tenantId, params.tenantId),
          eq(facilityTranslations.establishmentId, params.establishmentId)
        )
      ),
    db
      .select()
      .from(rateCategories)
      .where(
        and(
          eq(rateCategories.tenantId, params.tenantId),
          eq(rateCategories.establishmentId, params.establishmentId)
        )
      ),
    db
      .select()
      .from(rateCategoryTranslations)
      .where(
        and(
          eq(rateCategoryTranslations.tenantId, params.tenantId),
          eq(rateCategoryTranslations.establishmentId, params.establishmentId)
        )
      ),
    db
      .select()
      .from(rates)
      .where(
        and(
          eq(rates.tenantId, params.tenantId),
          eq(rates.establishmentId, params.establishmentId),
          eq(rates.active, true)
        )
      ),
    db
      .select()
      .from(rateTranslations)
      .where(
        and(
          eq(rateTranslations.tenantId, params.tenantId),
          eq(rateTranslations.establishmentId, params.establishmentId)
        )
      ),
  ]);

  const estEn = estTrans.find((t) => t.locale === "en");
  const enAddressFallback = [est.addressLine, est.city, est.state, est.pincode]
    .filter(Boolean)
    .join(", ");
  const estSource = {
    displayName: estEn?.displayName || est.displayName,
    tagline: estEn?.tagline || "",
    description: estEn?.description || "",
    addressDisplay: estEn?.addressDisplay || enAddressFallback,
    notes: estEn?.notes || "",
  };
  const estHash = computeSourceHash([
    estSource.displayName,
    estSource.tagline,
    estSource.description,
    estSource.addressDisplay,
    estSource.notes,
  ]);

  let translatedLocales = 0;
  let translatedFields = 0;
  let updatedRows = 0;
  let skippedRows = 0;
  let lastModel = "none";

  for (const targetLocale of targets) {
    const fields: PendingField[] = [];
    const updates: PendingEntityUpdate[] = [];

    const queueField = (update: PendingEntityUpdate, key: string, text: string) => {
      const cleaned = text.trim();
      if (!cleaned) {
        update.values[key] = "";
        return;
      }
      update.values[key] = cleaned;
      fields.push({
        sourceText: cleaned,
        apply: (translated) => {
          update.values[key] = translated;
        },
      });
    };

    const shouldSkip = (existing: { isAutoTranslated: boolean; sourceHash: string | null } | undefined, nextHash: string) => {
      if (!existing) return false;
      if (!force && !existing.isAutoTranslated) return true; // Protect human-edited translations
      if (!force && existing.sourceHash === nextHash) return true; // Hash cache hit
      return false;
    };

    // 1. Establishment
    const existingEst = estTrans.find((t) => t.locale === targetLocale);
    if (shouldSkip(existingEst, estHash)) {
      skippedRows += 1;
    } else {
      const u: PendingEntityUpdate = {
        kind: "establishment",
        entityId: est.id,
        sourceHash: estHash,
        existingId: existingEst?.id ?? null,
        values: {},
      };
      queueField(u, "displayName", estSource.displayName);
      queueField(u, "tagline", estSource.tagline);
      queueField(u, "description", estSource.description);
      queueField(u, "addressDisplay", estSource.addressDisplay);
      queueField(u, "notes", estSource.notes);
      updates.push(u);
    }

    // 2. Doctors
    for (const d of docRows) {
      const dEn = docTrans.find((t) => t.doctorId === d.id && t.locale === "en");
      const src = {
        displayName: dEn?.displayName || d.name,
        qualification: dEn?.qualification || d.qualification,
        speciality: dEn?.speciality || d.speciality,
      };
      const hash = computeSourceHash([src.displayName, src.qualification, src.speciality]);
      const existing = docTrans.find((t) => t.doctorId === d.id && t.locale === targetLocale);
      if (shouldSkip(existing, hash)) {
        skippedRows += 1;
        continue;
      }
      const u: PendingEntityUpdate = {
        kind: "doctor",
        entityId: d.id,
        sourceHash: hash,
        existingId: existing?.id ?? null,
        values: {},
      };
      // Preserve doctor's proper name & degree codes verbatim? Keep displayName translatable for scripts,
      // keep qualification verbatim so MBBS/MD/MS aren't mangled.
      u.values.qualification = src.qualification;
      queueField(u, "displayName", src.displayName);
      queueField(u, "speciality", src.speciality);
      updates.push(u);
    }

    // 3. Facilities
    for (const f of facRows) {
      const fEn = facTrans.find((t) => t.facilityId === f.id && t.locale === "en");
      if (!fEn?.name) continue;
      const hash = computeSourceHash([fEn.name, fEn.description]);
      const existing = facTrans.find((t) => t.facilityId === f.id && t.locale === targetLocale);
      if (shouldSkip(existing, hash)) {
        skippedRows += 1;
        continue;
      }
      const u: PendingEntityUpdate = {
        kind: "facility",
        entityId: f.id,
        sourceHash: hash,
        existingId: existing?.id ?? null,
        values: {},
      };
      queueField(u, "name", fEn.name);
      queueField(u, "description", fEn.description);
      updates.push(u);
    }

    // 4. Rate categories
    for (const c of catRows) {
      const cEn = catTrans.find((t) => t.categoryId === c.id && t.locale === "en");
      if (!cEn?.name) continue;
      const hash = computeSourceHash([cEn.name]);
      const existing = catTrans.find((t) => t.categoryId === c.id && t.locale === targetLocale);
      if (shouldSkip(existing, hash)) {
        skippedRows += 1;
        continue;
      }
      const u: PendingEntityUpdate = {
        kind: "rate_category",
        entityId: c.id,
        sourceHash: hash,
        existingId: existing?.id ?? null,
        values: {},
      };
      queueField(u, "name", cEn.name);
      updates.push(u);
    }

    // 5. Rates
    for (const r of rateRows) {
      const rEn = rateTrans.find((t) => t.rateId === r.id && t.locale === "en");
      if (!rEn?.name) continue;
      const hash = computeSourceHash([rEn.name, rEn.notes]);
      const existing = rateTrans.find((t) => t.rateId === r.id && t.locale === targetLocale);
      if (shouldSkip(existing, hash)) {
        skippedRows += 1;
        continue;
      }
      const u: PendingEntityUpdate = {
        kind: "rate",
        entityId: r.id,
        sourceHash: hash,
        existingId: existing?.id ?? null,
        values: {},
      };
      queueField(u, "name", rEn.name);
      queueField(u, "notes", rEn.notes);
      updates.push(u);
    }

    if (updates.length === 0) continue;

    if (fields.length > 0) {
      const batch = await provider.translateBatch({
        texts: fields.map((f) => f.sourceText),
        sourceLocale: "en",
        targetLocale,
      });
      lastModel = batch.model;
      for (let i = 0; i < fields.length; i += 1) {
        fields[i]!.apply(batch.translations[i] ?? fields[i]!.sourceText);
      }
      translatedFields += fields.length;
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      for (const u of updates) {
        if (u.kind === "establishment") {
          if (u.existingId) {
            await tx
              .update(establishmentTranslations)
              .set({
                displayName: u.values.displayName ?? "",
                tagline: u.values.tagline ?? "",
                description: u.values.description ?? "",
                addressDisplay: u.values.addressDisplay ?? "",
                notes: u.values.notes ?? "",
                isAutoTranslated: true,
                sourceHash: u.sourceHash,
                approvedAt: now,
                approvedBy: `auto:${provider.name}`,
                updatedAt: now,
              })
              .where(
                and(
                  eq(establishmentTranslations.id, u.existingId),
                  eq(establishmentTranslations.tenantId, params.tenantId)
                )
              );
          } else {
            await tx.insert(establishmentTranslations).values({
              id: `etr_${crypto.randomUUID()}`,
              tenantId: params.tenantId,
              establishmentId: params.establishmentId,
              locale: targetLocale,
              displayName: u.values.displayName ?? "",
              tagline: u.values.tagline ?? "",
              description: u.values.description ?? "",
              addressDisplay: u.values.addressDisplay ?? "",
              notes: u.values.notes ?? "",
              isAutoTranslated: true,
              sourceHash: u.sourceHash,
              approvedAt: now,
              approvedBy: `auto:${provider.name}`,
            });
          }
        } else if (u.kind === "doctor") {
          if (u.existingId) {
            await tx
              .update(doctorTranslations)
              .set({
                displayName: u.values.displayName ?? "",
                qualification: u.values.qualification ?? "",
                speciality: u.values.speciality ?? "",
                isAutoTranslated: true,
                sourceHash: u.sourceHash,
              })
              .where(
                and(
                  eq(doctorTranslations.id, u.existingId),
                  eq(doctorTranslations.tenantId, params.tenantId)
                )
              );
          } else {
            await tx.insert(doctorTranslations).values({
              id: `dtr_${crypto.randomUUID()}`,
              tenantId: params.tenantId,
              establishmentId: params.establishmentId,
              doctorId: u.entityId,
              locale: targetLocale,
              displayName: u.values.displayName ?? "",
              qualification: u.values.qualification ?? "",
              speciality: u.values.speciality ?? "",
              isAutoTranslated: true,
              sourceHash: u.sourceHash,
            });
          }
        } else if (u.kind === "facility") {
          if (u.existingId) {
            await tx
              .update(facilityTranslations)
              .set({
                name: u.values.name ?? "",
                description: u.values.description ?? "",
                isAutoTranslated: true,
                sourceHash: u.sourceHash,
              })
              .where(
                and(
                  eq(facilityTranslations.id, u.existingId),
                  eq(facilityTranslations.tenantId, params.tenantId)
                )
              );
          } else {
            await tx.insert(facilityTranslations).values({
              id: `ftr_${crypto.randomUUID()}`,
              tenantId: params.tenantId,
              establishmentId: params.establishmentId,
              facilityId: u.entityId,
              locale: targetLocale,
              name: u.values.name ?? "",
              description: u.values.description ?? "",
              isAutoTranslated: true,
              sourceHash: u.sourceHash,
            });
          }
        } else if (u.kind === "rate_category") {
          if (u.existingId) {
            await tx
              .update(rateCategoryTranslations)
              .set({
                name: u.values.name ?? "",
                isAutoTranslated: true,
                sourceHash: u.sourceHash,
              })
              .where(
                and(
                  eq(rateCategoryTranslations.id, u.existingId),
                  eq(rateCategoryTranslations.tenantId, params.tenantId)
                )
              );
          } else {
            await tx.insert(rateCategoryTranslations).values({
              id: `rct_${crypto.randomUUID()}`,
              tenantId: params.tenantId,
              establishmentId: params.establishmentId,
              categoryId: u.entityId,
              locale: targetLocale,
              name: u.values.name ?? "",
              isAutoTranslated: true,
              sourceHash: u.sourceHash,
            });
          }
        } else if (u.kind === "rate") {
          if (u.existingId) {
            await tx
              .update(rateTranslations)
              .set({
                name: u.values.name ?? "",
                notes: u.values.notes ?? "",
                isAutoTranslated: true,
                sourceHash: u.sourceHash,
                approvedAt: now,
                approvedBy: `auto:${provider.name}`,
              })
              .where(
                and(
                  eq(rateTranslations.id, u.existingId),
                  eq(rateTranslations.tenantId, params.tenantId)
                )
              );
          } else {
            await tx.insert(rateTranslations).values({
              id: `rtr_${crypto.randomUUID()}`,
              tenantId: params.tenantId,
              establishmentId: params.establishmentId,
              rateId: u.entityId,
              locale: targetLocale,
              name: u.values.name ?? "",
              notes: u.values.notes ?? "",
              isAutoTranslated: true,
              sourceHash: u.sourceHash,
              approvedAt: now,
              approvedBy: `auto:${provider.name}`,
            });
          }
        }
        updatedRows += 1;
      }
    });

    translatedLocales += 1;
  }

  if (updatedRows > 0) {
    await recordAudit(db, {
      tenantId: params.tenantId,
      establishmentId: params.establishmentId,
      actorId: `system:${provider.name}`,
      actorType: "system",
      action: "content.auto_translated",
      targetType: "establishment",
      targetId: params.establishmentId,
      after: {
        translatedLocales,
        translatedFields,
        updatedRows,
        skippedRows,
        provider: provider.name,
        model: lastModel,
      },
    });
  }

  return {
    translatedLocales,
    translatedFields,
    updatedRows,
    skippedRows,
    provider: provider.name,
    model: lastModel,
  };
}

export async function getTranslationStatus(scope: EstablishmentScope, db: DbClient = getDb()) {
  const [settingsRows, estTrans, rateRows, rateTrans, latestJobs] = await Promise.all([
    db
      .select()
      .from(siteSettings)
      .where(
        and(
          eq(siteSettings.tenantId, scope.tenantId),
          eq(siteSettings.establishmentId, scope.establishmentId)
        )
      )
      .limit(1),
    db
      .select({
        locale: establishmentTranslations.locale,
        displayName: establishmentTranslations.displayName,
        isAutoTranslated: establishmentTranslations.isAutoTranslated,
      })
      .from(establishmentTranslations)
      .where(
        and(
          eq(establishmentTranslations.tenantId, scope.tenantId),
          eq(establishmentTranslations.establishmentId, scope.establishmentId)
        )
      ),
    db
      .select({ id: rates.id })
      .from(rates)
      .where(
        and(
          eq(rates.tenantId, scope.tenantId),
          eq(rates.establishmentId, scope.establishmentId),
          eq(rates.active, true)
        )
      ),
    db
      .select({
        rateId: rateTranslations.rateId,
        locale: rateTranslations.locale,
        isAutoTranslated: rateTranslations.isAutoTranslated,
      })
      .from(rateTranslations)
      .where(
        and(
          eq(rateTranslations.tenantId, scope.tenantId),
          eq(rateTranslations.establishmentId, scope.establishmentId)
        )
      ),
    db
      .select({
        id: outboxEvents.id,
        state: outboxEvents.state,
        attempts: outboxEvents.attempts,
        lastError: outboxEvents.lastError,
        createdAt: outboxEvents.createdAt,
        processedAt: outboxEvents.processedAt,
      })
      .from(outboxEvents)
      .where(
        and(
          eq(outboxEvents.tenantId, scope.tenantId),
          eq(outboxEvents.establishmentId, scope.establishmentId),
          eq(outboxEvents.kind, "auto_translate"),
          inArray(outboxEvents.state, ["pending", "processing", "done", "failed", "dead_letter"])
        )
      )
      .orderBy(desc(outboxEvents.createdAt))
      .limit(1),
  ]);

  const enabledLocales = ((settingsRows[0]?.enabledLocales as string[] | undefined) ?? ["en", "mr", "hi"]).filter(
    isSupportedLocale
  );
  const activeRateIds = new Set(rateRows.map((r) => r.id));

  const coverage = enabledLocales.map((locale) => {
    const estRow = estTrans.find((t) => t.locale === locale);
    const locRates = rateTrans.filter((t) => t.locale === locale && activeRateIds.has(t.rateId));
    return {
      locale,
      hasProfile: Boolean(estRow?.displayName),
      isAutoTranslated: Boolean(estRow?.isAutoTranslated),
      translatedRates: locRates.length,
      totalRates: activeRateIds.size,
      humanReviewedRates: locRates.filter((r) => !r.isAutoTranslated).length,
    };
  });

  return {
    provider: process.env.TRANSLATION_PROVIDER || "mock",
    autoTranslateEnabled: (process.env.AUTO_TRANSLATE_ENABLED ?? "true") !== "false",
    enabledLocales,
    coverage,
    latestJob: latestJobs[0]
      ? {
          id: latestJobs[0].id,
          state: latestJobs[0].state,
          attempts: latestJobs[0].attempts,
          lastError: latestJobs[0].lastError,
          createdAt: latestJobs[0].createdAt.toISOString(),
          processedAt: latestJobs[0].processedAt?.toISOString() ?? null,
        }
      : null,
  };
}
