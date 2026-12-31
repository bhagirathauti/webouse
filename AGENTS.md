# AGENTS.md — Niventra Health Invariants

This file summarizes the non-negotiable architectural, security, and operational invariants from [plan.md](./plan.md).

## Stack (Locked)
- **Runtime**: Node.js >= 22 LTS, pnpm >= 10, strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`).
- **Web App**: Next.js 15 App Router (Node runtime, React 19), modular monolith.
- **UI**: Tailwind CSS v4, shadcn/ui-style primitives, Lucide icons, React Hook Form + Zod.
- **i18n**: Explicit locale routes across English + all 22 Eighth Schedule Indian languages (`src/lib/i18n/locales.ts`, RTL for `ur`, `ks`, `sd`); DB-stored translations populated asynchronously via self-hosted AI4Bharat IndicTrans2 sidecar (`pg-boss` worker, `mock` only in dev/test, never runtime machine translation on visitor requests). See ADR-009.
- **Database**: PostgreSQL + Drizzle ORM + committed SQL migrations (`src/db/migrations`).
- **Auth**: Better Auth with organization plugin, verified email, sessions, password reset, staff MFA (`twoFactor` plugin).
- **Storage**: Cloudflare R2 (S3 API) in production; local filesystem adapter strictly under private root in dev/test.
- **Jobs**: `pg-boss` on the same PostgreSQL instance in a dedicated worker process (`pnpm worker`).
- **Email**: SMTP adapter; Mailpit or local capture in dev/test.
- **Payments**: Razorpay subscriptions + signed webhooks; deterministic mock gateway strictly in dev/test.
- **Edge/TLS**: Cloudflare CDN/DNS for platform wildcard + Caddy reverse proxy with private TLS allowlist endpoint for custom domains.

## Non-Negotiable Invariants
1. **Fail closed in production**: Production startup and `pnpm prod:preflight` reject missing required env vars, reused secrets, mock providers (`mock`, `local`, `local_smtp`), `LOCAL_STORAGE_ROOT`, or insecure SMTP.
2. **Tenant isolation**: Every tenant-owned table has `tenant_id` (and `establishment_id` where scoped) with composite foreign keys enforcing same-tenant references. Service functions require a server-derived `AuthContext`. Never expose naked `findById` on tenant data.
3. **Immutable public snapshots**: Public websites read exclusively from `site_revisions.snapshot_json` for the establishment's active `published_revision_id`. Draft edits never leak into public HTML, metadata, or cache.
4. **No public private-evidence URLs**: Verification documents are stored privately, downloaded only via owner/reviewer-authorized audited routes as attachments (`Content-Disposition: attachment`). SVG/HTML uploads are rejected. Magic bytes, size, and transactional quotas are enforced.
5. **Host trust boundary**: Only central `APP_URL` host serves `/dashboard`, `/platform`, `/login`, `/api/*` (except public site abuse/health/webhooks). Unknown, reserved, disconnected, or suspended hosts return neutral non-indexable 404/status responses. Direct requests to internal site-render route segments are denied externally.
6. **Cookie isolation**: Auth cookies are host-only to the central app hostname (`HttpOnly`, `SameSite=Lax`, `Secure` in production). No wildcard cookie across tenant subdomains.
7. **Integer money**: All currency values are stored as non-negative integer paise (`INR`). Never use floating-point arithmetic for prices or billing.
8. **Webhook & outbox idempotency**: Verify raw-body HMAC signatures in constant time before JSON parsing. Dedupe webhook events durably (`provider + external_event_id`). Reconcile authoritative state; never extend entitlement from late/stale events. Outbox events deduplicate by `dedupe_key`.
9. **No patient records or fake compliance**: Store establishment metadata only (no EHR/EMR, no patient info). Do not claim statutory compliance, government approval, or guaranteed accreditation.
10. **Synthetic demo data only**: Seed data uses fictional hospitals/clinics/labs and clearly marks demo mode.
11. **Zero secrets in code/logs**: Never hardcode credentials, print secret values in preflight/logs, or commit `.env*` files.
12. **Honest status reporting**: Record actual command results in `docs/progress.md`. Distinguish passed, failed, blocked, and external-only launch steps.
