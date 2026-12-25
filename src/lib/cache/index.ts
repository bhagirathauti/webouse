import type { Locale } from "@/lib/validation";

export const PUBLIC_EDGE_TTL_SECONDS = 60;

export function buildPublicCacheKey(params: {
  hostname: string;
  siteId: string;
  locale: Locale;
  route: string;
  revisionId: string;
}): string {
  const host = params.hostname.trim().toLowerCase();
  const route = params.route.startsWith("/") ? params.route : `/${params.route}`;
  return `site:${params.siteId}:host:${host}:rev:${params.revisionId}:loc:${params.locale}:path:${route}`;
}

export function buildPublicCacheTag(establishmentId: string): string {
  return `establishment:${establishmentId}`;
}

export function buildPublicCacheUrls(hostnames: string[], locales: Locale[]): string[] {
  const paths = ["", "/rates", "/doctors", "/about", "/contact"];
  const urls: string[] = [];
  for (const host of hostnames) {
    const normalized = host.trim().toLowerCase();
    urls.push(`https://${normalized}/`);
    urls.push(`https://${normalized}/sitemap.xml`);
    urls.push(`https://${normalized}/robots.txt`);
    for (const locale of locales) {
      for (const p of paths) {
        urls.push(`https://${normalized}/${locale}${p}`);
      }
    }
  }
  return urls;
}

export const PUBLIC_CACHE_HEADERS = {
  "Cache-Control": `public, max-age=0, s-maxage=${PUBLIC_EDGE_TTL_SECONDS}`,
} as const;

export const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
} as const;
