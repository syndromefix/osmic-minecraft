import { invoke } from '@tauri-apps/api/core';
import { ApiError, getApiBase } from './http';

/**
 * Загрузка файла (скин/плащ) на backend как multipart. Делается в Rust (команда api_upload):
 * надёжнее, чем FormData в плагине HTTP, и токен не покидает процесс.
 */
export async function uploadFile(method: 'PUT', path: string, token: string, file: File | Blob, fileName: string, fields: Record<string, string> = {}) {
  const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
  const r = await invoke<{ status: number; body: string }>('api_upload', {
    url: `${getApiBase()}/api/v1${path}`, method, token, fileName, bytes, fields,
  });
  if (r.status >= 400) {
    let msg = `Ошибка запроса (${r.status})`, code = 'error';
    try { const j = JSON.parse(r.body); msg = j.message ?? msg; code = j.error ?? code; } catch { /* не JSON */ }
    throw new ApiError(r.status, code, msg);
  }
}

/** Проверка PNG до отправки: сигнатура, размер файла и размеры картинки (сервер проверит ещё раз). */
export async function checkPng(file: File, sizes: [number, number][], what: string): Promise<{ url: string } | { error: string }> {
  if (file.size > 64 * 1024) return { error: 'Файл больше 64 КБ' };
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (head.length < 8 || sig.some((b, i) => head[i] !== b)) return { error: 'Это не PNG' };
  const url = URL.createObjectURL(file);
  const dim = await new Promise<[number, number] | null>((res) => {
    const img = new Image();
    img.onload = () => res([img.naturalWidth, img.naturalHeight]);
    img.onerror = () => res(null);
    img.src = url;
  });
  if (!dim) { URL.revokeObjectURL(url); return { error: 'Не удалось прочитать PNG' }; }
  if (!sizes.some(([w, h]) => w === dim[0] && h === dim[1])) {
    URL.revokeObjectURL(url);
    return { error: `Размер ${what} должен быть ${sizes.map(([w, h]) => `${w}×${h}`).join(' или ')}, а у файла ${dim[0]}×${dim[1]}` };
  }
  return { url };
}
