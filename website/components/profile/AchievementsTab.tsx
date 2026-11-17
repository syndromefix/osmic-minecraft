'use client';
import { Achievement } from '@/lib/api';
import { fmtDate } from './format';
import { TabState, useTabData } from './useTabData';

const RARITY: Record<string, { label: string; color: string }> = {
  common: { label: 'Обычное', color: '#A7A1B5' }, rare: { label: 'Редкое', color: '#62B6FF' },
  epic: { label: 'Эпическое', color: '#B388FF' }, legendary: { label: 'Легендарное', color: '#FBBF24' },
};
const CATEGORY: Record<string, string> = {
  general: 'Общие', bedwars: 'BedWars', skywars: 'SkyWars', murdermystery: 'Murder Mystery', anarchy: 'Anarchy',
  vanilla: 'Vanilla', social: 'Социальные', seasonal: 'Сезонные',
};

export function AchievementsTab({ nickname, token }: { nickname: string; token?: string }) {
  const { data, error, loading } = useTabData<Achievement[]>(`/players/${encodeURIComponent(nickname)}/achievements`, token);
  if (loading || error || !data) return <TabState loading={loading} error={error} />;
  if (data.length === 0) return <div className="panel p-6 text-sm text-mute">Достижения пока не настроены администрацией.</div>;
  const groups = data.reduce<Record<string, Achievement[]>>((acc, a) => { (acc[a.category] ??= []).push(a); return acc; }, {});
  const unlocked = data.filter((a) => a.unlocked).length;
  return (
    <div className="space-y-6">
      <p className="text-sm text-mute">Получено: <b className="text-ink">{unlocked}</b> из {data.length}</p>
      {Object.entries(groups).map(([cat, list]) => (
        <section key={cat}>
          <h3 className="mb-3 font-bold">{CATEGORY[cat] ?? cat}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((a) => {
              const r = RARITY[a.rarity] ?? RARITY.common;
              const pct = a.threshold ? Math.min(100, Math.round((a.progress / a.threshold) * 100)) : a.unlocked ? 100 : 0;
              return (
                <div key={a.code} className={`rise panel p-4 transition ${a.unlocked ? '' : 'opacity-60'}`} style={a.unlocked ? { borderColor: `${r.color}66` } : undefined}>
                  <div className="flex items-start gap-3">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-xl bg-bg2 text-2xl ${a.unlocked ? '' : 'grayscale'}`}>{a.icon}</div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{a.name}</p>
                      <p className="text-[11px] font-semibold" style={{ color: r.color }}>{r.label}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-mute">{a.description}</p>
                  {a.threshold != null && !a.unlocked && (
                    <div className="mt-3"><div className="h-1.5 overflow-hidden rounded bg-line"><div className="h-full bg-accent transition-all duration-700" style={{ width: `${pct}%` }} /></div>
                      <p className="mt-1 text-xs text-mute">{a.progress} / {a.threshold}</p></div>
                  )}
                  {a.unlocked && a.unlockedAt && <p className="mt-2 text-xs text-ok">Получено {fmtDate(a.unlockedAt)}</p>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
