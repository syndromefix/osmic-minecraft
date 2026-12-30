import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { DEFAULT_API_BASE, DEFAULT_SERVER_ADDRESS, DEFAULT_SITE_URL } from './config';
import { setApiBase } from './http';
import { setSoundsEnabled } from './sound';
import { music } from './music';

export type ThemeId = 'nebula' | 'aqua' | 'mono' | 'crimson' | 'emerald' | 'sunset' | 'ocean' | 'sakura' | 'gold' | 'cyber';
export const THEMES: { id: ThemeId; name: string; colors: [string, string, string] }[] = [
  { id: 'nebula', name: 'Nebula', colors: ['#0D0B14', '#8B5CF6', '#62B6FF'] },
  { id: 'aqua', name: 'Aqua', colors: ['#071013', '#14B8A6', '#67D6FF'] },
  { id: 'mono', name: 'Monochrome', colors: ['#0A0A0A', '#E8E8E8', '#C8C8C8'] },
  { id: 'crimson', name: 'Crimson', colors: ['#120809', '#F43F5E', '#FB923C'] },
  { id: 'emerald', name: 'Emerald', colors: ['#07120D', '#22C55E', '#5EEAD4'] },
  { id: 'sunset', name: 'Sunset', colors: ['#140B0F', '#FB7185', '#FBBF24'] },
  { id: 'ocean', name: 'Ocean', colors: ['#070C18', '#3B82F6', '#38BDF8'] },
  { id: 'sakura', name: 'Sakura', colors: ['#130B12', '#F472B6', '#C4B5FD'] },
  { id: 'gold', name: 'Gold', colors: ['#0F0C06', '#F5B72C', '#FDE68A'] },
  { id: 'cyber', name: 'Cyber', colors: ['#0A0712', '#E040FB', '#22D3EE'] },
];

export type Settings = {
  theme: ThemeId;
  animations: boolean;
  sounds: boolean;
  music: boolean;
  musicVolume: number;   // 0–100
  ramMb: number;
  javaPath: string;       // пусто = автоопределение / авто-установка Java 21
  gameDir: string;        // пусто = папка по умолчанию (AppData лаунчера)
  width: number;
  height: number;
  fullscreen: boolean;
  verifyFiles: boolean;   // полная проверка SHA-1 всех файлов перед запуском
  closeToTray: boolean;
  notifications: boolean;
  autoUpdate: boolean;   // проверять обновления лаунчера при запуске
  apiBase: string;
  siteUrl: string;
  serverAddress: string;
  selectedMode: string;
};

export const DEFAULT_SETTINGS: Settings = {
  theme: 'nebula', animations: true, sounds: true, music: true, musicVolume: 30,
  ramMb: 4096, javaPath: '', gameDir: '', width: 1280, height: 720, fullscreen: false,
  verifyFiles: false, closeToTray: true, notifications: true, autoUpdate: true,
  apiBase: DEFAULT_API_BASE, siteUrl: DEFAULT_SITE_URL, serverAddress: DEFAULT_SERVER_ADDRESS,
  selectedMode: 'minigames',
};

const KEY = 'osmic.launcher.settings.v1';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } as Settings;
      if (!THEMES.some((t) => t.id === v.theme)) v.theme = 'nebula';
      if (!['minigames', 'anarchy', 'vanilla'].includes(v.selectedMode)) v.selectedMode = 'minigames'; // старые коды bedwars/skywars/… → MiniGames
      return v;
    }
  } catch { /* повреждённое хранилище — берём значения по умолчанию */ }
  return DEFAULT_SETTINGS;
}

type Ctx = { s: Settings; update: (p: Partial<Settings>) => void; reset: () => void };
const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  // apiBase выставляем синхронно: дочерний AccountsProvider делает запрос /me раньше, чем сработают эффекты родителя
  const [s, setS] = useState<Settings>(() => { const v = load(); setApiBase(v.apiBase); return v; });

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
    document.documentElement.dataset.theme = s.theme;
    document.documentElement.dataset.anim = s.animations ? 'on' : 'off';
    setSoundsEnabled(s.sounds);
    music.setVolume(s.musicVolume / 100);
    setApiBase(s.apiBase);
  }, [s]);

  useEffect(() => { invoke('set_close_to_tray', { enabled: s.closeToTray }).catch(() => {}); }, [s.closeToTray]);

  const update = useCallback((p: Partial<Settings>) => setS((prev) => ({ ...prev, ...p })), []);
  const reset = useCallback(() => setS(DEFAULT_SETTINGS), []);
  const value = useMemo(() => ({ s, update, reset }), [s, update, reset]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const c = useContext(SettingsContext);
  if (!c) throw new Error('SettingsProvider отсутствует');
  return c;
}
