# Niventra Health API Reference

All endpoints return a consistent JSON envelope:
- Success: `{ "data": <payload> }` with `Cache-Control: no-store`.
- Error: `{ "error": { "code": "CODE", "message": "Human readable", "fieldErrors": {...}, "requestId": "uuid" } }`.

## Authentication & CSRF
- Session auth handled by Better Auth at `/api/auth/[...all]`.
- Auth cookies are host-only to `APP_URL`, `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- State-changing browser endpoints reject cross-origin `Origin` / `Sec-Fetch-Site: cross-site` headers.

## Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health/live` | Public | Minimal liveness check (no secrets) |
| GET | `/api/health/ready` | Public | Database & migration readiness check |
| GET/POST | `/api/auth/[...all]` | Public | Better Auth signup, signin, verify email, reset password, MFA |
| GET/POST | `/api/organisations` | Session | List or create organisations (creator becomes `owner`) |
| GET/POST | `/api/organisations/:orgId/establishments` | Member / Owner | List or create establishment draft |
| GET/PATCH | `/api/establishments/:id` | Member | Get establishment + publish checklist; update profile with `expectedDraftVersion` (409 on conflict) |
| PUT | `/api/establishments/:id/translations` | Member | Upsert approved EN/MR/HI translation |
| PATCH | `/api/establishments/:id/settings` | Member | Branding color, logos, enabled locales |
| PUT | `/api/establishments/:id/hours` | Member | Replace 7-day operating hours |
| POST | `/api/establishments/:id/verification` | Owner | Submit private evidence asset IDs + attestation |
| GET/POST | `/api/establishments/:id/rate-categories` | Member | List or create rate categories |
| DELETE | `/api/establishments/:id/rate-categories/:categoryId` | Member | Delete empty rate category |
| GET/POST | `/api/establishments/:id/rates` | Member | List or create INR paise rates |
| PATCH/DELETE | `/api/establishments/:id/rates/:rateId` | Member | Edit or archive rate |
| GET | `/api/establishments/:id/rates/export` | Member | Formula-safe CSV download |
| POST | `/api/establishments/:id/rates/import/preview` | Member | Validate CSV (<=500 rows, <=1 MiB), issue preview token |
| POST | `/api/establishments/:id/rates/import/commit` | Member | Atomic import with preview token + `expectedDraftVersion` |
| GET/POST | `/api/establishments/:id/doctors` | Member | List or create doctor profiles |
| PATCH/DELETE | `/api/establishments/:id/doctors/:doctorId` | Member | Edit or archive doctor |
| GET/POST | `/api/establishments/:id/facilities` | Member | List or create facilities |
| GET/POST | `/api/establishments/:id/media/upload-intent` | Member | List assets or create quota-checked upload intent |
| POST | `/api/establishments/:id/media/:assetId/complete` | Member | Validate magic bytes, reject SVG/HTML, re-encode via `sharp` |
| DELETE | `/api/establishments/:id/media/:assetId` | Member | Soft-delete (blocked if used by active revision) |
| GET | `/api/establishments/:id/evidence/:assetId` | Owner / Staff | Audited private attachment download |
| POST | `/api/establishments/:id/preview` | Member | Generate 15-min expiring draft preview token |
| POST | `/api/establishments/:id/publish` | Member | Atomic snapshot revision + outbox purge/email |
| POST | `/api/establishments/:id/unpublish` | Member | Unpublish and enqueue cache purge |
| GET | `/api/establishments/:id/revisions` | Member | List immutable revisions |
| POST | `/api/establishments/:id/revisions/:revision/restore` | Member | Copy historical snapshot into new draft |
| GET/POST | `/api/establishments/:id/domains` | Owner | List or initiate custom domain TXT challenge |
| POST | `/api/establishments/:id/domains/:domainId/verify` | Owner | Validate TXT + CNAME/A routing |
| PATCH | `/api/establishments/:id/domains/:domainId/primary` | Owner | Switch canonical primary domain |
| DELETE | `/api/establishments/:id/domains/:domainId` | Owner | Detach custom domain (7-day cooldown, subdomain fallback) |
| GET | `/api/establishments/:id/subscriptions` | Owner | Current subscription + invoices |
| POST | `/api/establishments/:id/subscriptions/checkout` | Owner | Idempotent server-priced checkout |
| POST | `/api/establishments/:id/subscriptions/cancel` | Owner | Cancel at end of paid period |
| GET | `/api/establishments/:id/invoices` | Owner | List establishment invoices |
| POST | `/api/webhooks/razorpay` | HMAC | Raw-body HMAC verification, durable dedupe & reconciliation |
| GET | `/api/establishments/:id/export` | Owner | Versioned scoped JSON export |
| POST | `/api/establishments/:id/closure` | Owner | Request closure (immediate unpublish + retention review) |
| GET | `/api/platform/overview` | Staff (MFA in prod) | Verification queue, abuse reports, webhooks, outbox, audits |
| POST | `/api/platform/verification/:id/decision` | Staff (MFA in prod) | Approve/reject/expire/suspend verification |
| POST | `/api/platform/establishments/:id/suspend` | Admin (MFA in prod) | Suspend site + enqueue cache purge |
| POST | `/api/platform/establishments/:id/reinstate` | Admin (MFA in prod) | Reinstate to unpublished pending review |
| POST | `/api/site-abuse` | Public (Rate-limited) | Submit minimal abuse report |
| GET | `/api/internal/tls-authorize` | Private Secret | Caddy on-demand TLS allowlist (blocked externally) |
