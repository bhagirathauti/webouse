CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text DEFAULT 'editor',
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"inviter_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'editor' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata" text,
	CONSTRAINT "organization_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"active_organization_id" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "two_factor" (
	"id" text PRIMARY KEY NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"user_id" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"two_factor_enabled" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "abuse_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"establishment_id" text NOT NULL,
	"hostname" text NOT NULL,
	"category" text NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"reporter_contact" text,
	"status" text DEFAULT 'open' NOT NULL,
	"resolved_by" text,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"establishment_id" text,
	"actor_id" text NOT NULL,
	"actor_type" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"before_json" jsonb,
	"after_json" jsonb,
	"request_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checkout_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"request_key" text NOT NULL,
	"plan" text NOT NULL,
	"amount_paise" integer NOT NULL,
	"provider_ref" text,
	"state" text DEFAULT 'created' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkout_attempts_request_key_unique" UNIQUE("request_key"),
	CONSTRAINT "checkout_amount_chk" CHECK ("checkout_attempts"."amount_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "closure_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"requested_by" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"retention_until" timestamp with time zone NOT NULL,
	"dispute_hold" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "doctor_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"name" text NOT NULL,
	"qualification" text DEFAULT '' NOT NULL,
	"speciality" text DEFAULT '' NOT NULL,
	"registration_number" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_scope_uq" UNIQUE("tenant_id","establishment_id","id")
);
--> statement-breakpoint
CREATE TABLE "doctor_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"doctor_id" text NOT NULL,
	"locale" text NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"qualification" text DEFAULT '' NOT NULL,
	"speciality" text DEFAULT '' NOT NULL,
	CONSTRAINT "doctor_trans_locale_chk" CHECK ("doctor_translations"."locale" IN ('en', 'mr', 'hi'))
);
--> statement-breakpoint
CREATE TABLE "domains" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"normalized_hostname" text NOT NULL,
	"kind" text NOT NULL,
	"verification_token_hash" text,
	"verification_token_preview" text,
	"verification_state" text DEFAULT 'reserved' NOT NULL,
	"tls_state" text DEFAULT 'pending_tls' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"last_error" text,
	"checked_at" timestamp with time zone,
	"cooldown_until" timestamp with time zone,
	"released_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "domains_normalized_hostname_unique" UNIQUE("normalized_hostname"),
	CONSTRAINT "domains_kind_chk" CHECK ("domains"."kind" IN ('subdomain', 'custom')),
	CONSTRAINT "domains_state_chk" CHECK ("domains"."verification_state" IN ('reserved', 'pending_dns', 'verified', 'pending_tls', 'active', 'disconnected', 'released'))
);
--> statement-breakpoint
CREATE TABLE "establishment_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"locale" text NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"tagline" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"address_display" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "est_trans_locale_chk" CHECK ("establishment_translations"."locale" IN ('en', 'mr', 'hi'))
);
--> statement-breakpoint
CREATE TABLE "establishments" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"type" text NOT NULL,
	"legal_name" text NOT NULL,
	"display_name" text NOT NULL,
	"slug" text NOT NULL,
	"address_line" text DEFAULT '' NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"state" text DEFAULT 'Maharashtra' NOT NULL,
	"pincode" text DEFAULT '' NOT NULL,
	"map_url" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"contact_visibility" boolean DEFAULT true NOT NULL,
	"public_registration_number" text DEFAULT '' NOT NULL,
	"authority" text DEFAULT '' NOT NULL,
	"verification_state" text DEFAULT 'unsubmitted' NOT NULL,
	"site_state" text DEFAULT 'draft' NOT NULL,
	"suspended_reason" text,
	"draft_version" integer DEFAULT 1 NOT NULL,
	"published_revision_id" text,
	"pilot_entitlement_until" timestamp with time zone,
	"pilot_entitlement_reason" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"translation_attested_at" timestamp with time zone,
	"translation_attested_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "establishments_tenant_id_uq" UNIQUE("tenant_id","id"),
	CONSTRAINT "establishments_type_chk" CHECK ("establishments"."type" IN ('hospital', 'clinic', 'dental_clinic', 'pathology_lab', 'diagnostic_centre')),
	CONSTRAINT "establishments_verification_state_chk" CHECK ("establishments"."verification_state" IN ('unsubmitted', 'pending', 'approved', 'rejected', 'expired', 'suspended')),
	CONSTRAINT "establishments_site_state_chk" CHECK ("establishments"."site_state" IN ('draft', 'published', 'unpublished', 'suspended', 'archived')),
	CONSTRAINT "establishments_draft_version_chk" CHECK ("establishments"."draft_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "facilities" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"category" text DEFAULT 'general' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "facility_scope_uq" UNIQUE("tenant_id","establishment_id","id")
);
--> statement-breakpoint
CREATE TABLE "facility_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"facility_id" text NOT NULL,
	"locale" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	CONSTRAINT "facility_trans_locale_chk" CHECK ("facility_translations"."locale" IN ('en', 'mr', 'hi'))
);
--> statement-breakpoint
CREATE TABLE "import_previews" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"draft_version" integer NOT NULL,
	"rows_json" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_previews_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"provider_invoice_id" text NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"net_paise" integer NOT NULL,
	"tax_paise" integer DEFAULT 0 NOT NULL,
	"total_paise" integer NOT NULL,
	"state" text NOT NULL,
	"billed_at" timestamp with time zone NOT NULL,
	"receipt_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_provider_invoice_id_unique" UNIQUE("provider_invoice_id"),
	CONSTRAINT "invoices_currency_chk" CHECK ("invoices"."currency" = 'INR'),
	CONSTRAINT "invoices_net_chk" CHECK ("invoices"."net_paise" >= 0),
	CONSTRAINT "invoices_tax_chk" CHECK ("invoices"."tax_paise" >= 0),
	CONSTRAINT "invoices_total_chk" CHECK ("invoices"."total_paise" = "invoices"."net_paise" + "invoices"."tax_paise")
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"visibility" text NOT NULL,
	"purpose" text DEFAULT 'gallery' NOT NULL,
	"storage_key" text NOT NULL,
	"original_filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"checksum" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"alt_text" text DEFAULT '' NOT NULL,
	"scan_result" text DEFAULT 'unscanned' NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "media_assets_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "media_assets_scope_uq" UNIQUE("tenant_id","establishment_id","id"),
	CONSTRAINT "media_visibility_chk" CHECK ("media_assets"."visibility" IN ('public', 'private')),
	CONSTRAINT "media_status_chk" CHECK ("media_assets"."status" IN ('pending', 'quarantined', 'ready', 'rejected', 'deleted')),
	CONSTRAINT "media_size_nonneg_chk" CHECK ("media_assets"."size_bytes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "media_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"locale" text NOT NULL,
	"alt_text" text DEFAULT '' NOT NULL,
	CONSTRAINT "media_trans_locale_chk" CHECK ("media_translations"."locale" IN ('en', 'mr', 'hi'))
);
--> statement-breakpoint
CREATE TABLE "operating_hours" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"weekday" integer NOT NULL,
	"opening" text DEFAULT '09:00' NOT NULL,
	"closing" text DEFAULT '18:00' NOT NULL,
	"closed" boolean DEFAULT false NOT NULL,
	"exception_date" date,
	CONSTRAINT "operating_hours_weekday_chk" CHECK ("operating_hours"."weekday" >= 0 AND "operating_hours"."weekday" <= 6)
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"establishment_id" text,
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	"dedupe_key" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "outbox_events_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "platform_staff" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"granted_by" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_staff_role_chk" CHECK ("platform_staff"."role" IN ('reviewer', 'admin')),
	CONSTRAINT "platform_staff_status_chk" CHECK ("platform_staff"."status" IN ('active', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "preview_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"draft_version" integer NOT NULL,
	"token_hash" text NOT NULL,
	"created_by" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "preview_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "rate_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"slug" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rate_cat_scope_uq" UNIQUE("tenant_id","establishment_id","id")
);
--> statement-breakpoint
CREATE TABLE "rate_category_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"category_id" text NOT NULL,
	"locale" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "rate_cat_trans_locale_chk" CHECK ("rate_category_translations"."locale" IN ('en', 'mr', 'hi'))
);
--> statement-breakpoint
CREATE TABLE "rate_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"rate_id" text NOT NULL,
	"locale" text NOT NULL,
	"name" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	CONSTRAINT "rate_trans_locale_chk" CHECK ("rate_translations"."locale" IN ('en', 'mr', 'hi'))
);
--> statement-breakpoint
CREATE TABLE "rates" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"category_id" text NOT NULL,
	"price_type" text DEFAULT 'fixed' NOT NULL,
	"amount_min_paise" integer,
	"amount_max_paise" integer,
	"currency" text DEFAULT 'INR' NOT NULL,
	"unit" text DEFAULT 'per visit' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"effective_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rates_scope_uq" UNIQUE("tenant_id","establishment_id","id"),
	CONSTRAINT "rates_currency_chk" CHECK ("rates"."currency" = 'INR'),
	CONSTRAINT "rates_price_type_chk" CHECK ("rates"."price_type" IN ('fixed', 'range', 'free', 'contact')),
	CONSTRAINT "rates_amount_min_chk" CHECK ("rates"."amount_min_paise" IS NULL OR "rates"."amount_min_paise" >= 0),
	CONSTRAINT "rates_amount_max_chk" CHECK ("rates"."amount_max_paise" IS NULL OR "rates"."amount_max_paise" >= 0),
	CONSTRAINT "rates_range_order_chk" CHECK ("rates"."amount_min_paise" IS NULL OR "rates"."amount_max_paise" IS NULL OR "rates"."amount_max_paise" >= "rates"."amount_min_paise")
);
--> statement-breakpoint
CREATE TABLE "site_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"revision_no" integer NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"snapshot_json" jsonb NOT NULL,
	"hash" text NOT NULL,
	"created_by" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"brand_color" text DEFAULT '#0f766e' NOT NULL,
	"logo_asset_id" text,
	"hero_asset_id" text,
	"default_locale" text DEFAULT 'en' NOT NULL,
	"enabled_locales" jsonb DEFAULT '["en","mr","hi"]'::jsonb NOT NULL,
	"layout_version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_settings_default_locale_chk" CHECK ("site_settings"."default_locale" IN ('en', 'mr', 'hi'))
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"provider" text NOT NULL,
	"external_subscription_id" text,
	"plan" text DEFAULT 'monthly' NOT NULL,
	"state" text DEFAULT 'none' NOT NULL,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"grace_until" timestamp with time zone,
	"provider_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_establishment_id_unique" UNIQUE("establishment_id"),
	CONSTRAINT "subscriptions_external_subscription_id_unique" UNIQUE("external_subscription_id"),
	CONSTRAINT "subscriptions_plan_chk" CHECK ("subscriptions"."plan" IN ('monthly', 'annual')),
	CONSTRAINT "subscriptions_state_chk" CHECK ("subscriptions"."state" IN ('none', 'pending', 'active', 'past_due', 'grace', 'expired', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "verification_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"doc_type" text NOT NULL,
	"attestation_text" text DEFAULT '' NOT NULL,
	"submitted_by" text NOT NULL,
	"retention_until" timestamp with time zone,
	"dispute_hold" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"establishment_id" text NOT NULL,
	"outcome" text NOT NULL,
	"reason" text NOT NULL,
	"reviewer_id" text NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verif_reviews_outcome_chk" CHECK ("verification_reviews"."outcome" IN ('approved', 'rejected', 'expired', 'suspended'))
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"external_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload_hash" text NOT NULL,
	"state" text DEFAULT 'received' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_attempts" ADD CONSTRAINT "checkout_attempts_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "closure_requests" ADD CONSTRAINT "closure_requests_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_translations" ADD CONSTRAINT "doctor_trans_fk" FOREIGN KEY ("tenant_id","establishment_id","doctor_id") REFERENCES "public"."doctor_profiles"("tenant_id","establishment_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domains" ADD CONSTRAINT "domains_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "establishment_translations" ADD CONSTRAINT "est_trans_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "establishments" ADD CONSTRAINT "establishments_tenant_id_organization_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facilities" ADD CONSTRAINT "facility_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "facility_translations" ADD CONSTRAINT "facility_trans_fk" FOREIGN KEY ("tenant_id","establishment_id","facility_id") REFERENCES "public"."facilities"("tenant_id","establishment_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_previews" ADD CONSTRAINT "import_previews_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_translations" ADD CONSTRAINT "media_trans_asset_fk" FOREIGN KEY ("tenant_id","establishment_id","asset_id") REFERENCES "public"."media_assets"("tenant_id","establishment_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_hours" ADD CONSTRAINT "operating_hours_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_staff" ADD CONSTRAINT "platform_staff_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preview_tokens" ADD CONSTRAINT "preview_tokens_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_categories" ADD CONSTRAINT "rate_cat_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_category_translations" ADD CONSTRAINT "rate_cat_trans_fk" FOREIGN KEY ("tenant_id","establishment_id","category_id") REFERENCES "public"."rate_categories"("tenant_id","establishment_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_translations" ADD CONSTRAINT "rate_trans_fk" FOREIGN KEY ("tenant_id","establishment_id","rate_id") REFERENCES "public"."rates"("tenant_id","establishment_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rates" ADD CONSTRAINT "rates_tenant_est_cat_fk" FOREIGN KEY ("tenant_id","establishment_id","category_id") REFERENCES "public"."rate_categories"("tenant_id","establishment_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_revisions" ADD CONSTRAINT "site_revisions_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_documents" ADD CONSTRAINT "verif_docs_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_documents" ADD CONSTRAINT "verif_docs_asset_fk" FOREIGN KEY ("tenant_id","establishment_id","asset_id") REFERENCES "public"."media_assets"("tenant_id","establishment_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_reviews" ADD CONSTRAINT "verif_reviews_tenant_est_fk" FOREIGN KEY ("tenant_id","establishment_id") REFERENCES "public"."establishments"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "invitation_org_email_idx" ON "invitation" USING btree ("organization_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "member_org_user_uidx" ON "member" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "member_user_id_idx" ON "member" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_slug_uidx" ON "organization" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "two_factor_user_id_idx" ON "two_factor" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "abuse_reports_status_idx" ON "abuse_reports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "abuse_reports_est_idx" ON "abuse_reports" USING btree ("establishment_id");--> statement-breakpoint
CREATE INDEX "audit_events_tenant_idx" ON "audit_events" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_est_idx" ON "audit_events" USING btree ("establishment_id","created_at");--> statement-breakpoint
CREATE INDEX "checkout_attempts_est_idx" ON "checkout_attempts" USING btree ("establishment_id");--> statement-breakpoint
CREATE INDEX "closure_requests_est_idx" ON "closure_requests" USING btree ("establishment_id");--> statement-breakpoint
CREATE INDEX "doctor_est_idx" ON "doctor_profiles" USING btree ("establishment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_trans_uidx" ON "doctor_translations" USING btree ("doctor_id","locale");--> statement-breakpoint
CREATE INDEX "domains_est_idx" ON "domains" USING btree ("establishment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "est_trans_est_locale_uidx" ON "establishment_translations" USING btree ("establishment_id","locale");--> statement-breakpoint
CREATE UNIQUE INDEX "establishments_slug_uidx" ON "establishments" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "establishments_tenant_idx" ON "establishments" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "facility_est_idx" ON "facilities" USING btree ("establishment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "facility_trans_uidx" ON "facility_translations" USING btree ("facility_id","locale");--> statement-breakpoint
CREATE INDEX "invoices_est_idx" ON "invoices" USING btree ("establishment_id");--> statement-breakpoint
CREATE INDEX "media_assets_est_vis_idx" ON "media_assets" USING btree ("establishment_id","visibility","status");--> statement-breakpoint
CREATE UNIQUE INDEX "media_trans_asset_locale_uidx" ON "media_translations" USING btree ("asset_id","locale");--> statement-breakpoint
CREATE INDEX "operating_hours_est_idx" ON "operating_hours" USING btree ("establishment_id");--> statement-breakpoint
CREATE INDEX "outbox_events_pending_idx" ON "outbox_events" USING btree ("state","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "platform_staff_user_uidx" ON "platform_staff" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "preview_tokens_est_idx" ON "preview_tokens" USING btree ("establishment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rate_cat_est_slug_uidx" ON "rate_categories" USING btree ("establishment_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "rate_cat_trans_uidx" ON "rate_category_translations" USING btree ("category_id","locale");--> statement-breakpoint
CREATE UNIQUE INDEX "rate_trans_uidx" ON "rate_translations" USING btree ("rate_id","locale");--> statement-breakpoint
CREATE INDEX "rates_est_cat_idx" ON "rates" USING btree ("establishment_id","category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "site_revisions_est_no_uidx" ON "site_revisions" USING btree ("establishment_id","revision_no");--> statement-breakpoint
CREATE UNIQUE INDEX "site_revisions_scope_uidx" ON "site_revisions" USING btree ("tenant_id","establishment_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "site_settings_est_uidx" ON "site_settings" USING btree ("establishment_id");--> statement-breakpoint
CREATE INDEX "verif_docs_est_idx" ON "verification_documents" USING btree ("establishment_id");--> statement-breakpoint
CREATE INDEX "verif_reviews_est_idx" ON "verification_reviews" USING btree ("establishment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_events_provider_ext_uidx" ON "webhook_events" USING btree ("provider","external_event_id");--> statement-breakpoint
CREATE INDEX "webhook_events_state_idx" ON "webhook_events" USING btree ("state");