import { z } from "zod";
import { LOCALES, getLocaleMeta, type Locale } from "@/lib/i18n/locales";

export { LOCALES, type Locale };

export const ESTABLISHMENT_TYPES = [
  "hospital",
  "clinic",
  "dental_clinic",
  "pathology_lab",
  "diagnostic_centre",
] as const;
export type EstablishmentType = (typeof ESTABLISHMENT_TYPES)[number];

export const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "api",
  "admin",
  "auth",
  "mail",
  "support",
  "static",
  "assets",
  "billing",
  "platform",
  "internal",
  "edge",
  "media",
  "cdn",
  "status",
  "docs",
  "help",
  "legal",
  "webhooks",
  "site-render",
]);

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Slug must be at least 3 characters")
  .max(63, "Slug must be at most 63 characters")
  .regex(SLUG_RE, "Use only lowercase letters, numbers, and hyphens (cannot start or end with a hyphen)")
  .refine((s) => !RESERVED_SUBDOMAINS.has(s), "This subdomain name is reserved");

export function normalizeSlug(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidSlug(raw: string): boolean {
  return slugSchema.safeParse(raw).success;
}

const IPV4_RE = /^(\d{1,3}\.){3}\d{1,3}$/;
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function normalizeHostname(
  raw: string,
  options?: { allowLocalhost?: boolean }
): { ok: true; hostname: string } | { ok: false; reason: string } {
  const allowLocalhost = options?.allowLocalhost ?? false;
  if (!raw || typeof raw !== "string") {
    return { ok: false, reason: "Hostname is required" };
  }

  let candidate = raw.trim().toLowerCase();

  // Reject schemes, paths, queries, whitespace, userinfo
  if (/[\s/?#@\\]/.test(candidate)) {
    return { ok: false, reason: "Hostname must not include protocol, path, or special characters" };
  }

  // Strip port only if explicitly numeric and allowed? Plan says reject ports for custom domains
  if (candidate.includes(":")) {
    return { ok: false, reason: "Hostname must not include a port or IPv6 literal" };
  }

  // Strip single trailing dot (FQDN form)
  if (candidate.endsWith(".")) {
    candidate = candidate.slice(0, -1);
  }

  if (candidate.length === 0 || candidate.length > 253) {
    return { ok: false, reason: "Hostname length is invalid" };
  }

  // Reject IPv4 literals
  if (IPV4_RE.test(candidate)) {
    return { ok: false, reason: "IP addresses are not permitted as hostnames" };
  }

  // Use URL parser for IDNA/ASCII punycode normalization
  let asciiHost: string;
  try {
    asciiHost = new URL(`http://${candidate}`).hostname.toLowerCase();
  } catch {
    return { ok: false, reason: "Hostname is malformed" };
  }

  if (asciiHost.endsWith(".")) {
    asciiHost = asciiHost.slice(0, -1);
  }

  if (asciiHost === "localhost" || asciiHost.endsWith(".localhost")) {
    if (!allowLocalhost) {
      return { ok: false, reason: "Localhost domains are not permitted" };
    }
  } else if (
    asciiHost.endsWith(".local") ||
    asciiHost.endsWith(".internal") ||
    asciiHost.endsWith(".arpa")
  ) {
    return { ok: false, reason: "Internal or reserved domains are not permitted" };
  }

  const labels = asciiHost.split(".");
  if (labels.length < 2) {
    return { ok: false, reason: "Hostname must contain a domain and TLD" };
  }
  for (const label of labels) {
    if (!LABEL_RE.test(label)) {
      return { ok: false, reason: `Invalid hostname label: ${label}` };
    }
  }

  return { ok: true, hostname: asciiHost };
}

/**
 * Strip port from an incoming HTTP Host header safely for tenant lookup.
 */
export function extractHostWithoutPort(hostHeader: string | null | undefined): string | null {
  if (!hostHeader) return null;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed || /[\s/?#@\\,]/.test(trimmed)) return null;
  // Bracketed IPv6 rejected
  if (trimmed.startsWith("[")) return null;
  const colonIdx = trimmed.indexOf(":");
  const hostOnly = colonIdx >= 0 ? trimmed.slice(0, colonIdx) : trimmed;
  if (colonIdx >= 0) {
    const portPart = trimmed.slice(colonIdx + 1);
    if (!/^\d{1,5}$/.test(portPart)) return null;
  }
  return hostOnly.endsWith(".") ? hostOnly.slice(0, -1) : hostOnly;
}

/**
 * Parse a decimal INR string (e.g. "250", "99.50") strictly into integer paise.
 * Rejects negative values, >2 decimal places, scientific notation, NaN, or overflow.
 */
export function parseInrToPaise(input: string | number): number {
  const str = typeof input === "number" ? String(input) : input.trim();
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(str)) {
    throw new Error("Enter a valid non-negative INR amount with at most 2 decimal places");
  }
  const [rupeesPart, paisePart = ""] = str.split(".");
  const rupees = Number.parseInt(rupeesPart ?? "0", 10);
  const paise = Number.parseInt(paisePart.padEnd(2, "0"), 10);
  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error("Amount is out of supported range");
  }
  return total;
}

export function formatPaiseToInr(paise: number, locale: Locale = "en"): string {
  const rupees = paise / 100;
  const intlLocale = getLocaleMeta(locale).intlTag;
  try {
    return new Intl.NumberFormat(intlLocale, {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(rupees);
  } catch {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(rupees);
  }
}

/**
 * Prevent spreadsheet formula injection on CSV exports (OWASP).
 */
export function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const safeExternalUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((val) => {
    if (!val) return true;
    try {
      const u = new URL(val);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "Only http:// or https:// URLs are allowed");

export const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code like #0f766e");

export const phoneSchema = z
  .string()
  .trim()
  .min(7, "Phone number is too short")
  .max(20, "Phone number is too long")
  .regex(/^[0-9+\-\s()]+$/, "Invalid phone number characters");

export const localeSchema = z.enum(LOCALES);
export const establishmentTypeSchema = z.enum(ESTABLISHMENT_TYPES);

export const ratePriceSchema = z
  .object({
    priceType: z.enum(["fixed", "range", "free", "contact"]),
    amountMinPaise: z.number().int().min(0).nullable(),
    amountMaxPaise: z.number().int().min(0).nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.priceType === "fixed") {
      if (data.amountMinPaise === null || data.amountMinPaise < 0) {
        ctx.addIssue({ code: "custom", path: ["amountMinPaise"], message: "Fixed price requires a non-negative amount" });
      }
      if (data.amountMaxPaise !== null && data.amountMaxPaise !== data.amountMinPaise) {
        ctx.addIssue({ code: "custom", path: ["amountMaxPaise"], message: "Fixed price cannot have a different maximum" });
      }
    } else if (data.priceType === "range") {
      if (data.amountMinPaise === null || data.amountMaxPaise === null) {
        ctx.addIssue({ code: "custom", path: ["amountMinPaise"], message: "Range price requires both min and max" });
      } else if (data.amountMaxPaise < data.amountMinPaise) {
        ctx.addIssue({ code: "custom", path: ["amountMaxPaise"], message: "Maximum must be greater than or equal to minimum" });
      }
    } else if (data.priceType === "free") {
      if ((data.amountMinPaise ?? 0) !== 0 || (data.amountMaxPaise ?? 0) !== 0) {
        ctx.addIssue({ code: "custom", path: ["amountMinPaise"], message: "Free price must have zero amount" });
      }
    }
  });
