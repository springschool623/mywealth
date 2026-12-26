#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.dump>" >&2
  exit 1
fi

BACKUP_FILE="$1"
DB_USER="${POSTGRES_USER:-mywealth}"
DB_NAME="${POSTGRES_DB:-mywealth}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Error: Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

if command -v docker >/dev/null 2>&1; then
  echo "Restoring backup via Docker Compose postgres container <- ${BACKUP_FILE}"
  docker compose exec -T postgres pg_restore -U "$DB_USER" -d "$DB_NAME" --clean --if-exists --no-owner < "$BACKUP_FILE"
elif command -v pg_restore >/dev/null 2>&1; then
  : "${DATABASE_URL:?DATABASE_URL must be set when using local pg_restore}"
  echo "Restoring backup via local pg_restore <- ${BACKUP_FILE}"
  pg_restore -d "$DATABASE_URL" --clean --if-exists --no-owner "$BACKUP_FILE"
else
  echo "Error: Neither 'docker' nor 'pg_restore' is installed." >&2
  exit 1
fi

echo "Restore completed successfully from: ${BACKUP_FILE}"
