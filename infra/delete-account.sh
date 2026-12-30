#!/usr/bin/env bash
# Полное удаление аккаунта. ВНИМАНИЕ: необратимо. Сначала сделайте резервную копию (команду покажет скрипт).
# Использование: ./infra/delete-account.sh Ник
# Работает с проектом, в папке которого лежит сам скрипт, откуда бы его ни запустили.
# Что удаляется, что остаётся и когда лучше отключить аккаунт: docs/OPERATIONS.md, раздел «Удаление аккаунта».
set -euo pipefail
[ $# -eq 1 ] || { echo "Использование: $0 Ник"; exit 1; }

# Те же правила, что на сайте. LC_ALL=C: только латиница, независимо от языка системы.
valid_nick() { local LC_ALL=C; [[ $1 =~ ^[A-Za-z0-9_]{3,16}$ ]]; }
valid_nick "$1" || { echo "Некорректный никнейм: 3–16 символов, латинские буквы, цифры и _"; exit 1; }

# Контейнер выбирается один раз: сводка и удаление обращаются к нему по идентификатору.
ROOT=$(dirname -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")")
cd -- "$ROOT"
CID=$(docker compose ps -q postgres)
[[ $CID =~ ^[0-9a-f]+$ ]] || { echo "Нужен ровно один запущенный контейнер postgres для проекта в $ROOT: docker compose ps"; exit 1; }
label() { docker inspect -f "{{index .Config.Labels \"com.docker.compose.$1\"}}" "$CID"; }
PROJECT=$(label project)
WORKDIR=$(label project.working_dir)
CONTAINER=$(docker inspect -f '{{.Name}}' "$CID")
# Имя проекта по умолчанию — имя папки, поэтому у двух копий в одноимённых папках оно совпадает.
# Чужую папку разрешает только явный COMPOSE_PROJECT_NAME. COMPOSE_FILE задают ради production-файла, это не выбор проекта.
FOREIGN=
if [ "$(readlink -m -- "$WORKDIR")" != "$ROOT" ]; then
  FOREIGN=1
  if [ -z "${COMPOSE_PROJECT_NAME:-}" ]; then
    echo "Отказ: контейнер ${CONTAINER#/} (проект $PROJECT) запущен из другой папки: $WORKDIR"
    echo "Скрипт лежит в $ROOT. Запустите скрипт из той папки, где работает нужный проект."
    exit 1
  fi
fi

# SQL приходит через stdin, значения — только через переменные psql (-v), в текст запроса они не вставляются.
db() {
  docker exec -i "$CID" sh -c \
    'exec psql -X -q -A -t -v ON_ERROR_STOP=1 -v VERBOSITY=terse -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' psql "$@"
}

# Первая строка — данные для скрипта, остальные — сводка для человека. Только чтение.
INFO=$(db -v nick="$1" <<'SQL' | tr -d '\001-\010\013-\037\177'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT (SELECT id FROM accounts WHERE lower(nickname) = lower(:'nick')) AS acc
\gset
\if :{?acc}
SELECT a.id || ' ' || a.nickname
    || ' ' || (SELECT count(*) FROM payment_orders WHERE account_id = a.id AND status = 'paid')
    || ' ' || COALESCE(g.guild_id, 0)
    || ' ' || (SELECT count(*) FROM guild_members WHERE guild_id = g.guild_id AND account_id <> a.id)
FROM accounts a LEFT JOIN guild_members g ON g.account_id = a.id AND g.role = 'leader' WHERE a.id = :'acc';

SELECT 'База:                 ' || current_database();
SELECT 'Никнейм:              ' || nickname FROM accounts WHERE id = :'acc';
SELECT 'Почта:                ' || email FROM accounts WHERE id = :'acc';
SELECT 'Создан:               ' || to_char(created_at, 'YYYY-MM-DD') || ', статус: ' || status FROM accounts WHERE id = :'acc';
SELECT 'Должность и роли:     ' || COALESCE((SELECT s.display_name FROM accounts a JOIN staff_positions s ON s.id = a.staff_position_id WHERE a.id = :'acc'), 'нет')
    || ' / ' || COALESCE((SELECT string_agg(r.name, ', ') FROM account_roles ar JOIN roles r ON r.id = ar.role_id WHERE ar.account_id = :'acc'), 'нет');
SELECT 'Баланс ORBIT:         ' || orbit_balance || ', операций в журнале: ' || (SELECT count(*) FROM orbit_transactions WHERE account_id = :'acc')
    FROM accounts WHERE id = :'acc';
SELECT 'Заказы на пополнение: оплаченных ' || count(*) FILTER (WHERE status = 'paid') || ', ожидают оплаты ' || count(*) FILTER (WHERE status = 'pending')
    || ', неуспешных ' || count(*) FILTER (WHERE status = 'failed') FROM payment_orders WHERE account_id = :'acc';
SELECT 'Предметы магазина:    ' || count(*) FROM account_items WHERE account_id = :'acc';
SELECT 'Гильдия:              ' || COALESCE((SELECT g.name || ' (' || m.role || '), других участников: '
    || (SELECT count(*) FROM guild_members o WHERE o.guild_id = g.id AND o.account_id <> m.account_id)
    FROM guild_members m JOIN guilds g ON g.id = m.guild_id WHERE m.account_id = :'acc'), 'нет');
SELECT 'Темы на форуме:       ' || count(*) || ', в них чужих сообщений: '
    || (SELECT count(*) FROM forum_posts p JOIN forum_topics t ON t.id = p.topic_id WHERE t.author_id = :'acc' AND p.author_id <> :'acc')
    || ' (удалятся вместе с темами)' FROM forum_topics WHERE author_id = :'acc';
SELECT 'Сообщения на форуме:  ' || count(*) || ', картинок: ' || (SELECT count(*) FROM forum_images WHERE account_id = :'acc')
    FROM forum_posts WHERE author_id = :'acc';
SELECT 'Наказания:            ' || count(*) || ', действующих банов и мутов: '
    || count(*) FILTER (WHERE type IN ('ban', 'mute') AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()))
    || ' (перестанут действовать)' FROM punishments WHERE account_id = :'acc';
\endif
COMMIT;
SQL
)
[ -n "$INFO" ] || { echo "Аккаунт с никнеймом $1 не найден"; exit 1; }
read -r ACC NICK PAID GUILD MEMBERS <<< "${INFO%%$'\n'*}"

echo "Проект:               $PROJECT (папка $WORKDIR)"
echo "Контейнер:            ${CONTAINER#/} (${CID:0:12})"
[ -z "$FOREIGN" ] || echo "ВНИМАНИЕ: проект задан через COMPOSE_PROJECT_NAME и запущен не из папки скрипта ($ROOT)"
echo "Будет удалён аккаунт:"
echo "${INFO#*$'\n'}"
echo

if [ "$PAID" -gt 0 ]; then
  echo "Удаление невозможно: есть оплаченные заказы ($PAID), это финансовые документы."
  echo "Отключите аккаунт вместо удаления: docs/OPERATIONS.md, раздел «Аккаунты»."
  exit 1
fi
if [ "$MEMBERS" -gt 0 ]; then
  echo "Удаление невозможно: игрок — лидер гильдии, в которой есть другие участники ($MEMBERS)."
  echo "Сначала передайте лидерство другому участнику или распустите гильдию."
  exit 1
fi
[ "$GUILD" = 0 ] || echo "Игрок — единственный участник своей гильдии: она будет распущена."
echo "Это необратимо. Резервная копия именно этого проекта:"
if [ -z "${COMPOSE_PROJECT_NAME:-}" ]; then
  printf '  (cd %q && COMPOSE_PROJECT_NAME=%q ./infra/backup.sh)\n' "$ROOT" "$PROJECT"
else
  # backup.sh хранит в backups/ только 14 последних osmic_*.dump: копия другого проекта вытеснила бы копии этого.
  printf "  (mkdir -p %q && docker exec %s sh -c 'pg_dump -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Fc' > %q)\n" \
    "$ROOT/backups" "${CID:0:12}" "$ROOT/backups/delete-account_${PROJECT}_$(date +%F_%H%M%S).dump"
  echo "  Этот файл не удаляется автоматически: уберите его, когда он станет не нужен."
fi
ans=
read -r -p "Для подтверждения введите никнейм точно как в сводке: " ans || true
[ "$ans" = "$NICK" ] || { echo "Отмена, ничего не изменено"; exit 1; }

# Одна транзакция. Пока оператор читал сводку, данные могли измениться, поэтому условия проверяются заново под блокировкой.
if ! db -v acc="$ACC" -v nick="$NICK" -v guild="$GUILD" <<'SQL'
\o /dev/null
BEGIN;
SET LOCAL lock_timeout = '10s';
SELECT set_config('osmic.acc', :'acc', true), set_config('osmic.nick', :'nick', true), set_config('osmic.guild', :'guild', true);
DO $$
DECLARE
    acc uuid := current_setting('osmic.acc');
    shown_guild bigint := current_setting('osmic.guild');
    led_guild bigint;
BEGIN
    -- Заказы раньше аккаунта: в том же порядке строки блокирует вебхук оплаты.
    PERFORM 1 FROM payment_orders WHERE account_id = acc FOR UPDATE;
    PERFORM 1 FROM accounts WHERE id = acc AND nickname = current_setting('osmic.nick') FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'аккаунт изменился или уже удалён, запустите скрипт заново'; END IF;
    IF EXISTS (SELECT 1 FROM payment_orders WHERE account_id = acc AND status = 'paid') THEN
        RAISE EXCEPTION 'появился оплаченный заказ, удаление невозможно';
    END IF;

    SELECT guild_id INTO led_guild FROM guild_members WHERE account_id = acc AND role = 'leader' FOR UPDATE;
    IF COALESCE(led_guild, 0) <> shown_guild THEN RAISE EXCEPTION 'гильдия игрока изменилась, запустите скрипт заново'; END IF;
    PERFORM 1 FROM guilds WHERE id = led_guild FOR UPDATE;   -- новые участники не вступят до конца транзакции
    IF EXISTS (SELECT 1 FROM guild_members WHERE guild_id = led_guild AND account_id <> acc) THEN
        RAISE EXCEPTION 'в гильдии игрока появились другие участники, запустите скрипт заново';
    END IF;

    DELETE FROM guilds WHERE id = led_guild;
    DELETE FROM payment_orders WHERE account_id = acc AND status <> 'paid';
    DELETE FROM orbit_transactions WHERE account_id = acc;
    DELETE FROM accounts WHERE id = acc;                     -- остальное удаляется по ON DELETE CASCADE
END $$;
COMMIT;
SQL
then
  echo "Удаление не выполнено. При ошибке транзакция отменяется целиком: частичного удаления не бывает."
  echo "Если прервалась связь с базой, запустите скрипт ещё раз: он покажет, существует ли аккаунт."
  exit 1
fi
echo "Аккаунт $NICK удалён."
