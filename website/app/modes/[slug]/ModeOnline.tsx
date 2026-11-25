'use client';
import { useNetworkStatus } from '@/lib/useNetworkStatus';

export function ModeOnline({ code }: { code: string }) {
  const { data, error, loading } = useNetworkStatus();
  const s = data?.modes.find((m) => m.code === code);
  const online = s?.status === 'online';
  return (
    <div className="mt-8 flex flex-wrap items-center gap-6">
      <div>
        <p className="text-5xl font-black tabular-nums leading-none">{loading || !s ? '—' : s.online}</p>
        <p className="text-xs text-mute">игроков сейчас</p>
      </div>
      <span className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold backdrop-blur-sm ${online ? 'border-ok/25 bg-ok/10 text-ok' : 'border-white/10 bg-white/[0.05] text-mute'}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-ok shadow-[0_0_8px_rgba(67,201,139,.8)]' : 'bg-mute'}`} />
        {error ? 'Нет данных' : loading ? 'Проверка…' : online ? 'Сервер доступен' : 'Сервер недоступен'}
      </span>
    </div>
  );
}
