# База данных

PostgreSQL 16. Схемой управляет **Flyway**: миграции лежат в `backend/src/main/resources/db/migration/` (`V1…V14`) и применяются автоматически при старте backend.

> **Главное правило:** применённые миграции **не редактируются**. Любое изменение схемы — новый файл `V{N+1}__описание.sql`.

- [Модель по областям](#модель-по-областям)
- [Настройки (`settings`)](#настройки-settings)
- [Соглашения](#соглашения)
- [Журнал миграций](#журнал-миграций)
- [Redis](#redis)

## Модель по областям

### Аккаунты и безопасность
| Таблица | Назначение |
|---|---|
| `accounts` | Аккаунт: уникальные `lower(email)` и `lower(nickname)`, `orbit_balance >= 0`, статус, текст статуса, привилегия и должность. Пока `email_verified_at` пуст, это ожидающая регистрация: её можно заменить, а через 24 часа она удаляется (кроме отключённых и имеющих операции ORBIT или заказы) |
| `email_verification_codes` | Коды подтверждения почты (хранится HMAC, не код) |
| `security_codes` | Коды сброса пароля и смены почты |
| `sessions` | Сессии: хранится SHA-256 токена, `revoked_at` |
| `nickname_history` | История ников; `reverted` — возврат к прежнему нику бесплатный и не запускает кулдаун |
| `audit_log` | Журнал действий персонала |

### Ранги и права
| Таблица / вью | Назначение |
|---|---|
| `privileges` | Привилегии NOVA, LUNA, ASTRA, NEBULA, COSMOS: цвета, цена, описание |
| `staff_positions` | Должности (`chief_admin`, `admin`, `developer`, `builder`, `moderator`, `helper`, `media`) |
| `account_ranks` (вью) | Эффективный ранг: должность заменяет привилегию в отображении |
| `roles`, `role_permissions`, `account_roles` | Роли и права админ-панели |

### Профиль и социальное
| Таблица | Назначение |
|---|---|
| `account_settings` | Приватность и приём заявок |
| `skins` | Скины (PNG, `BYTEA`), версия и модель |
| `account_capes` | Право на плащ + текущий PNG 64×32 |
| `friendships` | Дружба; уникальный индекс пары через `LEAST/GREATEST` |
| `profile_reactions` | Лайки и дизлайки (PK `target_id + voter_id` = один голос) |
| `social_links` | VK и Telegram: PK `(account_id, network)`, уникальный `(network, lower(handle))`; хранится только имя профиля |
| `activity_log` | Лента активности |
| `notifications` | Уведомления |

### Экономика и магазин
| Таблица | Назначение |
|---|---|
| `orbit_transactions` | Журнал ORBIT: `idempotency_key UNIQUE`, `balance_after` |
| `orbit_packages`, `payment_orders` | Пакеты пополнения и заказы |
| `cosmetic_items`, `account_items`, `account_equipped` | Косметика (в интерфейсах отключена; таблицы сохранены для Фазы C3). `account_items` — единоразовая покупка |

### Статистика, достижения, наказания
| Таблица | Назначение |
|---|---|
| `matches`, `match_players` | Матчи и участники (идемпотентно по `externalId`) |
| `stat_events` | Единый источник статистики |
| `achievements`, `account_achievements` | Достижения (автоматические по `stat_mode`/`stat_key`/`threshold` и ручные) |
| `punishments` | Бан и мут: `no_buyout`, `bought_out`, `revoked_at` |
| `seasons` | Сезоны лидербордов |

### Гильдии
`guilds` (цвет, аватар и баннер, уровень, опыт), `guild_members` (один аккаунт — одна гильдия, один лидер), `guild_invites`.

### Форум
`forum_categories`, `forum_boards`, `forum_topics`, `forum_posts`, `forum_reactions`, `forum_subscriptions`, `forum_reports`, `forum_drafts`, `forum_blocks`, `forum_warnings`, `forum_images`. Структура форума по умолчанию создаётся миграцией.

### Контент
`news` (`kind`: `news`, `update`, `event`), `settings` (ключ-значение).

## Настройки (`settings`)

Меняются в админ-панели или SQL ([OPERATIONS](OPERATIONS.md)).

| Ключ | Значение |
|---|---|
| `nickname_change_cost` | Цена смены ника (ORBIT) |
| `nickname_change_cooldown_days` | Пауза между платными сменами |
| `unban_cost`, `unmute_cost` | Цена выкупа бана и мута |
| `unban_enabled`, `unmute_enabled` | `1` — продаётся, `0` — выключено |
| `cape_price` | Цена плаща (0 — не продаётся) |

## Соглашения

- **Деньги:** баланс меняется только транзакцией с блокировкой строки; каждая операция пишется в `orbit_transactions` с уникальным `idempotency_key`; цена всегда берётся из БД.
- **Ники и почты** сравниваются без учёта регистра (`lower(...)`). Почта новых аккаунтов хранится в едином виде (`Emails.normalize`): только ASCII, нижний регистр, домен в punycode (`пример.рф` → `xn--e1afmkfd.xn--p1ai`). Одного `lower()` мало: он превращает `İ` в `i`, и адрес-двойник совпал бы с чужим.
- **Картинки** (скины, плащи, форум, гильдии, предметы) хранятся в БД как `BYTEA` и отдаются с версией для кэша. Позже их стоит вынести в файловое хранилище — бэкапы растут.
- **`OSMIC_PEPPER`** нельзя менять после запуска: от него зависят HMAC кодов подтверждения.
- Резервные копии и восстановление — [PRODUCTION](PRODUCTION.md#9-резервные-копии).

## Журнал миграций

| Миграция | Что добавляет |
|---|---|
| **V1** `accounts_core` | `privileges`, `accounts`, коды подтверждения, `sessions`, `orbit_transactions`, `audit_log` |
| **V2** | Привилегии NOVA…COSMOS, `staff_positions`, `accounts.staff_position_id` |
| **V3** | `status_text`, `account_settings`, `skins`, `friendships`, `profile_reactions` |
| **V4** | Цвета рангов (`color_from/via/to`, `nick_color`), вью `account_ranks` |
| **V5** `economy_shop` | `settings`, `nickname_history`, `cosmetic_items`, `account_items`, `account_equipped`, `orbit_packages`, `payment_orders` |
| **V6** `privilege_shop_capes` | Цена и описание привилегий, текстура плаща, `activity_log` |
| **V7** `admin_news_seasons` | `roles`, `role_permissions`, `account_roles`, `news`, `seasons` |
| **V8** `stats_achievements_punishments` | `matches`, `match_players`, `stat_events`, `achievements`, `account_achievements`, `punishments` |
| **V9** `guilds` | `guilds`, `guild_members`, `guild_invites` |
| **V10** | `notifications`, таблицы форума и его структура по умолчанию |
| **V11** | Картинки предметов, `punishments.no_buyout/bought_out`, цены разбана и размута, цвет/аватар/баннер гильдий, `security_codes` |
| **V12** | `account_capes`, `forum_images`, `unban_enabled`, `unmute_enabled`, `cape_price`, описание гильдии до 2000 символов; каталожные плащи скрыты, покупатели получили право на плащ |
| **V13** | `nickname_history.reverted` |
| **V14** | `social_links` (VK и Telegram) |

## Redis

Redis не хранит ничего критичного — всё восстанавливается. Ключи (онлайн, лимиты, токены входа) — [ARCHITECTURE](ARCHITECTURE.md#redis-ключи).
