import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { migrate } from "drizzle-orm/node-postgres/migrator";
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
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error("[db:migrate] FAILED:", err);
  process.exit(1);
});
