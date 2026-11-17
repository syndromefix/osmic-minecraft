# Локальная разработка
Backend без Docker: нужны JDK 21, Gradle 8.10, запущенные postgres/redis (`docker compose up postgres redis mailhog`), переменные из .env (OSMIC_PEPPER обязателен), затем `cd backend && gradle bootRun`. Тесты: `gradle test`.
