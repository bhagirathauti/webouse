ALTER TABLE "site_settings" ALTER COLUMN "brand_color" SET DEFAULT '#0E7C86';--> statement-breakpoint
ALTER TABLE "establishments" ADD COLUMN "whatsapp_number" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "template_id" text DEFAULT 'clinical-calm' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "secondary_color" text DEFAULT '#14313A' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "accent_color" text DEFAULT '#E06C4F' NOT NULL;