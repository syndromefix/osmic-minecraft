import { useEffect, useState } from 'react';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { getApiBase } from './http';
import defaultSkin from '../assets/default-skin.png';

/**
 * Картинки с backend (скины, плащи, иконки предметов) скачиваются через Rust и отдаются как blob: URL.
 * Это нужно, потому что skinview3d грузит текстуры с crossOrigin, а на backend нет CORS (и не должно быть).
 */
const cache = new Map<string, Promise<string | null>>();

export function loadImage(path: string): Promise<string | null> {
  const url = `${getApiBase()}/api/v1${path}`;
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      try {
        const r = await tauriFetch(url, { headers: { 'User-Agent': 'OSMIC-Launcher' } });
        if (!r.ok) return null;
        return URL.createObjectURL(await r.blob());
      } catch { return null; }
    })();
    cache.set(url, p);
  }
  return p;
}

export function clearImageCache() {
  for (const p of cache.values()) p.then((u) => { if (u) URL.revokeObjectURL(u); });
  cache.clear();
}

export const DEFAULT_SKIN = defaultSkin;

/** null path → null; пока грузится — undefined. */
export function useApiImage(path: string | null | undefined): string | null | undefined {
  const [src, setSrc] = useState<string | null | undefined>(path ? undefined : null);
  useEffect(() => {
    if (!path) { setSrc(null); return; }
    let off = false;
    setSrc(undefined);
    loadImage(path).then((u) => { if (!off) setSrc(u); });
    return () => { off = true; };
  }, [path]);
  return src;
}
