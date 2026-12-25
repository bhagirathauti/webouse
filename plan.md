# Niventra Health — Autonomous Agent Implementation Plan

> **Version 2.0 | 25 December 2026 | Implementation contract**
>
> Build a complete, production-configurable, multi-tenant healthcare website SaaS. This file supersedes the previous development plan. The coding agent must implement and test the product end to end without requiring real credentials or routine decisions from the founder. The founder supplies live environment variables and performs unavoidable external account, DNS, legal and production approvals only after implementation.

## 0. Instructions for the coding agent

You own implementation, integration tests, local execution, documentation and production deployment packaging. Do not stop after generating a scaffold, producing a mock UI, or describing the architecture. Implement all phases in order and keep working until the final acceptance gate is satisfied.

### Autonomous operating rules

1. Inspect the existing repository, its instructions and toolchain. Preserve existing work. If it is empty, initialise the project in place; do not create unrelated repositories.
2. Create `AGENTS.md` summarising invariants from this document, `docs/progress.md` containing the phase checklist, `docs/decisions.md` containing ADRs, and `docs/requirements-traceability.md` mapping requirement IDs to automated tests.
3. Default to stable, compatible versions of the specified libraries, verify their official documentation as needed, commit a lockfile and pin the runtime. Do not invent dependency versions or API signatures.
4. Work phase by phase. For each phase: implement migrations and contracts, then business logic, UI, test fixtures, tests and documentation. Run the phase gate and fix regressions before proceeding; record commands and actual results in progress.
5. Never ask the founder to provide credentials during development. Build provider interfaces, deterministic local adapters and test fixtures. Production adapters must be fully implemented, not TODOs. Do not make live purchases, publish real websites, send real email, register domains or charge cards during autonomous development.
6. Never substitute a fake result in production. Production startup must fail closed when required providers/config are missing or a mock provider is selected. Optional features may be explicitly disabled instead.
7. Use synthetic establishments, doctors, addresses and service rates, clearly marked as demo data. Do not scrape actual healthcare data, store patient records or use real registration documents.
8. Do not make arbitrary architectural changes. If a dependency is incompatible, choose the closest compatible version/fallback, document the issue, test it and continue. Scope extensions require a recorded rationale; do not add features outside MVP.
9. Never suppress failing tests, weaken auth, disable TLS validation or leave a security-sensitive operation unimplemented to pass a gate. If infrastructure prevents a test, document precisely what was blocked, run all available tests and distinguish blocked from passed.
10. Checkpoint changes using normal commits when Git is available; do not push remotely without authorisation. Do not overwrite unrelated changes. Keep the workspace runnable after each phase.
11. Maintain a one-command local bootstrap and test run. Support Docker Compose as the reference environment; document a non-Docker PostgreSQL option for local development where possible.
12. Finish with a handoff report listing actual test counts, commands, unresolved issues, required environment variables and external launch steps. Do not claim live readiness when real-provider tests or regulatory checks are outstanding.

### Global definition of done

- [ ] All MVP requirements below have implemented behaviour, UI where applicable, validation, and tests.
- [ ] All automated phase gates pass using local/test credentials; no secret requests made during development.
- [ ] Developer can start local demo with documented commands; three synthetic establishment sites, dashboard and complete subscription lifecycle are demonstrable.
- [ ] Production adapters, Compose configuration, migration procedure, backup/restore and CI are committed.
- [ ] No critical/high known unresolved security issues; blocked checks are explicitly documented.
- [ ] Founder receives one consolidated launch checklist; no manual coding is expected for ordinary deployment.

**Important:** An environment file alone cannot purchase a domain, provision a server, approve payment KYC, configure DNS, assure regulatory acceptance or complete legal review. The agent must automate every safe reproducible step and document these unavoidable external dependencies.

---

## 1. Product specification and locked decisions

### 1.1 Product

**Niventra Health** (working name) is a self-service website SaaS for hospitals, clinics, dental clinics, pathology labs and diagnostic centres in Maharashtra. An authorised person supplies their establishment information and publishes an accessible, multilingual website with services and prices. One shared renderer, one database and shared hosting serve all customers.

Illustrative URLs:
- `saihospital.niventrahealth.in`
- `citylab.niventrahealth.in`
- `patilclinic.in` (customer-owned domain mapped to the same renderer)

The actual parent domain must be configurable. These are examples, not verified available names.

**Pricing:** ₹99/month + applicable taxes per published establishment; optional annual ₹999 plan controlled by configuration (disabled until enabled by founder). Customer-owned domain purchase/renewal extra; bring-your-own domain mapping is supported. No patient payments.

**Regulatory stance:** Public website and rate-card publishing service, not medical provider, government-certified identity or guaranteed compliance. Support English, Marathi and Hindi and configurable disclosure rules. Do not claim every establishment must own a domain or website or advertise statutory approval until official enacted text, commencement, rules and acceptance are verified.

### 1.2 Non-negotiable MVP scope

| ID | Capability |
|---|---|
| R01 | Account creation, verified email, sign-in, reset, secure sessions |
| R02 | Organisation and establishment onboarding; owner/editor roles; per-facility tenant isolation |
| R03 | Private establishment verification evidence and platform reviewer queue |
| R04 | Website CMS: branding, contacts, timings, doctors, facilities, images, registration metadata |
| R05 | Rate categories and CRUD, INR prices, units, translations, missing-field checks, bulk CSV preview/import |
| R06 | Public responsive website with accessible multilingual pages, search/filter of rate card, SEO and contact links |
| R07 | Dedicated wildcard subdomains, safe hostname resolution, custom-domain ownership verification and TLS integration |
| R08 | Draft/preview/publish/rollback, immutable revisions and audit history |
| R09 | Monthly subscriptions, checkout, signed webhooks, reconciliation, invoices, renewal/cancel/grace |
| R10 | Platform admin: verification, abuse, domain/billing health, suspension and audited support |
| R11 | Secure media upload, public/private separation, quotas, signed private downloads |
| R12 | Cache safety, job queue, notifications, backups, observability, production deployment |
| R13 | Data export, account/establishment closure request and retention workflow |
| R14 | End-to-end offline demo, provider contracts, production env template, release and operator runbooks |

Out of scope: EHR/EMR, patient accounts, patient reports, appointment forms, embedded chat, AI medical advice, AI translations, payment collection for medical treatment, telemedicine, custom design per customer, registrar purchasing automation, microservices, Kubernetes, enterprise SSO. Do not create placeholders that suggest such features are available.

### 1.3 Defaults

| Item | Value |
|---|---|
| Product language | English admin UI; public EN/MR/HI |
| Currency | INR (integer paise: monthly = 9900; annual = 99900) |
| Time zone | Asia/Kolkata for display, UTC for persistence |
| Grace | 15 days proposed; configurable with founder/legal review |
| Public media quota | 10 MiB total stored per establishment; configurable |
| Private evidence quota | 20 MiB per establishment initially; configurable |
| Max public image | 3 MiB input, resize/re-encode; JPEG/PNG/WebP only |
| Private evidence | PDF or JPEG/PNG/WebP only; 5 MiB per file; no public URLs |
| Preview token | 15 minutes, revocable via revision/preview token state |
| Default cache policy | Public pages up to 60s at edge, no stale-if-error for rates/suspension; auth/private no-store |
| Max single import | 500 CSV rows, 1 MiB, atomic validation/import |
| Plan controls | One subscription per establishment; tenant may have several establishments |
| Accessibility target | WCAG 2.2 AA as engineering target, not claim of statutory requirement |

## 2. Locked technology stack

| Layer | Choice |
|---|---|
| Runtime/package manager | Node.js supported LTS + pnpm, strict TypeScript |
| Application | Next.js App Router, Node runtime, React; modular monolith |
| UI | Tailwind CSS, shadcn/ui, Lucide, responsive component design |
| Forms & validation | React Hook Form, Zod shared schemas |
| i18n | next-intl; explicit locale URLs and approved DB translations |
| Database | PostgreSQL, Drizzle ORM + committed SQL migrations/drizzle-kit |
| Authentication | Better Auth with organisation/membership, verified email, session and recovery flows |
| Storage | Cloudflare R2 (S3-compatible API) in production; local S3-compatible service or filesystem adapter for development |
| Jobs | pg-boss on same PostgreSQL, dedicated worker process |
| Email | SMTP adapter, Mailpit local capture |
| Payments | Razorpay subscriptions/checkout + signed webhooks; deterministic fake gateway in development/test |
| Domain edge | Cloudflare DNS/CDN for platform wildcard; Caddy reverse proxy, customer-owned domain TLS |
| Tests | Vitest unit/integration, Playwright E2E, axe-core accessibility, k6 or autocannon load script |
| Infra | Docker Compose, non-root images where possible, GitHub Actions, structured JSON logs |
| Monitoring | Health/readiness checks, Uptime Kuma optional, metrics and alert runbooks |

Do not add Redis, Elasticsearch, external identity SaaS, separate database per tenant or independent site build/deployment. Use PostgreSQL for job queue and core data. Pin compatible stable dependencies rather than prescribing potentially stale version numbers.

### Repository layout (adapt to existing repository without losing separation)

```text
niventra-health/
  plan.md
  AGENTS.md
  README.md
  package.json
  pnpm-lock.yaml
  .env.example
  .env.production.example
  src/
    app/
      (marketing)/
      (auth)/
      (dashboard)/dashboard/
      (platform)/platform/
      _sites/[siteKey]/[locale]/
      api/
    components/{ui,marketing,dashboard,website,forms}/
    modules/
      auth/ tenants/ establishments/ verification/
      content/ rates/ i18n/ media/ publication/
      domains/ billing/ notifications/ audit/ exports/
    db/{schema,migrations,seed.ts}/
    lib/{env,authz,errors,security,logging,cache,validation}/
    providers/{billing,storage,email,dns,cache}/
    worker/
    messages/{en,mr,hi}.json
  tests/{unit,integration,e2e,fixtures,security,load}/
  infra/{compose.dev.yaml,compose.prod.yaml,Dockerfile,Caddyfile,scripts}/
  docs/{progress.md,decisions.md,requirements-traceability.md,api.md,runbooks/,handoff.md}
  .github/workflows/ci.yml
```

Next.js private-internal routing may need a normal route segment rather than a private folder: choose an actual routable internal segment, deny direct external requests to it, and prove rewrite behaviour with tests. The example tree is conceptual, not a framework-specific syntax guarantee.

### Logical architecture

```mermaid
flowchart TD
  V[Visitor public hostname] --> E[Cloudflare CDN or direct custom TLS]
  E --> C[Caddy trusted proxy]
  C --> N[Next.js tenant resolver]
  N --> P[Published snapshot renderer]
  P --> DB[(PostgreSQL)]
  A[Owner or reviewer] --> D[Central app hostname]
  D --> C
  N --> API[Authenticated business modules]
  API --> DB
  API --> S[Private and public object storage]
  P --> S
  G[Razorpay] --> W[Signed webhook ingress]
  W --> DB
  J[pg-boss worker] --> DB
  J --> F[Email, DNS, payment reconciliation, cache purge]
  F --> DB
```

Single VPS initially: Caddy + Next.js + worker + PostgreSQL. Storage is external in production. Same app image can run API/rendering and worker as separate processes. Public website data is read-only and sourced only from immutable published snapshots, not editable live tables.

---

## 3. Domain model and data invariants

### 3.1 Roles and permissions

| Operation | Public | Editor | Owner | Reviewer | Platform admin |
|---|---|---|---|---|---|
| Read currently published public site | Yes | Yes | Yes | Yes | Yes |
| Read/edit own drafts, rates and media | No | Yes | Yes | No | Support only with audited access |
| Submit verification evidence | No | No | Yes | No | No |
| Preview own draft | No | Yes | Yes | No | Audited support |
| Publish approved own site | No | Yes | Yes | No | Emergency actions only |
| Billing, domain, memberships, export | No | No | Yes | No | Scoped audited support |
| Review verification evidence | No | No | Own submission status only | Yes | Yes |
| Suspend abusive site | No | No | Own unpublish | Escalate | Yes |

Better Auth owns users, sessions, accounts, organisation/membership/invitation tables. Map its organisation ID to tenant ID rather than creating parallel authorisation state. Keep platform staff privileges separate and server-managed. Never allow registration to create an administrator. Prevent removal of last owner. MFA for staff before production (using supported Better Auth mechanism or equivalent verified implementation).

### 3.2 Schema contract

Use UUID/domain-specific IDs, explicit timestamps, indexes and database constraints. Exact Better Auth schema/ID type must follow adapter; use compatible foreign keys. Tenant-owned business rows must carry tenant/organisation and establishment scope where applicable, with composite foreign keys ensuring a child cannot point to another tenant's parent. Service functions require an authorised context. No naked `findById` on tenant-owned data.

| Table/aggregate | Essential fields |
|---|---|
| Better Auth schema | user, session, account, verification, organisation, member, invitation (generated via supported adapter) |
| platform_staff | user_id unique, role, status, granted_by, granted_at |
| establishments | id, tenant_id, type, legal_name, display_name, slug, address, phone, email, contact_visibility, public_registration_number, authority, verification_state, draft_version, published_revision_id, archived_at |
| establishment_translations | tenant_id, establishment_id, locale, display_name override, description, address display, notes |
| verification_documents | tenant_id, establishment_id, asset_id, type, submitted_by, retention_until |
| verification_reviews | tenant_id, establishment_id, outcome, reason, reviewer_id, reviewed_at |
| doctor_profiles | tenant_id, establishment_id, name, qualification, speciality, registration_number, sort_order, active |
| doctor_translations | tenant_id, doctor_id, locale, display_name, qualification, speciality |
| facilities | tenant_id, establishment_id, category, sort_order, active |
| facility_translations | tenant_id, facility_id, locale, name, description |
| operating_hours | tenant_id, establishment_id, weekday, opening, closing, closed, exception_date |
| rate_categories | tenant_id, establishment_id, slug, sort_order |
| rate_category_translations | tenant_id, category_id, locale, name |
| rates | tenant_id, establishment_id, category_id, price_type, amount_min_paise, amount_max_paise, currency, unit, active, effective_at, sort_order |
| rate_translations | tenant_id, rate_id, locale, name, notes, approved_at, approved_by |
| media_assets | tenant_id, establishment_id, visibility, storage_key, mime_type, size_bytes, checksum, status, alt_text, uploaded_by |
| media_translations | tenant_id, asset_id, locale, alt_text |
| site_settings | tenant_id, establishment_id, brand_colour, logo_asset_id, hero_asset_id, default_locale, enabled_locales, layout_version |
| site_revisions | tenant_id, establishment_id, revision_no, schema_version, immutable sanitized snapshot JSONB, hash, created_by, published_at |
| preview_tokens | tenant_id, establishment_id, draft_version, token_hash, expires_at, revoked_at |
| domains | tenant_id, establishment_id, normalized_hostname unique, kind, verification_token_hash, verification_state, tls_state, primary, checked_at, released_at |
| subscriptions | tenant_id, establishment_id unique, provider, external_subscription_id unique nullable, plan, state, period_start/end, grace_until, provider_updated_at |
| checkout_attempts | tenant_id, establishment_id, request_key unique, provider_ref, state, expires_at |
| invoices | tenant_id, establishment_id, provider_invoice_id unique, currency, net_paise, tax_paise, total_paise, state, billed_at, receipt_ref |
| webhook_events | provider, external_event_id, payload_hash, received_at, state, attempts, last_error, processed_at; unique provider/event |
| audit_events | tenant_id nullable for platform, establishment_id, actor_id/type, action, target_type/id, redacted before/after, timestamp, request_id |
| outbox_events | id, tenant_id, establishment_id, kind, payload, dedupe_key unique, state, attempts, next_attempt_at |
| abuse_reports | establishment_id, category, reporter_contact optional, status, restricted details, created_at |
| closure_requests | tenant_id, establishment_id, requested_by, state, retention_review, created_at |

Use nullable only where meaningful. Unique constraints for hostname, translation locale per entity, category key per establishment, revision number, checkout key. Strict checks for nonnegative integer paise, currency INR, fixed amount/range validity. Do not expose registration evidence or billing details in public snapshots. Public registration numbers are separate from documents. Immutable revisions and append-only audit records; avoid logging credentials or unnecessary PII.

### 3.3 Lifecycle

- Establishment verification: `unsubmitted -> pending -> approved/rejected -> pending`; approved can become expired/suspended. Changing legal identity or registration evidence invalidates verification and triggers review. Flag suspicious changes.
- Subscription: `none -> pending -> active -> past_due -> grace -> expired`, with separate cancellation-at-period-end flag. Provider state reconciliation is authoritative. Cancellation does not erase paid entitlement before expiry.
- Site: `draft -> published -> unpublished/suspended -> archived`. Owner unpublish is allowed; fraud suspension is separate and cannot be bypassed by paying.
- Domains: `reserved -> pending_dns -> verified -> pending_tls -> active -> disconnected/released`. Platform subdomain uses internal wildcard verification; custom domain requires TXT and routing validation.
- Media: `pending -> quarantined -> ready/rejected -> deleted`. Public renderer uses only ready public assets.
- Publishing requires approved verification, valid entitlement (active or authorised grace/trial), active public domain, all required locale content and valid assets. Admin can grant time-limited pilot entitlement with reason/audit; never use hidden blanket bypass.

### 3.4 Publishing transaction

1. Authorise membership/role and resolve establishment scope.
2. Lock establishment row; reject mismatched optimistic draft version (409).
3. Validate required fields and translations; ensure media READY and owned.
4. Check verification/entitlement and primary active domain.
5. Build a whitelisted typed public snapshot and canonical hash, excluding admin data.
6. Insert immutable revision; atomically point establishment at it and audit actor/time.
7. Insert outbox events for edge purge/revalidation and confirmation email in same DB transaction.
8. Worker retries idempotently; surface publication propagation status to dashboard. Public origin fetches latest active revision, not a stale draft.
9. Rollback copies old snapshot into a new draft, validates and republish creates a new revision; never mutate history.
10. Takedown, suspension and domain detach disable serving and purge all aliases/locale paths; short bounded CDN TTL mitigates purge failure. Do not claim instant revocation at every edge.

---

## 4. Routes, visual system and user experience

### Public website

- `/` or default locale redirect; `/en`, `/mr`, `/hi`.
- `/{locale}/rates`, `/{locale}/doctors`, `/{locale}/about`, `/{locale}/contact` (hide absent optional sections).
- `/sitemap.xml`, `/robots.txt`, metadata/OG canonical to primary host and appropriate hreflang.
- Shared visual layout: logo/name, language selector, accessible navigation, factual hero, prominent rates CTA, searchable/filterable rate table, doctor profiles if applicable, facilities, contact/timings, registration and footer attribution. Last updated date. Map as external link only; no tracking script.
- Rates must be accessible without login, not hidden behind a modal or download. Prices show unit, range if valid and inclusions/exclusions. No fabricated prices or testimonials from agent. Optional request-to-contact price type disabled in default disclosure policy, pending legal review.
- Design a unique, polished healthcare interface: calm teal/navy accent, white/neutral surfaces, high contrast, readable Devanagari font, consistent spacing and semantic headings. No stock imagery requirement; use owned simple demo assets/neutral placeholders with meaningful alt text. Avoid misleading accreditation badges.
- Handle loading, empty (no doctors), offline/error, no results, 404, inactive/unpublished and under-review states. Unknown host returns neutral 404; never leak a default tenant.

### Central app

Public marketing (landing, pricing, help and legal documents), registration, login, email verification, forgot/reset password, onboarding wizard, draft settings, doctors/facilities, rates, media, verification submission, subscription/billing/invoices, domain settings, website preview/publication history, users/roles, export and closure request. Dashboard overview highlights missing launch prerequisites with CTA; errors must be actionable. Autosave/optimistic concurrency and explicit save status.

Platform admin (separate guarded routes): overview, verification queue/detail, tenant details, billing reconciliation health, domain health, abuse reports, suspension/reinstatement, audit logs and worker status. Evidence downloads private, access audited. Avoid displaying unnecessary sensitive data.

### Onboarding flow

Register → verify email → create organisation → create facility/type → claim slug → profile and registration → submit evidence → services and languages → branding optional → preview → subscription checkout → reviewer decision → publish. Allow editing drafts before review/billing. Explain refund/cancellation if review fails; no misleading payment gating. Include a visible publish checklist. Seed flow covers hospital, clinic and lab.

### Language requirements

Locale codes `en,mr,hi`; UI dictionary contains page labels, errors, navigation, price/units, patient information labels and empty states. Database stores approved content per locale. English is not auto-translated at runtime; bilingual/trilingual editor tabs and validation show missing required fields. Require owner/editor attestation before publish. Preview may show tagged fallback for incomplete translations; published required fields must not silently fallback. Set document/lang and locale-aware INR formatting. Optional content can be hidden when translation missing according to policy.

---

## 5. API contract

Prefer route handlers for integrations, browser mutations and public API where needed; server components call scoped service functions directly. Use a consistent JSON envelope (`data` or `error: {code,message,fieldErrors,requestId}`), 400 validation, 401 unauthenticated, 403 unauthorised (or 404 for disallowed object access), 409 conflict, 422 business-rule violation, 429 rate limit. Use opaque cursor pagination where needed. Validate every body with Zod. Reject cross-origin admin mutations, verify auth and server-side role/scope for every request.

| Method | Route | Notes |
|---|---|---|
| GET/POST | /api/auth/[...all] | Better Auth handler; framework-specific mounting verified |
| POST | /api/organisations | Provision via Better Auth supported API |
| GET/POST | /api/organisations/:orgId/establishments | Membership-scoped list/create |
| GET/PATCH | /api/establishments/:id | Profile, settings, version check |
| POST | /api/establishments/:id/verification | Submit private evidence IDs, attestation |
| GET/POST | /api/establishments/:id/rate-categories | Manage categories |
| PATCH/DELETE | /api/establishments/:id/rate-categories/:categoryId | Reject invalid dependent removal |
| GET/POST | /api/establishments/:id/rates | Browse/create |
| PATCH/DELETE | /api/establishments/:id/rates/:rateId | Edit/archive |
| POST | /api/establishments/:id/rates/import/preview | Validate CSV, return rows/errors/preview token |
| POST | /api/establishments/:id/rates/import/commit | Atomic import, token + current draft version |
| GET/POST | /api/establishments/:id/doctors | List/create |
| PATCH/DELETE | /api/establishments/:id/doctors/:doctorId | Modify/archive |
| GET/POST | /api/establishments/:id/facilities | List/create |
| PATCH/DELETE | /api/establishments/:id/facilities/:facilityId | Modify/archive |
| POST | /api/establishments/:id/media/upload-intent | Quota-authorised scoped upload |
| POST | /api/establishments/:id/media/:assetId/complete | Validate and process uploaded bytes |
| DELETE | /api/establishments/:id/media/:assetId | Soft delete, reject if referenced by active revision |
| GET | /api/establishments/:id/evidence/:assetId | Owner or reviewer scoped signed download + audit |
| POST | /api/establishments/:id/preview | Signed expiring draft preview |
| POST | /api/establishments/:id/publish | Version + idempotency key |
| POST | /api/establishments/:id/unpublish | Reason and audit |
| GET | /api/establishments/:id/revisions | Paginated history |
| POST | /api/establishments/:id/revisions/:revision/restore | Restore to new draft |
| GET/POST | /api/establishments/:id/domains | List/initiate |
| POST | /api/establishments/:id/domains/:domainId/verify | TXT + routing validation |
| PATCH | /api/establishments/:id/domains/:domainId/primary | Set canonical |
| DELETE | /api/establishments/:id/domains/:domainId | Detach with safe fallback |
| POST | /api/establishments/:id/subscriptions/checkout | Server-created amount, plan, idempotency key |
| POST | /api/establishments/:id/subscriptions/cancel | Cancel at period end |
| GET | /api/establishments/:id/subscriptions | Current state |
| GET | /api/establishments/:id/invoices | List authorised invoices |
| POST | /api/webhooks/razorpay | Raw body signature, durable dedupe, reconciliation |
| GET | /api/establishments/:id/export | Versioned JSON/CSV; no unrelated data |
| POST | /api/establishments/:id/closure | Request closure, retention policy |
| POST | /api/platform/verification/:id/decision | Staff-only approve/reject |
| POST | /api/platform/establishments/:id/suspend | Staff-only reason required |
| POST | /api/platform/establishments/:id/reinstate | Recheck all prerequisites |
| POST | /api/site-abuse | Rate-limited minimal report; establishment by host |
| GET | /api/health/live | Minimal liveness, no secrets |
| GET | /api/health/ready | DB/migration/readiness, no secrets |
| GET | /api/internal/tls-authorize | Private trusted Caddy endpoint, verified hostname only |

Document exact request/response schemas in generated OpenAPI or equivalent `docs/api.md` with examples. Internal domain/worker endpoints must not be publicly reachable through Caddy. If using a private network endpoint, verify source/trusted proxy and do not rely on a client-controlled header. Service-layer tests cover routes even if some UI uses server actions instead.

---

## 6. Provider contracts: production and credential-free development

Define typed interfaces; use dependency injection at composition root, not scattered environment conditionals. Production bindings never select fake implementations. Tests must exercise provider contracts and real adapter request construction against local mocks.

| Interface | Development/test implementation | Production implementation |
|---|---|---|
| BillingProvider | Deterministic mock checkout + signed fixture events + reconcile/renew simulation | Razorpay REST/SDK; verified configured plan IDs, subscription lifecycle, invoices, webhook HMAC |
| StorageProvider | Local filesystem under private root or S3-compatible local container; same visibility/security contract | Cloudflare R2 via S3-compatible client; separate public/private buckets or policies |
| EmailProvider | SMTP Mailpit; test in-memory capture | Authenticated SMTP with TLS, approved sender |
| DnsResolver | Injected expected TXT/A/CNAME fixtures in tests | Node DNS lookup, normalized records, timeout/retry |
| DomainTlsProvider | Test deterministic status; actual dev HTTP routing | Caddy automatic HTTPS/ACME, verified domain authorization |
| CacheInvalidator | Local cache/purge-record adapter, test assertions | Next.js scoped revalidation + Cloudflare URL purge, configured bounded TTL |
| Clock | Real clock dev; injected fixed/advanceable clock tests | UTC real clock |
| Job dispatcher | Real pg-boss local for integration; synchronous fake only unit tests | Real pg-boss worker with retries/dead-letter/reconciliation |

Production adapter failure must be explicit. Never display `payment paid`, `domain verified` or `email sent` merely because a request was created. All external calls have finite timeouts, backoff/idempotency, redacted logs. Do not include dev mock checkout or debug routes in production routing/build or allow them through env misconfiguration.

### Billing details

- Use server-defined plan config and currency (INR), verify actual external plan and amount against configuration before production checkout.
- Secure webhook raw body HMAC verification before JSON parse; compare in constant time; durable event uniqueness. Reject invalid/tampered signatures. Avoid storing full sensitive payment payloads; retain minimum reconciliable info.
- Checkout callback only triggers status polling; entitlement comes from verified provider events/reconciliation. Map subscription created/charged/failed/cancelled/expired states based on provider documentation; handle duplicates, retries and out-of-order events by reconciling current provider state. Never permanently extend entitlement from late stale events.
- Handle ambiguous create timeouts with recorded checkout attempt and reconciliation before retry (no double subscription). If API does not support idempotency key, use documented safe recovery rather than assume support.
- Provide cancellation-at-period-end, invoice list, renewal notices and grace enforcement jobs. Refund flow: document administrator/provider procedure and record status; no live refund during development. Price changes require explicit founder plan config update.
- No card/UPI credentials, no GST collection before appropriate registration; invoice tax configuration and legal review are launch gates.

### Domain/TLS details

- Default wildcard `*.PUBLIC_BASE_DOMAIN` resolves to edge. Reserved names: www, app, api, admin, auth, mail, support, static, assets, billing, platform, internal. Validate ASCII slug 3–63 lowercase letters/numbers/hyphens, no leading/trailing hyphen, unique case-insensitive.
- Host resolution trust boundary: Caddy overwrites forwarded host from actual accepted hostname; application cannot trust client-sent forwarded headers. Central app/admin excluded from tenant resolution; unknown hosts rejected. Normalize domain using URL/IDNA library, reject IP literals, internal/private/local addresses (except explicitly allowed dev), ports, invalid labels and reserved platform names. Test hostile hosts and direct internal segment access.
- For customer-owned domains generate unique TXT challenge, display exact record/instructions, verify ownership and actual routing. Do not alter customer DNS/MX; user supplies records. Default to single canonical host, optional www as separately verified alias. Apex A/AAAA/ALIAS and subdomain CNAME depend on setup and provider.
- Production Caddy obtains TLS only for verified eligible hostnames through a **private allow endpoint** checking domain DB state, limits and current routing validity; deny unknown/suspended/released domains. Use ACME staging in launch smoke tests and avoid bulk certificate attempts/rate limits. Persist Caddy certificates across deploys.
- Cloudflare wildcard CDN/TLS for parent domain; custom domain may resolve directly to Caddy or a paid Cloudflare SaaS configuration. Do not assume free CDN for arbitrary external hostnames. Explicitly document both paths; origin TLS and proxy trust configured accordingly.
- DNS checks must only query expected records; no unrestricted URL fetch. Protect against private network SSRF, malformed DNS, DNS rebinding and reassignment. Periodic re-verification, takeover prevention and quarantine/cooldown before domain reuse.
- Domain purchasing/reseller automation deferred; custom domain owner remains registrant. Do not promise own-domain regulatory acceptance.

### Storage details

- Generate server-owned immutable storage keys with tenant/establishment UUIDs; never accept arbitrary paths from browsers.
- Upload intent validates role, size, type, quotas and expiry; signed URL restricted to specific object. Complete verifies observed size, magic bytes, checksum and ownership; reject suspicious files and cleanup abandoned uploads. Use private staging for untrusted assets.
- Re-encode public images (e.g., sharp), remove metadata, cap pixel dimensions, generate responsive sizes if useful. Sanitize/disallow SVG and HTML. Private PDFs/images scan via available local scanner in production or enforce quarantine/manual restricted handling and fail closed when configured safety scan is unavailable. Never inline untrusted PDFs on admin origin; signed download attachment from isolated storage.
- Separate visibility; public objects only promoted after validation and user publish consent. Revocation/deletion policy records asset references in historical snapshots; safe cache purge on removals. Private evidence never appears in JSON/public paths or predictable object listing.
- Enforce quotas transactionally and rate-limit uploads; test tenant isolation and direct path traversal.

---

## 7. Security, privacy, caching and operations

### Required invariants

1. Authentication cookies secure in production, HttpOnly, SameSite appropriate, host-only central app; no wildcard shared auth cookie across tenant sites. Explicit trusted origins.
2. Server-side authorization derives organisation from user membership and object scope. RLS recommended as defence in depth if correctly implemented with pooled connections and transaction identity; mandatory composite tenant constraints and negative tests regardless. Separate DB migration credentials and restrictive runtime role.
3. CSRF/origin validation for browser writes, signed webhook exceptions only. Rate limit signup/reset/login, publish, abuse reports, uploads, domain checks and checkout. Password recovery/email verification token TTL and generic responses.
4. No arbitrary HTML, JS, user scripts, iframe injection, or unsafe URL protocols. Escape content; CSP, frame protections, nosniff, referrer policy, HTTPS/HSTS appropriate to production. Provide server-side field length caps.
5. Unknown host, revoked site, unauthorised content, leaked preview token and malicious cache key are critical tests. Cache keys include normalized host/site ID, locale, route and revision. Never cache admin, auth, private evidence, preview, unknown/suspended pages. Purge all aliases and locale paths on publish/takedown. Bounded TTL and documented failure modes are required.
6. Staff MFA, separate seeded dev accounts, least privilege, audited staff actions and support access. Production admin provisioning is an explicit CLI operator command (no default password).
7. Audit content mutations and publication/provider/domain actions without placing raw private documents, passwords, tokens or medical/personal info in logs.
8. No patient records; collect minimum business representative details. Provide consent/notice, export, closure and retention workflow. Draft policy text clearly marks legal review required. Regulatory claims off by default.
9. Backup PostgreSQL with encrypted off-site copy, retention and verification; backup object storage metadata/data strategy and persisted TLS state. Restore drill into a disposable DB, never destructively restore production by default.
10. Dependency/secret scan, lint, secure headers tests and documented incident escalation before release.

### Performance and operations targets

Development benchmarking assumptions: 500 pageviews/tenant/month, 10 MiB compressed public storage/tenant; 95% public edge cache as aspiration, not measured fact. Start 2 vCPU/8 GB RAM VPS; base budget ₹1,500–2,000/month estimated (verify current provider prices, renewal terms, domains, storage and tax). No per-tenant deploy. Scale from measured resource and latency thresholds.

- Cached HTML p95 goal < 300ms at regional edge; local origin public p95 goal < 800ms under documented workload; measure rather than fabricate.
- Publish propagation normal target <= 60s; track queue/purge failures and warn in dashboard.
- Uptime engineering goal 99.5% initially; not contractual guarantee.
- Backup recovery point <=24h, recovery time <=4h target; validate local restore.
- Health checks, structured request IDs, job backlog, failed billing events, DB connections, p95, 5xx, disk/RAM and TLS expiry.
- Worker jobs: dispatch outbox, publish purge/retry, email, webhook reconciliation, subscription grace expiry, DNS health, abandoned media cleanup, retention reminders. Each receives scoped IDs, bounded retry/backoff, dead-letter/retry ops and deduplication. Do not assume exactly-once delivery: make side effects idempotent.

---

## 8. Phase-by-phase autonomous execution

All gates are mandatory unless explicitly marked external. Every phase adds tests and updates traceability. Commands listed are target project scripts: the agent must implement them, not merely document them.

### Phase 0 — repository, contracts and development rules

**Tasks**
- [ ] Inspect Git, files, Node/pnpm, Docker availability. Establish supported runtime and lockfile.
- [ ] Create implementation guide, progress/ADR/traceability docs and README.
- [ ] Bootstrap Next.js, strict TypeScript, Tailwind, shadcn/ui primitive set, eslint, formatter, Zod environment loader.
- [ ] Create package scripts: `dev`, `worker`, `build`, `start`, `lint`, `typecheck`, `test:unit`, `test:integration`, `test:e2e`, `test:security`, `test:all`, `db:generate`, `db:migrate`, `db:seed`, `check`, `dev:bootstrap`, `prod:preflight`.
- [ ] Add .gitignore for env/secrets/data, .env.example, safe dev mode and CI skeleton. No credentials hardcoded.
- [ ] Define error envelope, logger/request context, typed module boundaries, provider interfaces and injectable clock.
- [ ] Implement a production startup validation test and local env bootstrap (creates local-only secrets once, does not overwrite existing env).

**Gate P0:** Fresh install with frozen lockfile, lint/typecheck/unit pass, app builds; missing production env or fake provider fails startup. Document actual commands and versions.

### Phase 1 — database, auth, isolation, host resolver

**Tasks**
- [ ] Compose dev PostgreSQL (+ Mailpit, optional local storage). Add health checks, migration role/runtime role, test DB provisioning.
- [ ] Implement Drizzle schema and ordered checked-in migrations; implement Better Auth adapter, organisation plugin, email verification/reset, session lifecycle and owner/editor membership.
- [ ] Implement server-owned tenant context, scope-safe repositories, constraints, auth middleware/route guards, central host checks with actual proxy trust configuration.
- [ ] Reserve default slugs, create domain rows, host resolver and internal routing. Seed two organisations with three fictional facilities.
- [ ] Build login/signup/verification/reset, central dashboard shell, organisation switcher/establishment list and create action.
- [ ] Staff provisioning CLI and dev-only seed. Implement account invite/role change and last-owner guard.

**Gate P1:** Clean migrations/seed; multi-tenant integration tests (cross-tenant reads/writes/roles/host resolution) and E2E signup/local email verification pass. Unknown/reserved hosts rejected. No shared public auth cookie.

### Phase 2 — establishment onboarding, media and verification

**Tasks**
- [ ] Implement wizard with autosave, field validation, draft version, progress and profile/contacts/timings/registration forms.
- [ ] Implement UIs/API for private evidence submit, upload policy, storage adapter/local mock, quota, quarantine/re-encoding and download authorization.
- [ ] Build owner consent/attestation and staff review queue + evidence access audit.
- [ ] Implement approve/reject/resubmit/expiry/suspension state transitions, re-review on material legal identity changes.
- [ ] Implement media asset manager, permitted public logo/photos and alt text.

**Gate P2:** E2E owner creates establishment, submits private document, reviewer approves or rejects; owner resubmits; unauthorised evidence fetch fails. Storage contract, magic bytes, malicious file, quotas and private/public tests pass.

### Phase 3 — rates, translations, doctors, facilities, CMS

**Tasks**
- [ ] Add rate category templates per establishment type (synthetic names, no auto-filled factual prices); CRUD/search/filter/order/archive.
- [ ] Implement paise money parser, fixed/range validation, units/inclusions, effective date rules; no floating point storage.
- [ ] Build translated editor tabs, approved content tracking and required-field policy config.
- [ ] Implement doctors, facilities, opening hours, branding/media settings and translated descriptions.
- [ ] Implement CSV template/export, import preview with errors and atomic commit; prevent spreadsheet formula injection in exports.
- [ ] Add mutation audit, optimistic concurrency and role tests. Make public/admin labels accessible and user-friendly.

**Gate P3:** Three fixture types can enter/edit rates and content in EN/MR/HI; invalid or missing required translations shown; import preview/commit atomic; version conflict detected; all mutation endpoint isolation tests pass.

### Phase 4 — public site, preview, revisions and cache

**Tasks**
- [ ] Implement shared original responsive template, locale-aware routes, public rate search/filter, doctor/facility conditional sections and contact links.
- [ ] Implement policy validator, immutable whitelisted snapshots, preview token, publish transaction, outbox and revision history/restore.
- [ ] Use local-only explicit pilot entitlement for fixtures, audited and scoped (never blanket production bypass).
- [ ] Implement locale metadata, canonical/sitemap/robots, 404/empty/unpublished states, language tags and accessible navigation.
- [ ] Integrate pg-boss worker/outbox dispatch, cache tags/keys and Cloudflare cache adapter with local stub; bounded TTL and takedown revocation.
- [ ] Test two different hosts same path and stale cache invalidation, preview expiry/noindex/no-store. Test all three languages on mobile and desktop.

**Gate P4:** E2E seed hospital/clinic/lab publish to 3 distinct local hosts, rate edits do not become public until publish, rollback creates new revision, isolation and cache/takedown tests pass, manual accessibility checklist executable. No unpublished data in public HTML/metadata.

### Phase 5 — subscription system

**Tasks**
- [ ] Implement fake local and real Razorpay provider adapters, plan config, checkout, webhook signature verification/durable events, resume/retry state reconciliation.
- [ ] Implement subscription FSM, active entitlement gate, cancellation at period end, renewal failure/grace expiry, invoice lists and notices.
- [ ] Integrate dashboard billing UI with mock checkout only in dev, real provider JS/checkout integration in production; no fake production success route.
- [ ] Implement provider reconciliation scheduled job and operator-visible failures; record payment/review/activation ordering.
- [ ] Add sandbox contract tests using local HTTP fixture responses and signed event fixtures. Document provider live test steps requiring founder credentials.

**Gate P5:** E2E mock checkout activates valid subscription; duplicate/invalid/out-of-order signed events do not double activate or extend stale subscription, failure/grace/cancel/expiry and invoice cases pass. Production config fails without valid selected credentials; real API live smoke remains clearly external.

### Phase 6 — custom domains, deployment routing and TLS

**Tasks**
- [ ] Configure local host routing via `*.localhost` or documented hosts/HTTP Host-header integration; no public DNS needed.
- [ ] Implement TXT challenges, routing check, unique host reservation, TLS state, primary domain/canonical switching, safe fallback and detach.
- [ ] Add production Caddyfile: public host routing, trusted forwarded headers, private allow endpoint, automatic HTTPS, persistent cert data, secure origin networking. Validate config locally without issuing live certs.
- [ ] Implement scheduled DNS health recheck, suspended/unknown host block and domain reassignment rules.
- [ ] Add Cloudflare adapter for wildcard cache and purge; document default subdomain DNS and custom direct-to-origin DNS alternative.
- [ ] UI domain instructions, progress, retry, errors and claim conflict. Verify and activate sample custom domain using deterministic DNS fixture + local route.

**Gate P6:** Correct host maps to correct revision; unverified/hijacked/duplicate/released domains fail; Caddy allowlist tests and config validation succeed; primary switch/canonical/detach tests pass. Real external DNS/ACME tests remain founder launch step.

### Phase 7 — platform operations, notifications, portability

**Tasks**
- [ ] Implement platform dashboard, verification/billing/domain queues, staff MFA, permission boundaries, search/pagination, audit views, suspension/reinstatement.
- [ ] Implement minimal abuse report, triage, audited moderation and cache purge.
- [ ] Implement Mailpit email flows for verification/reset, invites, publish, payment status, renewal/grace and domain failure; real SMTP adapter.
- [ ] Implement content export as versioned JSON and CSV, closure request, retention/cleanup and domain detach. Do not remove evidence still required by retention or dispute hold; surface human review.
- [ ] Build job list/retry (restricted, audited), health/readiness endpoints, structured logs/metrics and operator runbooks.
- [ ] Add legal/privacy/refund/domain terms draft pages with configurable legal identity/contact; production readiness requires founder approval. No invented policy/legal claims.

**Gate P7:** Staff cannot act as tenant without scoped audited permission; reviewer downloads only requested evidence; mock email delivery captured; export scoped; abuse/suspension flow passes; closed accounts and retention tests pass.

### Phase 8 — production packaging, quality, resilience and security

**Tasks**
- [ ] Create multi-stage Dockerfile and Compose prod: Caddy, Next.js, worker, PostgreSQL, volumes, health checks, restricted networks, restart policies; no exposed DB or internal TLS endpoint.
- [ ] Add reproducible startup/preflight+migration scripts, graceful deploy and rollback procedure (forward-compatible migrations; backup before deployment).
- [ ] Backup script: pg_dump to encrypted off-site storage, retention and restore verification; local filesystem/temporary bucket test. Document restore into disposable DB and recovery exercise. Do not require cloud creds for local test.
- [ ] Implement CI (frozen dependency install, lint, typecheck, unit, integration real DB, production build, E2E browser install/run, dependency and secret scan). Upload test artefacts privately; no secrets in logs.
- [ ] Security review: host header, tenant object reference, CSRF, privilege escalation, XSS, file traversal, upload MIME, SQL injection via input, webhook replay, preview/cache, broken redirects, rate limiting, MFA, private evidence.
- [ ] Accessibility: axe checks on all representative public pages/forms, keyboard and focus, contrast, language, 320px reflow, 200%/400% zoom, screen reader verification checklist. Automated tests cannot certify WCAG; record manual checks actually performed.
- [ ] Run load script with documented machine/workload and synthetic hosts; capture p50/p95, errors, cache hits, RAM/CPU if accessible. Record measurements; don't claim production capacity.
- [ ] Ensure fresh clone bootstrap/test, production configuration dry-run, migrations, backup/restore and zero unresolved critical/high issues.

**Gate P8:** `pnpm check`, `pnpm test:all`, production build and container config validation pass; restore demonstrated; regression/security suite passes; load test documented. If a tool is unavailable, clearly mark that specific check blocked.

### Phase 9 — final end-to-end demonstration and handoff

**Tasks**
- [ ] Start from clean local data. Bootstrap and seed 3 fictional sites with different types, prices and locale content; start app/worker/local services.
- [ ] Record runnable demo script: sign up, email verification, onboarding, evidence review, rates, preview, mock checkout, publish, change pricing, custom-domain fixture, cancel/grace, export and staff suspension.
- [ ] Verify all requirements R01–R14 in traceability matrix with file/test links and actual status.
- [ ] Verify `.env.example`, `.env.production.example`, config validator and preflight reflect code exactly. Add explicit provider credential setup and external launch steps.
- [ ] Generate `docs/handoff.md`: project architecture, exact setup, actual test counts, known limitations, security results, external steps, support runbook, estimated infrastructure, launch checklist. Do not invent results.
- [ ] Remove dead scaffold/unused mock routes from production, debug secrets, fabricated badges/claims, TODOs in required paths. Ensure local mode clearly labelled.
- [ ] Tag a release candidate locally only after gates pass. Return concise final report and the commands founder must run.

**Gate P9:** All local gates pass and all production-only dependencies are explicitly listed. No more coding required for the specified local MVP. Production readiness is conditional on external provider/live smoke/legal checks.

---

## 9. Automated validation matrix (minimum scenarios)

| ID | Test scenario | Expected result |
|---|---|---|
| T01 | Signup, verify, reset with captured email | Correct tokens, expired/reused invalid |
| T02 | Owner/editor/last owner/staff roles | Correct permission matrix |
| T03 | Tenant A requests tenant B object in every CRUD/export endpoint | Denial, no data leak |
| T04 | Cross-tenant DB foreign key/constraint attempts | Rejected |
| T05 | Host B requests Host A path, forged forwarded host, direct internal route | No wrong tenant or bypass |
| T06 | Unknown/reserved/disconnected/suspended host | Neutral non-indexable response |
| T07 | File MIME spoof, traversal, size, quota, private request | Rejected/isolated |
| T08 | Verification rejected/review expired/identity changes | Publish blocked; audit recorded |
| T09 | Missing prices/required translations, invalid range/negative | Validation errors |
| T10 | CSV invalid row and stale preview token | No partial commit |
| T11 | Concurrent draft writes/publish | 409 or correct atomic revision |
| T12 | Preview token expired, public cache/SEO | Private/no-store/noindex |
| T13 | Publish, change draft, republish/rollback | Correct immutable revisions and public rates |
| T14 | Same route on two hosts, aliases & languages | Isolated cache/canonical |
| T15 | Fake checkout, invalid webhook HMAC, replay, late event | Accurate entitlement; no double charge/activation |
| T16 | Cancel paid period, failed renewal, grace and expiry | Correct lifecycle with injected clock |
| T17 | DNS challenge, ownership mismatch, failed TLS, detach | No unsafe issuance/routing |
| T18 | Worker retry, duplicate outbox and queue outage | No duplicate side effects; recoverable |
| T19 | Tenant/site export and staff abuse suspension | Scoped output, explicit status, cache purge |
| T20 | Production mock selection/missing env | Fails closed |
| T21 | Keyboard, axe, responsive/mobile, Marathi/Hindi font | Essential content and workflows accessible |
| T22 | Clean DB migrate/seed and backup/restore | Deterministic local demo, data recovery |
| T23 | Rate search/filter and special characters/escaping | Safe rendered result |
| T24 | Production build, Caddy validation, health endpoints | Release package runnable/configured |
| T25 | Provider adapter mocked network success/failure/timeouts | Correct API construction and recovery |

Unit tests: money, Zod schemas, policy checks, transitions, host normalization, snapshot, roles, webhook signature, provider mapping, cache keys. Integration tests: real PostgreSQL migrations/constraints, auth, scoped repositories, pg-boss/outbox, idempotency. E2E: browser full flows and multi-host pages; axe-core. Security tests: all critical negative cases. Use deterministic test fixtures, stable selectors and controlled clock; do not rely on network or external credentials in CI. Report actual passes/failures/skips.

---

## 10. Environment contract

The agent must create complete `.env.example` for dev and `.env.production.example` for founder, with comments and safe placeholders only. Use Zod validation at server startup; only explicitly public config may be exposed via `NEXT_PUBLIC_*`. Never leak secret values in build logs/client bundles. Exact names may adapt to provider SDK but update all references and handoff consistently.

### 10.1 Core

| Variable | Dev | Production |
|---|---|---|
| NODE_ENV | development/test | production |
| APP_ENV | local/test | production |
| APP_URL | http://app.localhost:3000 (actual tested value) | https://app.<your-domain> |
| PUBLIC_BASE_DOMAIN | localhost or documented local domain | founder-owned domain |
| DATABASE_URL | Compose/local test DSN | restricted runtime PostgreSQL DSN |
| MIGRATION_DATABASE_URL | local migration DSN | migration-only credentials |
| BETTER_AUTH_SECRET | auto-generated local secret | strong random secret |
| BETTER_AUTH_URL | central app URL | central HTTPS URL |
| PREVIEW_TOKEN_SECRET | auto-generated local secret | independent strong secret |
| INTERNAL_TLS_AUTH_SECRET or private network policy | dev generated/configured | independent secret if implemented, private trust boundary |
| PLATFORM_LEGAL_NAME | demo | actual legal/trading name |
| PLATFORM_SUPPORT_EMAIL | test inbox | verified support contact |
| LEGAL_REVIEW_APPROVED | false | explicit founder approval, documented |
| BILLING_MONTHLY_PRICE_PAISE | 9900 | 9900 |
| BILLING_ANNUAL_PRICE_PAISE | 99900 | review/config |
| BILLING_ANNUAL_ENABLED | false | false unless approved |
| BILLING_GRACE_DAYS | 15 | reviewed value |
| MAX_PUBLIC_MEDIA_BYTES | 10485760 | reviewed quota |
| MAX_EVIDENCE_BYTES | 20971520 | reviewed quota |

### 10.2 Billing

| Variable | Dev | Production |
|---|---|---|
| BILLING_PROVIDER | mock | razorpay |
| RAZORPAY_KEY_ID | unused | merchant key ID |
| RAZORPAY_KEY_SECRET | unused | merchant key secret |
| RAZORPAY_WEBHOOK_SECRET | unused | dedicated webhook signing secret |
| RAZORPAY_MONTHLY_PLAN_ID | fixture | actual configured plan |
| RAZORPAY_ANNUAL_PLAN_ID | fixture/unused | required if annual enabled |
| NEXT_PUBLIC_RAZORPAY_KEY_ID | fixture/unused | public checkout key ID, if required by SDK |

### 10.3 Storage, DNS, CDN, email

| Variable | Dev | Production |
|---|---|---|
| STORAGE_PROVIDER | local/s3-dev | r2 |
| LOCAL_STORAGE_ROOT | ignored private local directory | not allowed |
| R2_ACCOUNT_ID | unused | Cloudflare account ID |
| R2_ENDPOINT | unused | R2 S3 endpoint |
| R2_ACCESS_KEY_ID | unused | restricted bucket credentials |
| R2_SECRET_ACCESS_KEY | unused | restricted secret |
| R2_PUBLIC_BUCKET | local fixture | chosen public bucket |
| R2_PRIVATE_BUCKET | local fixture | chosen private bucket |
| R2_PUBLIC_BASE_URL | local fixture | controlled public media hostname |
| R2_REGION | auto or local | according to SDK configuration |
| CACHE_PROVIDER | local | cloudflare (or explicit no-edge mode with safe origin settings) |
| CLOUDFLARE_ZONE_ID | fixture/unused | platform DNS zone ID |
| CLOUDFLARE_API_TOKEN | unused | least-privilege cache purge token |
| CUSTOM_DOMAIN_TARGET | local test | actual CNAME/A routing target |
| SMTP_HOST | mailpit | real SMTP server |
| SMTP_PORT | 1025 | provider port |
| SMTP_USER/SMTP_PASSWORD | unused | provider credentials |
| SMTP_SECURE | false local only | TLS configuration matching host/port |
| EMAIL_FROM | no-reply@example.test | verified sender |
| ACME_EMAIL | unused | operator notification email |
| ACME_CA | staging/local as configured | production CA after staging |
| BACKUP_STORAGE_TARGET | temp directory | encrypted off-site destination |
| BACKUP_ENCRYPTION_KEY | generated test | separate securely stored secret |
| LOG_LEVEL | debug/info | info |
| JOB_CONCURRENCY | local default | bounded based on measured resources |

Add provider timeouts, trusted proxy configuration, upload scan settings, retention targets, rate-limit controls and any newly required variables to templates and schema. Where operations use separate credentials (backup vs media), use least privilege; never reuse an admin-wide Cloudflare or R2 token. Production preflight must validate conditionally required config, URL/domain consistency, distinct secrets, non-mock adapters and safe defaults without printing values.

---

## 11. One-command local setup and demo

Agent must implement these commands (choose exact flags for platform portability and document):

```bash
pnpm install --frozen-lockfile
pnpm dev:bootstrap
pnpm dev
# second terminal:
pnpm worker
# checks:
pnpm check
pnpm test:all
```

`dev:bootstrap` should create local env if absent, start Compose dependencies, wait for health, apply migrations, seed synthetic organisations and print local URLs/accounts (only dev). Mailpit inbox available locally. Document working public host URL pattern (e.g. `saihospital.localhost:3000`) and fallback host-header tests if OS does not resolve subdomains. Provide a separate non-destructive reset command with explicit dev/test guard and confirmation. Never run development seeds or reset in production.

Production reference after external setup:

```bash
# configure .env.production from template (not committed)
pnpm prod:preflight
docker compose --env-file .env.production -f infra/compose.prod.yaml config --quiet
# use documented migration/backup procedure
docker compose --env-file .env.production -f infra/compose.prod.yaml up -d --build
```

Provide actual tested commands in README and handoff, noting any one-time build/migration steps required. Make the production preflight available either locally or in app image without exposing secrets. Do not promise these commands ran in a live production account.

## 12. Founder-only external launch checklist

The following remain after autonomous coding. Do not mark done by simulation.

- [ ] Confirm brand/domain and legal proprietorship identity; review existing Udyam NIC activities, state registrations, tax applicability and employment/IP constraints with relevant professionals.
- [ ] Verify official clinical-establishment legislation, commencement, disclosure rules, language requirements and domain/subdomain acceptance. Set actual policy, not invented legal compliance.
- [ ] Review and approve privacy, terms, refund/cancellation, rate disclosure, domain portability, evidence retention and incident policies. Confirm GST treatment; do not collect GST before registration.
- [ ] Create/buy VPS and parent domain; configure cloud firewall, platform DNS wildcard and central hostname; choose deployment jurisdiction after legal review.
- [ ] Create R2 public/private storage and restricted credentials; configure controlled media URL and off-site backup destination.
- [ ] Configure Cloudflare zone/cache rules and narrow purge token; ensure admin/preview never edge cached.
- [ ] Complete Razorpay merchant KYC, create correct INR monthly (and optional annual) plan and webhook; use test mode first. Never grant live access until test checkout/renew/cancel/reconciliation confirmed.
- [ ] Configure SMTP sender and SPF/DKIM/DMARC as appropriate. Verify delivery in provider.
- [ ] Populate .env.production using generated secrets and provider values. Run preflight. Configure staging ACME test and actual canonical/TLS check.
- [ ] Provision first platform admin via documented CLI, configure staff MFA, deploy, migrate, and perform real-provider smoke and backup checks.
- [ ] Verify one authorised external custom domain, DNS records and HTTPS, then detach safely in a controlled pilot.
- [ ] Onboard 10–20 consenting clinics/labs/hospitals; collect feedback, verify public rates and translations with owner. Ensure pilot metrics before wider sales.

### Acceptance of live readiness

Local test success is not proof of Razorpay live payments, DNS propagation, certificate issuance, actual email delivery, legal compliance or production throughput. Handoff report must explicitly separate implemented/local passing/live not run. If an external provider rejects account approval or changes API behaviour, investigate and update configuration/integration before charging customers.

## 13. Expected final handoff from coding agent

Return:
1. Git status and local release candidate commit (if repo exists).
2. Phase-by-phase completion table and requirements traceability.
3. Actual test commands/counts and important evidence, failed/skipped cases.
4. Exact local bootstrap/demo and production preflight/deploy commands.
5. Full environment-variable table showing required, optional and external provider source; no secret values.
6. Real external checks still outstanding and owner-only actions.
7. Security/accessibility/backup verification results, known limitations and next-step risk.
8. Final cost assumptions and scaling triggers, not guaranteed capacity.

MVP is complete only when the agent has implemented all functionality described, supplied deterministic local services to exercise it, verified critical security/business invariants, and packaged a configurable deployment. The founder should not need to write code merely to insert production credentials and perform documented account/domain setup.

---

## 14. Product expansion after MVP (do not implement now)

- Lightweight PDF rate-card/QR export, registrar reseller purchase automation, more languages, additional themes and branch management, premium branding/analytics, approved government registry integrations when available.
- Scale by cache hit rates and observed traffic; add app replicas/load balancing and separate PostgreSQL/worker resources only when warranted.
- Do not move into health records, diagnostics or patient-facing medical functions without a separate design, privacy and clinical/regulatory review.

## 15. Final decisions and assumptions

- This revision locks Drizzle, Better Auth and pg-boss in place of the old Prisma/Auth.js/generic background-worker proposals.
- Modular monolith, ₹99 per establishment, three public languages, 15-day grace and storage limits are proposed product defaults; review before commercial launch.
- Domain ownership is supported through bring-your-own verified mapping; no new customer domain purchase is required by development and automatic registrar purchases are excluded.
- Production payment/SMTP/DNS/CDN/TLS credentials and external services are deliberately not required to build/test the application. Local mocks are mandatory; production mocks are prohibited.
- Legal requirements and provider prices can change. Verify them at launch, and never market the platform as government-approved or guaranteed compliant.

**End of implementation specification.**
