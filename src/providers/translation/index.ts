import type {
  TranslateBatchParams,
  TranslateBatchResult,
  TranslationProvider,
} from "@/providers/contracts";
import { getIndicTrans2Code, getLocaleMeta } from "@/lib/i18n/locales";

/**
 * Self-hosted AI4Bharat IndicTrans2 FastAPI sidecar adapter.
 * Translates English (`eng_Latn`) into all 22 Eighth Schedule Indian languages
 * with zero per-character API fees (MIT-licensed open-source weights).
 */
export class IndicTrans2TranslationProvider implements TranslationProvider {
  readonly name = "indictrans2" as const;
  private readonly endpointUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly maxBatchSize: number;

  constructor(config: {
    baseUrl: string;
    apiKey?: string;
    timeoutMs?: number;
    maxBatchSize?: number;
  }) {
    const cleaned = config.baseUrl.replace(/\/+$/, "");
    this.endpointUrl = `${cleaned}/v1/translate`;
    this.apiKey = config.apiKey ?? "";
    this.timeoutMs = config.timeoutMs ?? 60000;
    this.maxBatchSize = Math.max(1, Math.min(config.maxBatchSize ?? 32, 128));
  }

  async translateBatch(params: TranslateBatchParams): Promise<TranslateBatchResult> {
    if (params.texts.length === 0) {
      return { translations: [], model: "indictrans2", provider: this.name };
    }
    if (params.sourceLocale === params.targetLocale) {
      return { translations: [...params.texts], model: "passthrough", provider: this.name };
    }

    const srcLang = getIndicTrans2Code(params.sourceLocale);
    const tgtLang = getIndicTrans2Code(params.targetLocale);
    const results: string[] = [];
    let modelName = "indictrans2-en-indic";

    for (let i = 0; i < params.texts.length; i += this.maxBatchSize) {
      const chunk = params.texts.slice(i, i + this.maxBatchSize);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (this.apiKey) {
          headers["Authorization"] = `Bearer ${this.apiKey}`;
        }

        const res = await fetch(this.endpointUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({
            source_lang: srcLang,
            target_lang: tgtLang,
            texts: chunk,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => "");
          throw new Error(
            `IndicTrans2 HTTP ${res.status} for ${params.sourceLocale}->${params.targetLocale}: ${detail.slice(0, 200)}`
          );
        }

        const body = (await res.json()) as {
          translations?: unknown;
          model?: string;
        };

        if (!Array.isArray(body.translations) || body.translations.length !== chunk.length) {
          throw new Error(
            `IndicTrans2 returned invalid translation array length (expected ${chunk.length})`
          );
        }

        if (typeof body.model === "string" && body.model.trim()) {
          modelName = body.model.trim();
        }

        for (let j = 0; j < chunk.length; j += 1) {
          const val = body.translations[j];
          results.push(typeof val === "string" && val.trim() ? val.trim() : chunk[j]!);
        }
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      translations: results,
      model: modelName,
      provider: this.name,
    };
  }
}

/**
 * Deterministic dev/test adapter used ONLY when APP_ENV !== 'production'.
 * Never allowed in production (enforced by env validation and provider factory).
 */
export class MockTranslationProvider implements TranslationProvider {
  readonly name = "mock" as const;

  async translateBatch(params: TranslateBatchParams): Promise<TranslateBatchResult> {
    if (params.sourceLocale === params.targetLocale) {
      return { translations: [...params.texts], model: "mock-passthrough", provider: this.name };
    }
    const meta = getLocaleMeta(params.targetLocale);
    return {
      translations: params.texts.map((text) => {
        const trimmed = text.trim();
        if (!trimmed) return "";
        return `[${meta.nativeName}] ${trimmed}`;
      }),
      model: "mock-dev-deterministic",
      provider: this.name,
    };
  }
}

/**
 * Explicit opt-out provider when auto-translation is disabled in production.
 * Fails visibly on explicit translate requests instead of faking translations.
 */
export class DisabledTranslationProvider implements TranslationProvider {
  readonly name = "disabled" as const;

  async translateBatch(): Promise<TranslateBatchResult> {
    throw new Error(
      "Automatic translation is disabled. Configure TRANSLATION_PROVIDER=indictrans2 and INDICTRANS2_URL."
    );
  }
}
