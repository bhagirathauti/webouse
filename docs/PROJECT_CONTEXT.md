# Niventra Health (`webouse`) — Project Context & Onboarding Guide

**Repository:** `https://github.com/bhagirathauti/webouse.git` (`master` @ `b5d51a0`)

## 1. What We Are Building
**Niventra Health** is a multi-tenant, no-code SaaS platform where Indian healthcare establishments (hospitals, clinics, dental clinics, pathology labs, and diagnostic centres) can create and publish **fast, mobile-responsive, multilingual single-page websites with searchable INR rate cards** — with zero coding required.

- **Self-service onboarding (ADR-008):** Establishments can sign up, pick a template, fill in details, preview, and publish without waiting in a manual platform approval queue. Optional verification evidence review and moderation suspension remain available under `/platform`.
- **Informational only:** Stores establishment metadata, doctors, facilities, hours, and service charges only — **no EHR/EMR, no patient records**, and no fake statutory/compliance claims.

---

## 2. Tech Stack (Locked)
- **Runtime:** Node.js `>= 22`, `pnpm >= 10`, strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`)
- **Framework:** Next.js 15.5 App Router (Node runtime, React 19) — modular monolith
- **Styling & Forms:** Tailwind CSS v4, shadcn-style UI primitives, Lucide icons, React Hook Form + Zod
- **Database:** PostgreSQL + Drizzle ORM + committed SQL migrations (`src/db/migrations/0000`–`0002`, 37 tables)
- **Auth:** Better Auth (`organization` plugin mapping `organization.id` → `tenant_id`, verified email, password reset, `twoFactor` MFA for staff). Platform staff privileges live separately in `platform_staff` (granted only via CLI `pnpm staff:grant`, never via signup).
- **Background Jobs:** `pg-boss` on the same PostgreSQL instance in a dedicated worker process (`pnpm worker`)
- **Storage / Email / Billing / Cache / Translation:** Adapter pattern in `src/providers/`:
  - **Billing:** Razorpay subscriptions + signed webhooks (`mock` in dev/test only)
  - **Storage:** Cloudflare R2 S3 API (`local` private root in dev/test only)
  - **Email:** SMTP (`local_smtp` / capture in dev/test only)
  - **Cache:** Cloudflare purge (`local` in dev/test only)
  - **Translation:** Self-hosted AI4Bharat IndicTrans2 FastAPI sidecar (`mock` in dev/test only, `disabled` supported)
- **Edge / TLS:** Cloudflare CDN/DNS for platform wildcard + Caddy reverse proxy with private TLS allowlist endpoint for custom domains

---

## 3. Major Features Implemented

### A. 10 Generic Boutique-Editorial Single-Page Templates
Located in `src/lib/templates/index.ts`, `src/components/website/TenantSiteView.tsx`, `src/components/website/SinglePageNav.tsx`, and `src/components/website/FloatingActions.tsx`:
- Every template is **generic** (no hospital/lab lock-in), uses the **exact same `PublicSnapshotV1` contract**, supports **single-page smooth-scroll `#id` navigation**, **3 owner-editable brand colors**, **pulsing red floating Call button (bottom-left)**, and **pulsing green floating WhatsApp button (bottom-right)**.
- Clean editorial design with **zero stat/count clutter** (no `"12 rates"` / `"6 doctors"` cards).

| ID | Template Name | Style | Demo Subdomain |
| --- | --- | --- | --- |
| `clinical-calm` | Travertine Sanctuary | Warm Split | `gem-atelier.localhost:3000/en` |
| `modern-hospital` | Midnight Concierge | Dark Editorial | `gem-meridian.localhost:3000/en` |
| `gentle-care` | Oatmeal Atelier | Organic Soft | `gem-bento.localhost:3000/en` |
| `diagnostic-trust` | Ivory Classic | Heritage | `gem-ledger.localhost:3000/en` |
| `editorial-serif` | Monograph Serif | Editorial Serif | `gem-monograph.localhost:3000/en` |
| `nordic-slate` | Pearl Minimal | Quiet Minimal | `gem-nordic.localhost:3000/en` |
| `emerald-pavilion` | Emerald Pavilion | Botanical Band | `gem-emerald.localhost:3000/en` |
| `sapphire-card` | Coastal Linen | Framed Calm | `gem-sapphire.localhost:3000/en` |
| `plum-atelier` | Bordeaux & Stone | Boutique Split | `gem-plum.localhost:3000/en` |
| `carbon-grid` | Espresso Gallery | Gallery Band | `gem-architectural.localhost:3000/en` |

### B. All 22 Official Indian Languages + English (ADR-009)
- Single source of truth in `src/lib/i18n/locales.ts` (23 locales: `en` + all 22 Eighth Schedule languages: `as`, `bn`, `brx`, `doi`, `gu`, `hi`, `kn`, `ks`, `kok`, `mai`, `ml`, `mni`, `mr`, `ne`, `or`, `pa`, `sa`, `sat`, `sd`, `ta`, `te`, `ur`).
- **Automatic RTL (`dir="rtl"`)** for Urdu (`ur`), Kashmiri (`ks`), and Sindhi (`sd`).
- **Static UI dictionaries:** All 23 files complete in `src/messages/*.json`, loaded via `src/lib/i18n/messages.ts` (with unit tests verifying key parity & `{count}` placeholders).
- **Zero-manual-entry content translation:** Owners enter content in **English** once. `outbox_events` (`kind = "auto_translate"`) triggers `src/modules/translation/index.ts` inside `pnpm worker`.
  - **Per-row `source_hash` caching:** unchanged English strings trigger zero calls.
  - **Protects human overrides:** manual edits set `is_auto_translated = false` and are never overwritten unless forced.
  - **Self-hosted AI4Bharat IndicTrans2 sidecar** ready under `infra/indictrans2/` (MIT license, zero per-char API cost).
  - Dashboard **Profile** tab has a one-click **"Auto-translate all 22 Indian languages"** button. Public navbar automatically switches to a compact native-language dropdown when `> 4` languages are enabled.

### C. Core SaaS Workflows
- Multi-tenant auth, organizations, owner/editor roles, email verification, password reset, staff MFA
- Draft editor for profile, templates/colors, doctors, facilities, hours, rate categories, INR rates (integer paise), CSV import/export
- 15-minute signed draft preview links & immutable revision history with restore-to-draft
- Custom domain TXT verification + TLS allowlist endpoint
- Subscription checkout, grace/expiry worker, signed webhooks, invoices
- Private verification evidence uploads (audited attachment downloads, SVG/HTML rejected, magic-byte & quota checks)
- Abuse reporting, staff moderation/suspension, scoped tenant data export, closure requests
- Demo walkthrough video package in `demo-video/` (H.264 `.mp4` clips + Hindi storyboard/script; raw Playwright WebMs are gitignored)

---

## 4. Non-Negotiable Architecture Rules (see `AGENTS.md`)
1. **Fail closed in production:** `pnpm prod:preflight` and startup reject missing env vars, reused secrets, mock/local providers (`mock`, `local`, `local_smtp`), `LOCAL_STORAGE_ROOT`, or insecure SMTP.
2. **Strict tenant isolation:** Every tenant table has `tenant_id` (and `establishment_id` where scoped) with composite foreign keys. Services require server-derived `AuthContext`.
3. **Immutable public snapshots:** Public sites read exclusively from `site_revisions.snapshot_json` for `published_revision_id`. Draft edits never leak publicly.
4. **Host trust boundary:** Only `APP_URL` serves `/dashboard`, `/platform`, `/login`, `/api/*` (except public abuse/health/public media). Direct requests to `/site-render/*` return `404`.
5. **Cookie isolation:** Host-only auth cookies on the central app hostname (`HttpOnly`, `SameSite=Lax`, `Secure` in prod).
6. **Integer money:** All prices stored as non-negative integer paise (`INR`) — never floats.
7. **Webhook & outbox idempotency:** Raw-body constant-time HMAC verification, durable event deduplication, and `dedupe_key` on `outbox_events`.
8. **Zero secrets in code/logs:** Never commit `.env*` files or print secret values.

---

## 5. Repository Map
- `src/app/` — Next.js routes: `(auth)`, `(dashboard)`, `(marketing)`, `(platform)`, `api/`, and internal `site-render/[siteKey]/`
- `src/modules/` — 13 domain modules: `abuse`, `audit`, `billing`, `content`, `domains`, `establishments`, `exports`, `media`, `notifications`, `publication`, `rates`, `translation`, `verification`
- `src/providers/` — Composition root (`index.ts`) + contracts & adapters for billing, storage, email, DNS, cache, translation
- `src/db/` — Drizzle schema (`schema/`), committed migrations (`migrations/`), `migrate.ts`, `seed.ts`
- `src/worker/` — `pg-boss` worker (`index.ts`) and outbox dispatcher (`outbox.ts`)
- `src/lib/` — `auth/`, `authz/`, `env/`, `i18n/`, `templates/`, `validation/`, `security/`, `logging/`, `cache/`, `clock/`, `errors/`
- `src/components/` — `dashboard/`, `website/`, `ui/`
- `src/messages/` — All 23 locale UI dictionaries (`en.json` + 22 scheduled Indian languages)
- `infra/` — `compose.dev.yaml`, `compose.prod.yaml`, `Caddyfile`, `Dockerfile`, backup/restore scripts, and `indictrans2/` FastAPI Docker sidecar
- `scripts/` — `dev-bootstrap.ts`, `seed-gem-templates.ts`, `enable-all-locales-demos.ts`, `grant-staff.ts`, `prod-preflight.ts`, `reset-dev.ts`, `record-demo-video.mjs`
- `docs/` — `decisions.md` (ADR-001 to ADR-009), `progress.md`, `api.md`, `requirements-traceability.md`, `handoff.md`, `runbooks/operations.md`
- `tests/` — `unit/`, `integration/`, `security/`, `e2e/`, `load/`

---

## 6. Local Setup (Quick Start)

```bash
git clone https://github.com/bhagirathauti/webouse.git
cd webouse
pnpm install --frozen-lockfile
pnpm dev:bootstrap     # creates .env.local, starts local Postgres (Docker or native :5433), migrates & seeds
pnpm dev               # Terminal 1: Next.js dev server on :3000
pnpm worker            # Terminal 2: pg-boss background worker (outbox, billing grace, auto-translate)
```

Useful scripts:
- `pnpm db:migrate` — runs Drizzle migrations + creates `pg-boss` schema/queues + least-privilege `niventra_app` grants
- `pnpm demo:translate-all` — upgrades existing demo sites to all 23 locales and publishes new snapshot revisions
- `pnpm staff:grant -- --email=you@domain.com --role=admin` — grants platform staff role (also `--role=reviewer`)
- `pnpm check` — `lint` + `typecheck` + `test:unit` (currently passing: 5 unit files, 39/39 tests)
- `pnpm build` — production Next.js build
- `pnpm prod:preflight` — fail-closed production env validator

Local synthetic URLs:
- Central App & Dashboard: `http://app.localhost:3000`
- Demo Hospital / Clinic / Lab: `http://saihospital.localhost:3000/en`, `http://patilclinic.localhost:3000/en`, `http://citylab.localhost:3000/en`
- GEM Template Demos (all 10): `http://gem-<slug>.localhost:3000/en` (try `/ta`, `/bn`, `/ur`, `/ks`, `/sd`)
- Seeded dev logins (synthetic only, see `src/db/seed.ts`):
  - Owner A: `owner.alpha@demo.niventra.test` / `DemoPass@12345`
  - Editor A: `editor.alpha@demo.niventra.test` / `DemoPass@12345`
  - Owner B: `owner.beta@demo.niventra.test` / `DemoPass@12345`
  - Staff Admin: `staff.admin@demo.niventra.test` / `StaffPass@12345`

---

## 7. Important Gotchas to Know
- **Windows PowerShell:** `pg-boss` DDL runs strictly in `pnpm db:migrate` under `MIGRATION_DATABASE_URL` (`pnpm worker` uses `migrate: false` because `niventra_app` has DML-only grants).
- **Middleware rewrite rule:** Never overwrite `url.host` inside `src/middleware.ts`'s `buildRewriteUrl()` — keep rewrites internal (`req.nextUrl.clone()`) or Next.js attempts an external DNS lookup on `*.localhost` and returns HTTP 500.
- **Dev origins:** `next.config.ts` sets `allowedDevOrigins: ["*.localhost", "app.localhost", "127.0.0.1"]` so Next.js 15 serves CSS/assets cleanly across tenant subdomains.
- **Local translation provider:** Dev defaults to `TRANSLATION_PROVIDER=mock` (prefixes text like `[தமிழ்] ...`). To enable **real** AI4Bharat IndicTrans2 translations, accept the model license once on Hugging Face, run `infra/indictrans2/` with `HF_TOKEN`, and set `TRANSLATION_PROVIDER=indictrans2` + `INDICTRANS2_URL`.
- **Vitest on Windows:** If running in a restricted temp dir, set `TEMP`/`TMP` to `./tmp`.

---

## 8. Current Status & Open Items
- **Working locally:** Full MVP (P0–P9), 10 editorial templates, self-service publishing, 23-locale i18n with RTL, IndicTrans2 adapter & Docker sidecar, all 13 demo sites upgraded to `rev #2` locally, `pnpm lint` (0 errors), `pnpm typecheck` (0 errors), `pnpm test:unit` (39/39 passing).
- **External/Production launch steps still needed:**
  1. Deploy PostgreSQL, Cloudflare R2 (separate public/private buckets), Cloudflare DNS/purge token, Razorpay live keys/plans/webhooks, authenticated TLS SMTP, Caddy with real domain + ACME.
  2. Deploy the `infra/indictrans2/` Docker sidecar (or set `TRANSLATION_PROVIDER=disabled`) and add real `HF_TOKEN` + bearer key.
  3. Complete founder legal/compliance copy review (`LEGAL_REVIEW_APPROVED=true`).
  4. Run `pnpm test:e2e`, `docker compose config`, `caddy validate`, and backup/restore drills in the target prod/staging environment.
- **Note on local DB test site:** An unapplied local pilot entitlement request for `Rakshaad Hospital Pune` (`rakshaadgrouppune`) is pending if still needed for local testing.
