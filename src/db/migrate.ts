import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import PgBoss from "pg-boss";
import { createDbClient } from "./index";

// Load .env.local in non-production environments if present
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
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error("[db:migrate] ERROR: MIGRATION_DATABASE_URL or DATABASE_URL is required");
    process.exit(1);
  }
  const { db, pool } = createDbClient(url);
  try {
    const migrationsFolder = path.resolve(process.cwd(), "src/db/migrations");
    console.log(`[db:migrate] Applying migrations from ${migrationsFolder}`);
    await migrate(db, { migrationsFolder });
    console.log("[db:migrate] Migrations applied successfully.");

    // Ensure pg-boss schema and queues are installed/migrated under the migrator role
    console.log("[db:migrate] Ensuring pg-boss schema and queues are up to date...");
    const boss = new PgBoss({ connectionString: url, schema: "pgboss" });
    await boss.start();
    await boss.createQueue("outbox-dispatch");
    await boss.createQueue("billing-grace-check");
    await boss.schedule("outbox-dispatch", "* * * * *");
    await boss.schedule("billing-grace-check", "0 * * * *");
    await boss.stop({ graceful: false });

    // Ensure least-privilege runtime role `niventra_app` (if present) has DML on public & pgboss
    await pool.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'niventra_app') THEN
          GRANT USAGE ON SCHEMA public TO niventra_app;
          GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO niventra_app;
          GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO niventra_app;
          GRANT USAGE ON SCHEMA pgboss TO niventra_app;
          GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA pgboss TO niventra_app;
          GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA pgboss TO niventra_app;
        END IF;
      END $$;
    `);
    console.log("[db:migrate] pg-boss schema, queues, and runtime grants verified.");
  } finally {
    await pool.end();
  }
  process.exit(0);
}

run().catch((err) => {
  console.error("[db:migrate] FAILED:", err);
  process.exit(1);
});
