import { describe, it, expect } from "vitest";
import {
  parseInrToPaise,
  formatPaiseToInr,
  isValidSlug,
  normalizeHostname,
  extractHostWithoutPort,
  escapeCsvCell,
  ratePriceSchema,
} from "@/lib/validation";

describe("Money parsing & formatting", () => {
  it("parses valid INR strings strictly to integer paise", () => {
    expect(parseInrToPaise("0")).toBe(0);
    expect(parseInrToPaise("99")).toBe(9900);
    expect(parseInrToPaise("99.5")).toBe(9950);
    expect(parseInrToPaise("250.75")).toBe(25075);
    expect(parseInrToPaise("100000")).toBe(10000000);
  });

  it("rejects negative, >2 decimal, and non-numeric inputs", () => {
    expect(() => parseInrToPaise("-10")).toThrow();
    expect(() => parseInrToPaise("10.123")).toThrow();
    expect(() => parseInrToPaise("1e5")).toThrow();
    expect(() => parseInrToPaise("abc")).toThrow();
    expect(() => parseInrToPaise("")).toThrow();
  });

  it("formats paise as INR across locales", () => {
    expect(formatPaiseToInr(9900, "en")).toContain("99");
    expect(formatPaiseToInr(25050, "en")).toContain("250.50");
  });

  it("validates fixed, range, and free rate schemas", () => {
    expect(
      ratePriceSchema.safeParse({ priceType: "fixed", amountMinPaise: 50000, amountMaxPaise: null }).success
    ).toBe(true);
    expect(
      ratePriceSchema.safeParse({ priceType: "range", amountMinPaise: 50000, amountMaxPaise: 100000 }).success
    ).toBe(true);
    expect(
      ratePriceSchema.safeParse({ priceType: "range", amountMinPaise: 100000, amountMaxPaise: 50000 }).success
    ).toBe(false);
    expect(
      ratePriceSchema.safeParse({ priceType: "fixed", amountMinPaise: -100, amountMaxPaise: null }).success
    ).toBe(false);
    expect(
      ratePriceSchema.safeParse({ priceType: "free", amountMinPaise: 0, amountMaxPaise: 0 }).success
    ).toBe(true);
  });
});

describe("Slug & hostname validation (T05, T06)", () => {
  it("accepts valid slugs and rejects reserved or malformed slugs", () => {
    expect(isValidSlug("saihospital")).toBe(true);
    expect(isValidSlug("patil-clinic-2")).toBe(true);
    expect(isValidSlug("ab")).toBe(false);
    expect(isValidSlug("-bad")).toBe(false);
    expect(isValidSlug("bad-")).toBe(false);
    expect(isValidSlug("app")).toBe(false);
    expect(isValidSlug("admin")).toBe(false);
    expect(isValidSlug("api")).toBe(false);
    expect(isValidSlug("site-render")).toBe(false);
  });

  it("normalizes valid hostnames and rejects dangerous hosts", () => {
    expect(normalizeHostname("  PatilClinic.IN. ")).toEqual({ ok: true, hostname: "patilclinic.in" });
    expect(normalizeHostname("127.0.0.1").ok).toBe(false);
    expect(normalizeHostname("192.168.1.1").ok).toBe(false);
    expect(normalizeHostname("evil.com:3000").ok).toBe(false);
    expect(normalizeHostname("https://evil.com").ok).toBe(false);
    expect(normalizeHostname("evil.com/path").ok).toBe(false);
    expect(normalizeHostname("localhost").ok).toBe(false);
    expect(normalizeHostname("foo.localhost", { allowLocalhost: true })).toEqual({
      ok: true,
      hostname: "foo.localhost",
    });
    expect(normalizeHostname("foo.internal").ok).toBe(false);
  });

  it("extracts host safely without port", () => {
    expect(extractHostWithoutPort("saihospital.localhost:3000")).toBe("saihospital.localhost");
    expect(extractHostWithoutPort("PATILCLINIC.IN")).toBe("patilclinic.in");
    expect(extractHostWithoutPort("evil.com, other.com")).toBeNull();
    expect(extractHostWithoutPort("evil.com:abc")).toBeNull();
    expect(extractHostWithoutPort("[::1]:3000")).toBeNull();
  });
});

describe("CSV injection protection", () => {
  it("prefixes formula-starting cells with single quote", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell("Normal, text")).toBe('"Normal, text"');
  });
});
