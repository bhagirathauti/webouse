import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { sql } from "drizzle-orm";
import { createDbClient } from "../src/db";

if (process.env.APP_ENV !== "production" && process.env.NODE_ENV !== "production") {
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envLocalPath, "utf8"));
    for (const [k, v] of Object.entries(parsed)) {
      if (process.env[k] === undefined) process.env[k] = v;
    }
  }
}

async function run() {
  const appEnv = process.env.APP_ENV || "local";
  if (appEnv === "production" || process.env.NODE_ENV === "production") {
    console.error("[db:reset:dev] REFUSED: Cannot reset database in production!");
    process.exit(1);
  }
  if (!process.argv.includes("--confirm")) {
    console.error("[db:reset:dev] Add --confirm to truncate all local development data.");
    process.exit(1);
  }

  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error("MIGRATION_DATABASE_URL or DATABASE_URL is required");
    process.exit(1);
  }

  const { db, pool } = createDbClient(url);
  try {
    console.log("[db:reset:dev] Truncating all application tables...");
    await db.execute(sql`
      TRUNCATE TABLE
        import_previews,
        closure_requests,
        abuse_reports,
        outbox_events,
        audit_events,
        webhook_events,
        invoices,
        checkout_attempts,
        subscriptions,
        domains,
        preview_tokens,
        site_revisions,
        site_settings,
        rate_translations,
        rates,
        rate_category_translations,
        rate_categories,
        operating_hours,
        facility_translations,
        facilities,
        doctor_translations,
        doctor_profiles,
        verification_reviews,
        verification_documents,
        media_translations,
        media_assets,
        establishment_translations,
        establishments,
        platform_staff,
        two_factor,
        invitation,
        member,
        organization,
        verification,
        account,
        session,
        "user"
      CASCADE;
    `);
    console.log("[db:reset:dev] Done. Run pnpm db:seed to repopulate synthetic demo data.");
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error("[db:reset:dev] FAILED:", err);
  process.exit(1);
});
