# Ручные команды (SQL и консоль)

Все команды выполняются в папке проекта (PowerShell на Windows, bash на Linux: команды `docker compose ...` одинаковые; где они отличаются, указаны оба варианта).
Имя пользователя и базы — как в `.env` (по умолчанию `osmic`). Замените `Ник`, коды и числа на свои.
**Предпочитайте админ-панель**: действия через неё пишутся в журнал аудита, а прямой SQL — нет.

Шаблон: `docker compose exec postgres psql -U osmic -d osmic -c "SQL"`

## Привилегии и должности
Коды привилегий: `player`, `nova`, `luna`, `astra`, `nebula`, `cosmos`. Коды должностей: `chief_admin`, `admin`, `developer`, `builder`, `moderator`, `helper`, `media`.
```powershell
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
```powershell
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

## Косметика
Типы: `pet`, `wings`, `aura`, `hands`, `legs`, `head`, `effect` (плащи — отдельная система, см. ниже).
```powershell
# добавить предмет в каталог
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO cosmetic_items (code,name,description,type,price_orbit,sort_order) VALUES ('wings_blue','Синие крылья','','wings',300,10);"
# выдать предмет игроку бесплатно
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO account_items (account_id,item_id,price_paid) SELECT a.id,i.id,0 FROM accounts a, cosmetic_items i WHERE lower(a.nickname)=lower('Ник') AND i.code='wings_blue' ON CONFLICT DO NOTHING;"
# забрать предмет у игрока (и снять, если надет)
docker compose exec postgres psql -U osmic -d osmic -c "DELETE FROM account_equipped WHERE account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник')) AND item_id=(SELECT id FROM cosmetic_items WHERE code='wings_blue');"
docker compose exec postgres psql -U osmic -d osmic -c "DELETE FROM account_items WHERE account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник')) AND item_id=(SELECT id FROM cosmetic_items WHERE code='wings_blue');"
# убрать товар из продажи (у купивших остаётся)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE cosmetic_items SET active=false WHERE code='wings_blue';"
# что есть у игрока
docker compose exec postgres psql -U osmic -d osmic -c "SELECT i.code,i.name,i.type FROM account_items ai JOIN cosmetic_items i ON i.id=ai.item_id JOIN accounts a ON a.id=ai.account_id WHERE lower(a.nickname)=lower('Ник');"
```

## Аккаунты
```powershell
# подтвердить почту вручную (если письмо не дошло)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET email_verified_at=now() WHERE lower(email)=lower('user@example.com');"
# отключить / включить аккаунт (отключённый не может войти; сессии завершить)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET status='disabled' WHERE lower(nickname)=lower('Ник');"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL AND account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET status='active' WHERE lower(nickname)=lower('Ник');"
# удалить аккаунт со всеми данными (необратимо)
docker compose exec postgres psql -U osmic -d osmic -c "DELETE FROM accounts WHERE lower(nickname)=lower('Ник');"
# завершить все сессии сайта у всех (все выйдут)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL;"
# список аккаунтов
docker compose exec postgres psql -U osmic -d osmic -c "SELECT nickname, email, created_at, status FROM accounts ORDER BY created_at DESC LIMIT 30;"
```
Пароль и почту игрок меняет сам: `/forgot-password` (сброс по коду на почту) и кабинет → Безопасность. Срочная ручная смена почты: `UPDATE accounts SET email='new@example.com' WHERE lower(nickname)=lower('Ник');`

## Разбан/Размут и плащ (цены, включение)
Удобнее в админ-панели (Магазин → «Разбан и размут», «Плащ»). Вручную:
```powershell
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
```powershell
# бан на 7 дней (issued_by NULL = система)
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO punishments (account_id,type,reason,scope,issued_by,expires_at) SELECT id,'ban','Причина','network',NULL,now()+interval '7 days' FROM accounts WHERE lower(nickname)=lower('Ник');"
# снять все активные наказания игрока
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE punishments SET revoked_at=now() WHERE revoked_at IS NULL AND account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
```

## Плащи игроков
Плащ — это право (покупается один раз) + загруженный PNG 64×32. Игрок загружает плащ сам в кабинете.
```powershell
# выдать игроку право на плащ бесплатно (он сможет загружать плащи)
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO account_capes (account_id, price_paid) SELECT id, 0 FROM accounts WHERE lower(nickname)=lower('Ник') ON CONFLICT DO NOTHING;"
# убрать у игрока загруженный плащ (право остаётся)
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE account_capes SET png=NULL WHERE account_id=(SELECT id FROM accounts WHERE lower(nickname)=lower('Ник'));"
# у кого есть право на плащ
docker compose exec postgres psql -U osmic -d osmic -c "SELECT a.nickname, c.unlocked_at, c.png IS NOT NULL AS has_cape FROM account_capes c JOIN accounts a ON a.id=c.account_id ORDER BY c.unlocked_at DESC LIMIT 30;"
```
Косметика убрана из интерфейса сайта и админ-панели (загрузка картинок предметов в панели больше недоступна); раздел «Косметика» выше описывает только ручную работу с каталогом через SQL.

## Достижения, сезоны, гильдии
```powershell
# автоматическое достижение: 10 побед в BedWars (stat_mode '*' = все режимы)
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO achievements (code,name,description,rarity,category,icon,stat_mode,stat_key,threshold) VALUES ('bw_10_wins','Десять побед','Выиграйте 10 матчей в BedWars','common','bedwars','🛏️','bedwars','wins',10);"
# выдать достижение вручную
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO account_achievements (account_id,achievement_id) SELECT a.id,x.id FROM accounts a, achievements x WHERE lower(a.nickname)=lower('Ник') AND x.code='bw_10_wins' ON CONFLICT DO NOTHING;"
# сезон
docker compose exec postgres psql -U osmic -d osmic -c "INSERT INTO seasons (name,starts_at,ends_at) VALUES ('Сезон 1', now(), now()+interval '90 days');"
# гильдии создаются в игре (внутренний API, docs/INTERNAL_API.md). Срочно вручную: создать гильдию красного цвета с лидером Ник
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
```powershell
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
```powershell
# показать режим «онлайн» вручную (для проверки сайта): ключ живёт 600 секунд
docker compose exec redis redis-cli SET osmic:online:bedwars 12 EX 600
# показать игрока онлайн (ник в нижнем регистре) и его режим
docker compose exec redis redis-cli SET osmic:player:online:ник 1 EX 600
docker compose exec redis redis-cli SET osmic:player:mode:ник bedwars EX 600
# сбросить ограничения частоты (если вы сами заблокировали себя попытками входа)
docker compose exec redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli DEL"
```

## Обслуживание
```powershell
docker compose ps                         # состояние контейнеров
docker compose logs backend --tail 100    # логи backend
docker compose logs website --tail 100    # логи сайта
docker compose restart backend            # перезапуск
docker compose up -d --build              # пересборка после обновления файлов
docker compose exec postgres psql -U osmic -d osmic   # консоль базы (выход: \q)
docker compose exec postgres sh -c "pg_dump -U osmic -d osmic -Fc -f /tmp/backup.dump"   # резервная копия внутри контейнера
docker compose cp postgres:/tmp/backup.dump ./backup.dump                                # забрать файл на свой компьютер (без порчи бинарных данных)
```
Резервные копии и восстановление на сервере: docs/PRODUCTION.md.
