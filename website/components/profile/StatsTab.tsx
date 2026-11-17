'use client';
import { StatsResponse } from '@/lib/api';
import { fmtDuration, modeName } from './format';
import { TabState, useTabData } from './useTabData';

const EXTRA_LABELS: Record<string, string> = {
  beds_broken: 'Сломано кроватей', best_place: 'Лучшее место', wins_innocent: 'Побед за мирного',
  wins_murderer: 'Побед за маньяка', wins_detective: 'Побед за детектива', achievements: 'Достижений (игровых)',
};

export function StatsTab({ nickname, token }: { nickname: string; token?: string }) {
  const { data, error, loading } = useTabData<StatsResponse>(`/players/${encodeURIComponent(nickname)}/stats`, token);
  if (loading || error || !data) return <TabState loading={loading} error={error} />;
  const max = Math.max(1, ...data.activity.map((d) => d.matches));
  return (
    <div className="space-y-4">
      {data.modes.length === 0 && <div className="panel p-6 text-sm text-mute">Статистики пока нет: игрок ещё не играл на серверах OSMIC.</div>}
      <div className="grid gap-4 md:grid-cols-2">
        {data.modes.map((m) => (
          <div key={m.mode} className="rise panel p-5">
            <h3 className="font-bold">{modeName(m.mode)}</h3>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              {m.games > 0 && <Row k="Игр" v={m.games} />}
              {m.games > 0 && <Row k="Побед" v={m.wins} />}
              {m.games > 0 && <Row k="Поражений" v={m.losses} />}
              <Row k="Убийств" v={m.kills} />
              <Row k="Смертей" v={m.deaths} />
              <Row k="K/D" v={m.kd} />
              <Row k="Время в игре" v={fmtDuration(m.playtimeSeconds)} />
              {Object.entries(m.extra).map(([k, v]) => <Row key={k} k={EXTRA_LABELS[k] ?? k} v={v} />)}
            </dl>
          </div>
        ))}
      </div>
      <div className="panel p-5">
        <h3 className="font-bold">Активность за 14 дней (матчи)</h3>
        <div className="mt-4 flex h-28 items-end gap-1.5" role="img" aria-label="График матчей по дням">
          {data.activity.map((d) => (
            <div key={d.date} className="group flex flex-1 flex-col items-center justify-end" title={`${d.date}: ${d.matches}`}>
              <div className="w-full rounded-t bg-accent/70 transition-all duration-500 group-hover:bg-accent" style={{ height: `${(d.matches / max) * 100}%`, minHeight: d.matches > 0 ? 4 : 1 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-mute"><span>{data.activity[0]?.date.slice(5)}</span><span>{data.activity[data.activity.length - 1]?.date.slice(5)}</span></div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <><dt className="text-mute">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></>;
}
