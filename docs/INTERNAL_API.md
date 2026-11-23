# Внутренний API для игровых серверов

Нужен OSMIC Core, Velocity и другим серверным компонентам (Фаза B и дальше). Данные из него формируют **реальную** статистику, матчи, достижения, лидерборды, онлайн и проверку наказаний на сайте.

**Защита.** Каждый запрос с заголовком `X-Osmic-Server-Key: <OSMIC_SERVER_API_KEY из .env>` (минимум 32 символа). Пока ключ не задан, эндпоинты отвечают 503. Эндпоинты `/api/v1/internal/*` закрыты nginx для интернета; игровые серверы ходят на backend по внутреннему адресу (в Docker-сети `http://backend:8080`, с хоста разработки `http://localhost:8080`). Ключ не хранится в клиентах (лаунчер, сайт).

Игроки идентифицируются никнеймом; они должны быть зарегистрированы и подтвердить почту (неизвестные ники возвращаются в `unknownPlayers`).
Режимы: `bedwars`, `skywars`, `murdermystery`, `anarchy`, `vanilla`.

## POST /api/v1/internal/matches: итог матча
```json
{ "externalId": "bw-2026-11-14-0001", "mode": "bedwars", "submode": "4x4", "durationSeconds": 612, "finishedAt": "2026-11-14T12:30:00Z",
  "players": [
    { "nickname": "Tester", "result": "win",  "kills": 5, "deaths": 1, "place": 1, "extra": { "beds_broken": 2 } },
    { "nickname": "Alex",   "result": "loss", "kills": 1, "deaths": 3, "place": 2 } ] }
```
- `result`: `win` | `loss` | `draw`. `place`, `submode`, `finishedAt`, `extra` необязательны.
- `extra`: числовые показатели режима (до 16 ключей, `a-z0-9_`, значения 0…1 000 000 000): например `beds_broken`, `wins_murderer`, `wins_detective`, `wins_innocent`, `best_place`. Суммируются по игроку и показываются в профиле; их же можно использовать в достижениях.
- **Идемпотентно**: повторная отправка того же `externalId` не создаёт дубликат (ответ `duplicate: true`).
- Ответ: `{ "duplicate": false, "recorded": 2, "unknownPlayers": [] }`. После записи сразу проверяются автоматические достижения.

## POST /api/v1/internal/playtime: время и убийства (Anarchy, Vanilla)
```json
{ "batchId": "anarchy-2026-11-14T12:00", "mode": "anarchy",
  "entries": [ { "nickname": "Tester", "seconds": 1800, "kills": 3, "deaths": 1, "extra": { "achievements": 4 } } ] }
```
Идемпотентно по `batchId` + игрок. До 500 записей в пакете.

## POST /api/v1/internal/online: онлайн режима
`{ "mode": "bedwars", "count": 37 }`. Отправляйте раз в ~30 секунд: значение живёт 45 секунд, затем режим считается недоступным. Это данные главной страницы и страниц режимов.

## POST /api/v1/internal/presence: вход и выход игрока
`{ "nickname": "Tester", "online": true, "mode": "bedwars" }` → ставит статус «онлайн» (живёт 90 секунд, обновляйте раз в минуту), текущий режим и записывает вход/выход в ленту активности. `online: false` снимает статус.

## GET /api/v1/internal/punishments/active?nickname=Tester
Активные бан и мут игрока (для проверки при входе и в чате). Ответ: список `{type, reason, scope, issuedBy, issuedAt, expiresAt, status}`.

## Гильдии (создаются ТОЛЬКО отсюда, т. е. из игры)
Публичного API создания гильдии нет. Лидер должен быть зарегистрированным игроком с подтверждённой почтой.
- `POST /api/v1/internal/guilds` создать гильдию:
  `{ "leader": "Tester", "name": "Красные Волки", "tag": "RED", "color": "red", "emblem": "🐺", "description": "Описание" }`
  `tag`, `emblem`, `description` необязательны. Ответ 204. Ошибки: 409 `already_in_guild` (игрок уже в гильдии), 409 `already_exists` (название/тег заняты), 400 `bad_color`.
- `PUT /api/v1/internal/guilds/{название}` обновить: `{ "color": "#FF5555", "level": 3, "xp": 1500, "description": "…", "tag": "RED" }` (любые поля по отдельности).
- `POST /api/v1/internal/guilds/{название}/members` добавить участника: `{ "nickname": "Alex", "role": "member" }` (`member` или `officer`).
- `DELETE /api/v1/internal/guilds/{название}/members/{ник}` убрать участника (лидера удалить нельзя).
- `DELETE /api/v1/internal/guilds/{название}` распустить гильдию.

**Цвет гильдии** (`color`) — тот, что выбрал игрок в игре; сайт красит им название и тег. Допустимо: `#RRGGBB` или `RRGGBB`; название цвета Minecraft (`black`, `dark_blue`, `dark_green`, `dark_aqua`, `dark_red`, `dark_purple`, `gold`, `gray`, `dark_gray`, `blue`, `green`, `aqua`, `red`, `light_purple`, `yellow`, `white`); код `&c` (`&0`…`&f`). Без `color` ставится цвет по умолчанию `#A78BFA`.
Название в адресе кодируйте (пробелы и кириллица: URL-кодирование).

## Проверка вручную (PowerShell, после `docker compose up`)
Задайте `OSMIC_SERVER_API_KEY` в `.env` (например, 40 случайных символов) и перезапустите: `docker compose up -d backend`.
```powershell
$key  = "ВАШ_КЛЮЧ_ИЗ_ENV"
$h    = @{ "X-Osmic-Server-Key" = $key }
$body = @{ externalId = "test-001"; mode = "bedwars"; durationSeconds = 600
           players = @( @{ nickname = "Tester"; result = "win"; kills = 5; deaths = 1; place = 1; extra = @{ beds_broken = 2 } } ) } | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/matches -Headers $h -ContentType "application/json; charset=utf-8" -Body $body
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/online -Headers $h -ContentType "application/json" -Body '{"mode":"bedwars","count":12}'
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/presence -Headers $h -ContentType "application/json" -Body '{"nickname":"Tester","online":true,"mode":"bedwars"}'
```
Затем откройте профиль игрока (вкладки «Статистика», «Матчи», «Активность»), лидерборды и главную страницу.
Ошибки: 401 `bad_key` (неверный ключ), 503 `internal_disabled` (ключ не задан), 400 `bad_request` (неверный режим/формат).

Создать гильдию (PowerShell):
```powershell
$b = @{ leader = "Tester"; name = "Red Wolves"; tag = "RED"; color = "red"; emblem = "🐺" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/v1/internal/guilds -Headers $h -ContentType "application/json; charset=utf-8" -Body $b
```
Откройте `/guilds`: название и тег красные.

То же на Linux (bash):
```bash
KEY=ВАШ_КЛЮЧ_ИЗ_ENV
API=http://localhost:8080/api/v1/internal
curl -X POST $API/matches -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"externalId":"test-001","mode":"bedwars","durationSeconds":600,"players":[{"nickname":"Tester","result":"win","kills":5,"deaths":1,"place":1,"extra":{"beds_broken":2}}]}'
curl -X POST $API/online -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' -d '{"mode":"bedwars","count":12}'
curl -X POST $API/presence -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' -d '{"nickname":"Tester","online":true,"mode":"bedwars"}'
curl -X POST $API/guilds -H "X-Osmic-Server-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"leader":"Tester","name":"Red Wolves","tag":"RED","color":"red","emblem":"🐺"}'
```

Снятие бана/мута (в том числе выкупленного игроком за ORBIT) видно в `GET /api/v1/internal/punishments/active`: наказание пропадает из списка активных.
