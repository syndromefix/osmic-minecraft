import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Релизы лаунчера лежат в папке на сервере (по умолчанию /downloads, в Docker — том ./downloads).
 * Их туда кладёт скрипт infra/publish-launcher.sh: он копирует установщики и пишет latest.json (для страницы) и updater.json (для автообновления).
 * Сайт отдаёт только файлы, перечисленные в latest.json, — произвольные файлы папки скачать нельзя.
 */
export const DOWNLOADS_DIR = process.env.LAUNCHER_DOWNLOADS_DIR || '/downloads';

export type PlatformKey = 'windows' | 'linux-appimage' | 'linux-deb' | 'linux-rpm';
export type ReleaseFile = { name: string; sha256: string; size: number };
export type Release = { version: string; date: string; notes: string; files: Partial<Record<PlatformKey, ReleaseFile>> };

const KEYS: PlatformKey[] = ['windows', 'linux-appimage', 'linux-deb', 'linux-rpm'];
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;

export async function getRelease(): Promise<Release | null> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(DOWNLOADS_DIR, 'latest.json'), 'utf8'));
    if (typeof raw?.version !== 'string' || !/^\d+\.\d+\.\d+[\w.-]*$/.test(raw.version)) return null;
    const files: Release['files'] = {};
    for (const k of KEYS) {
      const f = raw.files?.[k];
      if (f && typeof f.name === 'string' && SAFE_NAME.test(f.name) && /^[0-9a-f]{64}$/.test(f.sha256) && Number.isFinite(f.size)) {
        files[k] = { name: f.name, sha256: f.sha256, size: Number(f.size) };
      }
    }
    if (Object.keys(files).length === 0) return null;
    return { version: raw.version, date: String(raw.date ?? ''), notes: String(raw.notes ?? ''), files };
  } catch { return null; }
}

export const releaseFilePath = (name: string) => path.join(DOWNLOADS_DIR, path.basename(name));
export const readUpdaterJson = () => fs.readFile(path.join(DOWNLOADS_DIR, 'updater.json'), 'utf8').catch(() => null);
