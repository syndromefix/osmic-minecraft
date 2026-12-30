import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { DEFAULT_API_BASE } from './config';

/**
 * Все запросы к backend идут через плагин HTTP (Rust, reqwest): так не нужен CORS на backend,
 * а токен не попадает в браузерный fetch. Базовый адрес меняется в настройках без перезапуска.
 */
let apiBase = DEFAULT_API_BASE;
export function setApiBase(url: string) { apiBase = (url || DEFAULT_API_BASE).replace(/\/+$/, ''); }
export const getApiBase = () => apiBase;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export async function api<T = void>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const hasBody = opts.body !== undefined;
  let res: Response;
  try {
    res = await tauriFetch(`${apiBase}/api/v1${path}`, {
      method: opts.method ?? (hasBody ? 'POST' : 'GET'),
      headers: {
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        'User-Agent': 'OSMIC-Launcher',
      },
      body: hasBody ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new ApiError(0, 'network', `Нет связи с сервером OSMIC (${apiBase}): ${why}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* не JSON */ }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'error', data?.message ?? `Ошибка запроса (${res.status})`);
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e));

// ---- URL ресурсов (скины, плащи, картинки предметов) ----
export const skinPath = (nick: string, v: number) => `/players/${encodeURIComponent(nick)}/skin?v=${v}`;
export const capePath = (nick: string, v: number) => `/players/${encodeURIComponent(nick)}/cape?v=${v}`;
export const capeTexturePath = (code: string, v: number) => `/shop/capes/${encodeURIComponent(code)}/texture?v=${v}`;
export const itemImagePath = (code: string, v: number) => `/shop/items/${encodeURIComponent(code)}/image?v=${v}`;
