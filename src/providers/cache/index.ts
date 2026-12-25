import type { CacheInvalidator } from "@/providers/contracts";

export interface PurgeRecord {
  establishmentId: string;
  urls: string[];
  tags: string[];
  at: string;
}

const localPurgeLog: PurgeRecord[] = [];

export function getLocalPurgeLog(): PurgeRecord[] {
  return [...localPurgeLog];
}

export function clearLocalPurgeLog(): void {
  localPurgeLog.length = 0;
}

export class LocalCacheInvalidator implements CacheInvalidator {
  readonly name = "local" as const;

  async purgeEstablishment(params: {
    establishmentId: string;
    urls: string[];
    tags: string[];
  }): Promise<{ ok: boolean; purgedCount: number }> {
    localPurgeLog.push({
      establishmentId: params.establishmentId,
      urls: [...params.urls],
      tags: [...params.tags],
      at: new Date().toISOString(),
    });
    return { ok: true, purgedCount: params.urls.length };
  }
}

export class OriginOnlyCacheInvalidator implements CacheInvalidator {
  readonly name = "none_origin_only" as const;

  async purgeEstablishment(): Promise<{ ok: boolean; purgedCount: number }> {
    return { ok: true, purgedCount: 0 };
  }
}

export class CloudflareCacheInvalidator implements CacheInvalidator {
  readonly name = "cloudflare" as const;
  private readonly zoneId: string;
  private readonly apiToken: string;
  private readonly timeoutMs: number;
  private readonly baseUrl: string;

  constructor(options: {
    zoneId: string;
    apiToken: string;
    timeoutMs: number;
    baseUrl?: string;
  }) {
    this.zoneId = options.zoneId;
    this.apiToken = options.apiToken;
    this.timeoutMs = options.timeoutMs;
    this.baseUrl = (options.baseUrl || "https://api.cloudflare.com/client/v4").replace(/\/+$/, "");
  }

  async purgeEstablishment(params: {
    establishmentId: string;
    urls: string[];
    tags: string[];
  }): Promise<{ ok: boolean; purgedCount: number; error?: string }> {
    if (params.urls.length === 0) {
      return { ok: true, purgedCount: 0 };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      // Cloudflare allows up to 30 URLs per purge request
      let purgedCount = 0;
      for (let i = 0; i < params.urls.length; i += 30) {
        const chunk = params.urls.slice(i, i + 30);
        const res = await fetch(`${this.baseUrl}/zones/${encodeURIComponent(this.zoneId)}/purge_cache`, {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${this.apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ files: chunk }),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          return {
            ok: false,
            purgedCount,
            error: `Cloudflare purge failed (${res.status}): ${text.slice(0, 200)}`,
          };
        }
        purgedCount += chunk.length;
      }
      return { ok: true, purgedCount };
    } catch (err) {
      return {
        ok: false,
        purgedCount: 0,
        error: err instanceof Error ? err.message : "Cloudflare purge error",
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
