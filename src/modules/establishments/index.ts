import crypto from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DbClient } from "@/db";
import {
  domains,
  establishments,
  establishmentTranslations,
  operatingHours,
  rateCategories,
  rateCategoryTranslations,
  siteSettings,
  subscriptions,
} from "@/db/schema";
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors";
import {
  establishmentTypeSchema,
  hexColorSchema,
  phoneSchema,
  safeExternalUrlSchema,
  slugSchema,
  type EstablishmentType,
} from "@/lib/validation";
import { getTemplate, TEMPLATE_IDS } from "@/lib/templates";
import type { EstablishmentScope, OrgAuthContext } from "@/lib/authz";
import { recordAudit } from "@/modules/audit";

export const createEstablishmentSchema = z.object({
  type: establishmentTypeSchema,
  legalName: z.string().trim().min(2).max(160),
  displayName: z.string().trim().min(2).max(160),
  slug: slugSchema,
  addressLine: z.string().trim().max(300).optional().default(""),
  city: z.string().trim().max(100).optional().default(""),
  state: z.string().trim().max(100).optional().default("Maharashtra"),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a valid 6-digit pincode")
    .optional()
    .or(z.literal("")),
  phone: phoneSchema.optional().or(z.literal("")),
  whatsappNumber: phoneSchema.optional().or(z.literal("")),
  email: z.string().trim().email().optional().or(z.literal("")),
  mapUrl: safeExternalUrlSchema.optional().default(""),
  publicRegistrationNumber: z.string().trim().max(100).optional().default(""),
  authority: z.string().trim().max(160).optional().default(""),
  templateId: z.enum(TEMPLATE_IDS).optional().default("clinical-calm"),
});

export const updateEstablishmentSchema = z.object({
  expectedDraftVersion: z.number().int().min(1),
  type: establishmentTypeSchema.optional(),
  legalName: z.string().trim().min(2).max(160).optional(),
  displayName: z.string().trim().min(2).max(160).optional(),
  addressLine: z.string().trim().max(300).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a valid 6-digit pincode")
    .optional()
    .or(z.literal("")),
  mapUrl: safeExternalUrlSchema.optional(),
  phone: phoneSchema.optional().or(z.literal("")),
  whatsappNumber: phoneSchema.optional().or(z.literal("")),
  email: z.string().trim().email().optional().or(z.literal("")),
  contactVisibility: z.boolean().optional(),
  publicRegistrationNumber: z.string().trim().max(100).optional(),
  authority: z.string().trim().max(160).optional(),
  translationAttested: z.boolean().optional(),
});

const CATEGORY_TEMPLATES: Record<EstablishmentType, Array<{ slug: string; en: string; mr: string; hi: string }>> = {
  hospital: [
    { slug: "opd-consultation", en: "OPD Consultation", mr: "बाह्यरुग्ण सल्लामसलत (OPD)", hi: "ओपीडी परामर्श" },
    { slug: "room-ward-charges", en: "Room & Ward Charges", mr: "कक्ष आणि वॉर्ड शुल्क", hi: "कमरा और वार्ड शुल्क" },
    { slug: "diagnostics", en: "Diagnostics & Lab", mr: "तपासण्या आणि प्रयोगशाळा", hi: "जांच और लैब" },
    { slug: "procedures", en: "Minor Procedures", mr: "लघु प्रक्रिया", hi: "छोटी प्रक्रियाएं" },
  ],
  clinic: [
    { slug: "consultation", en: "Consultation", mr: "सल्लामसलत", hi: "परामर्श" },
    { slug: "procedures", en: "Clinic Procedures", mr: "क्लिनिक प्रक्रिया", hi: "क्लिनिक प्रक्रियाएं" },
    { slug: "preventive-care", en: "Preventive Care", mr: "प्रतिबंधात्मक काळजी", hi: "निवारक देखभाल" },
  ],
  dental_clinic: [
    { slug: "dental-consultation", en: "Dental Consultation", mr: "दंत सल्लामसलत", hi: "दंत परामर्श" },
    { slug: "cleaning-restoration", en: "Cleaning & Restorations", mr: "स्वच्छता आणि भरणे", hi: "सफाई और फिलिंग" },
    { slug: "endodontics", en: "Root Canal & Crowns", mr: "रूट कॅनॉल आणि क्राउन", hi: "रूट कैनाल और क्राउन" },
  ],
  pathology_lab: [
    { slug: "hematology", en: "Hematology & Blood Tests", mr: "रक्त तपासण्या", hi: "रक्त जांच" },
    { slug: "biochemistry", en: "Biochemistry", mr: "जैव-रसायनशास्त्र तपासण्या", hi: "बायोकेमिस्ट्री जांच" },
    { slug: "health-packages", en: "Screening Panels", mr: "आरोग्य तपासणी पॅकेजेस", hi: "स्वास्थ्य जांच पैकेज" },
  ],
  diagnostic_centre: [
    { slug: "imaging", en: "Imaging & Radiology", mr: "इमेजिंग आणि रेडिओलॉजी", hi: "इमेजिंग और रेडियोलॉजी" },
    { slug: "cardiac-tests", en: "Cardiac Tests", mr: "हृदय तपासण्या", hi: "हृदय जांच" },
    { slug: "pathology", en: "Pathology Tests", mr: "पॅथॉलॉजी तपासण्या", hi: "पैथोलॉजी जांच" },
  ],
};

export function getCategoryTemplates(type: EstablishmentType) {
  return CATEGORY_TEMPLATES[type] ?? CATEGORY_TEMPLATES.clinic;
}

export async function createEstablishment(
  ctx: OrgAuthContext,
  rawInput: z.input<typeof createEstablishmentSchema>,
  options?: { db?: DbClient; publicBaseDomain?: string; requestId?: string; isDemo?: boolean }
) {
  const db = options?.db ?? getDb();
  const parsed = createEstablishmentSchema.parse(rawInput);
  const baseDomain = (options?.publicBaseDomain ?? process.env.PUBLIC_BASE_DOMAIN ?? "localhost")
    .trim()
    .toLowerCase();
  const subdomainHost = `${parsed.slug}.${baseDomain}`;

  return db.transaction(async (tx) => {
    const existingSlug = await tx
      .select({ id: establishments.id })
      .from(establishments)
      .where(eq(establishments.slug, parsed.slug))
      .limit(1);
    if (existingSlug[0]) {
      throw new ConflictError("This subdomain slug is already taken");
    }

    const existingDomain = await tx
      .select({ id: domains.id })
      .from(domains)
      .where(eq(domains.normalizedHostname, subdomainHost))
      .limit(1);
    if (existingDomain[0]) {
      throw new ConflictError("This hostname is already reserved");
    }

    const estId = `est_${crypto.randomUUID()}`;
    const [created] = await tx
      .insert(establishments)
      .values({
        id: estId,
        tenantId: ctx.tenantId,
        type: parsed.type,
        legalName: parsed.legalName,
        displayName: parsed.displayName,
        slug: parsed.slug,
        addressLine: parsed.addressLine,
        city: parsed.city,
        state: parsed.state,
        pincode: parsed.pincode ?? "",
        mapUrl: parsed.mapUrl,
        phone: parsed.phone ?? "",
        whatsappNumber: parsed.whatsappNumber ?? "",
        email: parsed.email ?? "",
        publicRegistrationNumber: parsed.publicRegistrationNumber,
        authority: parsed.authority,
        verificationState: "unsubmitted",
        siteState: "draft",
        draftVersion: 1,
        isDemo: options?.isDemo ?? false,
      })
      .returning();

    // Default site settings initialized from chosen healthcare template's 3-color palette
    const tpl = getTemplate(parsed.templateId);
    await tx.insert(siteSettings).values({
      id: `set_${crypto.randomUUID()}`,
      tenantId: ctx.tenantId,
      establishmentId: estId,
      templateId: tpl.id,
      brandColor: hexColorSchema.parse(tpl.colors.primary),
      secondaryColor: hexColorSchema.parse(tpl.colors.secondary),
      accentColor: hexColorSchema.parse(tpl.colors.accent),
      defaultLocale: "en",
      enabledLocales: ["en", "mr", "hi"],
      layoutVersion: 1,
    });

    // Seed English translation row with display name
    await tx.insert(establishmentTranslations).values({
      id: `etr_${crypto.randomUUID()}`,
      tenantId: ctx.tenantId,
      establishmentId: estId,
      locale: "en",
      displayName: parsed.displayName,
      description: "",
      addressDisplay: [parsed.addressLine, parsed.city, parsed.state, parsed.pincode]
        .filter(Boolean)
        .join(", "),
    });

    // Default wildcard platform subdomain — active internally (no public DNS TXT needed)
    await tx.insert(domains).values({
      id: `dom_${crypto.randomUUID()}`,
      tenantId: ctx.tenantId,
      establishmentId: estId,
      normalizedHostname: subdomainHost,
      kind: "subdomain",
      verificationState: "active",
      tlsState: "active",
      isPrimary: true,
    });

    // Initialize empty subscription state row
    await tx.insert(subscriptions).values({
      id: `sub_${crypto.randomUUID()}`,
      tenantId: ctx.tenantId,
      establishmentId: estId,
      provider: process.env.BILLING_PROVIDER === "razorpay" ? "razorpay" : "mock",
      plan: "monthly",
      state: "none",
    });

    // Default operating hours (Mon-Sat 09:00-18:00, Sun closed)
    const hoursRows = Array.from({ length: 7 }, (_, weekday) => ({
      id: `oph_${crypto.randomUUID()}`,
      tenantId: ctx.tenantId,
      establishmentId: estId,
      weekday,
      opening: weekday === 0 ? "00:00" : "09:00",
      closing: weekday === 0 ? "00:00" : "18:00",
      closed: weekday === 0,
    }));
    await tx.insert(operatingHours).values(hoursRows);

    // Seed synthetic rate category names ONLY (no auto-filled factual prices)
    const templates = getCategoryTemplates(parsed.type);
    for (let i = 0; i < templates.length; i++) {
      const tpl = templates[i]!;
      const catId = `rcat_${crypto.randomUUID()}`;
      await tx.insert(rateCategories).values({
        id: catId,
        tenantId: ctx.tenantId,
        establishmentId: estId,
        slug: tpl.slug,
        sortOrder: i,
      });
      for (const locale of ["en", "mr", "hi"] as const) {
        await tx.insert(rateCategoryTranslations).values({
          id: `rct_${crypto.randomUUID()}`,
          tenantId: ctx.tenantId,
          establishmentId: estId,
          categoryId: catId,
          locale,
          name: tpl[locale],
        });
      }
    }

    await recordAudit(tx as unknown as DbClient, {
      tenantId: ctx.tenantId,
      establishmentId: estId,
      actorId: ctx.user.id,
      actorType: "user",
      action: "establishment.created",
      targetType: "establishment",
      targetId: estId,
      after: { slug: parsed.slug, type: parsed.type, legalName: parsed.legalName },
      requestId: options?.requestId,
    });

    return { establishment: created!, subdomainHost };
  });
}

export async function listEstablishmentsForUser(userOrgs: Array<{ organizationId: string }>, db: DbClient = getDb()) {
  if (userOrgs.length === 0) return [];
  const orgIds = userOrgs.map((o) => o.organizationId);
  return db
    .select()
    .from(establishments)
    .where(inArray(establishments.tenantId, orgIds));
}

export async function updateEstablishment(
  scope: EstablishmentScope,
  rawInput: z.input<typeof updateEstablishmentSchema>,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const parsed = updateEstablishmentSchema.parse(rawInput);

  return db.transaction(async (tx) => {
    const locked = await tx
      .select()
      .from(establishments)
      .where(
        and(
          eq(establishments.id, scope.establishmentId),
          eq(establishments.tenantId, scope.tenantId)
        )
      )
      .for("update")
      .limit(1);

    const current = locked[0];
    if (!current) throw new NotFoundError("Establishment not found");
    if (current.draftVersion !== parsed.expectedDraftVersion) {
      throw new ConflictError(
        `Draft version conflict: expected ${parsed.expectedDraftVersion}, current is ${current.draftVersion}. Reload and retry.`
      );
    }

    // Material legal identity or registration change invalidates approved verification
    const legalIdentityChanged =
      (parsed.legalName !== undefined && parsed.legalName !== current.legalName) ||
      (parsed.publicRegistrationNumber !== undefined &&
        parsed.publicRegistrationNumber !== current.publicRegistrationNumber) ||
      (parsed.authority !== undefined && parsed.authority !== current.authority);

    const nextVerificationState =
      legalIdentityChanged && current.verificationState === "approved"
        ? "pending"
        : current.verificationState;

    const [updated] = await tx
      .update(establishments)
      .set({
        ...(parsed.type !== undefined ? { type: parsed.type } : {}),
        ...(parsed.legalName !== undefined ? { legalName: parsed.legalName } : {}),
        ...(parsed.displayName !== undefined ? { displayName: parsed.displayName } : {}),
        ...(parsed.addressLine !== undefined ? { addressLine: parsed.addressLine } : {}),
        ...(parsed.city !== undefined ? { city: parsed.city } : {}),
        ...(parsed.state !== undefined ? { state: parsed.state } : {}),
        ...(parsed.pincode !== undefined ? { pincode: parsed.pincode } : {}),
        ...(parsed.mapUrl !== undefined ? { mapUrl: parsed.mapUrl } : {}),
        ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
        ...(parsed.whatsappNumber !== undefined ? { whatsappNumber: parsed.whatsappNumber } : {}),
        ...(parsed.email !== undefined ? { email: parsed.email } : {}),
        ...(parsed.contactVisibility !== undefined
          ? { contactVisibility: parsed.contactVisibility }
          : {}),
        ...(parsed.publicRegistrationNumber !== undefined
          ? { publicRegistrationNumber: parsed.publicRegistrationNumber }
          : {}),
        ...(parsed.authority !== undefined ? { authority: parsed.authority } : {}),
        ...(parsed.translationAttested
          ? {
              translationAttestedAt: new Date(),
              translationAttestedBy: scope.user.id,
            }
          : {}),
        verificationState: nextVerificationState,
        draftVersion: sql`${establishments.draftVersion} + 1`,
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
      action: legalIdentityChanged
        ? "establishment.identity_changed_review_triggered"
        : "establishment.updated",
      targetType: "establishment",
      targetId: scope.establishmentId,
      before: {
        legalName: current.legalName,
        publicRegistrationNumber: current.publicRegistrationNumber,
        verificationState: current.verificationState,
        draftVersion: current.draftVersion,
      },
      after: {
        legalName: updated!.legalName,
        publicRegistrationNumber: updated!.publicRegistrationNumber,
        verificationState: updated!.verificationState,
        draftVersion: updated!.draftVersion,
      },
      requestId: options?.requestId,
    });

    if (legalIdentityChanged && current.verificationState === "approved") {
      return {
        establishment: updated!,
        verificationResetNotice:
          "Legal identity or registration metadata changed; verification status returned to pending review.",
      };
    }

    return { establishment: updated!, verificationResetNotice: null };
  });
}

export async function bumpDraftVersion(
  tx: DbClient,
  tenantId: string,
  establishmentId: string,
  expectedDraftVersion?: number
): Promise<number> {
  const locked = await tx
    .select({ draftVersion: establishments.draftVersion })
    .from(establishments)
    .where(and(eq(establishments.id, establishmentId), eq(establishments.tenantId, tenantId)))
    .for("update")
    .limit(1);

  const cur = locked[0];
  if (!cur) throw new NotFoundError("Establishment not found");
  if (expectedDraftVersion !== undefined && cur.draftVersion !== expectedDraftVersion) {
    throw new ConflictError("Stale draft version. Please refresh and try again.");
  }

  const [updated] = await tx
    .update(establishments)
    .set({
      draftVersion: cur.draftVersion + 1,
      updatedAt: new Date(),
    })
    .where(and(eq(establishments.id, establishmentId), eq(establishments.tenantId, tenantId)))
    .returning({ draftVersion: establishments.draftVersion });

  return updated!.draftVersion;
}

export function assertSubscriptionEntitled(
  sub: typeof subscriptions.$inferSelect | null | undefined,
  est: typeof establishments.$inferSelect,
  now = new Date()
): { entitled: boolean; reason: string } {
  const pilotAllowed =
    process.env.APP_ENV !== "production" &&
    process.env.PILOT_ENTITLEMENTS_ENABLED === "true";

  if (est.pilotEntitlementUntil && est.pilotEntitlementUntil.getTime() > now.getTime()) {
    if (pilotAllowed || est.pilotEntitlementReason) {
      return { entitled: true, reason: "pilot" };
    }
  }

  if (!sub) return { entitled: false, reason: "no_subscription" };

  if (sub.state === "active") {
    if (!sub.periodEnd || sub.periodEnd.getTime() > now.getTime()) {
      return { entitled: true, reason: "active" };
    }
    return { entitled: false, reason: "period_ended" };
  }

  if (sub.state === "grace" && sub.graceUntil && sub.graceUntil.getTime() > now.getTime()) {
    return { entitled: true, reason: "grace" };
  }

  if (sub.state === "cancelled" && sub.periodEnd && sub.periodEnd.getTime() > now.getTime()) {
    // Cancellation does not erase paid entitlement before period expiry
    return { entitled: true, reason: "cancelled_paid_through" };
  }

  return { entitled: false, reason: `subscription_${sub.state}` };
}

export function throwBusinessRule(code: string, message: string): never {
  throw new BusinessRuleError(code, message);
}
