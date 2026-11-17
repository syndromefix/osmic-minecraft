'use client';
import { useNetworkStatus } from '@/lib/useNetworkStatus';

export function ModeOnline({ code }: { code: string }) {
  const { data, error, loading } = useNetworkStatus();
  const s = data?.modes.find((m) => m.code === code);
  const online = s?.status === 'online';
  return (
    <div className="mt-6 flex flex-wrap items-center gap-6">
      <div>
        <p className="text-4xl font-extrabold tabular-nums">{loading || !s ? '—' : s.online}</p>
        <p className="text-xs text-mute">игроков сейчас</p>
      </div>
      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${online ? 'bg-ok/15 text-ok' : 'bg-line text-mute'}`}>
        {error ? 'Нет данных' : loading ? 'Проверка…' : online ? 'Сервер доступен' : 'Сервер недоступен'}
      </span>
    </div>
  );
}
