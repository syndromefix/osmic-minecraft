import { createContext, useCallback, useContext, useState } from 'react';
import { sfx } from './sound';

type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string };
const ToastContext = createContext<(kind: Toast['kind'], text: string) => void>(() => {});
let seq = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = ++seq;
    setList((l) => [...l.slice(-3), { id, kind, text }]);
    if (kind === 'ok') sfx.success(); else if (kind === 'err') sfx.error();
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-80 flex-col gap-2">
        {list.map((t) => (
          <div key={t.id} role="status"
            className={`pop pointer-events-auto rounded-xl border px-4 py-3 text-sm font-semibold shadow-soft ${
              t.kind === 'ok' ? 'border-ok/40 bg-card text-ok' : t.kind === 'err' ? 'border-err/40 bg-card text-err' : 'border-line bg-card text-ink'}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);
