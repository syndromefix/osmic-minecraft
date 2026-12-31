# Разработка

Как работать с кодом: окружение, запуск частей по отдельности, тесты, соглашения. Быстрый запуск всего проекта — [GETTING_STARTED](GETTING_STARTED.md); правила внесения изменений — [../CONTRIBUTING.md](../CONTRIBUTING.md).

- [Требования](#требования)
- [Backend](#backend)
- [Сайт](#сайт)
- [Лаунчер](#лаунчер)
- [Тесты](#тесты)
- [Соглашения](#соглашения)
- [Linux и Windows](#linux-и-windows)
- [Куда что добавлять](#куда-что-добавлять)

## Требования

| Часть | Нужно |
|---|---|
| Весь проект через Docker | Docker (Desktop или Engine с `compose`) |
| Backend отдельно | JDK 21 (Gradle 8.14 скачает `./gradlew`), PostgreSQL 16, Redis и MailHog — [команды ниже](#backend) |
| Сайт отдельно | Node.js 20 |
| Лаунчер | Node.js 20, Rust, системные пакеты Tauri — [LAUNCHER](LAUNCHER.md#запуск-из-исходников) |

## Backend

Spring Boot 4.1, Java 21, JDBC (без ORM), Flyway.

Запуск без Docker. База, Redis и почта — в контейнерах; остановите контейнер backend, если он запущен (порт 8080):
```bash
# из корня проекта
docker compose up -d postgres redis
docker compose stop backend mailhog
docker run -d --rm --name osmic-mail -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 mailhog/mailhog:v1.0.1
```
MailHog запускается отдельно, потому что в `docker-compose.yml` наружу открыт только его веб-интерфейс (8025), а backend на вашем компьютере отправляет почту на порт 1025.

Spring не читает `.env`: значения нужно передать через окружение.
```bash
# Linux
cd backend
export DB_PASSWORD='POSTGRES_PASSWORD из .env' OSMIC_PEPPER='OSMIC_PEPPER из .env' OSMIC_REACTION_MIN_AGE_HOURS=0
./gradlew bootRun
```
```powershell
# Windows (PowerShell)
cd backend
$env:DB_PASSWORD="POSTGRES_PASSWORD из .env"; $env:OSMIC_PEPPER="OSMIC_PEPPER из .env"; $env:OSMIC_REACTION_MIN_AGE_HOURS="0"
.\gradlew.bat bootRun
```

| Переменная | Без неё |
|---|---|
| `OSMIC_PEPPER` | backend не запустится (нужно 32+ символа) |
| `DB_PASSWORD` | пустой пароль; в `.env` это `POSTGRES_PASSWORD` |
| `DB_URL`, `DB_USER` | `jdbc:postgresql://localhost:5432/osmic`, `osmic`; задайте, если меняли `POSTGRES_HOST_PORT`, `POSTGRES_DB` или `POSTGRES_USER` |
| `REDIS_HOST`, `MAIL_HOST`, `MAIL_PORT` | `localhost`, `localhost`, `1025`; не берите из `.env` `MAIL_HOST=mailhog` — это имя работает только внутри Docker |
| `OSMIC_REACTION_MIN_AGE_HOURS` | 24: новые аккаунты не смогут ставить лайки |
| `OSMIC_SERVER_API_KEY`, `PAYMENT_WEBHOOK_SECRET` | внутренний API и приём платежей выключены |

Здоровье: http://localhost:8080/actuator/health. Структура пакетов — [ARCHITECTURE](ARCHITECTURE.md#модули-backend). Схема БД — [DATABASE](DATABASE.md).

## Сайт

Next.js 15 (App Router), React 19, TypeScript, Tailwind, skinview3d. Запросы идут на `/api`, Next проксирует их на backend (`BACKEND_URL`).
```bash
cd website && npm install
BACKEND_URL=http://localhost:8080 npm run dev                  # Linux
$env:BACKEND_URL="http://localhost:8080"; npm run dev          # Windows (PowerShell)
npm run typecheck                                              # проверка типов
```
Релизы лаунчера для страницы `/download` читаются из папки `LAUNCHER_DOWNLOADS_DIR` (по умолчанию `/downloads`); локально можно указать любую папку с `latest.json`.

## Лаунчер

```bash
cd launcher && cp .env.example .env.local && npm install
npm run tauri dev        # окно приложения с горячей перезагрузкой
npm run typecheck        # проверка типов без сборки
```
Подробности, сборка и релиз — [LAUNCHER](LAUNCHER.md).

## Тесты

Автотесты есть только у backend: юнит-тесты, проверки ответов по HTTP (пароли, вход, формат JSON) и тесты с настоящим PostgreSQL (покупки, регистрация, сброс пароля). Нагрузочных тестов, тестов сайта и лаунчера нет — это известный долг ([ROADMAP](../ROADMAP.md)).
```bash
cd backend && ./gradlew test
```
Тесты с PostgreSQL **пропускаются**, если не задан адрес базы. Чтобы запустить и их, поднимите временную базу и задайте две группы переменных: `OSMIC_TEST_DB_*` (регистрация и сброс пароля) и `TEST_DB_*` (покупки). Каждый тест создаёт свою схему и удаляет её после себя.
```bash
docker run -d --rm --name osmic-test-db -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:16.4
export OSMIC_TEST_DB_URL=jdbc:postgresql://localhost:55432/postgres OSMIC_TEST_DB_USER=postgres OSMIC_TEST_DB_PASSWORD=test
export TEST_DB_URL=$OSMIC_TEST_DB_URL TEST_DB_USER=postgres TEST_DB_PASSWORD=test
./gradlew cleanTest test
docker stop osmic-test-db
```
Без установленной Java — через Docker (тесты с PostgreSQL здесь пропускаются):
```bash
# Linux (:Z нужен на Fedora и других системах с SELinux)
docker run --rm -v "$PWD/backend":/app:Z -w /app gradle:8.14.9-jdk21 gradle test
# Windows (PowerShell)
docker run --rm -v "${PWD}\backend:/app" -w /app gradle:8.14.9-jdk21 gradle test
```

## Соглашения

- **Язык:** документация, комментарии и тексты интерфейса — на русском; идентификаторы — на английском.
- **Миграции БД:** только новые файлы `V{N+1}__описание.sql`; применённые не редактировать.
- **API:** ошибки `{ "error": "код", "message": "текст" }`; игроки — по нику, внутренние ID не отдавать.
- **Деньги и цены:** считать только на сервере, операции — с `idempotency_key`.
- **Текст игроков:** никогда не вставлять как HTML.
- **Зависимости:** версии JS-пакетов фиксируются в `package-lock.json`; `@tauri-apps/api` держим на той же минорной версии, что и crate `tauri`, плагины Tauri (JS и Rust) — на одной линии 2.x.
- **Файлы и папки:** имена **строчными буквами** (Linux различает регистр).
- **Документация:** меняете поведение — обновите документ в том же изменении.

## Linux и Windows

Проект разрабатывается на обеих системах:
- `.gitattributes` хранит все файлы с LF; `.sh` и `Dockerfile` — всегда LF, `.ps1`/`.cmd` — CRLF. Ничего настраивать не нужно.
- `docker compose up --build` одинаково работает на обеих системах.
- Скрипты `infra/*.sh` исполняемые (`+x`), запускаются на Linux и production-сервере; на Windows — через WSL или Git Bash.
- Лаунчер и клиентский мод в первую очередь проверяются на Windows (там почти все игроки), production и серверы — на Linux.

## Куда что добавлять

| Задача | Где |
|---|---|
| Новый endpoint | Пакет модуля в `backend/.../`, описание в [API](API.md); если для игровых серверов — [INTERNAL_API](INTERNAL_API.md) |
| Изменение схемы | Новая миграция Flyway + [DATABASE](DATABASE.md) |
| Страница сайта | `website/app/…`, клиент API — `website/lib/api.ts` |
| Экран лаунчера | `launcher/src/pages/…` |
| Новая настройка проекта | Таблица `settings` + админ-панель |
| Новый режим | `website/lib/modes.ts`, `launcher/src/lib/config.ts`, Redis-код режима в `network/StatusController` и `stats` |
