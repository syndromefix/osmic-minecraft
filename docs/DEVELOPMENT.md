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
| Backend отдельно | JDK 21, Gradle 8.10 (или `./gradlew`), PostgreSQL 16 и Redis (`docker compose up postgres redis mailhog`) |
| Сайт отдельно | Node.js 20 |
| Лаунчер | Node.js 20, Rust, системные пакеты Tauri — [LAUNCHER](LAUNCHER.md#запуск-из-исходников) |

## Backend

Spring Boot 3.3, Java 21, JDBC (без ORM), Flyway. Переменные берутся из `.env` (`OSMIC_PEPPER` обязателен).
```bash
cd backend
./gradlew bootRun            # Windows: gradlew.bat bootRun
```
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

Сейчас только юнит-тесты backend (хеширование, формат почты, обработка картинок и скинов, цвета гильдий). Интеграционных, нагрузочных и тестов лаунчера нет — это известный долг ([ROADMAP](../ROADMAP.md)).
```bash
cd backend && ./gradlew test
```
Без установленной Java — через Docker:
```bash
# Linux (:Z нужен на Fedora и других системах с SELinux)
docker run --rm -v "$PWD/backend":/app:Z -w /app gradle:8.10.2-jdk21 gradle test
# Windows (PowerShell)
docker run --rm -v "${PWD}\backend:/app" -w /app gradle:8.10.2-jdk21 gradle test
```

## Соглашения

- **Язык:** документация, комментарии и тексты интерфейса — на русском; идентификаторы — на английском.
- **Миграции БД:** только новые файлы `V{N+1}__описание.sql`; применённые не редактировать.
- **API:** ошибки `{ "error": "код", "message": "текст" }`; игроки — по нику, внутренние ID не отдавать.
- **Деньги и цены:** считать только на сервере, операции — с `idempotency_key`.
- **Текст игроков:** никогда не вставлять как HTML.
- **Зависимости:** версии JS-пакетов фиксируются; плагины Tauri (JS и Rust) держим на одной линии 2.x.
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
