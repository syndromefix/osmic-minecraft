# website — сайт OSMIC

Next.js 14 (App Router), React 18, TypeScript, Tailwind, skinview3d для 3D-скина.
Все запросы идут на `/api`, Next проксирует их на backend (`BACKEND_URL`, см. `next.config.mjs`).

- `app/` — страницы: главная, режимы, регистрация и вход, кабинет, профили и игроки, магазин, пополнение, гильдии, форум, лидерборды, уведомления, команда, админ-панель.
- `components/` — компоненты страниц, `lib/` — клиент API (`api.ts`) и хранение аккаунтов.
- `public/brand/` — логотип, маскот, значок ORBIT, баннеры режимов (docs/BRANDING.md).

Запуск: вместе со всем проектом `docker compose up --build`, либо отдельно — см. README в корне, раздел «Сайт».
Описание функций: docs/FEATURES.md.
