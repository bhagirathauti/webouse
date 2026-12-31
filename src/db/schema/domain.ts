import {
  pgTable,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  date,
  unique,
  uniqueIndex,
  index,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organization, user } from "./auth";

const LOCALE_SQL_LIST = sql.raw(
  "'en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'"
);

// Platform staff privileges — strictly separate from tenant auth and signup.
export const platformStaff = pgTable(
  "platform_staff",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'reviewer' | 'admin'
    status: text("status").notNull().default("active"), // 'active' | 'revoked'
    grantedBy: text("granted_by").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("platform_staff_user_uidx").on(table.userId),
    check("platform_staff_role_chk", sql`${table.role} IN ('reviewer', 'admin')`),
    check("platform_staff_status_chk", sql`${table.status} IN ('active', 'revoked')`),
  ]
);

export const establishments = pgTable(
  "establishments",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    type: text("type").notNull(), // hospital | clinic | dental_clinic | pathology_lab | diagnostic_centre
    legalName: text("legal_name").notNull(),
    displayName: text("display_name").notNull(),
    slug: text("slug").notNull(),
    addressLine: text("address_line").notNull().default(""),
    city: text("city").notNull().default(""),
    state: text("state").notNull().default("Maharashtra"),
    pincode: text("pincode").notNull().default(""),
    mapUrl: text("map_url").notNull().default(""),
    phone: text("phone").notNull().default(""),
    whatsappNumber: text("whatsapp_number").notNull().default(""),
    email: text("email").notNull().default(""),
    contactVisibility: boolean("contact_visibility").notNull().default(true),
    publicRegistrationNumber: text("public_registration_number").notNull().default(""),
    authority: text("authority").notNull().default(""),
    verificationState: text("verification_state").notNull().default("unsubmitted"),
    // unsubmitted | pending | approved | rejected | expired | suspended
    siteState: text("site_state").notNull().default("draft"),
    // draft | published | unpublished | suspended | archived
    suspendedReason: text("suspended_reason"),
    draftVersion: integer("draft_version").notNull().default(1),
    publishedRevisionId: text("published_revision_id"),
    pilotEntitlementUntil: timestamp("pilot_entitlement_until", { withTimezone: true }),
    pilotEntitlementReason: text("pilot_entitlement_reason"),
    isDemo: boolean("is_demo").notNull().default(false),
    translationAttestedAt: timestamp("translation_attested_at", { withTimezone: true }),
    translationAttestedBy: text("translation_attested_by"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("establishments_slug_uidx").on(table.slug),
    unique("establishments_tenant_id_uq").on(table.tenantId, table.id),
    index("establishments_tenant_idx").on(table.tenantId),
    check(
      "establishments_type_chk",
      sql`${table.type} IN ('hospital', 'clinic', 'dental_clinic', 'pathology_lab', 'diagnostic_centre')`
    ),
    check(
      "establishments_verification_state_chk",
      sql`${table.verificationState} IN ('unsubmitted', 'pending', 'approved', 'rejected', 'expired', 'suspended')`
    ),
    check(
      "establishments_site_state_chk",
      sql`${table.siteState} IN ('draft', 'published', 'unpublished', 'suspended', 'archived')`
    ),
    check("establishments_draft_version_chk", sql`${table.draftVersion} >= 1`),
  ]
);

export const establishmentTranslations = pgTable(
  "establishment_translations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    locale: text("locale").notNull(),
    displayName: text("display_name").notNull().default(""),
    tagline: text("tagline").notNull().default(""),
    description: text("description").notNull().default(""),
    addressDisplay: text("address_display").notNull().default(""),
    notes: text("notes").notNull().default(""),
    isAutoTranslated: boolean("is_auto_translated").notNull().default(false),
    sourceHash: text("source_hash"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedBy: text("approved_by"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("est_trans_est_locale_uidx").on(table.establishmentId, table.locale),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "est_trans_tenant_est_fk",
    }).onDelete("cascade"),
    check("est_trans_locale_chk", sql`${table.locale} IN (${LOCALE_SQL_LIST})`),
  ]
);

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    visibility: text("visibility").notNull(), // 'public' | 'private'
    purpose: text("purpose").notNull().default("gallery"), // 'logo' | 'hero' | 'gallery' | 'evidence'
    storageKey: text("storage_key").notNull().unique(),
    originalFilename: text("original_filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    checksum: text("checksum").notNull().default(""),
    status: text("status").notNull().default("pending"), // pending | quarantined | ready | rejected | deleted
    altText: text("alt_text").notNull().default(""),
    scanResult: text("scan_result").notNull().default("unscanned"),
    uploadedBy: text("uploaded_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    unique("media_assets_scope_uq").on(table.tenantId, table.establishmentId, table.id),
    index("media_assets_est_vis_idx").on(table.establishmentId, table.visibility, table.status),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "media_assets_tenant_est_fk",
    }).onDelete("restrict"),
    check("media_visibility_chk", sql`${table.visibility} IN ('public', 'private')`),
    check(
      "media_status_chk",
      sql`${table.status} IN ('pending', 'quarantined', 'ready', 'rejected', 'deleted')`
    ),
    check("media_size_nonneg_chk", sql`${table.sizeBytes} >= 0`),
  ]
);

export const mediaTranslations = pgTable(
  "media_translations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    assetId: text("asset_id").notNull(),
    locale: text("locale").notNull(),
    altText: text("alt_text").notNull().default(""),
  },
  (table) => [
    uniqueIndex("media_trans_asset_locale_uidx").on(table.assetId, table.locale),
    foreignKey({
      columns: [table.tenantId, table.establishmentId, table.assetId],
      foreignColumns: [mediaAssets.tenantId, mediaAssets.establishmentId, mediaAssets.id],
      name: "media_trans_asset_fk",
    }).onDelete("cascade"),
    check("media_trans_locale_chk", sql`${table.locale} IN (${LOCALE_SQL_LIST})`),
  ]
);

export const verificationDocuments = pgTable(
  "verification_documents",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    assetId: text("asset_id").notNull(),
    docType: text("doc_type").notNull(), // registration_certificate | licence | identity_proof | other
    attestationText: text("attestation_text").notNull().default(""),
    submittedBy: text("submitted_by").notNull(),
    retentionUntil: timestamp("retention_until", { withTimezone: true }),
    disputeHold: boolean("dispute_hold").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("verif_docs_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "verif_docs_tenant_est_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.tenantId, table.establishmentId, table.assetId],
      foreignColumns: [mediaAssets.tenantId, mediaAssets.establishmentId, mediaAssets.id],
      name: "verif_docs_asset_fk",
    }).onDelete("restrict"),
  ]
);

export const verificationReviews = pgTable(
  "verification_reviews",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    outcome: text("outcome").notNull(), // approved | rejected | expired | suspended
    reason: text("reason").notNull(),
    reviewerId: text("reviewer_id").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("verif_reviews_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "verif_reviews_tenant_est_fk",
    }).onDelete("restrict"),
    check(
      "verif_reviews_outcome_chk",
      sql`${table.outcome} IN ('approved', 'rejected', 'expired', 'suspended')`
    ),
  ]
);

export const doctorProfiles = pgTable(
  "doctor_profiles",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    name: text("name").notNull(),
    qualification: text("qualification").notNull().default(""),
    speciality: text("speciality").notNull().default(""),
    registrationNumber: text("registration_number").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("doctor_scope_uq").on(table.tenantId, table.establishmentId, table.id),
    index("doctor_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "doctor_tenant_est_fk",
    }).onDelete("cascade"),
  ]
);

export const doctorTranslations = pgTable(
  "doctor_translations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    doctorId: text("doctor_id").notNull(),
    locale: text("locale").notNull(),
    displayName: text("display_name").notNull().default(""),
    qualification: text("qualification").notNull().default(""),
    speciality: text("speciality").notNull().default(""),
    isAutoTranslated: boolean("is_auto_translated").notNull().default(false),
    sourceHash: text("source_hash"),
  },
  (table) => [
    uniqueIndex("doctor_trans_uidx").on(table.doctorId, table.locale),
    foreignKey({
      columns: [table.tenantId, table.establishmentId, table.doctorId],
      foreignColumns: [doctorProfiles.tenantId, doctorProfiles.establishmentId, doctorProfiles.id],
      name: "doctor_trans_fk",
    }).onDelete("cascade"),
    check("doctor_trans_locale_chk", sql`${table.locale} IN (${LOCALE_SQL_LIST})`),
  ]
);

export const facilities = pgTable(
  "facilities",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    category: text("category").notNull().default("general"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("facility_scope_uq").on(table.tenantId, table.establishmentId, table.id),
    index("facility_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "facility_tenant_est_fk",
    }).onDelete("cascade"),
  ]
);

export const facilityTranslations = pgTable(
  "facility_translations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    facilityId: text("facility_id").notNull(),
    locale: text("locale").notNull(),
    name: text("name").notNull().default(""),
    description: text("description").notNull().default(""),
    isAutoTranslated: boolean("is_auto_translated").notNull().default(false),
    sourceHash: text("source_hash"),
  },
  (table) => [
    uniqueIndex("facility_trans_uidx").on(table.facilityId, table.locale),
    foreignKey({
      columns: [table.tenantId, table.establishmentId, table.facilityId],
      foreignColumns: [facilities.tenantId, facilities.establishmentId, facilities.id],
      name: "facility_trans_fk",
    }).onDelete("cascade"),
    check("facility_trans_locale_chk", sql`${table.locale} IN (${LOCALE_SQL_LIST})`),
  ]
);

export const operatingHours = pgTable(
  "operating_hours",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    weekday: integer("weekday").notNull(), // 0 = Sunday .. 6 = Saturday
    opening: text("opening").notNull().default("09:00"),
    closing: text("closing").notNull().default("18:00"),
    closed: boolean("closed").notNull().default(false),
    exceptionDate: date("exception_date"),
  },
  (table) => [
    index("operating_hours_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "operating_hours_tenant_est_fk",
    }).onDelete("cascade"),
    check("operating_hours_weekday_chk", sql`${table.weekday} >= 0 AND ${table.weekday} <= 6`),
  ]
);

export const rateCategories = pgTable(
  "rate_categories",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    slug: text("slug").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("rate_cat_est_slug_uidx").on(table.establishmentId, table.slug),
    unique("rate_cat_scope_uq").on(table.tenantId, table.establishmentId, table.id),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "rate_cat_tenant_est_fk",
    }).onDelete("cascade"),
  ]
);

export const rateCategoryTranslations = pgTable(
  "rate_category_translations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    categoryId: text("category_id").notNull(),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    isAutoTranslated: boolean("is_auto_translated").notNull().default(false),
    sourceHash: text("source_hash"),
  },
  (table) => [
    uniqueIndex("rate_cat_trans_uidx").on(table.categoryId, table.locale),
    foreignKey({
      columns: [table.tenantId, table.establishmentId, table.categoryId],
      foreignColumns: [rateCategories.tenantId, rateCategories.establishmentId, rateCategories.id],
      name: "rate_cat_trans_fk",
    }).onDelete("cascade"),
    check("rate_cat_trans_locale_chk", sql`${table.locale} IN (${LOCALE_SQL_LIST})`),
  ]
);

export const rates = pgTable(
  "rates",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    categoryId: text("category_id").notNull(),
    priceType: text("price_type").notNull().default("fixed"), // fixed | range | free | contact
    amountMinPaise: integer("amount_min_paise"),
    amountMaxPaise: integer("amount_max_paise"),
    currency: text("currency").notNull().default("INR"),
    unit: text("unit").notNull().default("per visit"),
    active: boolean("active").notNull().default(true),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull().defaultNow(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("rates_scope_uq").on(table.tenantId, table.establishmentId, table.id),
    index("rates_est_cat_idx").on(table.establishmentId, table.categoryId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId, table.categoryId],
      foreignColumns: [rateCategories.tenantId, rateCategories.establishmentId, rateCategories.id],
      name: "rates_tenant_est_cat_fk",
    }).onDelete("restrict"),
    check("rates_currency_chk", sql`${table.currency} = 'INR'`),
    check("rates_price_type_chk", sql`${table.priceType} IN ('fixed', 'range', 'free', 'contact')`),
    check(
      "rates_amount_min_chk",
      sql`${table.amountMinPaise} IS NULL OR ${table.amountMinPaise} >= 0`
    ),
    check(
      "rates_amount_max_chk",
      sql`${table.amountMaxPaise} IS NULL OR ${table.amountMaxPaise} >= 0`
    ),
    check(
      "rates_range_order_chk",
      sql`${table.amountMinPaise} IS NULL OR ${table.amountMaxPaise} IS NULL OR ${table.amountMaxPaise} >= ${table.amountMinPaise}`
    ),
  ]
);

export const rateTranslations = pgTable(
  "rate_translations",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    rateId: text("rate_id").notNull(),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    notes: text("notes").notNull().default(""),
    isAutoTranslated: boolean("is_auto_translated").notNull().default(false),
    sourceHash: text("source_hash"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedBy: text("approved_by"),
  },
  (table) => [
    uniqueIndex("rate_trans_uidx").on(table.rateId, table.locale),
    foreignKey({
      columns: [table.tenantId, table.establishmentId, table.rateId],
      foreignColumns: [rates.tenantId, rates.establishmentId, rates.id],
      name: "rate_trans_fk",
    }).onDelete("cascade"),
    check("rate_trans_locale_chk", sql`${table.locale} IN (${LOCALE_SQL_LIST})`),
  ]
);

export const siteSettings = pgTable(
  "site_settings",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    templateId: text("template_id").notNull().default("clinical-calm"),
    brandColor: text("brand_color").notNull().default("#0E7C86"),
    secondaryColor: text("secondary_color").notNull().default("#14313A"),
    accentColor: text("accent_color").notNull().default("#E06C4F"),
    logoAssetId: text("logo_asset_id"),
    heroAssetId: text("hero_asset_id"),
    defaultLocale: text("default_locale").notNull().default("en"),
    enabledLocales: jsonb("enabled_locales").$type<string[]>().notNull().default(["en", "mr", "hi"]),
    layoutVersion: integer("layout_version").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("site_settings_est_uidx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "site_settings_tenant_est_fk",
    }).onDelete("cascade"),
    check("site_settings_default_locale_chk", sql`${table.defaultLocale} IN (${LOCALE_SQL_LIST})`),
  ]
);

export const siteRevisions = pgTable(
  "site_revisions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    revisionNo: integer("revision_no").notNull(),
    schemaVersion: integer("schema_version").notNull().default(1),
    snapshotJson: jsonb("snapshot_json").$type<Record<string, unknown>>().notNull(),
    hash: text("hash").notNull(),
    createdBy: text("created_by").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("site_revisions_est_no_uidx").on(table.establishmentId, table.revisionNo),
    uniqueIndex("site_revisions_scope_uidx").on(table.tenantId, table.establishmentId, table.id),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "site_revisions_tenant_est_fk",
    }).onDelete("restrict"),
  ]
);

export const previewTokens = pgTable(
  "preview_tokens",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    draftVersion: integer("draft_version").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: text("created_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("preview_tokens_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "preview_tokens_tenant_est_fk",
    }).onDelete("cascade"),
  ]
);

export const domains = pgTable(
  "domains",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    normalizedHostname: text("normalized_hostname").notNull().unique(),
    kind: text("kind").notNull(), // 'subdomain' | 'custom'
    verificationTokenHash: text("verification_token_hash"),
    verificationTokenPreview: text("verification_token_preview"),
    verificationState: text("verification_state").notNull().default("reserved"),
    // reserved | pending_dns | verified | pending_tls | active | disconnected | released
    tlsState: text("tls_state").notNull().default("pending_tls"), // pending_tls | active | failed | revoked
    isPrimary: boolean("is_primary").notNull().default(false),
    lastError: text("last_error"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    cooldownUntil: timestamp("cooldown_until", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("domains_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "domains_tenant_est_fk",
    }).onDelete("restrict"),
    check("domains_kind_chk", sql`${table.kind} IN ('subdomain', 'custom')`),
    check(
      "domains_state_chk",
      sql`${table.verificationState} IN ('reserved', 'pending_dns', 'verified', 'pending_tls', 'active', 'disconnected', 'released')`
    ),
  ]
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull().unique(),
    provider: text("provider").notNull(), // mock | razorpay
    externalSubscriptionId: text("external_subscription_id").unique(),
    plan: text("plan").notNull().default("monthly"), // monthly | annual
    state: text("state").notNull().default("none"),
    // none | pending | active | past_due | grace | expired | cancelled
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    periodStart: timestamp("period_start", { withTimezone: true }),
    periodEnd: timestamp("period_end", { withTimezone: true }),
    graceUntil: timestamp("grace_until", { withTimezone: true }),
    providerUpdatedAt: timestamp("provider_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "subscriptions_tenant_est_fk",
    }).onDelete("restrict"),
    check("subscriptions_plan_chk", sql`${table.plan} IN ('monthly', 'annual')`),
    check(
      "subscriptions_state_chk",
      sql`${table.state} IN ('none', 'pending', 'active', 'past_due', 'grace', 'expired', 'cancelled')`
    ),
  ]
);

export const checkoutAttempts = pgTable(
  "checkout_attempts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    requestKey: text("request_key").notNull().unique(),
    plan: text("plan").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    providerRef: text("provider_ref"),
    state: text("state").notNull().default("created"), // created | pending | completed | failed | expired
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("checkout_attempts_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "checkout_attempts_tenant_est_fk",
    }).onDelete("restrict"),
    check("checkout_amount_chk", sql`${table.amountPaise} > 0`),
  ]
);

export const invoices = pgTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    providerInvoiceId: text("provider_invoice_id").notNull().unique(),
    currency: text("currency").notNull().default("INR"),
    netPaise: integer("net_paise").notNull(),
    taxPaise: integer("tax_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull(),
    state: text("state").notNull(), // issued | paid | failed | refunded | cancelled
    billedAt: timestamp("billed_at", { withTimezone: true }).notNull(),
    receiptRef: text("receipt_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("invoices_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "invoices_tenant_est_fk",
    }).onDelete("restrict"),
    check("invoices_currency_chk", sql`${table.currency} = 'INR'`),
    check("invoices_net_chk", sql`${table.netPaise} >= 0`),
    check("invoices_tax_chk", sql`${table.taxPaise} >= 0`),
    check("invoices_total_chk", sql`${table.totalPaise} = ${table.netPaise} + ${table.taxPaise}`),
  ]
);

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    externalEventId: text("external_event_id").notNull(),
    eventType: text("event_type").notNull(),
    payloadHash: text("payload_hash").notNull(),
    state: text("state").notNull().default("received"), // received | processed | failed | ignored
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("webhook_events_provider_ext_uidx").on(table.provider, table.externalEventId),
    index("webhook_events_state_idx").on(table.state),
  ]
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id"), // nullable for platform-level events
    establishmentId: text("establishment_id"),
    actorId: text("actor_id").notNull(),
    actorType: text("actor_type").notNull(), // user | staff | system | webhook
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    beforeJson: jsonb("before_json"),
    afterJson: jsonb("after_json"),
    requestId: text("request_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_events_tenant_idx").on(table.tenantId, table.createdAt),
    index("audit_events_est_idx").on(table.establishmentId, table.createdAt),
  ]
);

export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id"),
    establishmentId: text("establishment_id"),
    kind: text("kind").notNull(), // cache_purge | email_send | billing_reconcile | dns_check | cleanup
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    state: text("state").notNull().default("pending"), // pending | processing | done | failed | dead_letter
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => [
    index("outbox_events_pending_idx").on(table.state, table.nextAttemptAt),
  ]
);

export const abuseReports = pgTable(
  "abuse_reports",
  {
    id: text("id").primaryKey(),
    establishmentId: text("establishment_id").notNull(),
    hostname: text("hostname").notNull(),
    category: text("category").notNull(), // misleading_rates | impersonation | inappropriate | other
    details: text("details").notNull().default(""),
    reporterContact: text("reporter_contact"),
    status: text("status").notNull().default("open"), // open | reviewing | resolved | dismissed
    resolvedBy: text("resolved_by"),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("abuse_reports_status_idx").on(table.status),
    index("abuse_reports_est_idx").on(table.establishmentId),
  ]
);

export const closureRequests = pgTable(
  "closure_requests",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    requestedBy: text("requested_by").notNull(),
    reason: text("reason").notNull().default(""),
    state: text("state").notNull().default("pending"), // pending | retention_review | approved | cancelled | completed
    retentionUntil: timestamp("retention_until", { withTimezone: true }).notNull(),
    disputeHold: boolean("dispute_hold").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("closure_requests_est_idx").on(table.establishmentId),
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "closure_requests_tenant_est_fk",
    }).onDelete("restrict"),
  ]
);

// Stored atomic CSV import preview tokens (short-lived)
export const importPreviews = pgTable(
  "import_previews",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    establishmentId: text("establishment_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    draftVersion: integer("draft_version").notNull(),
    rowsJson: jsonb("rows_json").$type<Array<Record<string, unknown>>>().notNull(),
    createdBy: text("created_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.establishmentId],
      foreignColumns: [establishments.tenantId, establishments.id],
      name: "import_previews_tenant_est_fk",
    }).onDelete("cascade"),
  ]
);
