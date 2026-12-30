import { useUpdater } from '../lib/updater';
import { Spinner } from './ui';

/** Плашка «Доступна новая версия лаунчера» поверх интерфейса. */
export function UpdateBanner() {
  const u = useUpdater();
  if (!u.version) return null;
  return (
    <div className="pop fixed left-1/2 top-12 z-[60] flex w-[min(560px,calc(100%-2rem))] -translate-x-1/2 items-center gap-3 rounded-2xl border border-accent/50 bg-card px-4 py-3 shadow-glow" role="status">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-extrabold">Доступна версия {u.version}</div>
        <div className="truncate text-xs text-mute">{u.installing ? `Загрузка… ${u.percent}%` : u.notes || 'Лаунчер обновится и перезапустится.'}</div>
      </div>
      {u.installing ? <Spinner size={18} /> : (
        <>
          <button className="btn btn-primary btn-sm" onClick={u.install}>Обновить</button>
          <button className="btn btn-ghost btn-sm" onClick={u.dismiss}>Позже</button>
        </>
      )}
    </div>
  );
}
