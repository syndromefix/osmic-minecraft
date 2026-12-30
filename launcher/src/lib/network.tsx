import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './http';
import { POLL_STATUS_MS } from './config';
import type { NetworkStatus } from './types';

type Ctx = { data: NetworkStatus | null; error: boolean; loading: boolean; reload: () => void };
const NetworkContext = createContext<Ctx>({ data: null, error: false, loading: true, reload: () => {} });

/** Онлайн сети и режимов: те же данные, что на сайте (GET /network/status ← Redis ← игровые серверы). */
export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<NetworkStatus | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let stop = false;
    const run = async () => {
      try {
        const d = await api<NetworkStatus>('/network/status');
        if (!stop) { setData(d); setError(false); }
      } catch { if (!stop) setError(true); }
      finally { if (!stop) setLoading(false); }
    };
    run();
    const id = setInterval(run, POLL_STATUS_MS);
    return () => { stop = true; clearInterval(id); };
  }, [tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const value = useMemo(() => ({ data, error, loading, reload }), [data, error, loading, reload]);
  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
}
export const useNetwork = () => useContext(NetworkContext);
