#!/usr/bin/env bash
# Резервная копия БД PostgreSQL. Использование: ./infra/backup.sh   (запускать из корня проекта)
# Рекомендуется раз в сутки через cron: 0 4 * * * cd /opt/osmic && ./infra/backup.sh
set -euo pipefail
mkdir -p backups
FILE="backups/osmic_$(date +%F_%H%M).dump"
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$FILE"
echo "Готово: $FILE ($(du -h "$FILE" | cut -f1))"
# Хранить 14 последних копий
ls -1t backups/osmic_*.dump | tail -n +15 | xargs -r rm --
