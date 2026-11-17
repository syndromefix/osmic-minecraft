'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, Brief, Page, Rank } from '@/lib/api';
import { PlayerHead } from '@/components/PlayerHead';
import { RankBadge, RankNick } from '@/components/NickName';

export default function PlayersPage() {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [rank, setRank] = useState('');
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<Brief> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { api<Rank[]>('/ranks').then(setRanks).catch(() => {}); }, []);
  useEffect(() => { const id = setTimeout(() => { setDebounced(query); setPage(0); }, 300); return () => clearTimeout(id); }, [query]);

  useEffect(() => {
    let stop = false;
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page), size: '24' });
    if (debounced) qs.set('query', debounced);
    if (rank) qs.set('rank', rank);
    api<Page<Brief>>(`/players?${qs}`)
      .then((d) => { if (!stop) { setData(d); setError(''); } })
      .catch((e: ApiError) => { if (!stop) setError(e.message); })
      .finally(() => { if (!stop) setLoading(false); });
    return () => { stop = true; };
  }, [debounced, rank, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold">Игроки</h1>
      <div className="flex flex-wrap gap-3">
        <input className="input max-w-xs" placeholder="Поиск по никнейму" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="input max-w-[14rem]" value={rank} onChange={(e) => { setRank(e.target.value); setPage(0); }}>
          <option value="">Все ранги</option>
          <optgroup label="Привилегии">
            {ranks.filter((r) => r.kind === 'privilege').map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
          </optgroup>
          <optgroup label="Персонал">
            {ranks.filter((r) => r.kind === 'staff').map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
          </optgroup>
        </select>
      </div>
      {error && <p className="rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">{error}</p>}
      {loading && !data ? <div className="panel h-40 animate-pulse" /> : data && data.items.length === 0 ? (
        <div className="panel p-8 text-center text-mute">Никого не найдено.</div>
      ) : (
        <div className={`grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
          {data?.items.map((p) => (
            <Link key={p.nickname} href={`/player/${p.nickname}`} className="rise panel flex items-center gap-3 p-3 transition hover:-translate-y-0.5 hover:border-accent/60">
              <PlayerHead nick={p.nickname} skinVersion={p.skinVersion} size={44} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold"><RankNick nick={p.nickname} rank={p.rank} /></p>
                <RankBadge rank={p.rank} className="mt-1 !px-2 !py-0.5 !text-[11px]" />
              </div>
              <span className={`h-2 w-2 rounded-full ${p.online ? 'bg-ok' : 'bg-mute/50'}`} title={p.online ? 'Онлайн' : 'Не в сети'} />
            </Link>
          ))}
        </div>
      )}
      {data && pages > 1 && (
        <div className="flex justify-center gap-2">
          <button className="btn btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Назад</button>
          <span className="self-center text-sm text-mute">{page + 1} / {pages}</span>
          <button className="btn btn-ghost" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Далее</button>
        </div>
      )}
    </div>
  );
}
