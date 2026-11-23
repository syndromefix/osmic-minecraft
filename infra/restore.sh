#!/usr/bin/env bash
# Восстановление БД из копии. ВНИМАНИЕ: текущие данные будут заменены.
# Использование: ./infra/restore.sh backups/osmic_2026-11-14_0400.dump
set -euo pipefail
[ $# -eq 1 ] || { echo "Использование: $0 файл.dump"; exit 1; }
read -r -p "Заменить текущую базу данными из $1? (yes/no) " ans
[ "$ans" = "yes" ] || { echo "Отмена"; exit 1; }
docker compose stop backend website
docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < "$1"
docker compose start backend website
echo "Восстановлено."
