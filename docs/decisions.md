# Architecture Decision Records (ADRs)

## ADR-001: Modular Monolith on Next.js App Router + PostgreSQL
- **Status**: Accepted
- **Context**: Single VPS deployment target (2 vCPU / 8 GB RAM), low initial ops overhead, multi-tenant website + SaaS dashboard.
- **Decision**: Use a single Next.js 15 App Router application (Node runtime) with domain modules under `src/modules/*`, one PostgreSQL database, and a dedicated `pg-boss` worker process running from the same codebase.
- **Consequences**: No Redis, Elasticsearch, or microservices required. Clear module boundaries allow future extraction only if warranted by real load.

## ADR-002: Drizzle ORM + Composite Tenant Foreign Keys
- **Status**: Accepted
- **Context**: Strict multi-tenant isolation required; plan locks Drizzle ORM with committed SQL migrations.
- **Decision**: Use Drizzle ORM with `drizzle-kit` SQL migrations. Every tenant-owned table includes `tenant_id` (and `establishment_id` where applicable), and child tables reference parents via composite foreign keys `(tenant_id, parent_id)` or `(tenant_id, establishment_id, parent_id)` backed by unique constraints.
- **Consequences**: Cross-tenant references are impossible at the database level even if an application query has a bug.

## ADR-003: Better Auth for Identity, Organizations & Staff MFA
- **Status**: Accepted
- **Context**: Need secure email verification, password reset, org/member roles (`owner`, `editor`), host-only sessions, and MFA for platform staff.
- **Decision**: Mount Better Auth at `/api/auth/[...all]` with its Drizzle adapter, `organization` plugin (mapping `organization.id` to `tenant_id`), and `twoFactor` plugin for staff MFA. Platform staff privileges live in a separate `platform_staff` table managed only by operator CLI (`pnpm staff:grant`), never via signup.
- **Consequences**: No parallel auth state; host-only cookies prevent leaking sessions to customer websites.

## ADR-004: Internal Routable Segment for Multi-Tenant Site Rendering
- **Status**: Accepted
- **Context**: Next.js App Router ignores `_sites` folders because leading underscores denote private folders.
- **Decision**: Use `/site-render/[siteKey]/[locale]/...` (a routable internal segment) rewritten exclusively by `src/middleware.ts` after host validation. Direct external requests to `/site-render/*` are blocked with 404 in middleware and verified by tests.
- **Consequences**: Clean separation between central app routes and public tenant websites without exposing internal route paths.

## ADR-005: Immutable Published Snapshots
- **Status**: Accepted
- **Context**: Draft edits, unapproved translations, or private verification documents must never leak to public sites.
- **Decision**: Publishing validates all prerequisites inside a DB transaction, builds a whitelisted typed JSONB snapshot (`site_revisions.snapshot_json`) with canonical SHA-256 hash, updates `establishments.published_revision_id`, and writes outbox events in the same transaction.
- **Consequences**: Public renderer only reads `site_revisions`; rollback copies an older snapshot into draft and republishes as a new revision.

## ADR-006: Fail-Closed Composition Root for Providers
- **Status**: Accepted
- **Context**: Autonomous development cannot use live Razorpay, R2, Cloudflare, or SMTP credentials, yet production must never run mock providers.
- **Decision**: Define typed provider interfaces (`BillingProvider`, `StorageProvider`, `EmailProvider`, `DnsResolver`, `CacheInvalidator`, `Clock`). Resolve implementations once in `src/providers/index.ts` based on Zod-validated env config. Production mode explicitly throws on mock/local selections or missing credentials.
- **Consequences**: Deterministic local dev/tests and strict production safety.

## ADR-007: Local PostgreSQL Cluster Fallback for Sandbox Bootstrap
- **Status**: Accepted
- **Context**: Local environments may have Docker Compose or native PostgreSQL binaries installed without Docker socket access.
- **Decision**: Provide `infra/compose.dev.yaml` as the reference container environment and support native PostgreSQL (`initdb`/`pg_ctl` into `.local-pgdata` on port 5433) automatically in `pnpm dev:bootstrap` when Docker is unavailable or not configured.
- **Consequences**: Reliable one-command bootstrap and real PostgreSQL integration tests in both Docker and native environments.

## ADR-008: Self-Service Publishing Without Mandatory Platform Approval
- **Status**: Accepted
- **Context**: Founder decided onboarding should be fully self-service ("anyone can come and make a website for their establishment here") without waiting in a manual platform approval queue before publishing.
- **Decision**: Removed the `VERIFICATION_REQUIRED` blocker from `evaluatePublishChecklist()` in `src/modules/publication/index.ts`. Verification evidence upload and `/platform` review remain available as optional workflows, and emergency moderation suspension (`siteState === "suspended"` or `verificationState === "suspended"`) still blocks publishing.
- **Consequences**: Establishments can create, preview, subscribe, and publish immediately; abuse reports and audited suspension remain available to moderate misuse.

## ADR-009: Async Auto-Translation Across All 22 Scheduled Indian Languages via IndicTrans2
- **Status**: Accepted
- **Context**: Founder requested zero manual translation entry — owners write once in English and websites automatically support all 22 official (Eighth Schedule) languages of India at zero per-character API cost.
- **Decision**:
  - Expand `LOCALES` and DB `CHECK` constraints across all translation tables to English + all 22 scheduled Indian languages (23 locales total), with RTL rendering (`dir="rtl"`) for Urdu (`ur`), Kashmiri (`ks`), and Sindhi (`sd`).
  - Add a `TranslationProvider` adapter (`indictrans2` self-hosted FastAPI/Docker sidecar under `infra/indictrans2/`, `disabled`, and dev/test-only `mock` — `mock` rejected in production by fail-closed env validation).
  - Run translation **asynchronously in the `pg-boss` worker** via `outbox_events` (`kind = "auto_translate"`), never synchronously during patient page loads. Public websites still read exclusively from immutable `site_revisions.snapshot_json`.
  - Track `source_hash` and `is_auto_translated` per tenant-scoped translation row: unchanged English strings are never re-translated, manual owner overrides (`is_auto_translated = false`) are preserved unless explicitly forced, and auto-translated pages display a subtle accuracy notice.
- **Consequences**: Zero runtime translation latency, zero per-character SaaS translation bill (MIT-licensed weights), full data privacy, and clean fallback to English while background jobs finish. Requires deploying the `infra/indictrans2` sidecar (with free HF token) in production or setting `TRANSLATION_PROVIDER=disabled`.
