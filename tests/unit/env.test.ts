import { describe, it, expect } from "vitest";
import { validateEnv } from "@/lib/env";

function validProdEnv(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    NODE_ENV: "production",
    APP_ENV: "production",
    APP_URL: "https://app.niventra.in",
    PUBLIC_BASE_DOMAIN: "niventra.in",
    TRUSTED_PROXY: "true",
    DATABASE_URL: "postgresql://niventra_app:StrongPassA9876@postgres:5432/niventra",
    MIGRATION_DATABASE_URL: "postgresql://niventra_migrator:StrongPassB5432@postgres:5432/niventra",
    BETTER_AUTH_SECRET: "a".repeat(40),
    BETTER_AUTH_URL: "https://app.niventra.in",
    PREVIEW_TOKEN_SECRET: "b".repeat(40),
    INTERNAL_TLS_AUTH_SECRET: "c".repeat(40),
    BACKUP_ENCRYPTION_KEY: "d".repeat(40),
    PLATFORM_LEGAL_NAME: "Niventra Health Private",
    PLATFORM_SUPPORT_EMAIL: "support@niventra.in",
    LEGAL_REVIEW_APPROVED: "true",
    BILLING_MONTHLY_PRICE_PAISE: "9900",
    BILLING_ANNUAL_PRICE_PAISE: "99900",
    BILLING_ANNUAL_ENABLED: "false",
    BILLING_GRACE_DAYS: "15",
    MAX_PUBLIC_MEDIA_BYTES: "10485760",
    MAX_EVIDENCE_BYTES: "20971520",
    UPLOAD_SCAN_REQUIRED: "true",
    BILLING_PROVIDER: "razorpay",
    RAZORPAY_KEY_ID: "rzp_live_1234567890",
    RAZORPAY_KEY_SECRET: "rzp_secret_live_abcdef",
    RAZORPAY_WEBHOOK_SECRET: "whsec_live_987654321",
    RAZORPAY_MONTHLY_PLAN_ID: "plan_live_monthly01",
    RAZORPAY_ANNUAL_PLAN_ID: "",
    STORAGE_PROVIDER: "r2",
    LOCAL_STORAGE_ROOT: "",
    R2_ACCOUNT_ID: "acct123456",
    R2_ENDPOINT: "https://acct123456.r2.cloudflarestorage.com",
    R2_ACCESS_KEY_ID: "r2ak123456",
    R2_SECRET_ACCESS_KEY: "r2sk987654",
    R2_PUBLIC_BUCKET: "niventra-pub",
    R2_PRIVATE_BUCKET: "niventra-priv",
    R2_PUBLIC_BASE_URL: "https://media.niventra.in",
    R2_REGION: "auto",
    CACHE_PROVIDER: "cloudflare",
    CLOUDFLARE_ZONE_ID: "zone123456",
    CLOUDFLARE_API_TOKEN: "cf_purge_token_xyz",
    CUSTOM_DOMAIN_TARGET: "edge.niventra.in",
    EMAIL_PROVIDER: "smtp",
    SMTP_HOST: "smtp.example-provider.com",
    SMTP_PORT: "465",
    SMTP_USER: "mailer",
    SMTP_PASSWORD: "strong-smtp-password",
    SMTP_SECURE: "true",
    EMAIL_FROM: "no-reply@niventra.in",
    TRANSLATION_PROVIDER: "indictrans2",
    INDICTRANS2_URL: "http://indictrans2:8000",
    INDICTRANS2_API_KEY: "ind_secret_1234567890",
    TRANSLATION_TIMEOUT_MS: "60000",
    AUTO_TRANSLATE_ENABLED: "true",
    ACME_EMAIL: "ops@niventra.in",
    ACME_CA: "staging",
    BACKUP_STORAGE_TARGET: "s3://niventra-offsite-backups/pg",
    LOG_LEVEL: "info",
    JOB_CONCURRENCY: "4",
    RATE_LIMIT_MAX_PER_MIN: "60",
    PROVIDER_TIMEOUT_MS: "10000",
    RETENTION_DAYS_CLOSED: "90",
    PILOT_ENTITLEMENTS_ENABLED: "false",
    ...overrides,
  };
}

describe("Environment validation (T20)", () => {
  it("accepts a complete valid production configuration", () => {
    const res = validateEnv(validProdEnv());
    expect(res.ok).toBe(true);
  });

  it("rejects mock billing provider in production", () => {
    const res = validateEnv(validProdEnv({ BILLING_PROVIDER: "mock" }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.some((e) => e.includes("BILLING_PROVIDER"))).toBe(true);
    }
  });

  it("rejects local storage or non-empty LOCAL_STORAGE_ROOT in production", () => {
    const res1 = validateEnv(validProdEnv({ STORAGE_PROVIDER: "local" }));
    expect(res1.ok).toBe(false);
    const res2 = validateEnv(validProdEnv({ LOCAL_STORAGE_ROOT: ".local-storage" }));
    expect(res2.ok).toBe(false);
  });

  it("rejects identical R2 public and private buckets", () => {
    const res = validateEnv(validProdEnv({ R2_PRIVATE_BUCKET: "niventra-pub" }));
    expect(res.ok).toBe(false);
  });

  it("rejects reused secrets in production", () => {
    const res = validateEnv(validProdEnv({ PREVIEW_TOKEN_SECRET: "a".repeat(40) }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.some((e) => e.includes("distinct"))).toBe(true);
    }
  });

  it("rejects insecure SMTP and local email providers in production", () => {
    const res1 = validateEnv(validProdEnv({ EMAIL_PROVIDER: "local_smtp" }));
    expect(res1.ok).toBe(false);
    const res2 = validateEnv(validProdEnv({ SMTP_SECURE: "false" }));
    expect(res2.ok).toBe(false);
  });

  it("requires annual plan ID when BILLING_ANNUAL_ENABLED is true", () => {
    const res = validateEnv(validProdEnv({ BILLING_ANNUAL_ENABLED: "true", RAZORPAY_ANNUAL_PLAN_ID: "" }));
    expect(res.ok).toBe(false);
  });

  it("rejects pilot entitlements enabled in production", () => {
    const res = validateEnv(validProdEnv({ PILOT_ENTITLEMENTS_ENABLED: "true" }));
    expect(res.ok).toBe(false);
  });

  it("rejects shared DATABASE_URL and MIGRATION_DATABASE_URL in production", () => {
    const same = "postgresql://same:pass@postgres:5432/niventra";
    const res = validateEnv(validProdEnv({ DATABASE_URL: same, MIGRATION_DATABASE_URL: same }));
    expect(res.ok).toBe(false);
  });

  it("never leaks secret values in error messages", () => {
    const secretVal = "SUPER_SECRET_SHOULD_NOT_LEAK_12345";
    const res = validateEnv(validProdEnv({ BETTER_AUTH_SECRET: secretVal, PREVIEW_TOKEN_SECRET: secretVal }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.join(" ")).not.toContain(secretVal);
    }
  });
});
