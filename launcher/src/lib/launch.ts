import { api, ApiError } from './http';

/**
 * Одноразовый токен входа на игровой сервер (действует 120 секунд, погашается при первой проверке прокси).
 * Endpoint: POST /api/v1/me/launcher-session (backend, LauncherController). Если сервер старый и endpoint-а нет (404/405),
 * возвращаем null: игра запускается без токена, интерфейс честно предупреждает об этом.
 */
export async function requestLaunchToken(accountToken: string, mode: string): Promise<string | null> {
  try {
    const r = await api<{ token: string }>('/me/launcher-session', { method: 'POST', body: { mode }, token: accountToken });
    return r?.token ?? null;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 405)) return null;
    throw e;
  }
}
