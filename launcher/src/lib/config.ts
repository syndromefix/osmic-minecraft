import pkg from '../../package.json';

// Константы лаунчера. Значения по умолчанию можно переопределить через .env (см. .env.example) или в «Настройки → Подключение».
export const DEFAULT_API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || 'http://localhost:8080';
export const DEFAULT_SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) || 'http://localhost:3000';
export const DEFAULT_SERVER_ADDRESS = (import.meta.env.VITE_SERVER_ADDRESS as string | undefined) || '';

export const MC_VERSION = '1.21.1';
export const LAUNCHER_VERSION: string = pkg.version; // единственный источник — package.json

/** Интервалы опроса (WebSocket на backend пока нет — см. ROADMAP «Дальше»). */
export const POLL_STATUS_MS = 15_000;
export const POLL_FRIENDS_MS = 30_000;

export type ModeCode = 'minigames' | 'anarchy' | 'vanilla';
/** backend — коды режимов в API /network/status, из которых складывается онлайн (у MiniGames их несколько). */
export type ModeInfo = { code: ModeCode; name: string; short: string; features: string[]; hue: string; backend: string[] };

// Описания совпадают с сайтом (website/lib/modes.ts). Онлайн и статус — только из API.
export const MODES: ModeInfo[] = [
  { code: 'minigames', name: 'MiniGames', short: 'Аркадные игры и PvP', hue: '139 92 246',
    backend: ['bedwars', 'skywars', 'murdermystery'],
    features: ['BedWars', 'SkyWars', 'Murder Mystery'] },
  { code: 'anarchy', name: 'Anarchy', short: 'Выживание и PvP без лишних правил.', hue: '251 146 60',
    backend: ['anarchy'],
    features: ['Выживание и PvP', 'События', 'Телепортации'] },
  { code: 'vanilla', name: 'Vanilla Survival', short: 'Классическое выживание.', hue: '74 222 128',
    backend: ['vanilla'],
    features: ['Классический геймплей', 'Экономика', 'Статистика'] },
];

/** Режимы внутри MiniGames — отдельные коды на backend, но в лаунчере показываются одной группой. */
export const MINIGAME_SUBS: { code: string; name: string }[] = [
  { code: 'bedwars', name: 'BedWars' },
  { code: 'skywars', name: 'SkyWars' },
  { code: 'murdermystery', name: 'Murder Mystery' },
];
const SUB_NAME = Object.fromEntries(MINIGAME_SUBS.map((m) => [m.code, m.name]));

const LEGACY: Record<string, ModeCode> = { bedwars: 'minigames', skywars: 'minigames', murdermystery: 'minigames' };
export const modeByCode = (code: string | null | undefined) => MODES.find((m) => m.code === (LEGACY[code ?? ''] ?? code));

/** Подпись режима, в котором играет друг: «MiniGames · BedWars», «Anarchy». */
export function modeLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  if (SUB_NAME[code]) return `MiniGames · ${SUB_NAME[code]}`;
  return modeByCode(code)?.name ?? code;
}

/** Онлайн режима = сумма онлайна его серверов; режим «доступен», если доступен хотя бы один из них. */
export function modeOnline(status: { modes: { code: string; online: number; status: string }[] } | null, mode: ModeInfo) {
  const parts = (status?.modes ?? []).filter((m) => mode.backend.includes(m.code));
  const up = parts.some((m) => m.status === 'online');
  return { up, online: parts.reduce((a, m) => a + (m.status === 'online' ? m.online : 0), 0) };
}
