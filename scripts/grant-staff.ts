import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { eq } from "drizzle-orm";
import { createDbClient } from "../src/db";
import { platformStaff, user } from "../src/db/schema";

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
  const args = process.argv.slice(2);
  const email = args.find((a) => a.startsWith("--email="))?.split("=")[1]?.trim().toLowerCase();
  const role = (args.find((a) => a.startsWith("--role="))?.split("=")[1]?.trim() || "admin") as
    | "reviewer"
    | "admin";
  const revoke = args.includes("--revoke");

  if (!email) {
    console.error("Usage: pnpm staff:grant -- --email=ops@example.com --role=admin|reviewer [--revoke]");
    process.exit(1);
  }
  if (role !== "admin" && role !== "reviewer") {
    console.error("Role must be 'admin' or 'reviewer'");
    process.exit(1);
  }

  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error("MIGRATION_DATABASE_URL or DATABASE_URL is required");
    process.exit(1);
  }

  const { db, pool } = createDbClient(url);
  try {
    const found = await db.select().from(user).where(eq(user.email, email)).limit(1);
    const target = found[0];
    if (!target) {
      console.error(`No user found with email ${email}. Create the account first.`);
      process.exit(1);
    }

    const existing = await db
      .select()
      .from(platformStaff)
      .where(eq(platformStaff.userId, target.id))
      .limit(1);

    if (revoke) {
      if (existing[0]) {
        await db
          .update(platformStaff)
          .set({ status: "revoked" })
          .where(eq(platformStaff.userId, target.id));
        console.log(`Revoked staff privileges for ${email}`);
      } else {
        console.log(`No staff record found for ${email}`);
      }
      return;
    }

    if (existing[0]) {
      await db
        .update(platformStaff)
        .set({ role, status: "active", grantedBy: "cli", grantedAt: new Date() })
        .where(eq(platformStaff.userId, target.id));
      console.log(`Updated staff role for ${email} -> ${role}`);
    } else {
      await db.insert(platformStaff).values({
        id: `stf_${crypto.randomUUID()}`,
        userId: target.id,
        role,
        status: "active",
        grantedBy: "cli",
        grantedAt: new Date(),
      });
      console.log(`Granted staff role '${role}' to ${email}`);
    }
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error("[staff:grant] FAILED:", err);
  process.exit(1);
});
