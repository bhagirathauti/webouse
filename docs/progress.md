# Niventra Health — Progress Tracker

## Phase Status

| Phase | Title | Status | Notes |
|---|---|---|---|
| P0 | Repository, contracts & dev rules | Done | Next.js 15, strict TS, Tailwind v4, Drizzle, Better Auth, pg-boss, Zod env, provider interfaces |
| P1 | Database, auth, isolation, host resolver | Done | 37 tables, composite tenant FKs, clean migration `0000_cloudy_spot.sql`, Better Auth org+2FA, Edge-safe host middleware |
| P2 | Establishment onboarding, media & verification | Done | Quota-checked upload intent, magic-byte & SVG/HTML rejection, sharp WebP re-encoding, audited private evidence downloads, review queue |
| P3 | Rates, translations, doctors, facilities, CMS | Done | Integer paise INR, fixed/range/free validation, EN/MR/HI explicit translations, formula-safe CSV export, atomic CSV preview/commit |
| P4 | Public site, preview, revisions & cache | Done | Shared responsive EN/MR/HI renderer, rate search/filter, 15m preview tokens, immutable JSONB snapshots, rollback, pg-boss outbox |
| P5 | Subscription billing & webhooks | Done | Mock + Razorpay adapters, idempotent checkout, raw-body HMAC verify, durable dedupe, stale-snapshot guard, cancel/grace expiry |
| P6 | Custom domains, Caddy TLS & DNS health | Done | TXT challenge, routing check, primary canonical switch, detach cooldown, private Caddy TLS allowlist, `infra/Caddyfile` |
| P7 | Platform ops, emails, exports & legal | Done | Staff console, abuse reports, suspension/reinstatement, SMTP/Mailpit/memory adapters, JSON export, closure retention hold, draft legal pages |
| P8 | Prod packaging, backup, CI, security & a11y | Done | `infra/Dockerfile`, `infra/compose.prod.yaml`, backup/restore scripts, GitHub Actions CI, load benchmark, axe E2E suite |
| P9 | Final E2E demo & handoff | Done | Live multi-host verification passed, docs/handoff complete, local release candidate ready |

## Actual Gate & Test Results (2026-12-25)

| Check / Command | Status | Result |
|---|---|---|
| `pnpm typecheck` | **Passed** | Exit 0 (0 errors) |
| `pnpm lint` | **Passed** | Exit 0 (0 errors, 0 warnings) |
| `pnpm test:unit` | **Passed** | 4 files, **30 / 30 passed** (`env`, `validation`, `security`, `providers`) |
| `pnpm test:security` | **Passed** | 1 file, **5 / 5 passed** (direct `/site-render/*` block, reserved subdomains, tenant central-route block, TLS allowlist auth, prod mock-complete block) |
| `pnpm test:integration` | **Passed** | 1 file, **6 / 6 passed** on real PostgreSQL 18 (T02–T19 full lifecycle) |
| `pnpm prod:preflight -- --env-file=.env.example` | **Passed (fails closed)** | Exit 1 (`APP_ENV must be 'production'`) |
| `pnpm prod:preflight -- --env-file=.env.production.example` | **Passed (fails closed)** | Exit 1 (24 missing/placeholder vars listed, zero secret values printed) |
| `pnpm build` | **Passed** | Exit 0 (66 routes compiled, Edge middleware 48.4 kB, 0 warnings) |
| `pnpm dev:bootstrap` | **Passed** | Native PG 18 fallback cluster created, migrated (37 tables), seeded 2 orgs / 4 users / 3 published sites |
| Backup & Restore Drill (T22) | **Passed** | `pg_dump` -> disposable `niventra_restore_test`: `establishments=7 site_revisions=4` |
| Live Multi-Host Smoke Probes | **Passed** | `health/live` 200, `health/ready` 200, `marketing/` 200, `saihospital/en` 200, `saihospital/mr/rates` 200, `saihospital/hi/rates` 200, `saihospital/sitemap.xml` 200, `patilclinic/en` 200, `citylab/en` 200, `unknown-host` 404, `direct-internal` 404, `reserved-admin` 404, `tenant-dashboard-block` 404; cross-host leak check: `sai_leaks_lab=False`, `lab_leaks_sai=False` |
| Load Benchmark (`tests/load/public-site.mjs`) | **Passed** | 100 uncached SSR req, concurrency 10, **0 errors**, p50 = **296.6 ms**, p95 = **730.0 ms** (<800 ms target), p99 = 836.1 ms, 28.7 RPS |
| `pnpm test:e2e` (Playwright + axe) | **Blocked (external browser download)** | Test spec authored at `tests/e2e/app.spec.ts`; headless Chromium binary not installed in this environment. Runs in CI (`playwright install --with-deps chromium`). |
| `docker compose config --quiet` | **Blocked (daemon unavailable)** | Docker CLI `29.3.1` installed; Docker Desktop engine not running locally. |
| Caddy config validate (`caddy validate`) | **Blocked (binary unavailable)** | `caddy` binary not installed locally; `infra/Caddyfile` authored for Linux container validation. |
| Live Razorpay / R2 / Cloudflare / SMTP / ACME | **External-only (founder)** | Production adapters implemented & unit-tested with HTTP fixtures; live credentials intentionally not requested. |
