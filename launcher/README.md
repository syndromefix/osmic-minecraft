# launcher — лаунчер OSMIC

Настольное приложение для Windows и Linux: вход в аккаунт OSMIC, друзья, профиль со скином и плащом в 3D, установка и запуск Minecraft Java 1.21.1, автообновление.

**Стек:** Tauri 2 (Rust) · React · TypeScript · Tailwind.

```bash
cp .env.example .env.local     # адреса backend и сайта
npm install
npm run tauri dev              # разработка
npm run tauri build            # установщики: Windows .exe, Linux .AppImage / .deb / .rpm
```
Нужны Node.js 20, Rust и системные пакеты Tauri; backend должен быть запущен.

**Всё остальное** — запуск, релиз и публикация на сайте, автообновление, настройки, замена картинок, темы, звуки и музыка, Linux, ограничения и устранение неполадок — в [docs/LAUNCHER.md](../docs/LAUNCHER.md).
