# Requirements Traceability Matrix

| Req ID | Capability | Status | Key Modules / Routes | Verification |
|---|---|---|---|---|
| R01 | Account creation, verified email, sign-in, reset, secure sessions | Implemented | `src/lib/auth/index.ts`, `/api/auth/[...all]`, `(auth)/*` | Unit (T20), E2E spec (T01) |
| R02 | Org & establishment onboarding; owner/editor roles; tenant isolation | Verified | `src/modules/establishments`, `src/lib/authz`, composite FKs | Integration T02, T03, T04 (passed) |
| R03 | Private verification evidence & platform reviewer queue | Verified | `src/modules/verification`, `/api/establishments/[id]/evidence/[assetId]`, `/platform` | Integration T07, T08 (passed) |
| R04 | Website CMS: branding, contacts, timings, doctors, facilities, media, registration | Verified | `src/modules/content`, `src/modules/media`, `EstablishmentWorkspace.tsx` | Integration T03, T09, T11 (passed) |
| R05 | Rate categories & CRUD, INR paise, units, translations, missing-field checks, CSV import | Verified | `src/modules/rates`, `src/lib/validation` | Unit + Integration T09, T10 (passed) |
| R06 | Public responsive website, accessible EN/MR/HI, rate search/filter, SEO | Verified | `src/app/site-render/[siteKey]/[locale]/*`, `TenantSiteView.tsx`, `RateSearchTable.tsx` | Live smoke probes EN/MR/HI + sitemap (200), E2E+axe spec (T21) |
| R07 | Wildcard subdomains, safe host resolution, custom domain TXT verify & TLS | Verified | `src/middleware.ts`, `src/lib/validation/host-classifier.ts`, `src/modules/domains`, `infra/Caddyfile` | Unit + Security T05, T06 + Integration T17 + Live probes (passed) |
| R08 | Draft/preview/publish/rollback, immutable revisions & audit history | Verified | `src/modules/publication`, `src/modules/audit` | Integration T11, T12, T13 (passed) |
| R09 | Monthly subscriptions, checkout, signed webhooks, reconciliation, invoices, grace | Verified | `src/modules/billing`, `src/providers/billing/{mock,razorpay}.ts` | Unit T25 + Integration T15, T16 (passed) |
| R10 | Platform admin: verification, abuse, domain/billing health, suspension, audit | Verified | `src/modules/abuse`, `src/app/(platform)/platform/page.tsx` | Integration T19 (passed) |
| R11 | Secure media upload, public/private separation, quotas, signed private downloads | Verified | `src/modules/media`, `src/providers/storage/{local,r2}.ts` | Unit + Integration T07 (passed) |
| R12 | Cache safety, pg-boss worker, notifications, backups, observability, prod deploy | Verified | `src/worker/*`, `src/providers/{cache,email}/*`, `infra/*`, `.github/workflows/ci.yml` | Integration T18 + Backup/Restore T22 + Load bench (passed) |
| R13 | Data export, closure request & retention workflow | Verified | `src/modules/exports` | Integration T19 (passed) |
| R14 | Offline demo, provider contracts, prod env template, runbooks & handoff | Verified | `scripts/*`, `docs/*`, `.env.*.example` | Preflight fail-closed T20 + `dev:bootstrap` (passed) |
