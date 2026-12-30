import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { useSettings } from './settings';

type State = {
  version: string | null;      // версия доступного обновления
  notes: string | null;
  checking: boolean;
  installing: boolean;
  percent: number;
  /** Результат последней РУЧНОЙ проверки: 'latest' — обновлений нет, иначе текст ошибки; null — не проверяли */
  manual: 'latest' | string | null;
  checkNow: (manual?: boolean) => Promise<void>;
  install: () => Promise<void>;
  dismiss: () => void;
};
const Ctx = createContext<State | null>(null);

/**
 * Автообновление лаунчера (Tauri updater): проверяет updater.json на сайте, проверяет подпись, скачивает и перезапускает.
 * Адрес и публичный ключ вшиваются при сборке (scripts/set-updater.mjs). В dev-режиме и в сборке без ключа
 * проверка не работает — это нормально, ошибка показывается только при ручной проверке.
 */
export function UpdaterProvider({ children }: { children: React.ReactNode }) {
  const { s } = useSettings();
  const upd = useRef<Update | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [percent, setPercent] = useState(0);
  const [manual, setManual] = useState<string | null>(null);

  const checkNow = useCallback(async (isManual = false) => {
    setChecking(true);
    if (isManual) setManual(null);
    try {
      const u = await check();
      upd.current = u;
      setVersion(u?.version ?? null);
      setNotes(u?.body ?? null);
      if (isManual) setManual(u ? null : 'latest');
    } catch (e) {
      if (isManual) setManual(import.meta.env.DEV ? 'В режиме разработки обновления отключены' : `Не удалось проверить обновления: ${e instanceof Error ? e.message : String(e)}`);
    } finally { setChecking(false); }
  }, []);

  useEffect(() => {
    if (!s.autoUpdate || import.meta.env.DEV) return;
    const id = setTimeout(() => { checkNow(false); }, 4000);
    return () => clearTimeout(id);
  }, [s.autoUpdate, checkNow]);

  const install = useCallback(async () => {
    const u = upd.current;
    if (!u) return;
    setInstalling(true); setPercent(0);
    try {
      let total = 0, done = 0;
      await u.downloadAndInstall((ev) => {
        if (ev.event === 'Started') total = ev.data.contentLength ?? 0;
        else if (ev.event === 'Progress') { done += ev.data.chunkLength; if (total > 0) setPercent(Math.round((done / total) * 100)); }
      });
      await relaunch();
    } catch (e) {
      setInstalling(false);
      setManual(`Не удалось установить обновление: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, []);

  const dismiss = useCallback(() => { setVersion(null); }, []);
  const value = useMemo(() => ({ version, notes, checking, installing, percent, manual, checkNow, install, dismiss }), [version, notes, checking, installing, percent, manual, checkNow, install, dismiss]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUpdater() {
  const c = useContext(Ctx);
  if (!c) throw new Error('UpdaterProvider отсутствует');
  return c;
}
