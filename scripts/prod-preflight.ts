import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { validateEnv } from "../src/lib/env";

const envFileArg = process.argv.find((a) => a.startsWith("--env-file="))?.split("=")[1];
if (envFileArg) {
  const full = path.resolve(envFileArg);
  if (!fs.existsSync(full)) {
    console.error(`[prod:preflight] ERROR: Env file not found: ${envFileArg}`);
    process.exit(1);
  }
  const parsed = dotenv.parse(fs.readFileSync(full, "utf8"));
  for (const [k, v] of Object.entries(parsed)) {
    if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  }
}

const candidate: Record<string, string | undefined> = {
  ...process.env,
  NODE_ENV: "production",
  APP_ENV: "production",
};

// Also fail explicitly if the supplied file declared non-production APP_ENV/NODE_ENV
if (process.env.APP_ENV && process.env.APP_ENV !== "production") {
  console.error(`[prod:preflight] FAILED — APP_ENV must be 'production' (got '${process.env.APP_ENV}')`);
  process.exit(1);
}
if (process.env.NODE_ENV && process.env.NODE_ENV !== "production") {
  console.error(`[prod:preflight] FAILED — NODE_ENV must be 'production' (got '${process.env.NODE_ENV}')`);
  process.exit(1);
}

const result = validateEnv(candidate);
if (!result.ok) {
  console.error("[prod:preflight] FAILED — configuration issues detected (values redacted):");
  for (const err of result.errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log("[prod:preflight] OK — production configuration passed fail-closed validation.");
console.log(
  JSON.stringify(
    {
      appEnv: result.env.APP_ENV,
      billingProvider: result.env.BILLING_PROVIDER,
      storageProvider: result.env.STORAGE_PROVIDER,
      cacheProvider: result.env.CACHE_PROVIDER,
      emailProvider: result.env.EMAIL_PROVIDER,
      annualEnabled: result.env.BILLING_ANNUAL_ENABLED,
      legalReviewApproved: result.env.LEGAL_REVIEW_APPROVED,
      acmeCa: result.env.ACME_CA,
      pilotEntitlementsEnabled: result.env.PILOT_ENTITLEMENTS_ENABLED,
    },
    null,
    2
  )
);
