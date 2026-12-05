#!/bin/bash
# Daily PostgreSQL backup on VPS-DB (docs/architecture.md section 7, decisions T31).
# 1. pg_dump (custom format) inside the postgres container into ./backups
# 2. upload to the Cloudflare R2 backup bucket (S3 API, via the aws-cli container)
# 3. delete local dumps older than BACKUP_KEEP_LOCAL_DAYS
# On any failure, e-mail ALERT_TO through Google Workspace SMTP (if configured).
#
# Cron (as the deploy user, in the folder holding docker-compose.yml and .env):
#   15 2 * * * cd /opt/nhadepqua/db && ./backup.sh >> backups/backup.log 2>&1
# Set BACKUP_UPLOAD=false to only create the local dump (testing).
set -euo pipefail

cd "$(dirname "$0")"
# Read KEY=VALUE lines literally (no shell evaluation, so passwords may contain any character).
while IFS='=' read -r key value; do
  export "$key=$value"
done < <(grep -E '^[A-Z_][A-Z0-9_]*=' .env)

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="nhadepqua-${stamp}.dump"

send_alert() {
  local message="$1"
  if [[ -z "${ALERT_SMTP_USER:-}" || -z "${ALERT_SMTP_PASSWORD:-}" || -z "${ALERT_TO:-}" ]]; then
    echo "ALERT (no SMTP configured): ${message}" >&2
    return 0
  fi
  printf 'From: %s\nTo: %s\nSubject: [nhadepqua] DB backup FAILED\n\n%s\nHost: %s\nTime (UTC): %s\n' \
    "$ALERT_SMTP_USER" "$ALERT_TO" "$message" "$(hostname)" "$stamp" |
    curl --silent --show-error --ssl-reqd --url "smtps://smtp.gmail.com:465" \
      --user "${ALERT_SMTP_USER}:${ALERT_SMTP_PASSWORD}" \
      --mail-from "$ALERT_SMTP_USER" --mail-rcpt "$ALERT_TO" --upload-file - ||
    echo "Could not send alert e-mail" >&2
}

trap 'rm -f "backups/${file}"; send_alert "Backup ${file} failed at line ${LINENO}."' ERR

mkdir -p backups
docker compose exec -T -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" postgres \
  pg_dump --username "$DB_SUPERUSER" --dbname "$DB_NAME" --format=custom --file "/backups/${file}"

# A dump that cannot be listed is not a backup
docker compose exec -T postgres pg_restore --list "/backups/${file}" >/dev/null
echo "$(date -u +%FT%TZ) dump ok: ${file} ($(du -h "backups/${file}" | cut -f1))"

if [[ "${BACKUP_UPLOAD:-true}" == "true" ]]; then
  docker run --rm \
    -v "$(pwd)/backups:/backups:ro" \
    -e AWS_ACCESS_KEY_ID="$BACKUP_R2_ACCESS_KEY_ID" \
    -e AWS_SECRET_ACCESS_KEY="$BACKUP_R2_SECRET_ACCESS_KEY" \
    -e AWS_DEFAULT_REGION=auto \
    amazon/aws-cli s3 cp "/backups/${file}" "s3://${BACKUP_R2_BUCKET}/daily/${file}" \
    --endpoint-url "$BACKUP_R2_ENDPOINT" --only-show-errors
  echo "$(date -u +%FT%TZ) uploaded: s3://${BACKUP_R2_BUCKET}/daily/${file}"
fi

find backups -name 'nhadepqua-*.dump' -mtime +"${BACKUP_KEEP_LOCAL_DAYS:-3}" -delete
