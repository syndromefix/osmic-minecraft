'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, GuildLeaderRow, LeaderRow, Page } from '@/lib/api';
import { MODES } from '@/lib/modes';
import { PlayerHead } from '@/components/PlayerHead';
import { NickName } from '@/components/NickName';
import { Pagination } from '@/components/Pagination';
import { fmtDuration } from '@/components/profile/format';
import { GuildAvatar, GuildLabel } from '@/components/GuildLabel';

const METRICS = [['wins', 'Победы'], ['kills', 'Убийства'], ['playtime', 'Время игры'], ['games', 'Игры'], ['guilds', 'Гильдии']] as const;
const PERIODS = [['all', 'Всё время'], ['month', 'Месяц'], ['week', 'Неделя'], ['season', 'Сезон']] as const;
const MEDAL = ['🥇', '🥈', '🥉'];

export default function LeaderboardsPage() {
  const [category, setCategory] = useState('overall');
  const [metric, setMetric] = useState<string>('wins');
  const [period, setPeriod] = useState('all');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(0);
  const [players, setPlayers] = useState<Page<LeaderRow> | null>(null);
  const [guilds, setGuilds] = useState<Page<GuildLeaderRow> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { const id = setTimeout(() => { setDebounced(query); setPage(0); }, 300); return () => clearTimeout(id); }, [query]);

  useEffect(() => {
    let stop = false;
    setLoading(true);
    const qs = new URLSearchParams({ category, period, page: String(page) });
    const isGuilds = metric === 'guilds';
    if (!isGuilds) { qs.set('metric', metric); if (debounced) qs.set('query', debounced); } else qs.set('metric', 'wins');
    (isGuilds ? api<Page<GuildLeaderRow>>(`/leaderboards/guilds?${qs}`).then((d) => { if (!stop) { setGuilds(d); setPlayers(null); } })
      : api<Page<LeaderRow>>(`/leaderboards?${qs}`).then((d) => { if (!stop) { setPlayers(d); setGuilds(null); } }))
      .then(() => { if (!stop) setError(''); })
      .catch((e: ApiError) => { if (!stop) setError(e.message); })
      .finally(() => { if (!stop) setLoading(false); });
    return () => { stop = true; };
  }, [category, metric, period, debounced, page]);

  const fmt = (v: number) => (metric === 'playtime' ? fmtDuration(v) : String(v));
  const empty = (players && players.items.length === 0) || (guilds && guilds.items.length === 0);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold">Лидерборды</h1>
      <div className="flex flex-wrap gap-2">
        {[['overall', 'Общий'], ...MODES.map((m) => [m.code, m.name])].map(([c, l]) => (
          <button key={c} onClick={() => { setCategory(c); setPage(0); }} className={`rounded-lg border px-3 py-1.5 text-sm transition ${category === c ? 'border-accent bg-accent/15' : 'border-line text-mute hover:bg-card'}`}>{l}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <select className="input max-w-[12rem]" value={metric} onChange={(e) => { setMetric(e.target.value); setPage(0); }}>{METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className="input max-w-[12rem]" value={period} onChange={(e) => { setPeriod(e.target.value); setPage(0); }}>{PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {metric !== 'guilds' && <input className="input max-w-xs" placeholder="Поиск игрока" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </div>
      {error && <p className="rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">{error}</p>}
      {loading && !players && !guilds && <div className="panel h-48 animate-pulse" />}
      {empty && <div className="panel p-8 text-center text-mute">{period === 'season' ? 'Сейчас нет активного сезона или в нём ещё нет результатов.' : 'Данных пока нет: рейтинг строится из статистики игровых серверов.'}</div>}

      {players && players.items.length > 0 && (
        <div className={`panel divide-y divide-line ${loading ? 'opacity-60' : ''}`}>
          {players.items.map((r) => (
            <Link key={r.nickname} href={`/player/${r.nickname}`} className={`flex items-center gap-4 p-3 transition hover:bg-card2 ${r.pos <= 3 ? 'bg-card2/40' : ''}`}>
              <span className="w-10 text-center text-lg font-extrabold">{r.pos <= 3 ? MEDAL[r.pos - 1] : r.pos}</span>
              <PlayerHead nick={r.nickname} skinVersion={r.skinVersion} size={r.pos <= 3 ? 44 : 36} />
              <NickName nick={r.nickname} color={r.nickColor} className="flex-1 truncate font-semibold" />
              <span className="font-extrabold tabular-nums">{fmt(r.value)}</span>
            </Link>
          ))}
        </div>
      )}
      {guilds && guilds.items.length > 0 && (
        <div className={`panel divide-y divide-line ${loading ? 'opacity-60' : ''}`}>
          {guilds.items.map((r) => (
            <Link key={r.name} href={`/guilds/${encodeURIComponent(r.name)}`} className={`flex items-center gap-4 p-3 transition hover:bg-card2 ${r.pos <= 3 ? 'bg-card2/40' : ''}`}>
              <span className="w-10 text-center text-lg font-extrabold">{r.pos <= 3 ? MEDAL[r.pos - 1] : r.pos}</span>
              <GuildAvatar name={r.name} emblem={r.emblem} color={r.color} avatarVersion={r.avatarVersion} size={40} />
              <span className="flex-1 truncate font-semibold"><GuildLabel name={r.name} color={r.color} showTag={false} /> <span className="text-xs text-mute">ур. {r.level} · {r.members} уч.</span></span>
              <span className="font-extrabold tabular-nums">{r.value}</span>
            </Link>
          ))}
        </div>
      )}
      {(players || guilds) && <Pagination page={page} total={(players ?? guilds)!.total} size={(players ?? guilds)!.size} onChange={setPage} />}
    </div>
  );
}
