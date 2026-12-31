import crypto from "node:crypto";
import { parse } from "csv-parse/sync";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbClient } from "@/db";
import {
  importPreviews,
  rateCategories,
  rateCategoryTranslations,
  rates,
  rateTranslations,
} from "@/db/schema";
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors";
import {
  escapeCsvCell,
  localeSchema,
  parseInrToPaise,
  ratePriceSchema,
  slugSchema,
  type Locale,
} from "@/lib/validation";
import { hashToken, randomToken } from "@/lib/security";
import type { EstablishmentScope } from "@/lib/authz";
import { bumpDraftVersion } from "@/modules/establishments";
import { recordAudit } from "@/modules/audit";
import { enqueueAutoTranslate } from "@/modules/translation";

const MAX_CSV_BYTES = 1024 * 1024; // 1 MiB
const MAX_CSV_ROWS = 500;

export const createCategorySchema = z.object({
  slug: slugSchema,
  sortOrder: z.number().int().min(0).max(999).default(0),
  translations: z
    .array(z.object({ locale: localeSchema, name: z.string().trim().min(1).max(120) }))
    .min(1),
});

export const createRateSchema = z.object({
  categoryId: z.string().min(1),
  priceType: z.enum(["fixed", "range", "free", "contact"]).default("fixed"),
  amountMinPaise: z.number().int().min(0).nullable(),
  amountMaxPaise: z.number().int().min(0).nullable().optional().default(null),
  unit: z.string().trim().min(1).max(60).default("per visit"),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  translations: z
    .array(
      z.object({
        locale: localeSchema,
        name: z.string().trim().min(1).max(160),
        notes: z.string().trim().max(400).default(""),
        approved: z.boolean().optional().default(true),
      })
    )
    .min(1),
});

export async function listRateCategories(scope: EstablishmentScope, db: DbClient = getDb()) {
  const cats = await db
    .select()
    .from(rateCategories)
    .where(
      and(
        eq(rateCategories.tenantId, scope.tenantId),
        eq(rateCategories.establishmentId, scope.establishmentId)
      )
    )
    .orderBy(asc(rateCategories.sortOrder));

  const trans = await db
    .select()
    .from(rateCategoryTranslations)
    .where(
      and(
        eq(rateCategoryTranslations.tenantId, scope.tenantId),
        eq(rateCategoryTranslations.establishmentId, scope.establishmentId)
      )
    );

  return cats.map((c) => ({
    ...c,
    translations: trans.filter((t) => t.categoryId === c.id),
  }));
}

export async function createRateCategory(
  scope: EstablishmentScope,
  rawInput: z.input<typeof createCategorySchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = createCategorySchema.parse(rawInput);

  return db.transaction(async (tx) => {
    const catId = `rcat_${crypto.randomUUID()}`;
    const [created] = await tx
      .insert(rateCategories)
      .values({
        id: catId,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        slug: parsed.slug,
        sortOrder: parsed.sortOrder,
      })
      .returning();

    for (const t of parsed.translations) {
      await tx.insert(rateCategoryTranslations).values({
        id: `rct_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        categoryId: catId,
        locale: t.locale,
        name: t.name,
      });
    }

    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    if (parsed.translations.some((t) => t.locale === "en")) {
      await enqueueAutoTranslate(tx as unknown as DbClient, {
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        reason: "rate_category_created",
      });
    }
    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "rate_category.created",
      targetType: "rate_category",
      targetId: catId,
      requestId: options?.requestId,
    });
    return { category: created!, draftVersion };
  });
}

export async function deleteRateCategory(
  scope: EstablishmentScope,
  categoryId: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const dependents = await tx
      .select({ id: rates.id })
      .from(rates)
      .where(
        and(
          eq(rates.tenantId, scope.tenantId),
          eq(rates.establishmentId, scope.establishmentId),
          eq(rates.categoryId, categoryId)
        )
      )
      .limit(1);

    if (dependents[0]) {
      throw new BusinessRuleError(
        "CATEGORY_HAS_RATES",
        "Cannot delete a category that still has rate items. Archive or move those rates first."
      );
    }

    const deleted = await tx
      .delete(rateCategories)
      .where(
        and(
          eq(rateCategories.id, categoryId),
          eq(rateCategories.tenantId, scope.tenantId),
          eq(rateCategories.establishmentId, scope.establishmentId)
        )
      )
      .returning();

    if (!deleted[0]) throw new NotFoundError("Rate category not found");
    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    return { deletedId: categoryId, draftVersion };
  });
}

export async function listRates(scope: EstablishmentScope, db: DbClient = getDb()) {
  const rows = await db
    .select()
    .from(rates)
    .where(
      and(
        eq(rates.tenantId, scope.tenantId),
        eq(rates.establishmentId, scope.establishmentId)
      )
    )
    .orderBy(asc(rates.sortOrder), asc(rates.createdAt));

  const trans = await db
    .select()
    .from(rateTranslations)
    .where(
      and(
        eq(rateTranslations.tenantId, scope.tenantId),
        eq(rateTranslations.establishmentId, scope.establishmentId)
      )
    );

  return rows.map((r) => ({
    ...r,
    translations: trans.filter((t) => t.rateId === r.id),
  }));
}

export async function createRate(
  scope: EstablishmentScope,
  rawInput: z.input<typeof createRateSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = createRateSchema.parse(rawInput);

  // Validate price invariant strictly
  ratePriceSchema.parse({
    priceType: parsed.priceType,
    amountMinPaise: parsed.amountMinPaise,
    amountMaxPaise: parsed.amountMaxPaise,
  });

  if (parsed.priceType === "contact") {
    throw new BusinessRuleError(
      "CONTACT_PRICE_DISABLED",
      "Request-to-contact pricing is disabled under the default disclosure policy pending legal review."
    );
  }

  return db.transaction(async (tx) => {
    // Verify category belongs to same tenant + establishment
    const cat = await tx
      .select({ id: rateCategories.id })
      .from(rateCategories)
      .where(
        and(
          eq(rateCategories.id, parsed.categoryId),
          eq(rateCategories.tenantId, scope.tenantId),
          eq(rateCategories.establishmentId, scope.establishmentId)
        )
      )
      .limit(1);

    if (!cat[0]) throw new BusinessRuleError("INVALID_CATEGORY", "Rate category not found in this establishment");

    const rateId = `rate_${crypto.randomUUID()}`;
    const [created] = await tx
      .insert(rates)
      .values({
        id: rateId,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        categoryId: parsed.categoryId,
        priceType: parsed.priceType,
        amountMinPaise: parsed.amountMinPaise,
        amountMaxPaise: parsed.priceType === "range" ? parsed.amountMaxPaise : null,
        currency: "INR",
        unit: parsed.unit,
        active: parsed.active,
        sortOrder: parsed.sortOrder,
      })
      .returning();

    for (const t of parsed.translations) {
      await tx.insert(rateTranslations).values({
        id: `rtr_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        rateId,
        locale: t.locale,
        name: t.name,
        notes: t.notes,
        approvedAt: t.approved ? new Date() : null,
        approvedBy: t.approved ? scope.user.id : null,
      });
    }

    const draftVersion = await bumpDraftVersion(tx as unknown as DbClient, scope.tenantId, scope.establishmentId);
    if (parsed.translations.some((t) => t.locale === "en")) {
      await enqueueAutoTranslate(tx as unknown as DbClient, {
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        reason: "rate_created",
      });
    }
    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "rate.created",
      targetType: "rate",
      targetId: rateId,
      after: {
        priceType: parsed.priceType,
        amountMinPaise: parsed.amountMinPaise,
        amountMaxPaise: parsed.amountMaxPaise,
      },
      requestId: options?.requestId,
    });
    return { rate: created!, draftVersion };
  });
}

export async function updateRate(
  scope: EstablishmentScope,
  rateId: string,
  patch: {
    priceType?: "fixed" | "range" | "free";
    amountMinPaise?: number | null;
    amountMaxPaise?: number | null;
    unit?: string;
    active?: boolean;
    categoryId?: string;
    translations?: Array<{ locale: Locale; name: string; notes?: string }>;
  },
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(rates)
      .where(
        and(
          eq(rates.id, rateId),
          eq(rates.tenantId, scope.tenantId),
          eq(rates.establishmentId, scope.establishmentId)
        )
      )
      .limit(1);
    const existing = existingRows[0];
    if (!existing) throw new NotFoundError("Rate item not found");

    const nextType = patch.priceType ?? (existing.priceType as "fixed" | "range" | "free" | "contact");
    const nextMin = patch.amountMinPaise !== undefined ? patch.amountMinPaise : existing.amountMinPaise;
    const nextMax = patch.amountMaxPaise !== undefined ? patch.amountMaxPaise : existing.amountMaxPaise;

    ratePriceSchema.parse({
      priceType: nextType,
      amountMinPaise: nextMin,
      amountMaxPaise: nextType === "range" ? nextMax : null,
    });

    const [updated] = await tx
      .update(rates)
      .set({
        priceType: nextType,
        amountMinPaise: nextMin,
        amountMaxPaise: nextType === "range" ? nextMax : null,
        ...(patch.unit !== undefined ? { unit: patch.unit.trim() } : {}),
        ...(patch.active !== undefined ? { active: patch.active } : {}),
        ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(rates.id, rateId), eq(rates.tenantId, scope.tenantId)))
      .returning();

    if (patch.translations) {
      for (const t of patch.translations) {
        const curT = await tx
          .select()
          .from(rateTranslations)
          .where(and(eq(rateTranslations.rateId, rateId), eq(rateTranslations.locale, t.locale)))
          .limit(1);
        if (curT[0]) {
          await tx
            .update(rateTranslations)
            .set({
              name: t.name.trim(),
              notes: (t.notes ?? "").trim(),
              approvedAt: new Date(),
              approvedBy: scope.user.id,
            })
            .where(eq(rateTranslations.id, curT[0].id));
        } else {
          await tx.insert(rateTranslations).values({
            id: `rtr_${crypto.randomUUID()}`,
            tenantId: scope.tenantId,
            establishmentId: scope.establishmentId,
            rateId,
            locale: t.locale,
            name: t.name.trim(),
            notes: (t.notes ?? "").trim(),
            approvedAt: new Date(),
            approvedBy: scope.user.id,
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
      action: "rate.updated",
      targetType: "rate",
      targetId: rateId,
      before: { amountMinPaise: existing.amountMinPaise, amountMaxPaise: existing.amountMaxPaise },
      after: { amountMinPaise: nextMin, amountMaxPaise: nextType === "range" ? nextMax : null },
      requestId: options?.requestId,
    });
    return { rate: updated!, draftVersion };
  });
}

export async function archiveRate(
  scope: EstablishmentScope,
  rateId: string,
  options?: { db?: DbClient; requestId?: string }
) {
  return updateRate(scope, rateId, { active: false }, options);
}

export interface ParsedCsvImportRow {
  rowNumber: number;
  categorySlug: string;
  priceType: "fixed" | "range" | "free";
  amountMinPaise: number;
  amountMaxPaise: number | null;
  unit: string;
  nameEn: string;
  nameMr: string;
  nameHi: string;
  notesEn: string;
}

export interface CsvImportError {
  rowNumber: number;
  field: string;
  message: string;
}

export async function previewRateCsvImport(
  scope: EstablishmentScope,
  csvText: string,
  options?: { db?: DbClient }
) {
  const db = options?.db ?? getDb();
  const byteSize = Buffer.byteLength(csvText, "utf8");
  if (byteSize === 0 || byteSize > MAX_CSV_BYTES) {
    throw new BusinessRuleError("CSV_SIZE_INVALID", "CSV must be between 1 byte and 1 MiB");
  }

  let records: Array<Record<string, string>>;
  try {
    records = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false,
    }) as Array<Record<string, string>>;
  } catch (err) {
    throw new BusinessRuleError(
      "CSV_PARSE_ERROR",
      `Could not parse CSV: ${err instanceof Error ? err.message : "invalid format"}`
    );
  }

  if (records.length === 0) {
    throw new BusinessRuleError("CSV_EMPTY", "CSV contains no data rows");
  }
  if (records.length > MAX_CSV_ROWS) {
    throw new BusinessRuleError("CSV_TOO_MANY_ROWS", `Maximum ${MAX_CSV_ROWS} rows per import`);
  }

  const categories = await db
    .select({ id: rateCategories.id, slug: rateCategories.slug })
    .from(rateCategories)
    .where(
      and(
        eq(rateCategories.tenantId, scope.tenantId),
        eq(rateCategories.establishmentId, scope.establishmentId)
      )
    );
  const validSlugs = new Set(categories.map((c) => c.slug));

  const validRows: ParsedCsvImportRow[] = [];
  const errors: CsvImportError[] = [];

  for (let i = 0; i < records.length; i++) {
    const r = records[i]!;
    const rowNumber = i + 2; // +1 header, +1 1-indexed
    const categorySlug = (r.category_slug ?? "").trim().toLowerCase();
    const priceTypeRaw = (r.price_type ?? "fixed").trim().toLowerCase();
    const unit = (r.unit ?? "per visit").trim();
    const nameEn = (r.name_en ?? "").trim();
    const nameMr = (r.name_mr ?? "").trim();
    const nameHi = (r.name_hi ?? "").trim();
    const notesEn = (r.notes_en ?? "").trim();

    if (!validSlugs.has(categorySlug)) {
      errors.push({ rowNumber, field: "category_slug", message: `Unknown category '${categorySlug}'` });
      continue;
    }
    if (!nameEn) {
      errors.push({ rowNumber, field: "name_en", message: "English service name is required" });
      continue;
    }
    if (!["fixed", "range", "free"].includes(priceTypeRaw)) {
      errors.push({
        rowNumber,
        field: "price_type",
        message: "price_type must be fixed, range, or free",
      });
      continue;
    }

    const priceType = priceTypeRaw as "fixed" | "range" | "free";
    let amountMinPaise = 0;
    let amountMaxPaise: number | null = null;

    try {
      if (priceType === "free") {
        amountMinPaise = 0;
      } else if (priceType === "fixed") {
        amountMinPaise = parseInrToPaise(r.amount_inr ?? r.amount_min_inr ?? "");
      } else {
        amountMinPaise = parseInrToPaise(r.amount_min_inr ?? "");
        amountMaxPaise = parseInrToPaise(r.amount_max_inr ?? "");
        if (amountMaxPaise < amountMinPaise) {
          errors.push({
            rowNumber,
            field: "amount_max_inr",
            message: "amount_max_inr must be >= amount_min_inr",
          });
          continue;
        }
      }
    } catch (e) {
      errors.push({
        rowNumber,
        field: "amount_inr",
        message: e instanceof Error ? e.message : "Invalid INR amount",
      });
      continue;
    }

    validRows.push({
      rowNumber,
      categorySlug,
      priceType,
      amountMinPaise,
      amountMaxPaise,
      unit: unit || "per visit",
      nameEn,
      nameMr,
      nameHi,
      notesEn,
    });
  }

  let previewToken: string | null = null;
  if (errors.length === 0) {
    previewToken = randomToken(24);
    const tokenHash = hashToken(previewToken, process.env.PREVIEW_TOKEN_SECRET || "dev-secret");
    await db.insert(importPreviews).values({
      id: `imp_${crypto.randomUUID()}`,
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      tokenHash,
      draftVersion: scope.establishment.draftVersion,
      rowsJson: validRows as unknown as Array<Record<string, unknown>>,
      createdBy: scope.user.id,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });
  }

  return {
    totalRows: records.length,
    validCount: validRows.length,
    errors,
    previewRows: validRows.slice(0, 50),
    previewToken,
    draftVersion: scope.establishment.draftVersion,
  };
}

export async function commitRateCsvImport(
  scope: EstablishmentScope,
  input: { previewToken: string; expectedDraftVersion: number },
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const tokenHash = hashToken(input.previewToken, process.env.PREVIEW_TOKEN_SECRET || "dev-secret");

  return db.transaction(async (tx) => {
    const previewRows = await tx
      .select()
      .from(importPreviews)
      .where(
        and(
          eq(importPreviews.tokenHash, tokenHash),
          eq(importPreviews.tenantId, scope.tenantId),
          eq(importPreviews.establishmentId, scope.establishmentId)
        )
      )
      .for("update")
      .limit(1);

    const preview = previewRows[0];
    if (!preview) throw new BusinessRuleError("INVALID_PREVIEW_TOKEN", "Import preview token is invalid");
    if (preview.consumedAt) throw new ConflictError("This import preview token has already been used");
    if (preview.expiresAt.getTime() < Date.now()) {
      throw new BusinessRuleError("PREVIEW_TOKEN_EXPIRED", "Import preview token has expired");
    }
    if (preview.draftVersion !== input.expectedDraftVersion) {
      throw new ConflictError("Draft changed since CSV preview was generated. Re-run preview.");
    }

    const nextVersion = await bumpDraftVersion(
      tx as unknown as DbClient,
      scope.tenantId,
      scope.establishmentId,
      input.expectedDraftVersion
    );

    const cats = await tx
      .select({ id: rateCategories.id, slug: rateCategories.slug })
      .from(rateCategories)
      .where(
        and(
          eq(rateCategories.tenantId, scope.tenantId),
          eq(rateCategories.establishmentId, scope.establishmentId)
        )
      );
    const catBySlug = new Map(cats.map((c) => [c.slug, c.id]));

    const rows = preview.rowsJson as unknown as ParsedCsvImportRow[];
    let importedCount = 0;

    for (const r of rows) {
      const catId = catBySlug.get(r.categorySlug);
      if (!catId) {
        throw new BusinessRuleError("CATEGORY_MISSING", `Category '${r.categorySlug}' no longer exists`);
      }
      const rateId = `rate_${crypto.randomUUID()}`;
      await tx.insert(rates).values({
        id: rateId,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        categoryId: catId,
        priceType: r.priceType,
        amountMinPaise: r.amountMinPaise,
        amountMaxPaise: r.priceType === "range" ? r.amountMaxPaise : null,
        currency: "INR",
        unit: r.unit,
        active: true,
        sortOrder: importedCount,
      });

      const translations: Array<{ locale: Locale; name: string; notes: string }> = [
        { locale: "en", name: r.nameEn, notes: r.notesEn },
      ];
      if (r.nameMr) translations.push({ locale: "mr", name: r.nameMr, notes: "" });
      if (r.nameHi) translations.push({ locale: "hi", name: r.nameHi, notes: "" });

      for (const t of translations) {
        await tx.insert(rateTranslations).values({
          id: `rtr_${crypto.randomUUID()}`,
          tenantId: scope.tenantId,
          establishmentId: scope.establishmentId,
          rateId,
          locale: t.locale,
          name: t.name,
          notes: t.notes,
          approvedAt: new Date(),
          approvedBy: scope.user.id,
        });
      }
      importedCount += 1;
    }

    await tx
      .update(importPreviews)
      .set({ consumedAt: new Date() })
      .where(eq(importPreviews.id, preview.id));

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "rates.csv_imported",
      targetType: "establishment",
      targetId: scope.establishmentId,
      after: { importedCount, draftVersion: nextVersion },
      requestId: options?.requestId,
    });

    return { importedCount, draftVersion: nextVersion };
  });
}

export async function exportRatesCsv(scope: EstablishmentScope, db: DbClient = getDb()): Promise<string> {
  const cats = await listRateCategories(scope, db);
  const catSlugById = new Map(cats.map((c) => [c.id, c.slug]));
  const items = await listRates(scope, db);

  const header = [
    "category_slug",
    "price_type",
    "amount_min_inr",
    "amount_max_inr",
    "unit",
    "active",
    "name_en",
    "name_mr",
    "name_hi",
    "notes_en",
  ].join(",");

  const lines = items.map((r) => {
    const en = r.translations.find((t) => t.locale === "en");
    const mr = r.translations.find((t) => t.locale === "mr");
    const hi = r.translations.find((t) => t.locale === "hi");
    const minInr = r.amountMinPaise !== null ? (r.amountMinPaise / 100).toFixed(2) : "";
    const maxInr = r.amountMaxPaise !== null ? (r.amountMaxPaise / 100).toFixed(2) : "";
    return [
      escapeCsvCell(catSlugById.get(r.categoryId) ?? ""),
      escapeCsvCell(r.priceType),
      escapeCsvCell(minInr),
      escapeCsvCell(maxInr),
      escapeCsvCell(r.unit),
      escapeCsvCell(r.active ? "true" : "false"),
      escapeCsvCell(en?.name ?? ""),
      escapeCsvCell(mr?.name ?? ""),
      escapeCsvCell(hi?.name ?? ""),
      escapeCsvCell(en?.notes ?? ""),
    ].join(",");
  });

  return [header, ...lines].join("\r\n");
}
