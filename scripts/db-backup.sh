#!/usr/bin/env bash
set -euo pipefail

OUTPUT_DIR="${1:-backups}"
DB_USER="${POSTGRES_USER:-mywealth}"
DB_NAME="${POSTGRES_DB:-mywealth}"

mkdir -p "$OUTPUT_DIR"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="${OUTPUT_DIR}/mywealth-${TIMESTAMP}.dump"

if command -v docker >/dev/null 2>&1; then
  echo "Creating backup via Docker Compose postgres container -> ${BACKUP_FILE}"
  docker compose exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$BACKUP_FILE"
elif command -v pg_dump >/dev/null 2>&1; then
  : "${DATABASE_URL:?DATABASE_URL must be set when using local pg_dump}"
  echo "Creating backup via local pg_dump -> ${BACKUP_FILE}"
  pg_dump "$DATABASE_URL" -Fc -f "$BACKUP_FILE"
else
  echo "Error: Neither 'docker' nor 'pg_dump' is installed." >&2
  exit 1
fi

echo "Backup completed successfully: ${BACKUP_FILE}"
