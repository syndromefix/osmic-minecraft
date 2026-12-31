# Внутренний API для игровых серверов

Для Velocity, OSMIC Core и других серверных компонентов (Фаза B и далее). Данные отсюда формируют **реальную** статистику, матчи, достижения, лидерборды, онлайн и проверку наказаний на сайте и в лаунчере.

- [Доступ и защита](#доступ-и-защита)
- [Сводка](#сводка)
- [Матчи](#post-apiv1internalmatches--итог-матча)
- [Время игры](#post-apiv1internalplaytime--время-и-убийства-anarchy-vanilla)
- [Онлайн и присутствие](#онлайн-и-присутствие)
- [Наказания](#get-apiv1internalpunishmentsactivenicknametester)
- [Токен входа лаунчера](#post-apiv1internallauncherverify--проверка-токена-входа)
- [Гильдии](#гильдии-создаются-только-отсюда)
- [Проверка вручную](#проверка-вручную)

## Доступ и защита

- Каждый запрос — с заголовком `X-Osmic-Server-Key: <OSMIC_SERVER_API_KEY>` (ключ из `.env`, **минимум 32 символа**).
- Ключ не задан → 503 `internal_disabled`. Неверный ключ → 401 `bad_key`.
- Путь `/api/v1/internal/*` **закрыт nginx для интернета** (в production отвечает 404). Серверы ходят на backend по внутреннему адресу: в Docker-сети `http://backend:8080`, с хоста разработки `http://localhost:8080`.
- Ключ нельзя хранить в клиентах (лаунчер, сайт, мод) — только на серверной стороне.
- Игроки определяются **ником**; они должны быть зарегистрированы и подтвердить почту. Неизвестные ники возвращаются в `unknownPlayers`.
- Режимы: `bedwars`, `skywars`, `murdermystery`, `anarchy`, `vanilla`.

## Сводка

| Метод | Путь | Для чего | Как часто |
|---|---|---|---|
| POST | `/internal/matches` | Итог матча (идемпотентно по `externalId`) | после матча |
| POST | `/internal/playtime` | Время и убийства Anarchy/Vanilla (идемпотентно по `batchId`) | пакетами |
| POST | `/internal/online` | Число игроков режима | раз в ~30 с |
| POST | `/internal/presence` | Вход и выход игрока | при событии, обновлять раз в минуту |
| GET | `/internal/punishments/active` | Активные бан и мут | при входе и в чате |
| POST | `/internal/launcher/verify` | Проверка токена входа из лаунчера | при входе на прокси |
| POST, PUT, DELETE | `/internal/guilds…` | Гильдии | по событиям в игре |

## POST /api/v1/internal/matches — итог матча
```json
{ "externalId": "bw-2026-11-14-0001", "mode": "bedwars", "submode": "4x4", "durationSeconds": 612, "finishedAt": "2026-11-14T12:30:00Z",
  "players": [
    { "nickname": "Tester", "result": "win",  "kills": 5, "deaths": 1, "place": 1, "extra": { "beds_broken": 2 } },
    { "nickname": "Alex",   "result": "loss", "kills": 1, "deaths": 3, "place": 2 } ] }
```
- `result`: `win` | `loss` | `draw`. `place`, `submode`, `finishedAt`, `extra` необязательны.
- `extra`: числовые показатели режима (до 16 ключей `a-z0-9_`, значения 0…1 000 000 000), например `beds_broken`, `wins_murderer`, `wins_detective`, `wins_innocent`, `best_place`. Суммируются по игроку, показываются в профиле и работают в достижениях.
- **Идемпотентно:** повтор того же `externalId` не создаёт дубликат (`duplicate: true`).
- Ответ: `{ "duplicate": false, "recorded": 2, "unknownPlayers": [] }`. После записи сразу проверяются автоматические достижения.

## POST /api/v1/internal/playtime — время и убийства (Anarchy, Vanilla)
```json
{ "batchId": "anarchy-2026-11-14T12:00", "mode": "anarchy",
  "entries": [ { "nickname": "Tester", "seconds": 1800, "kills": 3, "deaths": 1, "extra": { "achievements": 4 } } ] }
```
Идемпотентно по `batchId` + игрок. До 500 записей в пакете.

## Онлайн и присутствие

**`POST /internal/online`** — `{ "mode": "bedwars", "count": 37 }`. Отправляйте раз в ~30 секунд: значение живёт 45 секунд, затем режим считается недоступным. Это данные главной страницы сайта, страниц режимов и лаунчера (у MiniGames онлайн — сумма `bedwars + skywars + murdermystery`).

**`POST /internal/presence`** — `{ "nickname": "Tester", "online": true, "mode": "bedwars" }`. Ставит статус «в сети» (живёт 90 секунд — обновляйте раз в минуту), текущий режим и пишет вход/выход в ленту активности. `online: false` снимает статус.

## GET /api/v1/internal/punishments/active?nickname=Tester
Активные баны и муты игрока для проверки при входе и в чате: список `{type, reason, scope, issuedBy, issuedAt, expiresAt, status, boughtOut}`. Возвращаются **все** действующие баны и муты, без ограничения количества; предупреждения, кики, истёкшие и снятые наказания (в том числе выкупленные игроком за ORBIT) не возвращаются.

```json
[ { "type": "ban", "reason": "Читы", "scope": "network", "issuedBy": "Admin", "issuedAt": "2026-11-14T12:30:00Z", "expiresAt": null, "status": "active", "boughtOut": false } ]
```
- `expiresAt: null` — бессрочно. `scope` — `network` (вся сеть) или код режима.
- **Отключённый аккаунт** (в админ-панели) отдаётся как бан: первым в списке идёт `type: "ban"`, `scope: "network"`, `reason: "Аккаунт отключён администрацией"`, `issuedBy: null`, `expiresAt: null`, за ним — настоящие наказания. В базе такой записи нет: `issuedAt` — момент запроса, и он меняется от запроса к запросу. Отдельно проверять статус аккаунта не нужно, достаточно искать в ответе `ban`.

| Ответ | Что значит | Что делать при входе |
|---|---|---|
| 200, есть `ban` для `network` или этого режима | вход запрещён | не пускать, показать `reason` |
| 200, такого бана нет | действующего бана нет | пускать; `mute` применять в чате |
| 404 `not_found` | **неизвестный игрок**: ник не зарегистрирован или почта не подтверждена | не пускать; это **не** «бана нет» |
| 401 `bad_key`, 503 `internal_disabled`, 5xx, таймаут, нет связи | проверка **не выполнена** | не пускать и повторить; не считать, что бана нет |

«Бана нет» — это только ответ 200 без подходящего `ban`.

## POST /api/v1/internal/launcher/verify — проверка токена входа

Прокси (Velocity) проверяет токен, который игрок получил от лаунчера, и узнаёт аккаунт OSMIC. Так на сервер не попадают клиенты без лаунчера и нельзя выдать себя за чужой ник.

```json
// запрос
{ "token": "значение из OSMIC_LAUNCH_TOKEN игрока" }
// ответ 200
{ "nickname": "Tester", "mode": "minigames" }
```
- Токен **одноразовый**: при первой проверке он погашается, повторная даёт 401 `invalid_token`. Срок жизни — 120 секунд с момента выдачи (`POST /me/launcher-session`).
- 401 `invalid_token` — токен неверный, просрочен или уже использован; 401 `bad_key` / 503 `internal_disabled` — ключ сервера.
- **Баны здесь не проверяются**, статус аккаунта тоже: ответ 200 подтверждает только личность игрока. Токен, выданный до бана или отключения аккаунта, действует до конца своего срока. После успешной проверки токена отдельно запросите [`/internal/punishments/active`](#get-apiv1internalpunishmentsactivenicknametester) с полученным ником и только потом пускайте игрока.
- Backend хранит только SHA-256 токена (`osmic:launch:token:{хеш}` в Redis).

Как игра получает токен: лаунчер передаёт его в переменной окружения `OSMIC_LAUNCH_TOKEN` (режим — в `OSMIC_TARGET_MODE`). Клиентский мод (Фаза C2) отправит токен прокси при входе; до мода его можно читать самим плагином/прокси из согласованного канала.

## Гильдии (создаются ТОЛЬКО отсюда)

Публичного API создания гильдии нет — они создаются из игры. Лидер — зарегистрированный игрок с подтверждённой почтой.

| Метод | Путь | Тело |
|---|---|---|
| POST | `/internal/guilds` | `{ "leader": "Tester", "name": "Красные Волки", "tag": "RED", "color": "red", "emblem": "🐺", "description": "…" }` — `tag`, `emblem`, `description` необязательны; ответ 204 |
| PUT | `/internal/guilds/{название}` | любые поля по отдельности: `{ "color": "#FF5555", "level": 3, "xp": 1500, "description": "…", "tag": "RED" }` |
| POST | `/internal/guilds/{название}/members` | `{ "nickname": "Alex", "role": "member" }` (`member` или `officer`) |
| DELETE | `/internal/guilds/{название}/members/{ник}` | убрать участника (лидера удалить нельзя) |
| DELETE | `/internal/guilds/{название}` | распустить гильдию |

Ошибки: 409 `already_in_guild`, 409 `already_exists` (название или тег заняты), 409 `guild_full` (уже 50 участников), 409 `leader_cannot_leave` (лидера нельзя удалить), 400 `bad_color`. Название в адресе кодируйте (пробелы и кириллица — URL-кодирование).

**Цвет** (`color`) — тот, что игрок выбрал в игре; сайт красит им название и тег. Допустимо: `#RRGGBB` / `RRGGBB`; название цвета Minecraft (`black`, `dark_blue`, `dark_green`, `dark_aqua`, `dark_red`, `dark_purple`, `gold`, `gray`, `dark_gray`, `blue`, `green`, `aqua`, `red`, `light_purple`, `yellow`, `white`); код `&c` (`&0`…`&f`). Без `color` — `#A78BFA`.

## Проверка вручную

Задайте `OSMIC_SERVER_API_KEY` в `.env` (например, 40 случайных символов) и перезапустите: `docker compose up -d backend`.

**Linux / macOS (bash):**
```bash
KEY=ВАШ_КЛЮЧ_ИЗ_ENV
API=http://localhost:8080/api/v1/internal
curl -X POST $API/matches -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"externalId":"test-001","mode":"bedwars","durationSeconds":600,"players":[{"nickname":"Tester","result":"win","kills":5,"deaths":1,"place":1,"extra":{"beds_broken":2}}]}'
curl -X POST $API/online -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' -d '{"mode":"bedwars","count":12}'
curl -X POST $API/presence -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' -d '{"nickname":"Tester","online":true,"mode":"bedwars"}'
curl -X POST $API/guilds -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"leader":"Tester","name":"Red Wolves","tag":"RED","color":"red","emblem":"🐺"}'
curl "$API/punishments/active?nickname=Tester" -H "X-Osmic-Server-Key: $KEY"   # → [] или список; неизвестный ник → 404
```

**Токен входа** (нужна сессия игрока: `login` → `token`):
```bash
SESSION=ТОКЕН_СЕССИИ
T=$(curl -s -X POST http://localhost:8080/api/v1/me/launcher-session -H "Authorization: Bearer $SESSION" -H 'Content-Type: application/json' -d '{"mode":"minigames"}' | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl -X POST $API/launcher/verify -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' -d "{\"token\":\"$T\"}"   # → {"nickname":"…","mode":"minigames"}
curl -X POST $API/launcher/verify -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' -d "{\"token\":\"$T\"}"   # → 401 invalid_token
```

**Windows (PowerShell):**
```powershell
$key  = "ВАШ_КЛЮЧ_ИЗ_ENV"
$h    = @{ "X-Osmic-Server-Key" = $key }
$body = @{ externalId = "test-001"; mode = "bedwars"; durationSeconds = 600
           players = @( @{ nickname = "Tester"; result = "win"; kills = 5; deaths = 1; place = 1; extra = @{ beds_broken = 2 } } ) } | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/matches -Headers $h -ContentType "application/json; charset=utf-8" -Body $body
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/online -Headers $h -ContentType "application/json" -Body '{"mode":"bedwars","count":12}'
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/presence -Headers $h -ContentType "application/json" -Body '{"nickname":"Tester","online":true,"mode":"bedwars"}'
```
После отправки откройте профиль игрока (вкладки «Статистика», «Матчи», «Активность»), лидерборды и главную страницу; на `/guilds` у гильдии название и тег красные.

Ошибки: 401 `bad_key`, 503 `internal_disabled`, 400 `bad_request` (неверный режим или формат).
