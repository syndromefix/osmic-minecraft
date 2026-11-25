# OSMIC — игровая экосистема Minecraft

Сайт и backend (готовы), лаунчер, клиентский мод (Fabric), OSMIC Core (Paper 1.21.1), Velocity (в планах).
Где мы сейчас — [PROJECT_STATUS.md](PROJECT_STATUS.md), план и решения — [ROADMAP.md](ROADMAP.md).

## Запуск для новичка
**Что нужно установить:** Windows 10/11 — [Docker Desktop](https://www.docker.com/products/docker-desktop/); Linux — Docker Engine с плагином `docker compose`. Больше ничего: Java и Gradle внутри контейнера.

1. Откройте папку проекта в терминале (Windows: PowerShell, Linux: bash).
2. Скопируйте настройки: Windows `copy .env.example .env`, Linux `cp .env.example .env`
3. Откройте `.env` в любом редакторе и замените `OSMIC_PEPPER` на длинную случайную строку (32+ символов) и `POSTGRES_PASSWORD` на свой пароль.
4. Запустите: `docker compose up --build` (первый раз — несколько минут).
5. Проверка: http://localhost:8080/actuator/health → `{"status":"UP"}`
6. Остановка: Ctrl+C, затем `docker compose down`. Данные сохраняются; полный сброс: `docker compose down -v`.

## Попробовать регистрацию
Команды ниже для PowerShell. В bash на Linux пишите `curl` вместо `curl.exe` и тело без обратных слешей: `-d '{"email":"test@example.com",...}'`.
```powershell
curl.exe -X POST http://localhost:8080/api/v1/auth/register -H "Content-Type: application/json" -d '{\"email\":\"test@example.com\",\"password\":\"StrongPass123\",\"nickname\":\"Tester\"}'
```
Код приходит «на почту» в MailHog: откройте http://localhost:8025, возьмите 6 цифр.
```powershell
curl.exe -X POST http://localhost:8080/api/v1/auth/verify-email -H "Content-Type: application/json" -d '{\"email\":\"test@example.com\",\"code\":\"123456\"}'
curl.exe -X POST http://localhost:8080/api/v1/auth/login -H "Content-Type: application/json" -d '{\"email\":\"test@example.com\",\"password\":\"StrongPass123\"}'
curl.exe http://localhost:8080/api/v1/me -H "Authorization: Bearer ВАШ_ТОКЕН"
```
Несколько аккаунтов = несколько независимых регистраций на разные почты; каждый даёт свой токен.

## Сайт
После `docker compose up --build` откройте http://localhost:3000. Регистрация → код в http://localhost:8025 → вход. Чтобы второй раз войти в другой аккаунт: меню аккаунта в шапке → «Добавить аккаунт».
Чтобы увидеть онлайн на главной без игровых серверов, запишите число вручную (так будут писать и реальные серверы):
```powershell
docker compose exec redis redis-cli SET osmic:online:bedwars 12 EX 600
```
Через 600 с значение исчезнет, режим снова станет «недоступен».
Запуск сайта без Docker (нужен Node.js 20): `cd website`, `npm install`, затем PowerShell `$env:BACKEND_URL="http://localhost:8080"; npm run dev`, Linux `BACKEND_URL=http://localhost:8080 npm run dev`.

## Привилегии и должности
Обычно выдаются в админ-панели (docs/ADMIN.md). Вручную через SQL (замените Tester на ник; код привилегии: nova, luna, astra, nebula, cosmos, player; код должности: chief_admin, admin, developer, builder, moderator, helper, media):
```powershell
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET privilege_id=(SELECT id FROM privileges WHERE code='nova') WHERE lower(nickname)=lower('Tester');"
docker compose exec postgres psql -U osmic -d osmic -c "UPDATE accounts SET staff_position_id=(SELECT id FROM staff_positions WHERE code='admin') WHERE lower(nickname)=lower('Tester');"
```
Показать игрока «онлайн» в dev (позже это делает proxy): `docker compose exec redis redis-cli SET osmic:player:online:tester 1 EX 600` (ник в нижнем регистре).
Лайки/дизлайки: в dev ограничение «возраст аккаунта» выключено (OSMIC_REACTION_MIN_AGE_HOURS=0 в .env). Для production поставьте 24.

## Ранги, цвета и ники
У игрока один отображаемый ранг: если выдана должность персонала, она **заменяет** привилегию (показывается только она).
Цвета (градиент ранга из 3 цветов и цвет ника) хранятся в таблицах `privileges` и `staff_positions`.
Снять должность: `UPDATE accounts SET staff_position_id=NULL WHERE lower(nickname)=lower('Tester');`

## Соцсети игроков
В кабинете → «Соцсети» игрок привязывает профиль **ВКонтакте** и **Telegram** (имя, `@имя` или ссылка). Перед сохранением показывается окно подтверждения со ссылкой для проверки. Привязанные соцсети показываются на публичной странице игрока кнопками **VK** и **TG** в цвете сайта. Один профиль соцсети можно привязать только к одному аккаунту; подтверждения владения (вход через VK/Telegram) пока нет. Подробности: `docs/FEATURES.md`, API: `docs/API.md`.

## Магазин и ORBIT
- Магазин: привилегии и «Разбан/Размут» (косметика убрана). Новые привилегии создаются в админ-панели (Магазин → «Новая привилегия»), см. `docs/ADMIN.md`.
- Тестовые товары и пакеты (только для разработки): PowerShell `Get-Content infra\dev-seed-shop.sql | docker compose exec -T postgres psql -U osmic -d osmic`, Linux `docker compose exec -T postgres psql -U osmic -d osmic < infra/dev-seed-shop.sql`
- Начислить ORBIT для проверки: команда в `docs/OPERATIONS.md`.
- Логотип и маскот: пошаговая инструкция в `docs/BRANDING.md`.
- Оплата деньгами пока не подключена (провайдер не выбран), подробности в `docs/PAYMENTS.md`.

## Документация (docs/)
ADMIN.md (админ-панель, роли, права) · OPERATIONS.md (ручные команды: привилегии, ORBIT, косметика, наказания…) · PRODUCTION.md (запуск для игроков) ·
INTERNAL_API.md (API для игровых серверов + проверка вручную) · FEATURES.md (гильдии, форум, лидерборды, профиль, соцсети) · BRANDING.md (логотип, маскот, ORBIT, картинки режимов) ·
PAYMENTS.md · API.md · DATABASE.md · SECURITY.md · ARCHITECTURE.md · DEVELOPMENT.md
Остальные документы (плагины, косметика, лаунчер) появятся вместе с соответствующим кодом, чтобы не описывать несуществующее.

## Быстрая проверка новых функций
1. `docker compose up --build`, откройте http://localhost:3000.
2. Зарегистрируйтесь, подтвердите почту (MailHog), сделайте себя Главным Админом (docs/ADMIN.md) и откройте `/admin`.
3. Заполните магазин (Админ-панель → Магазин) или загрузите тестовые данные `infra/dev-seed-shop.sql`.
4. Отправьте тестовый матч командами из docs/INTERNAL_API.md: появятся статистика, лидерборды, онлайн, активность.
5. Создайте тестовую гильдию красного цвета (внутренний API или SQL из docs/OPERATIONS.md): гильдии на сайте не создаются.
6. Кабинет → «Плащ»: купите плащ (нужен ORBIT, см. docs/OPERATIONS.md), загрузите PNG 64×32 и посмотрите на 3D-модели.
7. Магазин → «Разбан/Размут»: выдайте тестовый бан в админ-панели, выберите его и купите снятие.
8. Форум: создайте тему с цветным текстом, спойлером и картинкой.
9. Админ-панель → Магазин → «Новая привилегия»: создайте привилегию (код, название, цвета, цена) и проверьте её в магазине и в выдаче игрокам.
10. Кабинет → «Соцсети»: укажите ВКонтакте и Telegram (имя или ссылка) и посмотрите кнопки на публичной странице `/player/Ник`.

## Структура
backend/ (Spring Boot) · website/ (Next.js) · launcher/ · core/ · proxy/ · infra/ · docs/
