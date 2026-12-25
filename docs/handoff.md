# Niventra Health — Final Engineering Handoff

## 1. Summary
Niventra Health is implemented end-to-end as a production-configurable, multi-tenant healthcare establishment website and rate-card publishing SaaS on Next.js 15 App Router, React 19, strict TypeScript, Tailwind CSS v4, PostgreSQL + Drizzle ORM, Better Auth (`organization` + `twoFactor`), and `pg-boss`.

**Local MVP status:** Complete and verified against real PostgreSQL 18.
**Production status:** Conditionally ready pending unavoidable founder external setup (live provider credentials, DNS, ACME staging smoke, KYC, legal review).

## 2. Architecture Highlights
- **Modular monolith:** Business logic isolated in `src/modules/{auth,establishments,verification,content,rates,media,publication,domains,billing,exports,abuse,audit,notifications}`.
- **Database & Tenant Isolation:** 37 PostgreSQL tables generated in `src/db/migrations/0000_cloudy_spot.sql` with composite unique constraints and composite foreign keys (`(tenant_id, establishment_id)` / `(tenant_id, id)`) enforcing same-tenant integrity at the database level.
- **Host Trust Boundary:** Pure Edge-safe `src/lib/validation/host-classifier.ts` + `src/middleware.ts` separates central `APP_URL` from tenant websites, blocks direct external access to `/site-render/*` with 404 (internal rewrite guarded by `INTERNAL_TLS_AUTH_SECRET`), blocks reserved subdomains, and blocks central dashboard/auth/API routes on tenant domains.
- **Immutable Published Snapshots:** Public sites render exclusively from `site_revisions.snapshot_json`. Draft edits never leak. Rollback copies a historical snapshot into draft without mutating history.
- **Fail-Closed Composition Root:** `src/lib/env/index.ts` + `src/providers/index.ts` + `pnpm prod:preflight` refuse startup in production if any required variable is missing, placeholder, reused across secrets, or selects a mock/local provider.

## 3. Exact Verification Commands & Actual Results

```bash
pnpm typecheck                                         # PASSED (0 errors)
pnpm lint                                              # PASSED (0 errors, 0 warnings)
pnpm test:unit                                         # PASSED (4 files, 30/30 tests)
pnpm test:security                                     # PASSED (1 file, 5/5 tests)
pnpm test:integration                                  # PASSED (1 file, 6/6 tests on PostgreSQL 18)
pnpm prod:preflight -- --env-file=.env.example         # PASSED fail-closed (exit 1)
pnpm prod:preflight -- --env-file=.env.production.example # PASSED fail-closed (exit 1, values redacted)
pnpm build                                             # PASSED (66 routes, Edge middleware 48.4 kB)
```

### Live Local Verification Results
- **Database Bootstrap (`pnpm dev:bootstrap`):** Created local PostgreSQL 18 cluster in `.local-pgdata` (port 5433) automatically because Docker daemon was unavailable; applied migrations (37 tables) and seeded 2 organisations, 4 demo users, and 3 published synthetic sites.
- **Backup & Restore Drill (T22):** `pg_dump` restored cleanly into disposable database `niventra_restore_test` (`establishments=7`, `site_revisions=4`), then dropped.
- **Live Multi-Host Probes (Production `next start`):**
  - `GET /api/health/live` (app host) → `200`
  - `GET /api/health/ready` (app host) → `200`
  - `GET /` (app host) → `200`
  - `GET /en`, `/mr/rates`, `/hi/rates`, `/sitemap.xml` (`saihospital.localhost`) → `200`
  - `GET /en` (`patilclinic.localhost`) → `200`
  - `GET /en` (`citylab.localhost`) → `200`
  - `GET /en` (`doesnotexist.localhost`) → `404`
  - `GET /site-render/saihospital.localhost/en` (direct external) → `404`
  - `GET /en` (`admin.localhost`) → `404`
  - `GET /dashboard` (`saihospital.localhost`) → `404`
  - **Isolation check:** `sai_has_sai=True`, `sai_leaks_lab=False`, `lab_has_lab=True`, `lab_leaks_sai=False`.
- **Origin Load Benchmark (`node tests/load/public-site.mjs http://127.0.0.1:3000 saihospital.localhost:3000 100 10`):**
  - 100 uncached SSR requests, concurrency 10, **0 errors**, **28.7 RPS**, **p50 = 296.6 ms**, **p95 = 730.0 ms** (target < 800 ms), **p99 = 836.1 ms**. *(Measured on local Windows dev machine with native PostgreSQL 18; not a production capacity guarantee.)*

### Blocked / External Checks (Honest Status)
- **`pnpm test:e2e` (Playwright + axe-core):** Test suite is committed at `tests/e2e/app.spec.ts`, but Chromium browser binaries are not installed in this environment. Runs in `.github/workflows/ci.yml` via `pnpm exec playwright install --with-deps chromium`.
- **`docker compose config --quiet` & container build:** Docker Desktop daemon is not running locally. Files `infra/Dockerfile` and `infra/compose.prod.yaml` are committed and ready.
- **`caddy validate`:** `caddy` binary is not installed locally. `infra/Caddyfile` is committed with private TLS allowlist protection.
- **Live external providers:** Razorpay live/test API, Cloudflare R2 buckets, Cloudflare cache purge, real SMTP TLS delivery, real custom-domain DNS/ACME issuance remain founder launch steps.

## 4. Local Setup & Demo Credentials

```bash
pnpm install --frozen-lockfile
pnpm dev:bootstrap
pnpm dev
# Second terminal:
pnpm worker
```

| Role | Email | Password (Dev Seed Only) |
|---|---|---|
| Demo Owner A (`saihospital`) | `owner.alpha@demo.niventra.test` | `DemoPass@12345` |
| Demo Editor A (`saihospital`) | `editor.alpha@demo.niventra.test` | `DemoPass@12345` |
| Demo Owner B (`patilclinic`, `citylab`) | `owner.beta@demo.niventra.test` | `DemoPass@12345` |
| Demo Staff Admin (`/platform`) | `staff.admin@demo.niventra.test` | `StaffPass@12345` |

Demo URLs:
- `http://app.localhost:3000` (Marketing, Auth, Dashboard, Platform Admin)
- `http://saihospital.localhost:3000/en` (Hospital)
- `http://patilclinic.localhost:3000/en` (Clinic)
- `http://citylab.localhost:3000/en` (Pathology Lab)

## 5. Production Deployment Commands

```bash
cp .env.production.example .env.production
# Fill real secrets and provider credentials (do not commit .env.production)
pnpm prod:preflight -- --env-file=.env.production
docker compose --env-file .env.production -f infra/compose.prod.yaml config --quiet
# Backup before migrating, then run migrations and start services:
docker compose --env-file .env.production -f infra/compose.prod.yaml up -d --build
# Grant first platform admin after creating & verifying user + enabling MFA:
pnpm staff:grant -- --email=ops@YOUR-DOMAIN.in --role=admin
```

## 6. Environment Variable Contract
See `.env.example` (local dev) and `.env.production.example` (production template). **No secret values are stored in code or docs.**

- **Core:** `NODE_ENV`, `APP_ENV`, `APP_URL`, `PUBLIC_BASE_DOMAIN`, `TRUSTED_PROXY`, `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `PREVIEW_TOKEN_SECRET`, `INTERNAL_TLS_AUTH_SECRET`, `BACKUP_ENCRYPTION_KEY`, `PLATFORM_LEGAL_NAME`, `PLATFORM_SUPPORT_EMAIL`, `LEGAL_REVIEW_APPROVED`.
- **Pricing & Quotas:** `BILLING_MONTHLY_PRICE_PAISE` (`9900`), `BILLING_ANNUAL_PRICE_PAISE` (`99900`), `BILLING_ANNUAL_ENABLED` (`false`), `BILLING_GRACE_DAYS` (`15`), `MAX_PUBLIC_MEDIA_BYTES` (`10485760`), `MAX_EVIDENCE_BYTES` (`20971520`), `UPLOAD_SCAN_REQUIRED` (`true` in prod), `PILOT_ENTITLEMENTS_ENABLED` (`false` in prod).
- **Billing (`razorpay` in prod):** `BILLING_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_MONTHLY_PLAN_ID`, `RAZORPAY_ANNUAL_PLAN_ID` (if annual enabled), `NEXT_PUBLIC_RAZORPAY_KEY_ID`.
- **Storage (`r2` in prod):** `STORAGE_PROVIDER`, `R2_ACCOUNT_ID`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BASE_URL`, `R2_REGION` (`LOCAL_STORAGE_ROOT` must be empty in prod).
- **Cache/CDN:** `CACHE_PROVIDER` (`cloudflare` or `none_origin_only`), `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_API_TOKEN`, `CUSTOM_DOMAIN_TARGET`.
- **Email (`smtp` TLS in prod):** `EMAIL_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE` (`true`), `EMAIL_FROM`.
- **TLS & Ops:** `ACME_EMAIL`, `ACME_CA` (start with `staging`), `BACKUP_STORAGE_TARGET`, `LOG_LEVEL`, `JOB_CONCURRENCY`, `RATE_LIMIT_MAX_PER_MIN`, `PROVIDER_TIMEOUT_MS`, `RETENTION_DAYS_CLOSED`.

## 7. Known Limitations & Founder-Only Launch Checklist
- **Antivirus scanning for private PDFs:** When `UPLOAD_SCAN_REQUIRED=true`, uploaded evidence lands in `quarantined` status awaiting an external AV scanner hook (or audited manual reviewer handling).
- **Rate limiter:** Single-node in-memory sliding window limiter suitable for single-VPS MVP; move to PostgreSQL/edge rate limiting when horizontally scaling.
- **Cost & Scaling Assumptions:** Estimated initial VPS target is 2 vCPU / 8 GB RAM (~₹1,500–2,000/month plus domain, R2 storage, SMTP, and taxes — verify live provider pricing). Scale when CPU >70%, p95 origin >800 ms, or worker backlog >100 jobs.
- **Founder External Launch Steps:** Legal/regulatory review (clinical establishment rules, GST, privacy/refund/disclosure policies), VPS + domain purchase, Cloudflare wildcard + R2 buckets + narrow purge token, Razorpay KYC + plans + webhooks, authenticated SMTP + SPF/DKIM/DMARC, staging ACME smoke test, first admin provisioning + staff MFA, and controlled pilot with 10–20 establishments.
