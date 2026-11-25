'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { LockIcon } from '../Icons';

/** Загрузка данных вкладки: состояния loading / error (в т.ч. 403 «скрыто игроком») / data. */
export function useTabData<T>(path: string, token: string | undefined) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    let stop = false;
    setData(null); setError(null);
    api<T>(path, { token }).then((d) => { if (!stop) setData(d); }).catch((e: ApiError) => { if (!stop) setError(e); });
    return () => { stop = true; };
  }, [path, token]);
  return { data, error, loading: !data && !error };
}

export function TabState({ loading, error, empty, emptyText }: { loading: boolean; error: ApiError | null; empty?: boolean; emptyText?: string }) {
  if (loading) return <div className="panel h-32 animate-pulse" />;
  if (error) return <div className="panel flex items-center gap-3 p-6 text-sm text-mute">{error.status === 403 && <LockIcon size={18} className="shrink-0" />}{error.message}</div>;
  if (empty) return <div className="panel p-6 text-sm text-mute">{emptyText ?? 'Пока ничего нет.'}</div>;
  return null;
}
