# REST API v1

Публичный API для сайта, лаунчера и сторонних клиентов. Базовый адрес: `http(s)://<хост>/api/v1`. Формат — JSON, кодировка UTF-8.
API для игровых серверов вынесен отдельно: [INTERNAL_API](INTERNAL_API.md). Админ-API (`/admin/*`): [ADMIN](ADMIN.md).

- [Соглашения](#соглашения)
- [Аутентификация](#аутентификация)
- [Аккаунт](#аккаунт-me)
- [Игроки и профили](#игроки-и-профили)
- [Друзья и реакции](#друзья-и-реакции)
- [Магазин и ORBIT](#магазин-и-orbit)
- [Плащ](#плащ)
- [Гильдии](#гильдии)
- [Форум](#форум)
- [Уведомления](#уведомления)
- [Сайт и сеть](#сайт-и-сеть)
- [Лаунчер](#лаунчер)
- [Коды ошибок](#коды-ошибок)

## Соглашения

| | |
|---|---|
| Ошибки | `{ "error": "код", "message": "текст" }` и подходящий HTTP-статус |
| Авторизация | заголовок `Authorization: Bearer <токен>`; в таблицах такие методы помечены 🔒 |
| Идентификаторы | игроки — по **нику**, внутренние UUID не возвращаются |
| Постраничность | `?page=` (с 0) и `?size=`; ответ `{ items, total, page, size }` |
| Загрузка файлов | `multipart/form-data`, поле `file` |
| Ник | `[A-Za-z0-9_]{3,16}` · Новый пароль: от 8 символов, не больше 72 байт в UTF-8 (72 латинских символа или 36 русских букв) |
| Health-check | `GET /actuator/health` (вне `/api/v1`) |

## Аутентификация

| Метод | Путь | Тело / описание |
|---|---|---|
| POST | `/auth/register` | `{email, password, nickname}` → 202, код отправлен на почту. Если почта ещё не подтверждена, прежняя регистрация заменяется (пароль, ник, код); 409 `already_exists` — почта подтверждена или ник занят; 400 `bad_email` — до @ допустимы только символы ASCII (домен может быть кириллицей) |
| POST | `/auth/verify-email` | `{email, code, password}` → 200. `password` — пароль из регистрации; неверный пароль неотличим от неверного кода (400 `invalid_code`) и тоже расходует попытку (5 на код) |
| POST | `/auth/resend-code` | `{email}` → 202 (ответ всегда одинаковый) |
| POST | `/auth/login` | `{email, password}` → `{token, expiresAt, account}` |
| POST | `/auth/logout` 🔒 | 204, сессия отзывается |
| POST | `/auth/forgot-password` | `{email}` → код сброса на почту |
| POST | `/auth/reset-password` | `{email, code, password}` |

Лимиты: вход 5 попыток / 15 минут на пару IP+email, регистрация 10 / час на IP и 5 / час на почту. Неподтверждённая регистрация удаляется через 24 часа. Токен сессии хранится в БД только в виде хеша.

## Аккаунт (`/me`)

Все методы 🔒.

| Метод | Путь | Описание |
|---|---|---|
| GET | `/me` | Ник, почта, ранг, баланс ORBIT, статус, версия и модель скина |
| PUT | `/me/status` | `{text}` — статус профиля |
| GET / PUT | `/me/settings` | Приватность (кто видит друзей, статистику…), приём заявок |
| PUT / DELETE | `/me/skin` | PNG 64×64 или 64×32 (`file`, `model=classic\|slim`); удаление |
| GET / PUT | `/me/socials` | `{vk, telegram}` (имя, `@имя` или ссылка; пусто = отвязать) |
| GET / POST | `/me/nickname-change` | Стоимость, кулдаун, история · `{nickname}`; возврат к прежнему нику бесплатен |
| POST | `/me/security/password` | `{currentPassword, newPassword}` |
| POST | `/me/security/email` и `/email/confirm` | `{newEmail, password}` → код на новую почту → `{code}` |
| GET | `/me/orbit/transactions?page=` | История операций ORBIT |
| GET | `/me/friends` | `{friends, incoming, outgoing}` |
| GET | `/me/guild-invites` | Приглашения в гильдии |
| POST | `/me/launcher-session` | Токен входа в игру, см. [Лаунчер](#лаунчер) |

## Игроки и профили

Публичные; с токеном в профиле добавляется блок `viewer` (ваша реакция, статус дружбы). Приватность учитывается: закрытое возвращает 403 `private`.

| Метод | Путь | Описание |
|---|---|---|
| GET | `/ranks` | Все ранги: привилегии и должности |
| GET | `/players?query=&rank=&page=&size=` | Поиск игроков; `rank` — код привилегии или должности |
| GET | `/players/{nick}` | Профиль: ранг, статус, онлайн, текущий режим, гильдия, соцсети, друзья |
| GET | `/players/{nick}/friends` | Друзья игрока |
| GET | `/players/{nick}/reactions?page=` | История лайков и дизлайков |
| GET | `/players/{nick}/stats` | Статистика по режимам и активность по дням |
| GET | `/players/{nick}/achievements` | Достижения |
| GET | `/players/{nick}/matches?mode=&result=&page=` | История матчей |
| GET | `/players/{nick}/activity?page=` | Лента активности |
| GET | `/players/{nick}/punishments` | Наказания |
| GET | `/players/{nick}/guild` | Гильдия игрока |
| GET | `/players/{nick}/skin` | PNG скина (`?v=` — версия для кэша) |
| GET | `/players/{nick}/cape` | PNG плаща |

Ранг в ответах: `rank: {code, name, kind: privilege|staff, colorFrom, colorVia, colorTo, nickColor}`.

## Друзья и реакции

Все 🔒.

| Метод | Путь | Описание |
|---|---|---|
| POST | `/friends/requests/{nick}` | Отправить заявку |
| POST | `/friends/requests/{nick}/accept` | Принять |
| DELETE | `/friends/requests/{nick}` | Отклонить входящую / отменить исходящую |
| DELETE | `/friends/{nick}` | Удалить из друзей |
| POST | `/players/{nick}/reaction` | `{value: 1\|-1\|0}`; ограничение по возрасту аккаунта (`OSMIC_REACTION_MIN_AGE_HOURS`) |

## Магазин и ORBIT

| Метод | Путь | Описание |
|---|---|---|
| GET | `/shop/privileges` | Привилегии с ценой и особенностями |
| POST | `/shop/privileges/{code}/purchase` 🔒 | Купить привилегию |
| GET | `/shop/buyouts` 🔒 | `{unbanCost, unbanEnabled, unmuteCost, unmuteEnabled, items[]}` |
| POST | `/shop/buyouts/{id}` 🔒 | Выкупить бан или мут за ORBIT |
| GET | `/payments/packages` | Пакеты пополнения |
| POST | `/payments/orders` 🔒 | `{packageCode}`; 503, пока нет платёжного провайдера |
| POST | `/payments/webhook` | Вебхук провайдера (подпись), см. [PAYMENTS](PAYMENTS.md) |
| GET | `/shop/items?type=` | Каталог косметики |
| GET | `/shop/items/{code}/image` | Картинка предмета |
| POST | `/shop/items/{code}/purchase\|equip\|unequip` 🔒 | Покупка и надевание |

Цены и баланс считаются на сервере; каждая операция идемпотентна. Косметические предметы убраны из интерфейсов сайта и лаунчера; методы `/shop/items*` остаются в API для Фазы C3.

## Плащ

| Метод | Путь | Описание |
|---|---|---|
| GET | `/me/cape` 🔒 | `{price, unlocked, hasCape, version}` |
| POST | `/me/cape/purchase` 🔒 | Купить право на плащ (один раз) |
| PUT | `/me/cape` 🔒 | PNG ровно 64×32, до 64 КБ |
| DELETE | `/me/cape` 🔒 | Снять плащ (право остаётся) |
| GET | `/shop/capes/{code}/texture` | PNG плаща из каталога |

## Гильдии

Гильдии **создаются только из игры** (внутренний API); публичного создания нет.

| Метод | Путь | Описание |
|---|---|---|
| GET | `/guilds?query=&sort=&dir=&minMembers=&minLevel=&page=` | Список; `sort`: `level\|members\|wins\|new\|name` |
| GET | `/guilds/{name}` | Страница гильдии |
| GET | `/guilds/{name}/avatar\|banner` | Картинки гильдии |
| PUT / DELETE | `/guilds/mine` 🔒 | Описание (до 2000, BBCode без картинок) и эмблема / расформировать |
| PUT / DELETE | `/guilds/mine/avatar\|banner` 🔒 | Загрузка и удаление (только лидер) |
| POST | `/guilds/mine/leave`, `/invite/{nick}`, `/kick/{nick}`, `/role/{nick}`, `/transfer/{nick}` 🔒 | Управление составом |
| POST | `/guilds/invites/{name}/accept\|decline` 🔒 | Ответ на приглашение |

## Форум

| Метод | Путь | Описание |
|---|---|---|
| GET | `/forum`, `/forum/boards/{id}?page=`, `/forum/topics/{id}?page=` | Разделы, темы, сообщения |
| POST | `/forum/boards/{id}/topics`, `/forum/topics/{id}/posts` 🔒 | Новая тема, ответ |
| PUT / DELETE | `/forum/posts/{id}` 🔒 | Редактирование и удаление |
| POST | `/forum/posts/{id}/react\|report` 🔒 | Реакция, жалоба |
| POST / DELETE | `/forum/topics/{id}/subscribe` 🔒 | Подписка |
| GET / PUT / DELETE | `/forum/drafts`, `/forum/drafts/{id}` 🔒 | Черновики |
| POST / GET | `/forum/images`, `/forum/images/{id}` | Загрузка картинки (до 2 МБ) → `{url}` и её выдача |
| POST / DELETE | `/forum/topics/{id}/pin\|close\|move`, `/forum/users/{nick}/warn\|block` | Модерация (права персонала) |

## Уведомления

Все 🔒: `GET /me/notifications?page=` · `GET /me/notifications/count` · `POST /me/notifications/read-all` · `POST /me/notifications/{id}/read`.

## Сайт и сеть

| Метод | Путь | Описание |
|---|---|---|
| GET | `/network/status` | `{total, modes:[{code, online, status}]}` из Redis; режим без данных — `offline` |
| GET | `/news?limit=` | Новости, обновления, события |
| GET | `/leaderboards?category=&metric=&period=&query=&page=` | `metric`: `wins\|kills\|games\|playtime`; `period`: `all\|month\|week\|season` |
| GET | `/leaderboards/guilds?category=&metric=&period=&page=` | Рейтинг гильдий |
| GET | `/search?q=` | Поиск по сайту |
| GET | `/team` | Команда проекта |
| GET | `/home/highlights` | `{topPlayers, topGuilds}` для главной |

Коды режимов: `bedwars`, `skywars`, `murdermystery`, `anarchy`, `vanilla`.

## Лаунчер

### `POST /me/launcher-session` 🔒
Выдаёт одноразовый токен входа на игровой сервер.
```json
// запрос (тело необязательно)
{ "mode": "minigames" }
// ответ
{ "token": "…43 символа…", "expiresInSeconds": 120 }
```
`mode`: `minigames`, `anarchy`, `vanilla` (или код одного из режимов MiniGames). Токен действует 120 секунд, погашается при первой проверке прокси ([INTERNAL_API](INTERNAL_API.md#post-apiv1internallauncherverify--проверка-токена-входа)). Лимит — 20 токенов в минуту на аккаунт (429 `rate_limited`). 400 `bad_request` — неизвестный режим.

Скачивание самого лаунчера — на сайте (`/download`, `/download/updater.json`), не в `/api/v1`: [LAUNCHER](LAUNCHER.md#релиз-и-публикация-на-сайте).

## Коды ошибок

| Код | Когда |
|---|---|
| `unauthorized` (401) | Нет или недействительна сессия |
| `not_found` | Нет такого игрока, темы, предмета |
| `private` (403) | Раздел закрыт настройками приватности |
| `rate_limited` | Слишком много запросов |
| `bad_request`, `invalid_nickname`, `invalid_skin`, `invalid_image`, `bad_color`, `bad_password`, `bad_email`, `bad_social` | Неверные данные |
| `too_large` | Файл больше лимита |
| `insufficient_funds` (402) | Не хватает ORBIT |
| `already_owned`, `not_owned`, `already_friends`, `already_sent`, `exists`, `nickname_taken`, `same_nickname`, `social_taken`, `duplicate_operation` | Конфликт состояния |
| `cooldown`, `account_too_new`, `self_reaction`, `requests_closed` | Ограничения профиля и реакций |
| `no_buyout`, `buyout_disabled` | Выкуп наказания недоступен |
| `bad_signature`, `mismatch` | Платёжный вебхук |
| `payments_not_configured` (503) | Платёжный провайдер не подключён |
