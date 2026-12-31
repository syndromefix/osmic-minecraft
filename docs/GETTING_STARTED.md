# Быстрый старт

Всё, что нужно, чтобы поднять OSMIC локально и проверить каждую функцию. Время: 10–15 минут (первая сборка Docker дольше).

- [1. Запуск](#1-запуск)
- [2. Регистрация и вход](#2-регистрация-и-вход)
- [3. Админ-панель](#3-админ-панель)
- [4. Проверка функций за 10 шагов](#4-проверка-функций-за-10-шагов)
- [5. Тестовые данные для разработки](#5-тестовые-данные-для-разработки)
- [6. Запуск без Docker](#6-запуск-без-docker)
- [7. Лаунчер](#7-лаунчер)

## 1. Запуск

**Нужно установить:** Windows 10/11 — [Docker Desktop](https://www.docker.com/products/docker-desktop/); Linux — Docker Engine с плагином `docker compose`. Больше ничего: Java и Gradle работают внутри контейнера.

1. Откройте папку проекта в терминале (Windows — PowerShell, Linux — bash).
2. Скопируйте настройки: Linux `cp .env.example .env`, Windows `copy .env.example .env`.
3. Откройте `.env` и замените `OSMIC_PEPPER` на длинную случайную строку (32+ символа) и `POSTGRES_PASSWORD` на свой пароль.
4. Запустите: `docker compose up --build`.
5. Проверка: http://localhost:8080/actuator/health — в ответе есть `"status":"UP"`.

| Адрес | Сервис |
|---|---|
| http://localhost:3000 | Сайт |
| http://localhost:8080 | Backend (API `/api/v1`) |
| http://localhost:8025 | MailHog — «почта» с кодами подтверждения |

Остановка: `Ctrl+C`, затем `docker compose down`. Данные сохраняются; полный сброс (включая базу): `docker compose down -v`.

## 2. Регистрация и вход

**На сайте:** http://localhost:3000 → «Зарегистрироваться» → код придёт в MailHog (http://localhost:8025) → введите 6 цифр → вход. Второй аккаунт: меню аккаунта в шапке → «Добавить аккаунт» (у каждого своя почта, баланс и привилегия).

**Через API** (команды для bash; в Windows выполняйте их в Git Bash или WSL):
```bash
curl -X POST http://localhost:8080/api/v1/auth/register -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"StrongPass123","nickname":"Tester"}'
# код — в MailHog
curl -X POST http://localhost:8080/api/v1/auth/verify-email -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","code":"123456","password":"StrongPass123"}'
curl -X POST http://localhost:8080/api/v1/auth/login -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"StrongPass123"}'
curl http://localhost:8080/api/v1/me -H "Authorization: Bearer ВАШ_ТОКЕН"
```
Правила: ник `[A-Za-z0-9_]{3,16}`, пароль от 8 символов, не больше 72 байт в UTF-8 (72 латинских символа или 36 русских букв).

## 3. Админ-панель

Зарегистрируйтесь, затем сделайте себя Главным Админом одной SQL-командой — [ADMIN.md, раздел 1](ADMIN.md#1-как-получить-первого-главного-админа-один-раз-через-базу). После этого откройте `/admin`.

Привилегии, должности и баланс ORBIT выдаются в панели; команды SQL на крайний случай — в [OPERATIONS](OPERATIONS.md).

## 4. Проверка функций за 10 шагов

1. `docker compose up --build`, откройте http://localhost:3000.
2. Зарегистрируйтесь, подтвердите почту (MailHog).
3. Станьте Главным Админом (раздел 3) и откройте `/admin`.
4. Заполните магазин (Админ-панель → Магазин): цены привилегий, пакеты ORBIT. Готовые тестовые пакеты — в [разделе 5](#5-тестовые-данные-для-разработки).
5. Отправьте тестовый матч командами из [INTERNAL_API](INTERNAL_API.md#проверка-вручную): появятся статистика, лидерборды, онлайн и активность.
6. Создайте тестовую гильдию красного цвета (внутренний API): на сайте гильдии не создаются.
7. Кабинет → «Плащ»: купите плащ (нужен ORBIT — [OPERATIONS](OPERATIONS.md#orbit)), загрузите PNG 64×32 и посмотрите на 3D-модели.
8. Магазин → «Разбан/Размут»: выдайте тестовый бан в админ-панели, выберите его и купите снятие.
9. Форум: создайте тему с цветным текстом, спойлером и картинкой.
10. Админ-панель → Магазин → «Новая привилегия», затем Кабинет → «Соцсети»: привяжите ВКонтакте и Telegram.

**Показать онлайн без игровых серверов** (так же будут писать реальные серверы):
```bash
docker compose exec redis redis-cli SET osmic:online:bedwars 12 EX 600
docker compose exec redis redis-cli SET osmic:player:online:tester 1 EX 600   # ник в нижнем регистре
```
Через 600 секунд значения исчезнут, режим снова станет «недоступен».

## 5. Тестовые данные для разработки

Два пакета ORBIT для страницы «Пополнение» — **только для dev**, на production не запускать. Скрипт добавляет и четыре косметических предмета, но на сайте их не видно: косметика скрыта до Фазы C3. Цены привилегий он не задаёт — укажите их в админ-панели.
```bash
# Linux
docker compose exec -T postgres psql -U osmic -d osmic < infra/dev-seed-shop.sql
# Windows (PowerShell)
Get-Content infra\dev-seed-shop.sql | docker compose exec -T postgres psql -U osmic -d osmic
```
Лайки и дизлайки: в dev ограничение «возраст аккаунта» выключено (`OSMIC_REACTION_MIN_AGE_HOURS=0`); для production поставьте 24.

## 6. Запуск без Docker

**Backend:** нужен JDK 21 (Gradle скачается сам) и запущенные PostgreSQL, Redis и MailHog. Файл `.env` backend не читает, поэтому переменные задаются в терминале — команды для Linux и Windows в [DEVELOPMENT](DEVELOPMENT.md#backend).

**Сайт:** Node.js 20:
```bash
cd website && npm install
BACKEND_URL=http://localhost:8080 npm run dev                    # Linux
$env:BACKEND_URL="http://localhost:8080"; npm run dev            # Windows (PowerShell)
```
Подробнее — [DEVELOPMENT](DEVELOPMENT.md#сайт).

## 7. Лаунчер

Нужны Node.js 20, Rust и системные пакеты Tauri. Затем:
```bash
cd launcher && cp .env.example .env.local && npm install && npm run tauri dev
```
Войдите аккаунтом, созданным на сайте. Установка зависимостей, сборка установщиков и релиз — [LAUNCHER](LAUNCHER.md).
