import crypto from "node:crypto";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import {
  doctorProfiles,
  doctorTranslations,
  domains,
  establishments,
  establishmentTranslations,
  facilities,
  facilityTranslations,
  mediaAssets,
  operatingHours,
  outboxEvents,
  previewTokens,
  rateCategories,
  rateCategoryTranslations,
  rates,
  rateTranslations,
  siteRevisions,
  siteSettings,
  subscriptions,
} from "@/db/schema";
import { BusinessRuleError, ConflictError, NotFoundError } from "@/lib/errors";
import { buildPublicCacheTag, buildPublicCacheUrls } from "@/lib/cache";
import { canonicalJsonStringify, hashToken, randomToken, sha256Hex } from "@/lib/security";
import type { Locale } from "@/lib/validation";
import { isSupportedLocale } from "@/lib/i18n/locales";
import type { EstablishmentScope } from "@/lib/authz";
import { assertSubscriptionEntitled } from "@/modules/establishments";
import { recordAudit } from "@/modules/audit";
import { enqueueAutoTranslate } from "@/modules/translation";
import { getProviders } from "@/providers";

import { getTemplate, isValidTemplateId, type TemplateId } from "@/lib/templates";

export interface PublicSnapshotV1 {
  schemaVersion: 1;
  establishmentId: string;
  slug: string;
  type: string;
  isDemo: boolean;
  publishedAt: string;
  contact: {
    phone: string;
    whatsappNumber?: string;
    email: string;
    addressLine: string;
    city: string;
    state: string;
    pincode: string;
    mapUrl: string;
    visible: boolean;
  };
  registration: {
    number: string;
    authority: string;
  };
  branding: {
    templateId?: TemplateId;
    brandColor: string;
    secondaryColor?: string;
    accentColor?: string;
    defaultLocale: Locale;
    enabledLocales: Locale[];
    logoUrl: string | null;
    heroUrl: string | null;
  };
  locales: Record<
    string,
    {
      displayName: string;
      tagline: string;
      description: string;
      addressDisplay: string;
      notes: string;
      isAutoTranslated?: boolean;
    }
  >;
  hours: Array<{
    weekday: number;
    opening: string;
    closing: string;
    closed: boolean;
  }>;
  doctors: Array<{
    id: string;
    name: string;
    qualification: string;
    speciality: string;
    registrationNumber: string;
    translations: Record<string, { displayName: string; qualification: string; speciality: string }>;
  }>;
  facilities: Array<{
    id: string;
    category: string;
    translations: Record<string, { name: string; description: string }>;
  }>;
  rateCategories: Array<{
    id: string;
    slug: string;
    sortOrder: number;
    names: Record<string, string>;
  }>;
  rates: Array<{
    id: string;
    categoryId: string;
    priceType: "fixed" | "range" | "free" | "contact";
    amountMinPaise: number | null;
    amountMaxPaise: number | null;
    currency: "INR";
    unit: string;
    translations: Record<string, { name: string; notes: string }>;
  }>;
}

export interface PublishCheckResult {
  canPublish: boolean;
  blockers: Array<{ code: string; message: string }>;
  warnings: Array<{ code: string; message: string }>;
}

export async function buildDraftSnapshot(
  tenantId: string,
  establishmentId: string,
  db: DbClient = getDb(),
  publishedAt = new Date().toISOString()
): Promise<{
  snapshot: PublicSnapshotV1;
  missingTranslations: Array<{ locale: Locale; entity: string; message: string }>;
  activeDomains: Array<typeof domains.$inferSelect>;
  establishment: typeof establishments.$inferSelect;
  subscription: typeof subscriptions.$inferSelect | null;
}> {
  const estRows = await db
    .select()
    .from(establishments)
    .where(and(eq(establishments.id, establishmentId), eq(establishments.tenantId, tenantId)))
    .limit(1);
  const est = estRows[0];
  if (!est) throw new NotFoundError("Establishment not found");

  const [
    estTrans,
    settingsRows,
    hoursRows,
    docRows,
    docTrans,
    facRows,
    facTrans,
    catRows,
    catTrans,
    rateRows,
    rateTrans,
    estDomains,
    subRows,
    publicMedia,
  ] = await Promise.all([
    db.select().from(establishmentTranslations).where(and(eq(establishmentTranslations.establishmentId, establishmentId), eq(establishmentTranslations.tenantId, tenantId))),
    db.select().from(siteSettings).where(and(eq(siteSettings.establishmentId, establishmentId), eq(siteSettings.tenantId, tenantId))).limit(1),
    db.select().from(operatingHours).where(and(eq(operatingHours.establishmentId, establishmentId), eq(operatingHours.tenantId, tenantId))),
    db.select().from(doctorProfiles).where(and(eq(doctorProfiles.establishmentId, establishmentId), eq(doctorProfiles.tenantId, tenantId), eq(doctorProfiles.active, true))),
    db.select().from(doctorTranslations).where(and(eq(doctorTranslations.establishmentId, establishmentId), eq(doctorTranslations.tenantId, tenantId))),
    db.select().from(facilities).where(and(eq(facilities.establishmentId, establishmentId), eq(facilities.tenantId, tenantId), eq(facilities.active, true))),
    db.select().from(facilityTranslations).where(and(eq(facilityTranslations.establishmentId, establishmentId), eq(facilityTranslations.tenantId, tenantId))),
    db.select().from(rateCategories).where(and(eq(rateCategories.establishmentId, establishmentId), eq(rateCategories.tenantId, tenantId))),
    db.select().from(rateCategoryTranslations).where(and(eq(rateCategoryTranslations.establishmentId, establishmentId), eq(rateCategoryTranslations.tenantId, tenantId))),
    db.select().from(rates).where(and(eq(rates.establishmentId, establishmentId), eq(rates.tenantId, tenantId), eq(rates.active, true))),
    db.select().from(rateTranslations).where(and(eq(rateTranslations.establishmentId, establishmentId), eq(rateTranslations.tenantId, tenantId))),
    db.select().from(domains).where(and(eq(domains.establishmentId, establishmentId), eq(domains.tenantId, tenantId))),
    db.select().from(subscriptions).where(and(eq(subscriptions.establishmentId, establishmentId), eq(subscriptions.tenantId, tenantId))).limit(1),
    db.select().from(mediaAssets).where(and(eq(mediaAssets.establishmentId, establishmentId), eq(mediaAssets.tenantId, tenantId), eq(mediaAssets.visibility, "public"), eq(mediaAssets.status, "ready"), isNull(mediaAssets.deletedAt))),
  ]);

  const settings = settingsRows[0];
  const defaultLocale = (settings?.defaultLocale ?? "en") as Locale;
  const enabledLocales = (
    (settings?.enabledLocales as string[] | undefined)?.filter(isSupportedLocale) ?? ["en", "mr", "hi"]
  ) as Locale[];

  const mediaById = new Map(publicMedia.map((m) => [m.id, m]));
  const storage = getProviders().storage;
  const logoAsset = settings?.logoAssetId ? mediaById.get(settings.logoAssetId) : undefined;
  const heroAsset = settings?.heroAssetId ? mediaById.get(settings.heroAssetId) : undefined;

  const missingTranslations: Array<{ locale: Locale; entity: string; message: string }> = [];
  const estEnFallback = estTrans.find((x) => x.locale === "en");
  const enAddressFallback =
    estEnFallback?.addressDisplay ||
    [est.addressLine, est.city, est.state, est.pincode].filter(Boolean).join(", ");

  const localesMap: PublicSnapshotV1["locales"] = {};
  for (const loc of enabledLocales) {
    const t = estTrans.find((x) => x.locale === loc);
    localesMap[loc] = {
      displayName: t?.displayName || estEnFallback?.displayName || est.displayName,
      tagline: t?.tagline || estEnFallback?.tagline || "",
      description: t?.description || estEnFallback?.description || "",
      addressDisplay: t?.addressDisplay || enAddressFallback,
      notes: t?.notes || estEnFallback?.notes || "",
      isAutoTranslated: Boolean(t?.isAutoTranslated),
    };
    if (!t?.displayName) {
      missingTranslations.push({
        locale: loc,
        entity: "establishment",
        message: `Missing display name translation for locale '${loc}'`,
      });
    }
  }

  const sortedCats = [...catRows].sort((a, b) => a.sortOrder - b.sortOrder);
  const snapshotCats = sortedCats.map((c) => {
    const enCat = catTrans.find((x) => x.categoryId === c.id && x.locale === "en");
    const names: Record<string, string> = {};
    for (const loc of enabledLocales) {
      const t = catTrans.find((x) => x.categoryId === c.id && x.locale === loc);
      names[loc] = t?.name || enCat?.name || c.slug;
      if (!t?.name && loc === defaultLocale) {
        missingTranslations.push({
          locale: loc,
          entity: `rate_category:${c.slug}`,
          message: `Missing name for rate category '${c.slug}' in default locale '${loc}'`,
        });
      }
    }
    return { id: c.id, slug: c.slug, sortOrder: c.sortOrder, names };
  });

  const sortedRates = [...rateRows].sort((a, b) => a.sortOrder - b.sortOrder);
  const snapshotRates = sortedRates.map((r) => {
    const enRate = rateTrans.find((x) => x.rateId === r.id && x.locale === "en");
    const translations: Record<string, { name: string; notes: string }> = {};
    for (const loc of enabledLocales) {
      const t = rateTrans.find((x) => x.rateId === r.id && x.locale === loc);
      translations[loc] = {
        name: t?.name || enRate?.name || "",
        notes: t?.notes || enRate?.notes || "",
      };
      if (!t?.name) {
        missingTranslations.push({
          locale: loc,
          entity: `rate:${r.id}`,
          message: `Missing service name in '${loc}' for rate item ${r.id}`,
        });
      }
    }
    return {
      id: r.id,
      categoryId: r.categoryId,
      priceType: r.priceType as "fixed" | "range" | "free" | "contact",
      amountMinPaise: r.amountMinPaise,
      amountMaxPaise: r.amountMaxPaise,
      currency: "INR" as const,
      unit: r.unit,
      translations,
    };
  });

  const resolvedTemplate = getTemplate(isValidTemplateId(settings?.templateId) ? settings!.templateId : "clinical-calm");

  // Strictly whitelisted public snapshot — NO verification docs, NO billing/invoice data, NO internal IDs of users
  const snapshot: PublicSnapshotV1 = {
    schemaVersion: 1,
    establishmentId: est.id,
    slug: est.slug,
    type: est.type,
    isDemo: est.isDemo,
    publishedAt,
    contact: {
      phone: est.contactVisibility ? est.phone : "",
      whatsappNumber: est.contactVisibility ? (est.whatsappNumber || est.phone) : "",
      email: est.contactVisibility ? est.email : "",
      addressLine: est.addressLine,
      city: est.city,
      state: est.state,
      pincode: est.pincode,
      mapUrl: est.mapUrl,
      visible: est.contactVisibility,
    },
    registration: {
      number: est.publicRegistrationNumber,
      authority: est.authority,
    },
    branding: {
      templateId: resolvedTemplate.id,
      brandColor: settings?.brandColor ?? resolvedTemplate.colors.primary,
      secondaryColor: settings?.secondaryColor ?? resolvedTemplate.colors.secondary,
      accentColor: settings?.accentColor ?? resolvedTemplate.colors.accent,
      defaultLocale,
      enabledLocales,
      logoUrl: logoAsset ? storage.getPublicUrl(logoAsset.storageKey) : null,
      heroUrl: heroAsset ? storage.getPublicUrl(heroAsset.storageKey) : null,
    },
    locales: localesMap,
    hours: [...hoursRows]
      .sort((a, b) => a.weekday - b.weekday)
      .map((h) => ({ weekday: h.weekday, opening: h.opening, closing: h.closing, closed: h.closed })),
    doctors: [...docRows]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((d) => {
        const trans: Record<string, { displayName: string; qualification: string; speciality: string }> = {};
        for (const loc of enabledLocales) {
          const t = docTrans.find((x) => x.doctorId === d.id && x.locale === loc);
          trans[loc] = {
            displayName: t?.displayName || d.name,
            qualification: t?.qualification || d.qualification,
            speciality: t?.speciality || d.speciality,
          };
        }
        return {
          id: d.id,
          name: d.name,
          qualification: d.qualification,
          speciality: d.speciality,
          registrationNumber: d.registrationNumber,
          translations: trans,
        };
      }),
    facilities: [...facRows]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((f) => {
        const trans: Record<string, { name: string; description: string }> = {};
        for (const loc of enabledLocales) {
          const t = facTrans.find((x) => x.facilityId === f.id && x.locale === loc);
          if (t?.name) {
            trans[loc] = { name: t.name, description: t.description };
          }
        }
        return { id: f.id, category: f.category, translations: trans };
      }),
    rateCategories: snapshotCats,
    rates: snapshotRates,
  };

  const activeDomains = estDomains.filter((d) => d.verificationState === "active");

  return {
    snapshot,
    missingTranslations,
    activeDomains,
    establishment: est,
    subscription: subRows[0] ?? null,
  };
}

export function evaluatePublishChecklist(built: Awaited<ReturnType<typeof buildDraftSnapshot>>): PublishCheckResult {
  const blockers: Array<{ code: string; message: string }> = [];
  const warnings: Array<{ code: string; message: string }> = [];
  const { establishment: est, subscription: sub, activeDomains, missingTranslations, snapshot } = built;

  if (est.siteState === "suspended") {
    blockers.push({ code: "SITE_SUSPENDED", message: "Establishment is suspended by platform moderation." });
  }
  if (est.verificationState === "suspended") {
    blockers.push({ code: "VERIFICATION_SUSPENDED", message: "Establishment verification is suspended by platform moderation." });
  } else if (est.verificationState !== "approved") {
    // Self-service publishing enabled: verification is optional and does not block publishing
    warnings.push({
      code: "VERIFICATION_OPTIONAL",
      message: `Optional verification status is '${est.verificationState}'. You can publish right away without waiting for platform approval.`,
    });
  }

  const entitlement = assertSubscriptionEntitled(sub, est);
  if (!entitlement.entitled) {
    blockers.push({
      code: "SUBSCRIPTION_REQUIRED",
      message: `Active subscription or authorised pilot entitlement required (current: ${entitlement.reason}).`,
    });
  }

  if (activeDomains.length === 0) {
    blockers.push({
      code: "NO_ACTIVE_DOMAIN",
      message: "At least one active domain or platform subdomain is required.",
    });
  }

  if (!est.addressLine && !est.city) {
    blockers.push({ code: "ADDRESS_REQUIRED", message: "Provide an establishment address or city." });
  }

  if (snapshot.rates.length === 0) {
    warnings.push({ code: "NO_RATES", message: "No active service rates are currently listed." });
  }

  if (missingTranslations.length > 0) {
    const defaultMissing = missingTranslations.filter((m) => m.locale === snapshot.branding.defaultLocale);
    const otherMissing = missingTranslations.filter((m) => m.locale !== snapshot.branding.defaultLocale);
    if (defaultMissing.length > 0) {
      blockers.push({
        code: "MISSING_TRANSLATIONS",
        message: `${defaultMissing.length} required field(s) are missing in default locale '${snapshot.branding.defaultLocale}'.`,
      });
    }
    if (otherMissing.length > 0) {
      warnings.push({
        code: "TRANSLATIONS_PENDING",
        message: `${otherMissing.length} translation field(s) are queued for automatic translation and will fall back to English until completed.`,
      });
    }
  }

  return {
    canPublish: blockers.length === 0,
    blockers,
    warnings,
  };
}

export async function createPreviewToken(
  scope: EstablishmentScope,
  options?: { db?: DbClient; ttlMinutes?: number }
) {
  const db = options?.db ?? getDb();
  const ttlMinutes = options?.ttlMinutes ?? 15;
  const rawToken = randomToken(32);
  const secret = process.env.PREVIEW_TOKEN_SECRET || "dev-preview-secret";
  const tokenHash = hashToken(rawToken, secret);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await db.insert(previewTokens).values({
    id: `prv_${crypto.randomUUID()}`,
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    draftVersion: scope.establishment.draftVersion,
    tokenHash,
    createdBy: scope.user.id,
    expiresAt,
  });

  const estDomains = await db
    .select()
    .from(domains)
    .where(and(eq(domains.establishmentId, scope.establishmentId), eq(domains.verificationState, "active")));
  const primaryHost = estDomains.find((d) => d.isPrimary)?.normalizedHostname ?? estDomains[0]?.normalizedHostname;

  return {
    token: rawToken,
    expiresAt,
    draftVersion: scope.establishment.draftVersion,
    primaryHost,
  };
}

export async function validatePreviewToken(
  establishmentId: string,
  rawToken: string,
  db: DbClient = getDb()
): Promise<{ valid: boolean; draftVersion?: number }> {
  const secret = process.env.PREVIEW_TOKEN_SECRET || "dev-preview-secret";
  const tokenHash = hashToken(rawToken, secret);
  const rows = await db
    .select()
    .from(previewTokens)
    .where(
      and(
        eq(previewTokens.establishmentId, establishmentId),
        eq(previewTokens.tokenHash, tokenHash),
        isNull(previewTokens.revokedAt)
      )
    )
    .limit(1);
  const row = rows[0];
  if (!row) return { valid: false };
  if (row.expiresAt.getTime() < Date.now()) return { valid: false };
  return { valid: true, draftVersion: row.draftVersion };
}

export async function publishEstablishment(
  scope: EstablishmentScope,
  input: { expectedDraftVersion: number; idempotencyKey?: string },
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();

  return db.transaction(async (tx) => {
    const lockedRows = await tx
      .select()
      .from(establishments)
      .where(
        and(eq(establishments.id, scope.establishmentId), eq(establishments.tenantId, scope.tenantId))
      )
      .for("update")
      .limit(1);
    const est = lockedRows[0];
    if (!est) throw new NotFoundError("Establishment not found");
    if (est.draftVersion !== input.expectedDraftVersion) {
      throw new ConflictError(
        `Draft version conflict: expected ${input.expectedDraftVersion}, current is ${est.draftVersion}`
      );
    }

    const built = await buildDraftSnapshot(scope.tenantId, scope.establishmentId, tx as unknown as DbClient);
    const check = evaluatePublishChecklist(built);
    if (!check.canPublish) {
      throw new BusinessRuleError(
        "PUBLISH_BLOCKED",
        check.blockers.map((b) => b.message).join(" ")
      );
    }

    // Determine next immutable revision number
    const maxRevRows = await tx
      .select({ maxNo: sql<number>`coalesce(max(${siteRevisions.revisionNo}), 0)::int` })
      .from(siteRevisions)
      .where(eq(siteRevisions.establishmentId, scope.establishmentId));
    const revisionNo = Number(maxRevRows[0]?.maxNo ?? 0) + 1;

    const canonical = canonicalJsonStringify(built.snapshot);
    const hash = sha256Hex(canonical);
    const revisionId = `rev_${crypto.randomUUID()}`;

    const [revision] = await tx
      .insert(siteRevisions)
      .values({
        id: revisionId,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        revisionNo,
        schemaVersion: 1,
        snapshotJson: built.snapshot as unknown as Record<string, unknown>,
        hash,
        createdBy: scope.user.id,
        publishedAt: new Date(built.snapshot.publishedAt),
      })
      .returning();

    const [updatedEst] = await tx
      .update(establishments)
      .set({
        siteState: "published",
        publishedRevisionId: revisionId,
        updatedAt: new Date(),
      })
      .where(
        and(eq(establishments.id, scope.establishmentId), eq(establishments.tenantId, scope.tenantId))
      )
      .returning();

    // Enqueue idempotent cache purge and confirmation email in the same DB transaction
    const purgeUrls = buildPublicCacheUrls(
      built.activeDomains.map((d) => d.normalizedHostname),
      built.snapshot.branding.enabledLocales
    );
    await tx.insert(outboxEvents).values({
      id: `obx_${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      kind: "cache_purge",
      payload: {
        establishmentId: scope.establishmentId,
        revisionId,
        urls: purgeUrls,
        tags: [buildPublicCacheTag(scope.establishmentId)],
      },
      dedupeKey: `purge:${scope.establishmentId}:${revisionId}`,
      state: "pending",
    });

    await tx.insert(outboxEvents).values({
      id: `obx_${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      kind: "email_send",
      payload: {
        to: scope.user.email,
        subject: `${est.displayName} is now published (Revision #${revisionNo})`,
        text: `Your establishment website has been published at revision #${revisionNo}.`,
        html: `<p><strong>${est.displayName}</strong> has been published (Revision #${revisionNo}).</p>`,
        tag: "site_published",
      },
      dedupeKey: `email:published:${scope.establishmentId}:${revisionId}`,
      state: "pending",
    });

    if (built.missingTranslations.length > 0) {
      await enqueueAutoTranslate(tx as unknown as DbClient, {
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        reason: `publish:${revisionNo}`,
      });
    }

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "site.published",
      targetType: "site_revision",
      targetId: revisionId,
      after: { revisionNo, hash, draftVersion: est.draftVersion },
      requestId: options?.requestId,
    });

    return { establishment: updatedEst!, revision: revision! };
  });
}

export async function unpublishEstablishment(
  scope: EstablishmentScope,
  reason: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(establishments)
      .set({ siteState: "unpublished", updatedAt: new Date() })
      .where(
        and(eq(establishments.id, scope.establishmentId), eq(establishments.tenantId, scope.tenantId))
      )
      .returning();

    const estDomains = await tx
      .select()
      .from(domains)
      .where(eq(domains.establishmentId, scope.establishmentId));
    await tx.insert(outboxEvents).values({
      id: `obx_${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      kind: "cache_purge",
      payload: {
        establishmentId: scope.establishmentId,
        urls: buildPublicCacheUrls(
          estDomains.map((d) => d.normalizedHostname),
          ["en", "mr", "hi"]
        ),
        tags: [buildPublicCacheTag(scope.establishmentId)],
      },
      dedupeKey: `purge:unpub:${scope.establishmentId}:${Date.now()}`,
      state: "pending",
    });

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "site.unpublished",
      targetType: "establishment",
      targetId: scope.establishmentId,
      after: { reason },
      requestId: options?.requestId,
    });

    return { establishment: updated! };
  });
}

/**
 * Restore an older immutable revision into the editable draft by replaying its snapshot
 * into live draft tables (bump draftVersion). Never mutates historical revisions.
 */
export async function restoreRevisionToDraft(
  scope: EstablishmentScope,
  revisionIdOrNo: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const revRows = await tx
      .select()
      .from(siteRevisions)
      .where(
        and(
          eq(siteRevisions.tenantId, scope.tenantId),
          eq(siteRevisions.establishmentId, scope.establishmentId),
          /^\d+$/.test(revisionIdOrNo)
            ? eq(siteRevisions.revisionNo, Number(revisionIdOrNo))
            : eq(siteRevisions.id, revisionIdOrNo)
        )
      )
      .limit(1);

    const rev = revRows[0];
    if (!rev) throw new NotFoundError("Revision not found");

    const snap = rev.snapshotJson as unknown as PublicSnapshotV1;

    // Restore establishment display contact/locales & bump draft version
    const locked = await tx
      .select({ draftVersion: establishments.draftVersion })
      .from(establishments)
      .where(eq(establishments.id, scope.establishmentId))
      .for("update")
      .limit(1);
    const nextDraftVersion = (locked[0]?.draftVersion ?? 1) + 1;

    await tx
      .update(establishments)
      .set({
        phone: snap.contact.phone,
        email: snap.contact.email,
        addressLine: snap.contact.addressLine,
        city: snap.contact.city,
        state: snap.contact.state,
        pincode: snap.contact.pincode,
        mapUrl: snap.contact.mapUrl,
        contactVisibility: snap.contact.visible,
        draftVersion: nextDraftVersion,
        updatedAt: new Date(),
      })
      .where(eq(establishments.id, scope.establishmentId));

    // Restore establishment translations
    for (const [loc, t] of Object.entries(snap.locales)) {
      const existing = await tx
        .select({ id: establishmentTranslations.id })
        .from(establishmentTranslations)
        .where(
          and(
            eq(establishmentTranslations.establishmentId, scope.establishmentId),
            eq(establishmentTranslations.locale, loc)
          )
        )
        .limit(1);
      if (existing[0]) {
        await tx
          .update(establishmentTranslations)
          .set({
            displayName: t.displayName,
            tagline: t.tagline,
            description: t.description,
            addressDisplay: t.addressDisplay,
            notes: t.notes,
            updatedAt: new Date(),
          })
          .where(eq(establishmentTranslations.id, existing[0].id));
      } else {
        await tx.insert(establishmentTranslations).values({
          id: `etr_${crypto.randomUUID()}`,
          tenantId: scope.tenantId,
          establishmentId: scope.establishmentId,
          locale: loc,
          displayName: t.displayName,
          tagline: t.tagline,
          description: t.description,
          addressDisplay: t.addressDisplay,
          notes: t.notes,
        });
      }
    }

    // Restore rates matching snapshot (archive any rates not present in snapshot, upsert snapshot rates)
    const currentRates = await tx
      .select({ id: rates.id })
      .from(rates)
      .where(eq(rates.establishmentId, scope.establishmentId));
    const snapRateIds = new Set(snap.rates.map((r) => r.id));
    const toArchive = currentRates.filter((r) => !snapRateIds.has(r.id)).map((r) => r.id);
    if (toArchive.length > 0) {
      await tx
        .update(rates)
        .set({ active: false, updatedAt: new Date() })
        .where(inArray(rates.id, toArchive));
    }

    for (const r of snap.rates) {
      const existing = await tx
        .select({ id: rates.id })
        .from(rates)
        .where(eq(rates.id, r.id))
        .limit(1);
      if (existing[0]) {
        await tx
          .update(rates)
          .set({
            priceType: r.priceType,
            amountMinPaise: r.amountMinPaise,
            amountMaxPaise: r.amountMaxPaise,
            unit: r.unit,
            active: true,
            updatedAt: new Date(),
          })
          .where(eq(rates.id, r.id));
      }
    }

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "site.revision_restored_to_draft",
      targetType: "site_revision",
      targetId: rev.id,
      after: { restoredFromRevisionNo: rev.revisionNo, newDraftVersion: nextDraftVersion },
      requestId: options?.requestId,
    });

    return { restoredFromRevisionNo: rev.revisionNo, newDraftVersion: nextDraftVersion };
  });
}

export async function listRevisions(scope: EstablishmentScope, db: DbClient = getDb()) {
  return db
    .select({
      id: siteRevisions.id,
      revisionNo: siteRevisions.revisionNo,
      schemaVersion: siteRevisions.schemaVersion,
      hash: siteRevisions.hash,
      createdBy: siteRevisions.createdBy,
      publishedAt: siteRevisions.publishedAt,
    })
    .from(siteRevisions)
    .where(
      and(
        eq(siteRevisions.tenantId, scope.tenantId),
        eq(siteRevisions.establishmentId, scope.establishmentId)
      )
    )
    .orderBy(desc(siteRevisions.revisionNo))
    .limit(50);
}

export async function getPublishedSnapshotById(
  revisionId: string,
  db: DbClient = getDb()
): Promise<PublicSnapshotV1 | null> {
  const rows = await db
    .select({ snapshotJson: siteRevisions.snapshotJson })
    .from(siteRevisions)
    .where(eq(siteRevisions.id, revisionId))
    .limit(1);
  if (!rows[0]) return null;
  return rows[0].snapshotJson as unknown as PublicSnapshotV1;
}
