ALTER TABLE "doctor_translations" DROP CONSTRAINT "doctor_trans_locale_chk";--> statement-breakpoint
ALTER TABLE "establishment_translations" DROP CONSTRAINT "est_trans_locale_chk";--> statement-breakpoint
ALTER TABLE "facility_translations" DROP CONSTRAINT "facility_trans_locale_chk";--> statement-breakpoint
ALTER TABLE "media_translations" DROP CONSTRAINT "media_trans_locale_chk";--> statement-breakpoint
ALTER TABLE "rate_category_translations" DROP CONSTRAINT "rate_cat_trans_locale_chk";--> statement-breakpoint
ALTER TABLE "rate_translations" DROP CONSTRAINT "rate_trans_locale_chk";--> statement-breakpoint
ALTER TABLE "site_settings" DROP CONSTRAINT "site_settings_default_locale_chk";--> statement-breakpoint
ALTER TABLE "doctor_translations" ADD COLUMN "is_auto_translated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "doctor_translations" ADD COLUMN "source_hash" text;--> statement-breakpoint
ALTER TABLE "establishment_translations" ADD COLUMN "is_auto_translated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "establishment_translations" ADD COLUMN "source_hash" text;--> statement-breakpoint
ALTER TABLE "facility_translations" ADD COLUMN "is_auto_translated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "facility_translations" ADD COLUMN "source_hash" text;--> statement-breakpoint
ALTER TABLE "rate_category_translations" ADD COLUMN "is_auto_translated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rate_category_translations" ADD COLUMN "source_hash" text;--> statement-breakpoint
ALTER TABLE "rate_translations" ADD COLUMN "is_auto_translated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rate_translations" ADD COLUMN "source_hash" text;--> statement-breakpoint
ALTER TABLE "doctor_translations" ADD CONSTRAINT "doctor_trans_locale_chk" CHECK ("doctor_translations"."locale" IN ('en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'));--> statement-breakpoint
ALTER TABLE "establishment_translations" ADD CONSTRAINT "est_trans_locale_chk" CHECK ("establishment_translations"."locale" IN ('en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'));--> statement-breakpoint
ALTER TABLE "facility_translations" ADD CONSTRAINT "facility_trans_locale_chk" CHECK ("facility_translations"."locale" IN ('en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'));--> statement-breakpoint
ALTER TABLE "media_translations" ADD CONSTRAINT "media_trans_locale_chk" CHECK ("media_translations"."locale" IN ('en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'));--> statement-breakpoint
ALTER TABLE "rate_category_translations" ADD CONSTRAINT "rate_cat_trans_locale_chk" CHECK ("rate_category_translations"."locale" IN ('en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'));--> statement-breakpoint
ALTER TABLE "rate_translations" ADD CONSTRAINT "rate_trans_locale_chk" CHECK ("rate_translations"."locale" IN ('en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'));--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_default_locale_chk" CHECK ("site_settings"."default_locale" IN ('en', 'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'));