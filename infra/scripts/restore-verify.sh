#!/usr/bin/env bash
set -euo pipefail

# Non-destructive restore verification drill into a DISPOSABLE target database.
# Never overwrites production directly.
# Usage: RESTORE_TEST_DB_URL=... BACKUP_ENCRYPTION_KEY=... ./infra/scripts/restore-verify.sh <backup.sql.gz.enc>

BACKUP_FILE="${1:-}"
if [[ -z "${BACKUP_FILE}" || ! -f "${BACKUP_FILE}" ]]; then
  echo "Usage: $0 <path-to-encrypted-backup.sql.gz.enc>" >&2
  exit 1
fi
if [[ -z "${RESTORE_TEST_DB_URL:-}" || -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERROR: RESTORE_TEST_DB_URL and BACKUP_ENCRYPTION_KEY are required" >&2
  exit 1
fi

if [[ "${APP_ENV:-}" == "production" ]]; then
  echo "REFUSED: restore-verify.sh is strictly for disposable verification databases." >&2
  exit 1
fi

echo "[restore-verify] Decrypting and restoring into disposable DB..."
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "${BACKUP_FILE}" \
  | gunzip \
  | psql "${RESTORE_TEST_DB_URL}" -v ON_ERROR_STOP=1 >/dev/null

EST_COUNT="$(psql "${RESTORE_TEST_DB_URL}" -tAc "SELECT count(*) FROM establishments;")"
REV_COUNT="$(psql "${RESTORE_TEST_DB_URL}" -tAc "SELECT count(*) FROM site_revisions;")"
echo "[restore-verify] OK — restored establishments=${EST_COUNT}, site_revisions=${REV_COUNT}"
