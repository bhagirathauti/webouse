#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL backup script for Niventra Health
# Usage: DATABASE_URL=... BACKUP_ENCRYPTION_KEY=... BACKUP_DIR=/backups ./infra/scripts/backup.sh

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="${BACKUP_DIR:-.local-backups}"
OUT_FILE="${BACKUP_DIR}/niventra-${TIMESTAMP}.sql.gz.enc"

mkdir -p "${BACKUP_DIR}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is required" >&2
  exit 1
fi
if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERROR: BACKUP_ENCRYPTION_KEY is required" >&2
  exit 1
fi

echo "[backup] Dumping PostgreSQL database..."
pg_dump "${DATABASE_URL}" --no-owner --no-acl --clean --if-exists \
  | gzip -9 \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_KEY -out "${OUT_FILE}"

echo "[backup] Encrypted backup written to ${OUT_FILE}"

# Prune local backups older than RETENTION_DAYS (default 14)
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
find "${BACKUP_DIR}" -name "niventra-*.sql.gz.enc" -mtime +"${RETENTION_DAYS}" -delete
echo "[backup] Completed successfully."
