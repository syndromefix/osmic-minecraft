// Готовит tauri.conf.json к релизу: адрес и публичный ключ автообновления, подписанные артефакты, звук в AppImage.
// Запуск (локально или в CI):
//   SITE_URL=https://osmic.example UPDATER_PUBKEY="$(cat osmic-updater.key.pub)" node scripts/set-updater.mjs
// Ключ создаётся один раз: npx tauri signer generate -w osmic-updater.key (приватный ключ хранить в секрете, НЕ в git).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
const pubkey = (process.env.UPDATER_PUBKEY || '').trim();
if (!/^https:\/\//.test(site)) { console.error('SITE_URL должен начинаться с https://'); process.exit(1); }
if (!pubkey) { console.error('UPDATER_PUBKEY пуст: укажите содержимое публичного ключа (.key.pub)'); process.exit(1); }

const path = new URL('../src-tauri/tauri.conf.json', import.meta.url);
const conf = JSON.parse(readFileSync(path, 'utf8'));
conf.plugins.updater.pubkey = pubkey;
conf.plugins.updater.endpoints = [`${site}/download/updater.json`];
conf.bundle.createUpdaterArtifacts = true;
if (process.platform === 'linux') {
  // Без плагинов GStreamer внутри AppImage лаунчер работает без звука. Скрипт упаковки знает только папки Debian/Ubuntu,
  // поэтому в tauri.conf.json это не включено: обычная сборка на Fedora остановилась бы с ошибкой.
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
  if (existsSync(`/usr/lib/${arch}-linux-gnu/gstreamer-1.0`)) conf.bundle.linux.appimage = { ...conf.bundle.linux.appimage, bundleMediaFramework: true };
  else console.warn('Плагины GStreamer не найдены: AppImage будет без звука. Собирайте релиз на Ubuntu 22.04, как в launcher.yml.');
}
writeFileSync(path, JSON.stringify(conf, null, 2) + '\n');
console.log(`Автообновление: ${site}/download/updater.json`);
