<div align="center">

<img src="docs/assets/banner.png" alt="OSMIC — игровая экосистема Minecraft" width="100%">

<br>

**Сайт, лаунчер и платформа для игровой сети Minecraft: аккаунты, профили, друзья, магазин, гильдии, форум и лидерборды в одном месте.**

<br>

[![Java](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](backend)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.1-6DB33F?logo=springboot&logoColor=white)](backend)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](website)
[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](launcher)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docs/DATABASE.md)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](docs/ARCHITECTURE.md)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](docker-compose.yml)
[![Minecraft](https://img.shields.io/badge/Minecraft-Java_1.21.1-62B47A)](ROADMAP.md)

[**Быстрый старт**](#-быстрый-старт) ·
[**Лаунчер**](#-лаунчер) ·
[**Возможности**](#-возможности) ·
[**Архитектура**](#-архитектура) ·
[**Дорожная карта**](#-статус-и-дорожная-карта) ·
[**Документация**](docs/README.md)

</div>

---

## О проекте

**OSMIC** — игровая сеть Minecraft Java 1.21.1 с собственной экосистемой. Игрок создаёт **один аккаунт OSMIC** и пользуется им везде: на сайте, в лаунчере и (с Фазы B) в игре. Баланс, друзья, привилегия, скин и плащ, гильдия и статистика хранятся на сервере и одинаково видны во всех клиентах.

<div align="center">
<img src="docs/assets/modes.png" alt="Режимы OSMIC: MiniGames, Anarchy, Vanilla Survival" width="80%">
</div>

| Режим | О чём | Сервер |
|---|---|---|
| **MiniGames** | Аркадные игры и PvP: BedWars, SkyWars, Murder Mystery | общий блок, онлайн суммируется |
| **Anarchy** | Выживание и PvP без лишних правил | отдельный |
| **Vanilla Survival** | Классическое выживание | отдельный |

> **Честный статус.** Сайт и backend готовы и проверены вручную. Лаунчер работает в режиме разработки на Windows и Linux; установка и запуск игры, загрузка скина и плаща проверены на Linux. Пакеты Linux проверены в контейнерах, установщик Windows и автообновление — ещё нет. Игровые серверы (Velocity, OSMIC Core) и клиентский мод — впереди. Подробности — [в разделе статуса](#-статус-и-дорожная-карта).

---

## Компоненты

| Компонент | Технологии | Что делает | Статус |
|---|---|---|---|
| [**backend**](backend) | Java 21, Spring Boot 4.1, PostgreSQL, Redis, Flyway | Единственный источник правды: аккаунты, экономика, профили, форум, статистика, внутренний API для игровых серверов | ✅ Готов |
| [**website**](website) | Next.js 15, React 19, TypeScript, Tailwind | Сайт: регистрация, кабинет, профили, магазин, гильдии, форум, лидерборды, админ-панель, страница скачивания лаунчера | ✅ Готов |
| [**launcher**](launcher) | Tauri 2 (Rust), React, TypeScript | Вход, друзья, профиль со скином и плащом в 3D, установка и запуск игры, автообновление | ⚠️ Работает в dev на Windows и Linux; пакеты Linux проверены в контейнерах, установщик Windows — нет |
| [**proxy**](proxy) | Velocity | Вход игроков по токену из лаунчера | ⬜ Фаза B |
| [**core**](core) | Paper 1.21.1 | Игровой плагин: ранги, наказания, статистика, онлайн | ⬜ Фаза B |
| Клиентский мод | Fabric 1.21.1 | Косметика, ранги, брендинг, передача токена | ⬜ Фаза C2 |

---

## ✨ Возможности

<table>
<tr>
<td width="33%" valign="top">

### 🌐 Сайт
- Регистрация с кодом на почту, вход, **несколько аккаунтов** без повторного ввода пароля
- Профили: статистика, достижения, матчи, активность, друзья, наказания
- Друзья, лайки и дизлайки, приватность
- Магазин привилегий, **ORBIT**, плащ, разбан/размут
- **Гильдии** с цветом, аватаром и баннером
- **Форум**: BBCode, спойлеры, картинки, модерация
- Лидерборды по режимам и периодам, сезоны
- Админ-панель с ролями и журналом аудита
- 3D-скин и плащ, соцсети VK и Telegram

</td>
<td width="33%" valign="top">

### 🚀 Лаунчер
- Вход тем же аккаунтом, **несколько аккаунтов**
- Онлайн сети и режимов в реальном времени
- Друзья: заявки, статус, текущий режим
- Профиль: **3D-скин и плащ**, загрузка и примерка
- Установка и запуск Minecraft 1.21.1 с проверкой SHA-1
- Java 21 ставится сама (Windows, Linux)
- 10 тем, мистическая музыка и звуки
- Автообновление, трей, уведомления
- **Windows и Linux**

</td>
<td width="33%" valign="top">

### ⚙️ Платформа
- Модульный монолит, **REST `/api/v1`**
- Токены сессий — только хеш в БД
- **Одноразовый токен входа** лаунчера на сервер
- Внутренний API для игровых серверов (матчи, онлайн, гильдии, наказания)
- ORBIT: идемпотентный журнал, баланс только на сервере
- Миграции Flyway, бэкапы, nginx + HTTPS
- Rate limit в Redis

</td>
</tr>
</table>

Полное описание функций сайта — [docs/FEATURES.md](docs/FEATURES.md), админ-панели — [docs/ADMIN.md](docs/ADMIN.md).

---

## 🧭 Архитектура

```mermaid
flowchart LR
    subgraph Clients["Клиенты"]
        L["Лаунчер<br/>Tauri 2"]
        W["Сайт<br/>Next.js 15"]
        M["Minecraft 1.21.1<br/>+ мод Fabric · план"]
    end
    subgraph Platform["Платформа OSMIC"]
        B["Backend<br/>Spring Boot 4.1"]
        PG[("PostgreSQL 16")]
        R[("Redis 7")]
    end
    subgraph Game["Игровая сеть · Фаза B · план"]
        V["Velocity"]
        C["OSMIC Core<br/>Paper 1.21.1"]
    end
    W -- "/api" --> B
    L -- "REST" --> B
    B --- PG
    B --- R
    L -- "запуск + токен" --> M
    M -. "вход с токеном" .-> V
    V -. "проверка токена" .-> B
    C -. "матчи, онлайн" .-> B
    V -.-> C
```

**Принципы:** один backend для всех клиентов · аккаунты независимы · внутренние ID наружу не отдаются · цена и баланс считаются только на сервере · изменения схемы БД — только новыми миграциями. Подробно: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Как игрок попадает в игру:** лаунчер получает у backend одноразовый токен (120 секунд) → запускает игру с токеном → прокси проверяет токен у backend и узнаёт аккаунт OSMIC. Обычный клиент без лаунчера не пускается. Backend уже выдаёт и проверяет токены; прокси появится в Фазе B.

---

## ⚡ Быстрый старт

Нужен только **Docker** (Windows 10/11 — [Docker Desktop](https://www.docker.com/products/docker-desktop/), Linux — Docker Engine с плагином `compose`). Java и Gradle внутри контейнеров.

```bash
git clone https://github.com/syndromefix/osmic-minecraft.git && cd osmic-minecraft

cp .env.example .env          # Windows (PowerShell): copy .env.example .env
# Откройте .env и замените OSMIC_PEPPER (32+ случайных символа) и POSTGRES_PASSWORD

docker compose up --build     # первый запуск — несколько минут
```

| Адрес | Что |
|---|---|
| http://localhost:3000 | Сайт |
| http://localhost:8080/actuator/health | Backend: в ответе есть `"status":"UP"` |
| http://localhost:8025 | MailHog: «почта» с кодами подтверждения |

**Первые шаги:** зарегистрируйтесь на сайте → возьмите 6-значный код в MailHog → войдите. Чтобы открыть админ-панель, сделайте себя Главным Админом ([docs/ADMIN.md](docs/ADMIN.md), раздел 1). Остановка: `Ctrl+C`, затем `docker compose down` (данные сохраняются; полный сброс — `docker compose down -v`).

Подробная инструкция, сценарий проверки всех функций и запуск без Docker — [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md).

---

## 🚀 Лаунчер

<table>
<tr><td>

**Скачать** — со страницы сайта `/download` (кнопка «Скачать лаунчер» на главной). Появляется после публикации первого релиза: [docs/LAUNCHER.md → Релиз](docs/LAUNCHER.md#релиз-и-публикация-на-сайте).

**Запустить из исходников** (Node.js 20, Rust, Visual Studio Build Tools на Windows; пакеты WebKit на Linux):

```bash
cd launcher
cp .env.example .env.local     # адреса backend и сайта
npm install
npm run tauri dev
```

**Собрать установщики:** `npm run tauri build` → Windows `.exe` (NSIS), Linux `.AppImage` / `.deb` / `.rpm`. Автоматическая сборка обеих платформ — GitHub Actions ([.github/workflows/launcher.yml](.github/workflows/launcher.yml)).

</td></tr>
</table>

Возможности, настройки, релиз, автообновление, замена картинок и тем — [docs/LAUNCHER.md](docs/LAUNCHER.md).

---

## 📍 Статус и дорожная карта

| Фаза | Что | Статус |
|---|---|---|
| 1–3 | Фундамент, сайт, профили, друзья, скины, привилегии | ✅ Проверено владельцем |
| 4–4.7 | ORBIT, магазин, плащ, гильдии, форум, лидерборды, админ-панель, внутренний API | ✅ Проверено вручную (Фаза A) |
| **C1** | **Лаунчер**: вход, аккаунты, главная, друзья, профиль, установка и запуск игры, токен входа, автообновление, установщики Windows/Linux | ⚠️ Код готов, в dev работает на Windows и Linux, игра запускается (проверено на Linux); установщики и автообновление — на проверке |
| B | Velocity, OSMIC Core, лобби | ⬜ Далее |
| C2 | Клиентский мод Fabric (Sodium, Iris) | ⬜ |
| C3 | Конвейер 3D-косметики | ⬜ |
| D | Первый игровой режим | ⬜ |
| E | Платежи, юридические документы, production, DDoS-защита | ⬜ |
| F | Открытая бета | ⬜ |

Принятые решения (игра без лицензии, обязательный лаунчер, Fabric вместо OptiFine) и открытые вопросы — [ROADMAP.md](ROADMAP.md). Текущее состояние и ограничения — [PROJECT_STATUS.md](PROJECT_STATUS.md).

---

## 📚 Документация

Полный указатель по ролям — **[docs/README.md](docs/README.md)**.

| Нужно | Документ |
|---|---|
| Запустить проект и проверить функции | [GETTING_STARTED](docs/GETTING_STARTED.md) |
| Понять устройство системы | [ARCHITECTURE](docs/ARCHITECTURE.md) · [DATABASE](docs/DATABASE.md) |
| Работать с лаунчером | [LAUNCHER](docs/LAUNCHER.md) |
| Подключать игровые серверы | [INTERNAL_API](docs/INTERNAL_API.md) · [API](docs/API.md) |
| Управлять проектом | [ADMIN](docs/ADMIN.md) · [OPERATIONS](docs/OPERATIONS.md) · [FEATURES](docs/FEATURES.md) |
| Выложить на сервер | [PRODUCTION](docs/PRODUCTION.md) · [PAYMENTS](docs/PAYMENTS.md) · [SECURITY](docs/SECURITY.md) |
| Разрабатывать | [DEVELOPMENT](docs/DEVELOPMENT.md) · [CONTRIBUTING](CONTRIBUTING.md) · [BRANDING](docs/BRANDING.md) |

---

## 🗂 Структура репозитория

```
osmic-minecraft/
├── backend/      Spring Boot: REST API, миграции Flyway, тесты
├── website/      Next.js: сайт и админ-панель
├── launcher/     Tauri 2: лаунчер (React + Rust)
├── proxy/        Velocity (Фаза B)
├── core/         OSMIC Core, плагин Paper (Фаза B)
├── infra/        nginx, бэкапы, публикация лаунчера, тестовые данные
├── downloads/    Релизы лаунчера для страницы /download (в git не попадают)
├── docs/         Документация
└── .github/      CI: сборка лаунчера для Windows и Linux
```

---

## 🔒 Безопасность

Пароли — bcrypt, коды подтверждения — HMAC с одноразовым использованием, токены сессий хранятся только хешем, лимиты запросов в Redis, внутренний API закрыт ключом и недоступен из интернета, действия персонала пишутся в журнал аудита. Чего ещё нет (2FA для персонала, CSP, DDoS-защита) и как сообщить об уязвимости — [SECURITY.md](SECURITY.md) и [docs/SECURITY.md](docs/SECURITY.md).

---

## 🤝 Участие и лицензия

Правила разработки, соглашения и порядок изменений — [CONTRIBUTING.md](CONTRIBUTING.md).

Лицензия пока не выбрана: исходный код не является открытым, все права принадлежат владельцам проекта. Перед публикацией репозитория добавьте файл `LICENSE`.

<div align="center">
<sub>OSMIC не является продуктом Mojang Studios или Microsoft. Minecraft — торговая марка Mojang Studios.</sub>
</div>
