import { z } from "zod";

const booleanString = z
  .enum(["true", "false", "1", "0"])
  .transform((v) => v === "true" || v === "1");

const positiveInt = z.coerce.number().int().positive();
const nonNegativeInt = z.coerce.number().int().min(0);

const baseSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["local", "test", "production"]).default("local"),
  APP_URL: z.string().url(),
  PUBLIC_BASE_DOMAIN: z.string().min(1),
  TRUSTED_PROXY: booleanString.default("false"),

  DATABASE_URL: z.string().min(1),
  MIGRATION_DATABASE_URL: z.string().min(1),

  BETTER_AUTH_SECRET: z.string().min(16),
  BETTER_AUTH_URL: z.string().url(),
  PREVIEW_TOKEN_SECRET: z.string().min(16),
  INTERNAL_TLS_AUTH_SECRET: z.string().min(16),

  PLATFORM_LEGAL_NAME: z.string().min(1).default("Niventra Health (Demo Mode)"),
  PLATFORM_SUPPORT_EMAIL: z.string().email().default("support@niventra.example.test"),
  LEGAL_REVIEW_APPROVED: booleanString.default("false"),

  BILLING_MONTHLY_PRICE_PAISE: positiveInt.default(9900),
  BILLING_ANNUAL_PRICE_PAISE: positiveInt.default(99900),
  BILLING_ANNUAL_ENABLED: booleanString.default("false"),
  BILLING_GRACE_DAYS: nonNegativeInt.max(90).default(15),

  MAX_PUBLIC_MEDIA_BYTES: positiveInt.default(10 * 1024 * 1024),
  MAX_EVIDENCE_BYTES: positiveInt.default(20 * 1024 * 1024),
  UPLOAD_SCAN_REQUIRED: booleanString.default("false"),

  BILLING_PROVIDER: z.enum(["mock", "razorpay"]).default("mock"),
  RAZORPAY_KEY_ID: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  RAZORPAY_MONTHLY_PLAN_ID: z.string().optional().default(""),
  RAZORPAY_ANNUAL_PLAN_ID: z.string().optional().default(""),
  NEXT_PUBLIC_RAZORPAY_KEY_ID: z.string().optional().default(""),

  STORAGE_PROVIDER: z.enum(["local", "r2"]).default("local"),
  LOCAL_STORAGE_ROOT: z.string().optional().default(""),
  R2_ACCOUNT_ID: z.string().optional().default(""),
  R2_ENDPOINT: z.string().optional().default(""),
  R2_ACCESS_KEY_ID: z.string().optional().default(""),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(""),
  R2_PUBLIC_BUCKET: z.string().optional().default(""),
  R2_PRIVATE_BUCKET: z.string().optional().default(""),
  R2_PUBLIC_BASE_URL: z.string().optional().default(""),
  R2_REGION: z.string().optional().default("auto"),

  CACHE_PROVIDER: z.enum(["local", "cloudflare", "none_origin_only"]).default("local"),
  CLOUDFLARE_ZONE_ID: z.string().optional().default(""),
  CLOUDFLARE_API_TOKEN: z.string().optional().default(""),
  CUSTOM_DOMAIN_TARGET: z.string().min(1).default("custom.localhost"),

  EMAIL_PROVIDER: z.enum(["local_smtp", "memory", "smtp"]).default("local_smtp"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional().default(1025),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  SMTP_SECURE: booleanString.default("false"),
  EMAIL_FROM: z.string().email().default("no-reply@niventra.example.test"),

  TRANSLATION_PROVIDER: z.enum(["mock", "indictrans2", "disabled"]).default("mock"),
  INDICTRANS2_URL: z.string().optional().default(""),
  INDICTRANS2_API_KEY: z.string().optional().default(""),
  TRANSLATION_TIMEOUT_MS: positiveInt.max(180000).default(60000),
  AUTO_TRANSLATE_ENABLED: booleanString.default("true"),

  ACME_EMAIL: z.string().optional().default(""),
  ACME_CA: z.enum(["staging", "production"]).optional().default("staging"),

  BACKUP_STORAGE_TARGET: z.string().optional().default(".local-backups"),
  BACKUP_ENCRYPTION_KEY: z.string().optional().default(""),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  JOB_CONCURRENCY: positiveInt.max(64).default(4),
  RATE_LIMIT_MAX_PER_MIN: positiveInt.max(10000).default(60),
  PROVIDER_TIMEOUT_MS: positiveInt.max(60000).default(10000),
  RETENTION_DAYS_CLOSED: positiveInt.max(3650).default(90),
  PILOT_ENTITLEMENTS_ENABLED: booleanString.default("false"),
});

export type AppEnv = z.infer<typeof baseSchema>;

const PLACEHOLDER_RE = /CHANGE_ME|replace-with|YOUR-DOMAIN|example\.test/i;

function isDistinctSecrets(values: string[]): boolean {
  return new Set(values).size === values.length;
}

export function validateEnv(raw: Record<string, string | undefined>): {
  ok: true;
  env: AppEnv;
} | {
  ok: false;
  errors: string[];
} {
  const parsed = baseSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "env"}: ${issue.message}`
    );
    return { ok: false, errors };
  }

  const env = parsed.data;
  const errors: string[] = [];
  const isProd = env.APP_ENV === "production" || env.NODE_ENV === "production";

  if (env.APP_ENV === "production" && env.NODE_ENV !== "production") {
    errors.push("NODE_ENV must be 'production' when APP_ENV is 'production'");
  }

  if (isProd) {
    if (env.APP_ENV !== "production") {
      errors.push("APP_ENV must be 'production' when NODE_ENV is 'production'");
    }
    if (!env.APP_URL.startsWith("https://")) {
      errors.push("APP_URL must use https:// in production");
    }
    if (!env.BETTER_AUTH_URL.startsWith("https://")) {
      errors.push("BETTER_AUTH_URL must use https:// in production");
    }
    if (new URL(env.APP_URL).origin !== new URL(env.BETTER_AUTH_URL).origin) {
      errors.push("BETTER_AUTH_URL origin must match APP_URL origin");
    }
    if (env.PUBLIC_BASE_DOMAIN === "localhost" || env.PUBLIC_BASE_DOMAIN.endsWith(".localhost")) {
      errors.push("PUBLIC_BASE_DOMAIN must be a real domain in production");
    }
    if (PLACEHOLDER_RE.test(env.PUBLIC_BASE_DOMAIN)) {
      errors.push("PUBLIC_BASE_DOMAIN contains placeholder text");
    }
    if (PLACEHOLDER_RE.test(env.PLATFORM_LEGAL_NAME)) {
      errors.push("PLATFORM_LEGAL_NAME contains placeholder text");
    }
    if (PLACEHOLDER_RE.test(env.PLATFORM_SUPPORT_EMAIL)) {
      errors.push("PLATFORM_SUPPORT_EMAIL contains placeholder text");
    }
    if (PLACEHOLDER_RE.test(env.EMAIL_FROM)) {
      errors.push("EMAIL_FROM contains placeholder text");
    }

    // Secrets strength & distinctness (never echo values)
    const secretEntries: Array<[string, string]> = [
      ["BETTER_AUTH_SECRET", env.BETTER_AUTH_SECRET],
      ["PREVIEW_TOKEN_SECRET", env.PREVIEW_TOKEN_SECRET],
      ["INTERNAL_TLS_AUTH_SECRET", env.INTERNAL_TLS_AUTH_SECRET],
      ["BACKUP_ENCRYPTION_KEY", env.BACKUP_ENCRYPTION_KEY],
    ];
    for (const [name, value] of secretEntries) {
      if (!value || value.length < 32) {
        errors.push(`${name} must be at least 32 characters in production`);
      } else if (PLACEHOLDER_RE.test(value)) {
        errors.push(`${name} contains a placeholder value`);
      }
    }
    if (!isDistinctSecrets(secretEntries.map(([, v]) => v).filter(Boolean))) {
      errors.push("Security secrets must all be distinct values in production");
    }

    // Database credentials separation
    if (env.DATABASE_URL === env.MIGRATION_DATABASE_URL) {
      errors.push("DATABASE_URL and MIGRATION_DATABASE_URL must use distinct credentials in production");
    }
    if (PLACEHOLDER_RE.test(env.DATABASE_URL) || /STRONG_RUNTIME_PASSWORD/i.test(env.DATABASE_URL)) {
      errors.push("DATABASE_URL contains placeholder credentials");
    }

    // Billing fail-closed
    if (env.BILLING_PROVIDER !== "razorpay") {
      errors.push("BILLING_PROVIDER must be 'razorpay' in production (mock is forbidden)");
    } else {
      if (!env.RAZORPAY_KEY_ID || PLACEHOLDER_RE.test(env.RAZORPAY_KEY_ID)) {
        errors.push("RAZORPAY_KEY_ID is required in production");
      }
      if (!env.RAZORPAY_KEY_SECRET || PLACEHOLDER_RE.test(env.RAZORPAY_KEY_SECRET)) {
        errors.push("RAZORPAY_KEY_SECRET is required in production");
      }
      if (!env.RAZORPAY_WEBHOOK_SECRET || PLACEHOLDER_RE.test(env.RAZORPAY_WEBHOOK_SECRET)) {
        errors.push("RAZORPAY_WEBHOOK_SECRET is required in production");
      }
      if (!env.RAZORPAY_MONTHLY_PLAN_ID || PLACEHOLDER_RE.test(env.RAZORPAY_MONTHLY_PLAN_ID)) {
        errors.push("RAZORPAY_MONTHLY_PLAN_ID is required in production");
      }
      if (env.BILLING_ANNUAL_ENABLED && (!env.RAZORPAY_ANNUAL_PLAN_ID || PLACEHOLDER_RE.test(env.RAZORPAY_ANNUAL_PLAN_ID))) {
        errors.push("RAZORPAY_ANNUAL_PLAN_ID is required when BILLING_ANNUAL_ENABLED is true");
      }
    }

    // Storage fail-closed
    if (env.STORAGE_PROVIDER !== "r2") {
      errors.push("STORAGE_PROVIDER must be 'r2' in production (local storage is forbidden)");
    } else {
      if (env.LOCAL_STORAGE_ROOT) {
        errors.push("LOCAL_STORAGE_ROOT must be empty in production");
      }
      for (const field of [
        "R2_ACCOUNT_ID",
        "R2_ENDPOINT",
        "R2_ACCESS_KEY_ID",
        "R2_SECRET_ACCESS_KEY",
        "R2_PUBLIC_BUCKET",
        "R2_PRIVATE_BUCKET",
        "R2_PUBLIC_BASE_URL",
      ] as const) {
        if (!env[field] || PLACEHOLDER_RE.test(env[field])) {
          errors.push(`${field} is required in production when STORAGE_PROVIDER=r2`);
        }
      }
      if (env.R2_PUBLIC_BUCKET && env.R2_PRIVATE_BUCKET && env.R2_PUBLIC_BUCKET === env.R2_PRIVATE_BUCKET) {
        errors.push("R2_PUBLIC_BUCKET and R2_PRIVATE_BUCKET must be separate buckets");
      }
      if (env.R2_PUBLIC_BASE_URL && !env.R2_PUBLIC_BASE_URL.startsWith("https://")) {
        errors.push("R2_PUBLIC_BASE_URL must use https:// in production");
      }
    }

    // Cache fail-closed
    if (env.CACHE_PROVIDER === "local") {
      errors.push("CACHE_PROVIDER 'local' is forbidden in production; use 'cloudflare' or 'none_origin_only'");
    }
    if (env.CACHE_PROVIDER === "cloudflare") {
      if (!env.CLOUDFLARE_ZONE_ID || PLACEHOLDER_RE.test(env.CLOUDFLARE_ZONE_ID)) {
        errors.push("CLOUDFLARE_ZONE_ID is required when CACHE_PROVIDER=cloudflare");
      }
      if (!env.CLOUDFLARE_API_TOKEN || PLACEHOLDER_RE.test(env.CLOUDFLARE_API_TOKEN)) {
        errors.push("CLOUDFLARE_API_TOKEN is required when CACHE_PROVIDER=cloudflare");
      }
    }

    // Email fail-closed
    if (env.EMAIL_PROVIDER !== "smtp") {
      errors.push("EMAIL_PROVIDER must be 'smtp' in production (local_smtp/memory forbidden)");
    } else {
      if (!env.SMTP_HOST || PLACEHOLDER_RE.test(env.SMTP_HOST)) {
        errors.push("SMTP_HOST is required in production");
      }
      if (!env.SMTP_USER || PLACEHOLDER_RE.test(env.SMTP_USER)) {
        errors.push("SMTP_USER is required in production");
      }
      if (!env.SMTP_PASSWORD || PLACEHOLDER_RE.test(env.SMTP_PASSWORD)) {
        errors.push("SMTP_PASSWORD is required in production");
      }
      if (!env.SMTP_SECURE) {
        errors.push("SMTP_SECURE must be true in production");
      }
    }

    // Translation fail-closed
    if (env.TRANSLATION_PROVIDER === "mock") {
      errors.push(
        "TRANSLATION_PROVIDER 'mock' is forbidden in production; use 'indictrans2' or 'disabled'"
      );
    }
    if (env.TRANSLATION_PROVIDER === "indictrans2") {
      if (!env.INDICTRANS2_URL || PLACEHOLDER_RE.test(env.INDICTRANS2_URL)) {
        errors.push("INDICTRANS2_URL is required when TRANSLATION_PROVIDER=indictrans2");
      } else {
        try {
          const parsedUrl = new URL(env.INDICTRANS2_URL);
          if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
            errors.push("INDICTRANS2_URL must use http:// or https://");
          }
        } catch {
          errors.push("INDICTRANS2_URL must be a valid URL");
        }
      }
      if (env.INDICTRANS2_API_KEY && PLACEHOLDER_RE.test(env.INDICTRANS2_API_KEY)) {
        errors.push("INDICTRANS2_API_KEY contains a placeholder value");
      }
    }

    // Pilot entitlements off by default in prod
    if (env.PILOT_ENTITLEMENTS_ENABLED) {
      errors.push("PILOT_ENTITLEMENTS_ENABLED must be false in production");
    }

    // ACME email
    if (!env.ACME_EMAIL || PLACEHOLDER_RE.test(env.ACME_EMAIL)) {
      errors.push("ACME_EMAIL is required in production");
    }

    // Backup target
    if (!env.BACKUP_STORAGE_TARGET || env.BACKUP_STORAGE_TARGET.startsWith(".local")) {
      errors.push("BACKUP_STORAGE_TARGET must point to an off-site destination in production");
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, env };
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const result = validateEnv(process.env);
  if (!result.ok) {
    throw new Error(
      `Invalid environment configuration:\n${result.errors.map((e) => `  - ${e}`).join("\n")}`
    );
  }
  cachedEnv = result.env;
  return cachedEnv;
}

export function resetEnvCacheForTest(): void {
  cachedEnv = null;
}

export function isProductionEnv(env?: AppEnv): boolean {
  const e = env ?? getEnv();
  return e.APP_ENV === "production";
}
