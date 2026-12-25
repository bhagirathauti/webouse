import { describe, it, expect } from "vitest";
import {
  hmacSha256Hex,
  verifyHmacSha256Signature,
  canonicalJsonStringify,
  checkRateLimit,
  clearRateLimitsForTest,
  isAllowedMutationOrigin,
  detectFileMagic,
  containsSuspiciousSvgOrHtml,
} from "@/lib/security";
import { redactForLog } from "@/lib/logging";
import { buildPublicCacheKey, buildPublicCacheUrls } from "@/lib/cache";

describe("Security primitives", () => {
  it("verifies HMAC-SHA256 webhook signatures in constant time", () => {
    const body = JSON.stringify({ id: "evt_1", event: "subscription.charged" });
    const sig = hmacSha256Hex(body, "secret-123");
    expect(verifyHmacSha256Signature(body, sig, "secret-123")).toBe(true);
    expect(verifyHmacSha256Signature(body + " ", sig, "secret-123")).toBe(false);
    expect(verifyHmacSha256Signature(body, "wrong", "secret-123")).toBe(false);
    expect(verifyHmacSha256Signature(body, null, "secret-123")).toBe(false);
  });

  it("canonicalizes JSON deterministically regardless of key order", () => {
    expect(canonicalJsonStringify({ b: 2, a: 1 })).toBe(canonicalJsonStringify({ a: 1, b: 2 }));
  });

  it("enforces sliding window rate limits", () => {
    clearRateLimitsForTest();
    expect(checkRateLimit("ip:1", 2, 1000, 0).allowed).toBe(true);
    expect(checkRateLimit("ip:1", 2, 1000, 100).allowed).toBe(true);
    expect(checkRateLimit("ip:1", 2, 1000, 200).allowed).toBe(false);
    expect(checkRateLimit("ip:1", 2, 1000, 1200).allowed).toBe(true);
  });

  it("blocks cross-origin mutations", () => {
    const good = new Request("http://app.localhost:3000/api/test", {
      method: "POST",
      headers: { origin: "http://app.localhost:3000" },
    });
    const bad = new Request("http://app.localhost:3000/api/test", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    const badFetchSite = new Request("http://app.localhost:3000/api/test", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(isAllowedMutationOrigin(good, "http://app.localhost:3000")).toBe(true);
    expect(isAllowedMutationOrigin(bad, "http://app.localhost:3000")).toBe(false);
    expect(isAllowedMutationOrigin(badFetchSite, "http://app.localhost:3000")).toBe(false);
  });

  it("detects valid file magic bytes and flags SVG/HTML", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const pdf = Buffer.from("%PDF-1.7\n1 0 obj");
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectFileMagic(jpeg)?.mime).toBe("image/jpeg");
    expect(detectFileMagic(png)?.mime).toBe("image/png");
    expect(detectFileMagic(pdf)?.mime).toBe("application/pdf");
    expect(detectFileMagic(svg)).toBeNull();
    expect(containsSuspiciousSvgOrHtml(svg)).toBe(true);
  });

  it("redacts secrets and sensitive keys from structured logs", () => {
    const redacted = redactForLog({
      action: "login",
      password: "secret-password",
      nested: { webhook_secret: "abc", ok: true },
    }) as Record<string, unknown>;
    expect(redacted.password).toBe("[REDACTED]");
    expect((redacted.nested as Record<string, unknown>).webhook_secret).toBe("[REDACTED]");
    expect((redacted.nested as Record<string, unknown>).ok).toBe(true);
  });

  it("builds distinct cache keys per host, site, revision, locale, and route", () => {
    const k1 = buildPublicCacheKey({
      hostname: "saihospital.localhost",
      siteId: "s1",
      locale: "en",
      route: "/rates",
      revisionId: "r1",
    });
    const k2 = buildPublicCacheKey({
      hostname: "citylab.localhost",
      siteId: "s2",
      locale: "en",
      route: "/rates",
      revisionId: "r1",
    });
    expect(k1).not.toBe(k2);
    const urls = buildPublicCacheUrls(["saihospital.in"], ["en", "mr"]);
    expect(urls).toContain("https://saihospital.in/mr/rates");
    expect(urls).toContain("https://saihospital.in/sitemap.xml");
  });
});
