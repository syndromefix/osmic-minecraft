// Подставляет в tauri.conf.json адрес и публичный ключ автообновления и включает подписанные артефакты.
// Запуск (локально или в CI):
//   SITE_URL=https://osmic.example UPDATER_PUBKEY="$(cat osmic-updater.key.pub)" node scripts/set-updater.mjs
// Ключ создаётся один раз: npx tauri signer generate -w osmic-updater.key (приватный ключ хранить в секрете, НЕ в git).
import { readFileSync, writeFileSync } from 'node:fs';

const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
const pubkey = (process.env.UPDATER_PUBKEY || '').trim();
if (!/^https:\/\//.test(site)) { console.error('SITE_URL должен начинаться с https://'); process.exit(1); }
if (!pubkey) { console.error('UPDATER_PUBKEY пуст: укажите содержимое публичного ключа (.key.pub)'); process.exit(1); }

const path = new URL('../src-tauri/tauri.conf.json', import.meta.url);
const conf = JSON.parse(readFileSync(path, 'utf8'));
conf.plugins.updater.pubkey = pubkey;
conf.plugins.updater.endpoints = [`${site}/download/updater.json`];
conf.bundle.createUpdaterArtifacts = true;
writeFileSync(path, JSON.stringify(conf, null, 2) + '\n');
console.log(`Автообновление: ${site}/download/updater.json`);
