# Niventra Health — Operations Runbook

## 1. Provisioning the First Platform Admin
Never create administrators through public signup. Create the user account first, verify email, enable MFA (`twoFactor`), then grant the staff role via CLI:
```bash
pnpm staff:grant -- --email=ops@your-domain.in --role=admin
```
To revoke:
```bash
pnpm staff:grant -- --email=ops@your-domain.in --revoke
```

## 2. Production Preflight & Deployment
```bash
pnpm prod:preflight -- --env-file=.env.production
docker compose --env-file .env.production -f infra/compose.prod.yaml config --quiet
./infra/scripts/backup.sh   # Always backup before schema migrations
pnpm db:migrate
docker compose --env-file .env.production -f infra/compose.prod.yaml up -d --build
```

## 3. Custom Domain DNS Options
- **Default Wildcard Subdomain**: Point `*.YOUR-DOMAIN.in` (proxied via Cloudflare) and `app.YOUR-DOMAIN.in` to the VPS.
- **Custom Customer Domain (Direct to Caddy Origin)**: Customer adds TXT `_niventra-verify.<host>` and points CNAME to `CUSTOM_DOMAIN_TARGET` (or A record for apex). Caddy queries `/api/internal/tls-authorize` privately before issuing ACME TLS certs.
- **Cloudflare for SaaS Alternative**: Optional paid add-on if edge CDN caching is desired for external custom domains.

## 4. Backup & Restore Drill
- Run `infra/scripts/backup.sh` daily via cron/systemd timer and sync encrypted `.sql.gz.enc` files off-site (R2/S3 backup bucket with separate credentials).
- Test quarterly using `infra/scripts/restore-verify.sh` against a **disposable** PostgreSQL database (never production).
- Persist Docker volume `caddy_data` across deploys so ACME certificates are not re-issued and rate-limited.

## 5. Worker & Webhook Incidents
- Check failed webhooks in `/platform` (`webhook_events.state = 'failed'`) and dead-letter outbox jobs (`outbox_events.state = 'dead_letter'`).
- Re-trigger worker reconciliation safely because all webhook and outbox handlers are idempotent.
- For billing disputes or refunds, process the refund inside the Razorpay dashboard and record the manual reference in audit notes.

## 6. Scaling Triggers & Cost Assumptions
- Starting VPS target: 2 vCPU / 8 GB RAM (~₹1,500–2,000/month estimated; verify current pricing and taxes).
- Triggers to scale: sustained CPU >70%, PostgreSQL connection saturation, p95 origin >800ms, or queue backlog >100 jobs for >5 minutes.
