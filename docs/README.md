# Документация OSMIC

Выберите, что вам нужно. Все документы написаны на русском, команды даны для Linux (bash) и Windows (PowerShell), где они различаются.

## Я хочу…

| Задача | Читать |
|---|---|
| **Запустить проект на своём компьютере** и проверить, что всё работает | [GETTING_STARTED](GETTING_STARTED.md) |
| **Понять, как всё устроено** | [ARCHITECTURE](ARCHITECTURE.md), [DATABASE](DATABASE.md) |
| **Работать с лаунчером**: запуск, сборка, релиз, настройки | [LAUNCHER](LAUNCHER.md) |
| **Подключить игровые серверы** (Velocity, Paper) | [INTERNAL_API](INTERNAL_API.md) |
| **Написать клиент к API** | [API](API.md) |
| **Управлять проектом**: игроки, роли, магазин, наказания | [ADMIN](ADMIN.md), [OPERATIONS](OPERATIONS.md) |
| **Понять функции сайта**: профиль, гильдии, форум, магазин | [FEATURES](FEATURES.md) |
| **Выложить проект на сервер** для игроков | [PRODUCTION](PRODUCTION.md) |
| **Подключить оплату** | [PAYMENTS](PAYMENTS.md) |
| **Оценить безопасность** | [SECURITY](SECURITY.md) |
| **Поменять логотип, картинки режимов, брендинг** | [BRANDING](BRANDING.md) |
| **Разрабатывать и вносить изменения** | [DEVELOPMENT](DEVELOPMENT.md), [../CONTRIBUTING](../CONTRIBUTING.md) |
| **Узнать, что делаем дальше** | [../ROADMAP](../ROADMAP.md), [../PROJECT_STATUS](../PROJECT_STATUS.md) |

## По ролям

| Роль | С чего начать |
|---|---|
| 👤 **Владелец проекта** | [PROJECT_STATUS](../PROJECT_STATUS.md) → [ROADMAP](../ROADMAP.md) → [PRODUCTION](PRODUCTION.md) |
| 🛠 **Администратор / модератор** | [ADMIN](ADMIN.md) → [FEATURES](FEATURES.md) |
| 💻 **Разработчик сайта и backend** | [GETTING_STARTED](GETTING_STARTED.md) → [ARCHITECTURE](ARCHITECTURE.md) → [DEVELOPMENT](DEVELOPMENT.md) → [API](API.md) |
| 🎮 **Разработчик игровых серверов** | [ARCHITECTURE](ARCHITECTURE.md) → [INTERNAL_API](INTERNAL_API.md) |
| 🚀 **Разработчик лаунчера** | [LAUNCHER](LAUNCHER.md) → [DEVELOPMENT](DEVELOPMENT.md) |
| ☁️ **DevOps** | [PRODUCTION](PRODUCTION.md) → [OPERATIONS](OPERATIONS.md) → [SECURITY](SECURITY.md) |

## Принципы документации

- Описываем только то, что **есть в коде**. Планы — только в [ROADMAP](../ROADMAP.md), с пометкой статуса.
- Ограничения и недоделки указываются прямо, без маркетинга.
- Изменили поведение — обновите документ в том же изменении ([CONTRIBUTING](../CONTRIBUTING.md)).
