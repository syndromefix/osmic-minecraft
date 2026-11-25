# База данных

## Миграция V1
privileges · accounts (уникальные lower(email), lower(nickname); orbit_balance >= 0) · email_verification_codes (HMAC) · sessions (SHA-256 токена) · orbit_transactions (idempotency_key UNIQUE) · audit_log.
Файл: backend/src/main/resources/db/migration/V1__accounts_core.sql

## Миграции V2, V3
V2: привилегии NOVA/LUNA/ASTRA/NEBULA/COSMOS, staff_positions (+ accounts.staff_position_id).
V3: accounts.status_text, account_settings, skins (PNG BYTEA), friendships (уникальный индекс на пару через LEAST/GREATEST), profile_reactions (PK target_id+voter_id = один голос).
Правило: применённые миграции не редактировать, только новые V-файлы.

## Миграции V4, V5
V4: цвета рангов (color_from/color_via/color_to + nick_color у privileges и staff_positions), вью `account_ranks` (эффективный ранг: должность заменяет привилегию), удалён staff_positions.color.
V5: settings (стоимость и пауза смены ника), nickname_history, cosmetic_items, account_items (PK = единоразовая покупка), account_equipped, orbit_packages, payment_orders.

## Миграции V6-V10
V6: цена/описание привилегий, текстура плаща, activity_log.
V7: roles, role_permissions, account_roles, news, seasons.
V8: matches, match_players, stat_events (единый источник статистики), achievements, account_achievements, punishments.
V9: guilds, guild_members (один аккаунт = одна гильдия, один лидер), guild_invites.
V10: notifications, forum_* (categories, boards, topics, posts, reactions, subscriptions, reports, drafts, blocks, warnings) + структура форума по умолчанию, настройки уведомлений.

## Миграция V11
cosmetic_items: image_data/type/version/animated (картинка предмета). punishments: no_buyout, bought_out. settings: unban_cost, unmute_cost. guilds: color, avatar_*, banner_*. security_codes (сброс пароля, смена почты). Стартовые плащи osmic_cape_cosmos / luna / astra (с текстурой и превью).

## Миграция V12
account_capes (право на плащ + текущий PNG), forum_images, settings: unban_enabled, unmute_enabled, cape_price (+ стартовые цены разбана 500 и размута 200), guilds.description до 2000 символов. Каталожные плащи (type='cape') скрыты (active=false), покупатели получили право на плащ.

## Миграция V13
nickname_history.reverted: возврат к прежнему нику бесплатный и не запускает кулдаун платной смены.

## Миграция V14
social_links (account_id, network `vk|telegram`, handle): привязка профиля к соцсетям. Первичный ключ (account_id, network), уникальный индекс (network, lower(handle)): один профиль соцсети привязывается только к одному аккаунту. Хранится только имя профиля, ссылка собирается сервером.
