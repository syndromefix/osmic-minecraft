# API v1
Ошибки: `{"error":"код","message":"текст"}`.
| Метод | Путь | Описание |
|---|---|---|
| POST | /api/v1/auth/register `{email,password,nickname}` | 202; отправляет код на почту |
| POST | /api/v1/auth/verify-email `{email,code}` | 200; подтверждает почту |
| POST | /api/v1/auth/resend-code `{email}` | 202; всегда одинаковый ответ |
| POST | /api/v1/auth/login `{email,password}` | токен + профиль |
| POST | /api/v1/auth/logout | Bearer; 204 |
| GET | /api/v1/me | Bearer; ник, привилегия, ORBIT |
| GET | /actuator/health | health-check |
Правила: ник `[A-Za-z0-9_]{3,16}`, пароль 8–72 символа. Лимиты: вход 5/15 мин на IP+email, регистрация 10/час на IP.
| GET | /api/v1/network/status | публично; онлайн режимов из Redis (osmic:online:{режим}) |

## Фаза 3
Публичные (токен необязателен, с ним в профиле появляется блок viewer):
GET /ranks (все ранги: привилегии + персонал) · GET /players?query=&privilege=&page=&size= · GET /players/{nick} · GET /players/{nick}/friends · GET /players/{nick}/reactions?page= · GET /players/{nick}/skin (image/png)
Требуют Bearer:
POST /players/{nick}/reaction {value:1|-1|0} · GET|PUT /me/settings · PUT /me/status {text} · PUT /me/skin (multipart: file, model=classic|slim) · DELETE /me/skin
GET /me/friends · POST /friends/requests/{nick} · POST /friends/requests/{nick}/accept · DELETE /friends/requests/{nick} (отклонить/отменить) · DELETE /friends/{nick}
Коды ошибок: not_found, private, account_too_new, self_reaction, requests_closed, already_friends, already_sent, invalid_skin, too_large, rate_limited.

## Фаза 4
Игроки: `GET /players?query=&rank=&page=&size=` (фильтр по коду ранга: привилегии и должности). В ответах вместо `privilege` теперь `rank`: `{code, name, kind: privilege|staff, colorFrom, colorVia, colorTo, nickColor}`. История реакций возвращает `nickColor` (название ранга не раскрывается).
Магазин: GET /shop/items?type= (токен необязателен) · POST /shop/items/{code}/purchase | equip | unequip (Bearer)
ORBIT: GET /me/orbit/transactions?page= · GET /payments/packages · POST /payments/orders {packageCode} (503, пока нет провайдера) · POST /payments/webhook (подпись, см. PAYMENTS.md)
Ник: GET /me/nickname-change (cost, cooldownDays, nextChangeAt, previous[]) · POST /me/nickname-change {nickname}. Возврат к прежнему нику из previous бесплатен и без кулдауна.
Коды ошибок: insufficient_funds (402), already_owned, not_owned, duplicate_operation, cooldown, nickname_taken, same_nickname, invalid_nickname, payments_not_configured (503), bad_signature, mismatch.

## Фаза 4.5: публичные
Профиль: GET /players/{nick}/stats · /achievements · /matches?mode=&result=&page= · /activity?page= · /punishments · /guild (приватность учитывается: 403 `private`)
Лидерборды: GET /leaderboards?category=overall|bedwars|…&metric=wins|kills|games|playtime&period=all|month|week|season&query=&page= · GET /leaderboards/guilds?category=&metric=&period=&page=
Новости: GET /news?limit=
Магазин: GET /shop/privileges · POST /shop/privileges/{code}/purchase · GET /shop/capes/{code}/texture (PNG)
Гильдии: GET /guilds?query=&page= · GET /guilds/{name} · POST /guilds · PUT|DELETE /guilds/mine · POST /guilds/mine/leave | invite/{nick} | kick/{nick} | role/{nick} {role} | transfer/{nick} · GET /me/guild-invites · POST /guilds/invites/{name}/accept | decline
Уведомления: GET /me/notifications?page= · GET /me/notifications/count · POST /me/notifications/read-all · POST /me/notifications/{id}/read
Форум: GET /forum · /forum/boards/{id}?page= · /forum/topics/{id}?page= · POST /forum/boards/{id}/topics · POST /forum/topics/{id}/posts · PUT|DELETE /forum/posts/{id} · POST /forum/posts/{id}/react | report · POST|DELETE /forum/topics/{id}/subscribe · GET|PUT /forum/drafts · DELETE /forum/drafts/{id} · модерация: POST /forum/topics/{id}/pin | close | move, DELETE /forum/topics/{id}, POST /forum/users/{nick}/warn | block, DELETE /forum/users/{nick}/block
Внутренний API игровых серверов: docs/INTERNAL_API.md. Админ-API (`/admin/*`, `/admin/me`): docs/ADMIN.md.

## Правки владельца (V11)
Магазин: GET /shop/items/{code}/image (картинка предмета) · GET /shop/buyouts · POST /shop/buyouts/{id} (выкуп бана/мута за ORBIT) · в `GET /shop/items` добавлены `imageVersion`, `imageAnimated`; в `GET /shop/privileges` флаг `current` не ставится персоналу.
Гильдии: GET /guilds?query=&sort=level|members|wins|new|name&dir=asc|desc&minMembers=&minLevel=&page= · GET /guilds/{name}/avatar | banner · PUT|DELETE /guilds/mine/avatar | banner (multipart `file`, только лидер). `POST /guilds` (создание) УДАЛЁН: гильдии создаются через внутренний API.
Безопасность: POST /auth/forgot-password {email} · POST /auth/reset-password {email, code, password} · POST /me/security/password {currentPassword, newPassword} · POST /me/security/email {newEmail, password} · POST /me/security/email/confirm {code}
Прочее: GET /search?q= · GET /team · GET /home/highlights
Админ: PUT|DELETE /admin/shop/items/{code}/image · в POST /admin/punishments поле `noBuyout`.
Внутренний API: POST/PUT/DELETE /internal/guilds…, см. INTERNAL_API.md.
Коды ошибок: invalid_image, no_buyout, buyout_disabled, bad_color, bad_password, bad_email.

## Правки владельца (V12)
Плащ: GET /me/cape → {price, unlocked, hasCape, version} · POST /me/cape/purchase · PUT /me/cape (multipart `file`, PNG 64×32) · DELETE /me/cape · GET /players/{nick}/cape (PNG)
Магазин: GET /shop/buyouts → {unbanCost, unbanEnabled, unmuteCost, unmuteEnabled, items[]} · POST /shop/buyouts/{id}
Форум: POST /forum/images (multipart `file`, до 2 МБ) → {url} · GET /forum/images/{id}
Главная: GET /home/highlights теперь возвращает только topPlayers и topGuilds.
Гильдии: PUT /guilds/mine {description (до 2000, BBCode без картинок), emblem}; ответы содержат avatarVersion у PlayerGuild.
Настройки (админ): unban_enabled, unmute_enabled (0/1), cape_price.

## Соцсети и привилегии (V14)
Соцсети: `GET /me/socials` → `{vk, telegram}` (имена профилей, пустая строка = не привязано) · `PUT /me/socials {vk, telegram}` (имя, `@имя` или ссылка; пусто = отвязать; 400 `bad_social` при неверном формате, 409 `social_taken`, если профиль привязан к другому аккаунту). В `GET /players/{nick}` добавлено поле `socials: [{network: "vk"|"telegram", handle, url}]`.
Админка: `POST /admin/shop/privileges {code, name, weight?, priceOrbit?, colorFrom?, colorVia?, colorTo?, nickColor?, description?}` (право `shop.manage`; 409 `exists`, если код занят) · `PUT /admin/shop/privileges/{code}` теперь принимает также `name` и цвета · в `GET /admin/shop/privileges` добавлены цвета.
Косметические предметы убраны из интерфейса сайта и админ-панели; эндпоинты `/shop/items*` и `/admin/shop/items*` остаются в API для будущего использования.
