'use client';
import { useEffect, useState } from 'react';
import { api, NetworkStatus } from './api';

export function useNetworkStatus(intervalMs = 15000) {
  const [data, setData] = useState<NetworkStatus | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const d = await api<NetworkStatus>('/network/status');
        if (!stop) { setData(d); setError(false); }
      } catch {
        if (!stop) setError(true);
      } finally {
        if (!stop) setLoading(false);
      }
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => { stop = true; clearInterval(id); };
  }, [intervalMs]);

  return { data, error, loading };
}
