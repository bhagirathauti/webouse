import crypto from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbClient } from "@/db";
import {
  doctorProfiles,
  doctorTranslations,
  establishmentTranslations,
  facilities,
  facilityTranslations,
  operatingHours,
  siteSettings,
} from "@/db/schema";
import { NotFoundError } from "@/lib/errors";
import { hexColorSchema, LOCALES, localeSchema, type Locale } from "@/lib/validation";
import { TEMPLATE_IDS } from "@/lib/templates";
import type { EstablishmentScope } from "@/lib/authz";
import { bumpDraftVersion } from "@/modules/establishments";
import { recordAudit } from "@/modules/audit";
import { enqueueAutoTranslate } from "@/modules/translation";

export const upsertEstTranslationSchema = z.object({
  locale: localeSchema,
  displayName: z.string().trim().max(160).default(""),
  tagline: z.string().trim().max(240).default(""),
  description: z.string().trim().max(2000).default(""),
  addressDisplay: z.string().trim().max(400).default(""),
  notes: z.string().trim().max(1000).default(""),
  approved: z.boolean().optional().default(true),
});

export const doctorInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  qualification: z.string().trim().max(200).default(""),
  speciality: z.string().trim().max(160).default(""),
  registrationNumber: z.string().trim().max(80).default(""),
  sortOrder: z.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
  translations: z
    .array(
      z.object({
        locale: localeSchema,
        displayName: z.string().trim().max(120).default(""),
        qualification: z.string().trim().max(200).default(""),
        speciality: z.string().trim().max(160).default(""),
      })
    )
    .optional(),
});

export const facilityInputSchema = z.object({
  category: z.string().trim().min(1).max(80).default("general"),
  sortOrder: z.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
  translations: z
    .array(
      z.object({
        locale: localeSchema,
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(500).default(""),
      })
    )
    .min(1),
});

export const siteSettingsUpdateSchema = z.object({
  templateId: z.enum(TEMPLATE_IDS).optional(),
  brandColor: hexColorSchema.optional(),
  secondaryColor: hexColorSchema.optional(),
  accentColor: hexColorSchema.optional(),
  logoAssetId: z.string().nullable().optional(),
  heroAssetId: z.string().nullable().optional(),
  defaultLocale: localeSchema.optional(),
  enabledLocales: z.array(localeSchema).min(1).max(LOCALES.length).optional(),
});

export const operatingHoursItemSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  opening: z.string().regex(/^\d{2}:\d{2}$/),
  closing: z.string().regex(/^\d{2}:\d{2}$/),
  closed: z.boolean(),
});

export async function upsertEstablishmentTranslation(
  scope: EstablishmentScope,
  rawInput: z.input<typeof upsertEstTranslationSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = upsertEstTranslationSchema.parse(rawInput);

  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(establishmentTranslations)
      .where(
        and(
          eq(establishmentTranslations.establishmentId, scope.establishmentId),
          eq(establishmentTranslations.tenantId, scope.tenantId),
          eq(establishmentTranslations.locale, parsed.locale)
        )
      )
      .limit(1);

    if (existing[0]) {
      await tx
        .update(establishmentTranslations)
        .set({
          displayName: parsed.displayName,
          tagline: parsed.tagline,
          description: parsed.description,
          addressDisplay: parsed.addressDisplay,
          notes: parsed.notes,
          isAutoTranslated: false,
          approvedAt: parsed.approved ? new Date() : null,
          approvedBy: parsed.approved ? scope.user.id : null,
          updatedAt: new Date(),
        })
        .where(eq(establishmentTranslations.id, existing[0].id));
    } else {
      await tx.insert(establishmentTranslations).values({
        id: `etr_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        locale: parsed.locale,
        displayName: parsed.displayName,
        tagline: parsed.tagline,
        description: parsed.description,
        addressDisplay: parsed.addressDisplay,
        notes: parsed.notes,
        isAutoTranslated: false,
        approvedAt: parsed.approved ? new Date() : null,
        approvedBy: parsed.approved ? scope.user.id : null,
      });
    }

    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    if (parsed.locale === "en") {
      await enqueueAutoTranslate(tx as unknown as DbClient, {
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        reason: "est_en_updated",
      });
    }
    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "content.translation_updated",
      targetType: "establishment_translation",
      targetId: `${scope.establishmentId}:${parsed.locale}`,
      requestId: options?.requestId,
    });
    return { draftVersion };
  });
}

export async function listDoctors(scope: EstablishmentScope, db: DbClient = getDb()) {
  const docs = await db
    .select()
    .from(doctorProfiles)
    .where(
      and(
        eq(doctorProfiles.tenantId, scope.tenantId),
        eq(doctorProfiles.establishmentId, scope.establishmentId)
      )
    )
    .orderBy(asc(doctorProfiles.sortOrder), asc(doctorProfiles.name));

  const trans = await db
    .select()
    .from(doctorTranslations)
    .where(
      and(
        eq(doctorTranslations.tenantId, scope.tenantId),
        eq(doctorTranslations.establishmentId, scope.establishmentId)
      )
    );

  return docs.map((d) => ({
    ...d,
    translations: trans.filter((t) => t.doctorId === d.id),
  }));
}

export async function createDoctor(
  scope: EstablishmentScope,
  rawInput: z.input<typeof doctorInputSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = doctorInputSchema.parse(rawInput);

  return db.transaction(async (tx) => {
    const docId = `doc_${crypto.randomUUID()}`;
    const [created] = await tx
      .insert(doctorProfiles)
      .values({
        id: docId,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        name: parsed.name,
        qualification: parsed.qualification,
        speciality: parsed.speciality,
        registrationNumber: parsed.registrationNumber,
        sortOrder: parsed.sortOrder,
        active: parsed.active,
      })
      .returning();

    const transList = parsed.translations?.length
      ? parsed.translations
      : [
          {
            locale: "en" as const,
            displayName: parsed.name,
            qualification: parsed.qualification,
            speciality: parsed.speciality,
          },
        ];

    for (const t of transList) {
      await tx.insert(doctorTranslations).values({
        id: `dtr_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        doctorId: docId,
        locale: t.locale,
        displayName: t.displayName || parsed.name,
        qualification: t.qualification || parsed.qualification,
        speciality: t.speciality || parsed.speciality,
        isAutoTranslated: false,
      });
    }

    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    await enqueueAutoTranslate(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      reason: "doctor_created",
    });
    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "doctor.created",
      targetType: "doctor",
      targetId: docId,
      after: { name: parsed.name },
      requestId: options?.requestId,
    });
    return { doctor: created!, draftVersion };
  });
}

export async function updateDoctor(
  scope: EstablishmentScope,
  doctorId: string,
  rawInput: Partial<z.input<typeof doctorInputSchema>>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(doctorProfiles)
      .where(
        and(
          eq(doctorProfiles.id, doctorId),
          eq(doctorProfiles.tenantId, scope.tenantId),
          eq(doctorProfiles.establishmentId, scope.establishmentId)
        )
      )
      .limit(1);
    if (!existing[0]) throw new NotFoundError("Doctor not found");

    const [updated] = await tx
      .update(doctorProfiles)
      .set({
        ...(rawInput.name !== undefined ? { name: rawInput.name.trim() } : {}),
        ...(rawInput.qualification !== undefined ? { qualification: rawInput.qualification.trim() } : {}),
        ...(rawInput.speciality !== undefined ? { speciality: rawInput.speciality.trim() } : {}),
        ...(rawInput.registrationNumber !== undefined
          ? { registrationNumber: rawInput.registrationNumber.trim() }
          : {}),
        ...(rawInput.sortOrder !== undefined ? { sortOrder: rawInput.sortOrder } : {}),
        ...(rawInput.active !== undefined ? { active: rawInput.active } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(doctorProfiles.id, doctorId), eq(doctorProfiles.tenantId, scope.tenantId)))
      .returning();

    if (rawInput.translations) {
      for (const t of rawInput.translations) {
        const curT = await tx
          .select()
          .from(doctorTranslations)
          .where(and(eq(doctorTranslations.doctorId, doctorId), eq(doctorTranslations.locale, t.locale)))
          .limit(1);
        if (curT[0]) {
          await tx
            .update(doctorTranslations)
            .set({
              displayName: t.displayName,
              qualification: t.qualification,
              speciality: t.speciality,
            })
            .where(eq(doctorTranslations.id, curT[0].id));
        } else {
          await tx.insert(doctorTranslations).values({
            id: `dtr_${crypto.randomUUID()}`,
            tenantId: scope.tenantId,
            establishmentId: scope.establishmentId,
            doctorId,
            locale: t.locale,
            displayName: t.displayName,
            qualification: t.qualification,
            speciality: t.speciality,
          });
        }
      }
    }

    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "doctor.updated",
      targetType: "doctor",
      targetId: doctorId,
      requestId: options?.requestId,
    });
    return { doctor: updated!, draftVersion };
  });
}

export async function archiveDoctor(
  scope: EstablishmentScope,
  doctorId: string,
  options?: { db?: DbClient; requestId?: string }
) {
  return updateDoctor(scope, doctorId, { active: false }, options);
}

export async function listFacilities(scope: EstablishmentScope, db: DbClient = getDb()) {
  const rows = await db
    .select()
    .from(facilities)
    .where(
      and(
        eq(facilities.tenantId, scope.tenantId),
        eq(facilities.establishmentId, scope.establishmentId)
      )
    )
    .orderBy(asc(facilities.sortOrder));

  const trans = await db
    .select()
    .from(facilityTranslations)
    .where(
      and(
        eq(facilityTranslations.tenantId, scope.tenantId),
        eq(facilityTranslations.establishmentId, scope.establishmentId)
      )
    );

  return rows.map((f) => ({
    ...f,
    translations: trans.filter((t) => t.facilityId === f.id),
  }));
}

export async function createFacility(
  scope: EstablishmentScope,
  rawInput: z.input<typeof facilityInputSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = facilityInputSchema.parse(rawInput);

  return db.transaction(async (tx) => {
    const facId = `fac_${crypto.randomUUID()}`;
    const [created] = await tx
      .insert(facilities)
      .values({
        id: facId,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        category: parsed.category,
        sortOrder: parsed.sortOrder,
        active: parsed.active,
      })
      .returning();

    for (const t of parsed.translations) {
      await tx.insert(facilityTranslations).values({
        id: `ftr_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        facilityId: facId,
        locale: t.locale as Locale,
        name: t.name,
        description: t.description,
      });
    }

    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    await enqueueAutoTranslate(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      reason: "facility_created",
    });
    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "facility.created",
      targetType: "facility",
      targetId: facId,
      requestId: options?.requestId,
    });
    return { facility: created!, draftVersion };
  });
}

export async function updateSiteSettings(
  scope: EstablishmentScope,
  rawInput: z.input<typeof siteSettingsUpdateSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = siteSettingsUpdateSchema.parse(rawInput);

  return db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(siteSettings)
      .where(
        and(
          eq(siteSettings.tenantId, scope.tenantId),
          eq(siteSettings.establishmentId, scope.establishmentId)
        )
      )
      .limit(1);

    if (existing[0]) {
      await tx
        .update(siteSettings)
        .set({
          ...(parsed.templateId !== undefined ? { templateId: parsed.templateId } : {}),
          ...(parsed.brandColor !== undefined ? { brandColor: parsed.brandColor } : {}),
          ...(parsed.secondaryColor !== undefined ? { secondaryColor: parsed.secondaryColor } : {}),
          ...(parsed.accentColor !== undefined ? { accentColor: parsed.accentColor } : {}),
          ...(parsed.logoAssetId !== undefined ? { logoAssetId: parsed.logoAssetId } : {}),
          ...(parsed.heroAssetId !== undefined ? { heroAssetId: parsed.heroAssetId } : {}),
          ...(parsed.defaultLocale !== undefined ? { defaultLocale: parsed.defaultLocale } : {}),
          ...(parsed.enabledLocales !== undefined ? { enabledLocales: parsed.enabledLocales } : {}),
          updatedAt: new Date(),
        })
        .where(eq(siteSettings.id, existing[0].id));
    } else {
      await tx.insert(siteSettings).values({
        id: `set_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        templateId: parsed.templateId ?? "clinical-calm",
        brandColor: parsed.brandColor ?? "#0E7C86",
        secondaryColor: parsed.secondaryColor ?? "#14313A",
        accentColor: parsed.accentColor ?? "#E06C4F",
        logoAssetId: parsed.logoAssetId ?? null,
        heroAssetId: parsed.heroAssetId ?? null,
        defaultLocale: parsed.defaultLocale ?? "en",
        enabledLocales: parsed.enabledLocales ?? ["en", "mr", "hi"],
      });
    }

    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    if (parsed.enabledLocales !== undefined) {
      await enqueueAutoTranslate(tx as unknown as DbClient, {
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        targetLocales: parsed.enabledLocales.filter((l) => l !== "en"),
        reason: "locales_updated",
      });
    }
    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "site_settings.updated",
      targetType: "site_settings",
      targetId: scope.establishmentId,
      requestId: options?.requestId,
    });
    return { draftVersion };
  });
}

export async function replaceOperatingHours(
  scope: EstablishmentScope,
  items: Array<z.input<typeof operatingHoursItemSchema>>,
  options?: { db?: DbClient }
) {
  const db = options?.db ?? getDb();
  const parsed = z.array(operatingHoursItemSchema).min(1).max(7).parse(items);
  return db.transaction(async (tx) => {
    await tx
      .delete(operatingHours)
      .where(
        and(
          eq(operatingHours.tenantId, scope.tenantId),
          eq(operatingHours.establishmentId, scope.establishmentId)
        )
      );
    await tx.insert(operatingHours).values(
      parsed.map((item) => ({
        id: `oph_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        weekday: item.weekday,
        opening: item.opening,
        closing: item.closing,
        closed: item.closed,
      }))
    );
    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    return { draftVersion };
  });
}
