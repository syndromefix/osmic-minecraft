# Ручные команды (SQL и консоль)

Справочник команд для срочных случаев и разработки. **Предпочитайте админ-панель** ([ADMIN](ADMIN.md)): её действия пишутся в журнал аудита, прямой SQL — нет.

- [Привилегии и должности](#привилегии-и-должности) · [ORBIT](#orbit) · [Аккаунты](#аккаунты) · [Разбан, размут и плащ](#разбанразмут-и-плащ-цены-включение) · [Наказания](#наказания) · [Плащи игроков](#плащи-игроков)
- [Достижения, сезоны, гильдии](#достижения-сезоны-гильдии) · [Форум и новости](#форум-и-новости) · [Онлайн, Redis, лимиты](#онлайн-redis-лимиты) · [Лаунчер](#лаунчер) · [Обслуживание](#обслуживание)

Команды выполняются в папке проекта (Linux — bash, Windows — PowerShell: `docker compose …` одинаково; где отличается — указаны оба варианта). Имя пользователя и базы — как в `.env` (по умолчанию `osmic`). Замените `Ник`, коды и числа на свои.

Шаблон: `docker compose exec postgres psql -U osmic -d osmic -c "SQL"`

## Привилегии и должности
Коды привилегий: `player`, `nova`, `luna`, `astra`, `nebula`, `cosmos`. Коды должностей: `chief_admin`, `admin`, `developer`, `builder`, `moderator`, `helper`, `media`.
```bash
# выдать привилегию (на сайте: Админ-панель → Игроки → Управлять → Выдать привилегию)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET privilege_id=(SELECT id FROM privileges WHERE code='nova') WHERE lower(nickname)=lower('Ник');"
# назначить должность (заменяет привилегию в отображении)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET staff_position_id=(SELECT id FROM staff_positions WHERE code='moderator') WHERE lower(nickname)=lower('Ник');"
# снять должность
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET staff_position_id=NULL WHERE lower(nickname)=lower('Ник');"
# продажа привилегии в магазине: цена и описание (каждая особенность с новой строки); цена NULL = не продаётся
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE privileges SET price_orbit=500, description=E'Префикс в чате\nЦветной ник' WHERE code='nova';"
```

## ORBIT
```bash
# начислить 1000 ORBIT (запись в журнал делается вместе с изменением баланса)
docker compose exec postgres psql -U osmic -d osmic -c "WITH u AS (UPDATE accounts SET orbit_balance=orbit_balance+1000 WHERE lower(nickname)=lower('Ник') RETURNING id, orbit_balance) INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) SELECT id, 1000, orbit_balance, 'admin_grant', 'manual-' || gen_random_uuid() FROM u;"
# списать 500 ORBIT (не уйдёт в минус: если денег меньше, ничего не произойдёт)
docker compose exec postgres psql -U osmic -d osmic -c "WITH u AS (UPDATE accounts SET orbit_balance=orbit_balance-500 WHERE lower(nickname)=lower('Ник') AND orbit_balance>=500 RETURNING id, orbit_balance) INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) SELECT id, -500, orbit_balance, 'admin_debit', 'manual-' || gen_random_uuid() FROM u;"
# посмотреть баланс и последние операции
docker compose exec postgres psql -U osmic -d osmic -c "SELECT a.nickname, a.orbit_balance FROM accounts a WHERE lower(a.nickname)=lower('Ник');"
docker compose exec postgres psql -U osmic -d osmic -c "SELECT t.created_at, t.amount, t.balance_after, t.kind FROM orbit_transactions t JOIN accounts a ON a.id=t.account_id WHERE lower(a.nickname)=lower('Ник') ORDER BY t.id DESC LIMIT 20;"
# настройки: стоимость смены ника и пауза
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE settings SET value='200' WHERE key='nickname_change_cost';"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE settings SET value='14' WHERE key='nickname_change_cooldown_days';"
# пакет пополнения (цена в копейках/центах)
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO orbit_packages (code,name,orbit_amount,bonus_orbit,price_minor,currency,sort_order) VALUES ('p100','100 ORBIT',100,0,10000,'RUB',1);"
```

## Аккаунты
```bash
# подтвердить почту вручную (если письмо не дошло)
# ВНИМАНИЕ: команда обходит проверку пароля. На чужую почту мог зарегистрироваться посторонний, и тогда аккаунт достанется ему.
# Выполняйте, только если точно знаете, кто создал эту регистрацию; иначе пусть владелец почты зарегистрируется заново.
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET email_verified_at=now() WHERE lower(email)=lower('user@example.com');"
# отключить / включить аккаунт (отключённый не может войти; сессии завершить)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET status='disabled' WHERE lower(nickname)=lower('Ник');"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL AND account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET status='active' WHERE lower(nickname)=lower('Ник');"
# удалить аккаунт — только скриптом, см. «Удаление аккаунта» ниже
# завершить все сессии сайта у всех (все выйдут)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL;"
# список аккаунтов
docker compose exec postgres psql -U osmic -d osmic -c "SELECT nickname, email, created_at, status FROM accounts ORDER BY created_at DESC LIMIT 30;"
```
Пароль и почту игрок меняет сам: `/forgot-password` (сброс по коду на почту) и кабинет → Безопасность. Срочная ручная смена почты: `UPDATE accounts SET email='new@example.com' WHERE lower(nickname)=lower('Ник');`

### Удаление аккаунта
**Обычно достаточно отключить аккаунт** (команды выше или админ-панель): вход закрыт, а баны, платежи и форум остаются на месте, и это обратимо. Отключайте, а не удаляйте, если игрок нарушал правила (с удалением пропадут его баны), если у него есть оплаченные заказы или если он вёл на форуме темы с чужими ответами. Удаление — для тестовых аккаунтов и для просьб игрока стереть его данные.

```bash
cd /opt/osmic                     # папка нужного проекта; обе команды — в одном терминале
./infra/backup.sh                 # сначала копия: удаление необратимо
./infra/delete-account.sh Ник     # Linux-сервер
```
Скрипт работает с проектом, в папке которого лежит сам, откуда бы его ни запустили. `backup.sh` так не умеет: он берёт проект **текущей** папки, поэтому сначала `cd`. Перед подтверждением скрипт показывает проект, папку и контейнер — сверьте их, особенно если на сервере несколько копий проекта, — а также готовую команду резервной копии именно этого проекта. Если контейнер запущен из другой папки (например, две копии в одноимённых папках), скрипт откажет. Выбрать проект из другой папки можно только явно, через `COMPOSE_PROJECT_NAME`: скрипт предупредит об этом и предложит сохранить копию в отдельный файл `backups/delete-account_*.dump`, чтобы она не вытеснила копии этого проекта (такой файл удалите потом сами). `COMPOSE_FILE` проект не выбирает.

Скрипт показывает, что будет удалено, и просит ввести никнейм ещё раз (точно, с учётом регистра). Всё удаляется одной транзакцией: либо целиком, либо ничего. Простой `DELETE FROM accounts` не сработает, если у игрока были операции с ORBIT или заказы: журнал ORBIT и заказы намеренно защищены от случайного удаления вместе с аккаунтом.

**Скрипт откажет**, если:
- есть оплаченный заказ (`paid`): это финансовый документ, отключите аккаунт;
- игрок — лидер гильдии с другими участниками: сначала пусть передаст лидерство или распустит её (удалить гильдию можно и в админ-панели).

**Исчезнет безвозвратно:**
- почта, пароль, сессии, скин, плащ, соцсети, друзья, реакции, уведомления, история никнеймов;
- баланс и журнал ORBIT, покупки, неоплаченные заказы. Если по заказу «ожидает оплаты» деньги всё же придут, зачислить их будет некуда: сверьтесь с платёжным провайдером;
- статистика, достижения и участие в матчах (сами матчи остаются);
- **наказания, в том числе действующие баны**: никнейм и почта освободятся, и на них можно зарегистрироваться заново. Новый аккаунт снова получит стартовые ORBIT (`OSMIC_INITIAL_ORBIT`), если они включены;
- **темы игрока на форуме вместе с чужими ответами в них**, его сообщения в других темах и загруженные им картинки (в чужих сообщениях они перестанут открываться);
- гильдия, если игрок в ней единственный.

**Останется:**
- журнал аудита (`audit_log`): записи о входах и действиях с IP-адресом, идентификатором и никнеймом. В админ-панели такие действия будут без имени автора. Само удаление в журнал не пишется;
- никнейм в чужих данных: уведомления («Ник ответил…»), упоминания в сообщениях форума;
- новости, выданные им наказания и роли — без имени автора;
- резервные копии в `backups/` (хранятся 14 последних) и копии на других серверах. Восстановление из такой копии вернёт аккаунт;
- логи контейнеров;
- ключи Redis: ограничения частоты (в части из них есть почта или IP) живут до часа, отметка «онлайн» — 90 секунд, токен входа лаунчера — 2 минуты. Чистить их не нужно, но токен, выданный перед удалением, игровой сервер ещё может принять.

Если игрок сейчас на игровом сервере, скрипт его не отключит.

## Разбан/Размут и плащ (цены, включение)
Удобнее в админ-панели (Магазин → «Разбан и размут», «Плащ»). Вручную:
```bash
# цены (в ORBIT) и включение (1 = продаётся, 0 = выключено)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE settings SET value='300' WHERE key='unban_cost';"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE settings SET value='100' WHERE key='unmute_cost';"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE settings SET value='1' WHERE key IN ('unban_enabled','unmute_enabled');"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE settings SET value='0' WHERE key='unmute_enabled';"
# цена плаща (0 = не продаётся)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE settings SET value='500' WHERE key='cape_price';"
# запретить выкуп всех активных наказаний игрока / вернуть возможность
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE punishments SET no_buyout=true WHERE revoked_at IS NULL AND account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE punishments SET no_buyout=false WHERE revoked_at IS NULL AND account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
```

## Наказания
```bash
# бан на 7 дней (issued_by NULL = система)
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO punishments (account_id,type,reason,scope,issued_by,expires_at) SELECT id,'ban','Причина','network',NULL,now()+interval '7 days' FROM accounts WHERE lower(nickname)=lower('Ник');"
# снять все активные наказания игрока
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE punishments SET revoked_at=now() WHERE revoked_at IS NULL AND account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
```

## Плащи игроков
Плащ — это право (покупается один раз) + загруженный PNG 64×32. Игрок загружает плащ сам в кабинете.
```bash
# выдать игроку право на плащ бесплатно (он сможет загружать плащи)
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO account_capes (account_id, price_paid) SELECT id, 0 FROM accounts WHERE lower(nickname)=lower('Ник') ON CONFLICT DO NOTHING;"
# убрать у игрока загруженный плащ (право остаётся)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE account_capes SET png=NULL WHERE account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
# у кого есть право на плащ
docker compose exec postgres psql -U osmic -d osmic -c "SELECT a.nickname, c.unlocked_at, c.png IS NOT NULL AS has_cape FROM account_capes c JOIN accounts a ON a.id=c.account_id ORDER BY c.unlocked_at DESC LIMIT 30;"
```

## Достижения, сезоны, гильдии
```bash
# автоматическое достижение: 10 побед в BedWars (stat_mode '*' = все режимы)
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO achievements (code,name,description,rarity,category,icon,stat_mode,stat_key,threshold) VALUES ('bw_10_wins','Десять побед','Выиграйте 10 матчей в BedWars','common','bedwars','🛏️','bedwars','wins',10);"
# выдать достижение вручную
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO account_achievements (account_id,achievement_id) SELECT a.id,x.id FROM accounts a, achievements x WHERE lower(a.nickname)=lower('Ник') AND x.code='bw_10_wins' ON CONFLICT DO NOTHING;"
# сезон
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO seasons (name,starts_at,ends_at) VALUES ('Сезон 1', now(), now()+interval '90 days');"
# гильдии создаются в игре (внутренний API, [INTERNAL_API](INTERNAL_API.md)). Срочно вручную: создать гильдию красного цвета с лидером Ник
docker compose exec postgres psql -U osmic -d osmic -c "WITH g AS (INSERT INTO guilds (name, tag, color) VALUES ('Red Wolves','RED','#FF5555') RETURNING id) INSERT INTO guild_members (guild_id, account_id, role) SELECT g.id, a.id, 'leader' FROM g, accounts a WHERE lower(a.nickname)=lower('Ник');"
# цвет гильдии
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE guilds SET color='#55FF55' WHERE lower(name)=lower('Название');"
# убрать аватар/баннер гильдии
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE guilds SET avatar_data=NULL, banner_data=NULL WHERE lower(name)=lower('Название');"
# гильдия: уровень и опыт (их будут обновлять игровые серверы)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE guilds SET level=5, xp=1200 WHERE lower(name)=lower('Название');"
# удалить гильдию
docker compose exec postgres psql -U osmic -d osmic -c "DELETE FROM guilds WHERE lower(name)=lower('Название');"
```

## Форум и новости
```bash
# закрепить / закрыть / удалить тему (номер темы виден в адресе /forum/topic/НОМЕР)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE forum_topics SET pinned=true WHERE id=1;"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE forum_topics SET closed=true WHERE id=1;"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE forum_topics SET deleted=true WHERE id=1;"
# блокировка на форуме на 7 дней
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO forum_blocks (account_id,until,reason) SELECT id, now()+interval '7 days','Нарушение правил' FROM accounts WHERE lower(nickname)=lower('Ник') ON CONFLICT (account_id) DO UPDATE SET until=EXCLUDED.until, reason=EXCLUDED.reason;"
# снять блокировку
docker compose exec postgres psql -U osmic -d osmic -c "DELETE FROM forum_blocks WHERE account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
# новость на главной
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO news (kind,title,body) VALUES ('news','Открытие сервера','Текст новости');"
# системное уведомление игроку
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO notifications (account_id,type,text) SELECT id,'system','Текст уведомления' FROM accounts WHERE lower(nickname)=lower('Ник');"
```

## Онлайн, Redis, лимиты
```bash
# показать режим «онлайн» вручную (для проверки сайта): ключ живёт 600 секунд
docker compose exec redis redis-cli SET osmic:online:bedwars 12 EX 600
# показать игрока онлайн (ник в нижнем регистре) и его режим
docker compose exec redis redis-cli SET osmic:player:online:ник 1 EX 600
docker compose exec redis redis-cli SET osmic:player:mode:ник bedwars EX 600
# сбросить ограничения частоты (если вы сами заблокировали себя попытками входа)
docker compose exec redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli DEL"
```

## Лаунчер
```bash
# опубликовать релиз лаунчера на сайте (страница /download и автообновление) — подробно в docs/LAUNCHER.md
SITE_URL=https://ваш-домен infra/publish-launcher.sh 0.1.0 /путь/к/артефактам "Заметки к релизу"
ls downloads/                      # что сейчас опубликовано: установщики, latest.json, updater.json
cat downloads/latest.json          # версия и контрольные суммы
# снять релиз с сайта (страница покажет «первый релиз ещё не опубликован»)
rm downloads/latest.json downloads/updater.json
# выдан ли токен входа (ключи живут 120 с; значение — ник|режим)
docker compose exec redis redis-cli --scan --pattern 'osmic:launch:token:*'
```
Как выпускать релизы: [LAUNCHER](LAUNCHER.md#релиз-и-публикация-на-сайте).

## Обслуживание
```bash
docker compose ps                         # состояние контейнеров
docker compose logs backend --tail 100    # логи backend
docker compose logs website --tail 100    # логи сайта
docker compose restart backend            # перезапуск
docker compose up -d --build              # пересборка после обновления файлов
docker compose exec postgres psql -U osmic -d osmic   # консоль базы (выход: \q)
docker compose exec postgres sh -c "pg_dump -U osmic -d osmic -Fc -f /tmp/backup.dump"   # резервная копия внутри контейнера
docker compose cp postgres:/tmp/backup.dump ./backup.dump                                # забрать файл на свой компьютер (без порчи бинарных данных)
```
Резервные копии и восстановление на сервере: [PRODUCTION](PRODUCTION.md#9-резервные-копии).
