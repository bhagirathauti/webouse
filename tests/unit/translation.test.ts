import { describe, it, expect, vi, afterEach } from "vitest";
import {
  LOCALES,
  INDIAN_SCHEDULED_LOCALES,
  LOCALE_META,
  getIndicTrans2Code,
  getLocaleDir,
  isSupportedLocale,
} from "@/lib/i18n/locales";
import { SITE_MESSAGES } from "@/lib/i18n/messages";
import {
  DisabledTranslationProvider,
  IndicTrans2TranslationProvider,
  MockTranslationProvider,
} from "@/providers/translation";
import { computeSourceHash } from "@/modules/translation";
import { validateEnv } from "@/lib/env";

describe("Indian Scheduled Languages registry", () => {
  it("contains English plus all 22 Eighth Schedule languages (23 total)", () => {
    expect(LOCALES.length).toBe(23);
    expect(INDIAN_SCHEDULED_LOCALES.length).toBe(22);
    expect(LOCALES[0]).toBe("en");
    expect(new Set(LOCALES).size).toBe(23);
  });

  it("assigns valid IndicTrans2 FLORES-200 tags to every locale", () => {
    for (const loc of LOCALES) {
      const code = getIndicTrans2Code(loc);
      expect(code).toMatch(/^[a-z]{3}_[A-Z][a-z]{3}$/);
      expect(LOCALE_META[loc].nativeName.length).toBeGreaterThan(0);
      expect(isSupportedLocale(loc)).toBe(true);
    }
    expect(getIndicTrans2Code("en")).toBe("eng_Latn");
    expect(getIndicTrans2Code("hi")).toBe("hin_Deva");
    expect(getIndicTrans2Code("mr")).toBe("mar_Deva");
    expect(getIndicTrans2Code("ta")).toBe("tam_Taml");
    expect(getIndicTrans2Code("mni")).toBe("mni_Mtei");
    expect(getIndicTrans2Code("sat")).toBe("sat_Olck");
    expect(isSupportedLocale("xx")).toBe(false);
  });

  it("marks Urdu, Kashmiri, and Sindhi as RTL and others as LTR", () => {
    expect(getLocaleDir("ur")).toBe("rtl");
    expect(getLocaleDir("ks")).toBe("rtl");
    expect(getLocaleDir("sd")).toBe("rtl");
    expect(getLocaleDir("en")).toBe("ltr");
    expect(getLocaleDir("hi")).toBe("ltr");
    expect(getLocaleDir("ta")).toBe("ltr");
    expect(getLocaleDir("bn")).toBe("ltr");
  });

  it("provides complete UI message dictionaries for all 23 locales matching en.json", () => {
    const enDict = SITE_MESSAGES.en as Record<string, Record<string, string>>;
    const sections = Object.keys(enDict);
    for (const loc of LOCALES) {
      const dict = SITE_MESSAGES[loc] as Record<string, Record<string, string>>;
      expect(dict).toBeDefined();
      for (const sec of sections) {
        expect(dict[sec], `${loc}.${sec} missing`).toBeDefined();
        for (const key of Object.keys(enDict[sec]!)) {
          const val = dict[sec]![key];
          expect(typeof val, `${loc}.${sec}.${key} type`).toBe("string");
          expect((val ?? "").trim().length, `${loc}.${sec}.${key} empty`).toBeGreaterThan(0);
        }
      }
      expect(dict.rates!.resultsCount, `${loc}.rates.resultsCount missing {count}`).toContain(
        "{count}"
      );
    }
  });
});

describe("Translation providers & hash caching", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes deterministic source hashes sensitive to content changes", () => {
    const h1 = computeSourceHash(["General Consultation", "Includes vitals check"]);
    const h2 = computeSourceHash(["  General Consultation  ", "Includes vitals check"]);
    const h3 = computeSourceHash(["General Consultation", "Follow-up visit"]);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it("MockTranslationProvider translates deterministically in dev/test", async () => {
    const provider = new MockTranslationProvider();
    const res = await provider.translateBatch({
      texts: ["OPD Consultation", ""],
      sourceLocale: "en",
      targetLocale: "ta",
    });
    expect(res.provider).toBe("mock");
    expect(res.translations).toEqual(["[தமிழ்] OPD Consultation", ""]);
  });

  it("DisabledTranslationProvider throws explicit error", async () => {
    const provider = new DisabledTranslationProvider();
    await expect(provider.translateBatch()).rejects.toThrow(/disabled/i);
  });

  it("IndicTrans2TranslationProvider sends batched FLORES-200 requests with bearer auth", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          translations: ["सामान्य परामर्श", "रक्त जांच"],
          model: "ai4bharat/indictrans2-en-indic-dist-200M",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const provider = new IndicTrans2TranslationProvider({
      baseUrl: "http://indictrans2:8000/",
      apiKey: "secret-key",
      maxBatchSize: 10,
    });

    const res = await provider.translateBatch({
      texts: ["General Consultation", "Blood Test"],
      sourceLocale: "en",
      targetLocale: "hi",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://indictrans2:8000/v1/translate");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer secret-key");
    expect(JSON.parse(String(init?.body))).toEqual({
      source_lang: "eng_Latn",
      target_lang: "hin_Deva",
      texts: ["General Consultation", "Blood Test"],
    });
    expect(res.translations).toEqual(["सामान्य परामर्श", "रक्त जांच"]);
    expect(res.provider).toBe("indictrans2");
  });

  it("fails closed in production when TRANSLATION_PROVIDER is mock or missing URL", () => {
    const baseProd: Record<string, string> = {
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
      BILLING_PROVIDER: "razorpay",
      RAZORPAY_KEY_ID: "rzp_live_1234567890",
      RAZORPAY_KEY_SECRET: "rzp_secret_live_abcdef",
      RAZORPAY_WEBHOOK_SECRET: "whsec_live_987654321",
      RAZORPAY_MONTHLY_PLAN_ID: "plan_live_monthly01",
      STORAGE_PROVIDER: "r2",
      LOCAL_STORAGE_ROOT: "",
      R2_ACCOUNT_ID: "acct123456",
      R2_ENDPOINT: "https://acct123456.r2.cloudflarestorage.com",
      R2_ACCESS_KEY_ID: "r2ak123456",
      R2_SECRET_ACCESS_KEY: "r2sk987654",
      R2_PUBLIC_BUCKET: "niventra-pub",
      R2_PRIVATE_BUCKET: "niventra-priv",
      R2_PUBLIC_BASE_URL: "https://media.niventra.in",
      CACHE_PROVIDER: "cloudflare",
      CLOUDFLARE_ZONE_ID: "zone123456",
      CLOUDFLARE_API_TOKEN: "cf_purge_token_xyz",
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "smtp.example-provider.com",
      SMTP_PORT: "465",
      SMTP_USER: "mailer",
      SMTP_PASSWORD: "strong-smtp-password",
      SMTP_SECURE: "true",
      EMAIL_FROM: "no-reply@niventra.in",
      ACME_EMAIL: "ops@niventra.in",
      BACKUP_STORAGE_TARGET: "s3://niventra-offsite-backups/pg",
      PILOT_ENTITLEMENTS_ENABLED: "false",
    };

    const mockRes = validateEnv({ ...baseProd, TRANSLATION_PROVIDER: "mock" });
    expect(mockRes.ok).toBe(false);
    if (!mockRes.ok) {
      expect(mockRes.errors.some((e) => e.includes("TRANSLATION_PROVIDER"))).toBe(true);
    }

    const noUrlRes = validateEnv({
      ...baseProd,
      TRANSLATION_PROVIDER: "indictrans2",
      INDICTRANS2_URL: "",
    });
    expect(noUrlRes.ok).toBe(false);

    const disabledRes = validateEnv({ ...baseProd, TRANSLATION_PROVIDER: "disabled" });
    expect(disabledRes.ok).toBe(true);
  });
});
