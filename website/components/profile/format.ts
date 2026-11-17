import { modeByCode } from '@/lib/modes';

export const modeName = (code: string) => modeByCode(code)?.name ?? code;
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('ru-RU');
export const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
export function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h} ч ${m} мин`;
  if (m > 0) return `${m} мин ${s} с`;
  return `${s} с`;
}
