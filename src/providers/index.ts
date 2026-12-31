import path from "node:path";
import { getEnv, type AppEnv } from "@/lib/env";
import type {
  BillingProvider,
  CacheInvalidator,
  DnsResolver,
  EmailProvider,
  StorageProvider,
  TranslationProvider,
} from "@/providers/contracts";
import { MockBillingProvider } from "@/providers/billing/mock";
import { RazorpayBillingProvider } from "@/providers/billing/razorpay";
import { LocalStorageProvider } from "@/providers/storage/local";
import { R2StorageProvider } from "@/providers/storage/r2";
import { MemoryEmailProvider, SmtpEmailProvider } from "@/providers/email";
import { FixtureDnsResolver, NodeDnsResolver } from "@/providers/dns";
import {
  CloudflareCacheInvalidator,
  LocalCacheInvalidator,
  OriginOnlyCacheInvalidator,
} from "@/providers/cache";
import {
  DisabledTranslationProvider,
  IndicTrans2TranslationProvider,
  MockTranslationProvider,
} from "@/providers/translation";

export interface ProviderRegistry {
  billing: BillingProvider;
  storage: StorageProvider;
  email: EmailProvider;
  dns: DnsResolver;
  cache: CacheInvalidator;
  translation: TranslationProvider;
}

export function createProviders(env: AppEnv): ProviderRegistry {
  const isProd = env.APP_ENV === "production";

  // Billing
  let billing: BillingProvider;
  if (env.BILLING_PROVIDER === "razorpay") {
    billing = new RazorpayBillingProvider({
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
      monthlyPlanId: env.RAZORPAY_MONTHLY_PLAN_ID,
      annualPlanId: env.RAZORPAY_ANNUAL_PLAN_ID,
      annualEnabled: env.BILLING_ANNUAL_ENABLED,
      monthlyPricePaise: env.BILLING_MONTHLY_PRICE_PAISE,
      annualPricePaise: env.BILLING_ANNUAL_PRICE_PAISE,
      timeoutMs: env.PROVIDER_TIMEOUT_MS,
    });
  } else {
    if (isProd) throw new Error("Mock billing provider is forbidden in production");
    billing = new MockBillingProvider({ webhookSecret: env.INTERNAL_TLS_AUTH_SECRET });
  }

  // Storage
  let storage: StorageProvider;
  if (env.STORAGE_PROVIDER === "r2") {
    storage = new R2StorageProvider({
      endpoint: env.R2_ENDPOINT,
      region: env.R2_REGION || "auto",
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      publicBucket: env.R2_PUBLIC_BUCKET,
      privateBucket: env.R2_PRIVATE_BUCKET,
      publicBaseUrl: env.R2_PUBLIC_BASE_URL,
    });
  } else {
    if (isProd) throw new Error("Local storage provider is forbidden in production");
    storage = new LocalStorageProvider({
      rootDir: env.LOCAL_STORAGE_ROOT || ".local-storage",
      appUrl: env.APP_URL,
      signingSecret: env.PREVIEW_TOKEN_SECRET,
    });
  }

  // Email
  let email: EmailProvider;
  if (env.EMAIL_PROVIDER === "smtp") {
    email = new SmtpEmailProvider({
      mode: "smtp",
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
      from: env.EMAIL_FROM,
      timeoutMs: env.PROVIDER_TIMEOUT_MS,
    });
  } else if (env.EMAIL_PROVIDER === "memory") {
    if (isProd) throw new Error("Memory email provider is forbidden in production");
    email = new MemoryEmailProvider();
  } else {
    if (isProd) throw new Error("local_smtp email provider is forbidden in production");
    email = new SmtpEmailProvider({
      mode: "local_smtp",
      host: env.SMTP_HOST || "127.0.0.1",
      port: env.SMTP_PORT || 1025,
      secure: false,
      from: env.EMAIL_FROM,
      timeoutMs: Math.min(env.PROVIDER_TIMEOUT_MS, 2500),
      fallbackCaptureDir: path.resolve(env.LOCAL_STORAGE_ROOT || ".local-storage", "mail-capture"),
    });
  }

  // DNS
  const dns: DnsResolver = isProd ? new NodeDnsResolver() : new FixtureDnsResolver();

  // Cache
  let cache: CacheInvalidator;
  if (env.CACHE_PROVIDER === "cloudflare") {
    cache = new CloudflareCacheInvalidator({
      zoneId: env.CLOUDFLARE_ZONE_ID,
      apiToken: env.CLOUDFLARE_API_TOKEN,
      timeoutMs: env.PROVIDER_TIMEOUT_MS,
    });
  } else if (env.CACHE_PROVIDER === "none_origin_only") {
    cache = new OriginOnlyCacheInvalidator();
  } else {
    if (isProd) throw new Error("Local cache provider is forbidden in production");
    cache = new LocalCacheInvalidator();
  }

  // Translation (self-hosted IndicTrans2 in prod; deterministic mock in dev/test)
  let translation: TranslationProvider;
  if (env.TRANSLATION_PROVIDER === "indictrans2") {
    translation = new IndicTrans2TranslationProvider({
      baseUrl: env.INDICTRANS2_URL,
      apiKey: env.INDICTRANS2_API_KEY,
      timeoutMs: env.TRANSLATION_TIMEOUT_MS,
    });
  } else if (env.TRANSLATION_PROVIDER === "disabled") {
    translation = new DisabledTranslationProvider();
  } else {
    if (isProd) throw new Error("Mock translation provider is forbidden in production");
    translation = new MockTranslationProvider();
  }

  return { billing, storage, email, dns, cache, translation };
}

let cachedRegistry: ProviderRegistry | null = null;

export function getProviders(): ProviderRegistry {
  if (!cachedRegistry) {
    cachedRegistry = createProviders(getEnv());
  }
  return cachedRegistry;
}

export function setProvidersForTest(registry: ProviderRegistry | null): void {
  cachedRegistry = registry;
}
