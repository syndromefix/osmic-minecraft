# Локальная разработка
Backend без Docker: нужны JDK 21, Gradle 8.10, запущенные postgres/redis (`docker compose up postgres redis mailhog`), переменные из .env (OSMIC_PEPPER обязателен), затем `cd backend && gradle bootRun`. Тесты: `gradle test`.

Тесты без установленной Java (через Docker):
- Linux: `docker run --rm -v "$PWD/backend":/app:Z -w /app gradle:8.10.2-jdk21 gradle test` (`:Z` нужен на Fedora и других системах с SELinux)
- Windows (PowerShell): `docker run --rm -v "${PWD}\backend:/app" -w /app gradle:8.10.2-jdk21 gradle test`

Сайт без Docker: см. README, раздел «Сайт».
