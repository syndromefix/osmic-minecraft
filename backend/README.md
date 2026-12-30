# backend — платформа OSMIC

Единственный источник правды для сайта, лаунчера и игровых серверов: аккаунты, экономика ORBIT, профили, форум, статистика, выдача токенов входа.

**Стек:** Java 21 · Spring Boot 4.1 · JDBC · Flyway · PostgreSQL 16 · Redis 7 · Gradle.

```bash
./gradlew bootRun      # Windows: gradlew.bat bootRun (нужны PostgreSQL и Redis: docker compose up postgres redis mailhog)
./gradlew test         # юнит-тесты
```

Health-check: `GET /actuator/health`.

| Что | Где |
|---|---|
| Пакеты и устройство | [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) |
| Публичный API | [docs/API.md](../docs/API.md) |
| API для игровых серверов (в том числе проверка токена входа) | [docs/INTERNAL_API.md](../docs/INTERNAL_API.md) |
| Схема БД и миграции (`src/main/resources/db/migration`) | [docs/DATABASE.md](../docs/DATABASE.md) |
| Разработка | [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md) |

Переменные окружения — в корневом [`.env.example`](../.env.example). `OSMIC_PEPPER` обязателен (32+ символа) и не меняется после запуска.
