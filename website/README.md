# website — сайт OSMIC

**Стек:** Next.js 14 (App Router) · React 18 · TypeScript · Tailwind · skinview3d (3D-скин и плащ).
Все запросы идут на `/api`; Next проксирует их на backend (`BACKEND_URL`, см. `next.config.mjs`), поэтому CORS не нужен.

```bash
npm install
BACKEND_URL=http://localhost:8080 npm run dev      # Windows (PowerShell): $env:BACKEND_URL="http://localhost:8080"; npm run dev
npm run typecheck
```
Весь проект целиком — `docker compose up --build` из корня ([GETTING_STARTED](../docs/GETTING_STARTED.md)).

## Структура
| Папка | Что внутри |
|---|---|
| `app/` | Страницы: главная, режимы, вход и регистрация, кабинет, профили, магазин, пополнение, гильдии, форум, лидерборды, уведомления, команда, **скачивание лаунчера (`/download`)**, админ-панель |
| `app/download/` | Страница скачивания, выдача файлов (`/download/file/{имя}`) и адрес автообновления (`/download/updater.json`) |
| `components/`, `lib/` | Компоненты; клиент API (`api.ts`), аккаунты, бренд (`brand.ts`), чтение релизов лаунчера (`launcher.ts`) |
| `public/brand/` | Логотип, маскот, значок ORBIT, баннеры режимов — [BRANDING](../docs/BRANDING.md) |

## Переменные окружения
| Переменная | По умолчанию | Для чего |
|---|---|---|
| `BACKEND_URL` | `http://localhost:8080` (в Docker — `http://backend:8080`) | Куда проксировать `/api` |
| `LAUNCHER_DOWNLOADS_DIR` | `/downloads` | Папка с релизами лаунчера (`latest.json`, установщики) |

Функции сайта — [docs/FEATURES.md](../docs/FEATURES.md). Выпуск и публикация лаунчера — [docs/LAUNCHER.md](../docs/LAUNCHER.md#релиз-и-публикация-на-сайте).
