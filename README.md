# Niventra Health

Multi-tenant healthcare establishment website and rate-card publishing SaaS for hospitals, clinics, dental clinics, pathology labs, and diagnostic centres.

> **Demo / Development Notice:** Seeded establishments, doctors, rates, and registration numbers are strictly synthetic fictional demo data. Do not claim statutory compliance or government approval without founder legal verification.

## Quick Start (Local Development)

```bash
pnpm install --frozen-lockfile
pnpm dev:bootstrap
pnpm dev
# In a second terminal:
pnpm worker
```

### Verification Commands

```bash
pnpm check          # lint + typecheck + unit tests
pnpm test:all       # unit + integration + security + E2E (Playwright + axe)
pnpm build          # production Next.js build
pnpm prod:preflight # validate production environment without printing secrets
```

### Reference Local URLs
- Central App & Marketing: `http://app.localhost:3000`
- Synthetic Hospital: `http://saihospital.localhost:3000/en`
- Synthetic Clinic: `http://patilclinic.localhost:3000/en`
- Synthetic Lab: `http://citylab.localhost:3000/en`
- Mailpit Inbox (when using Docker Compose): `http://localhost:8025`

## Production Reference
See [docs/handoff.md](docs/handoff.md) and `.env.production.example` for external provider setup and launch steps.

```bash
pnpm prod:preflight
docker compose --env-file .env.production -f infra/compose.prod.yaml config --quiet
docker compose --env-file .env.production -f infra/compose.prod.yaml up -d --build
```
