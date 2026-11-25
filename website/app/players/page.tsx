'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, Brief, Page, Rank } from '@/lib/api';
import { PlayerHead } from '@/components/PlayerHead';
import { RankBadge, RankNick } from '@/components/NickName';
import { EmptyState, PageHeader } from '@/components/ui';
import { FriendsIcon, SearchIcon } from '@/components/Icons';
import { Pagination } from '@/components/Pagination';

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

  return (
    <div className="space-y-6">
      <PageHeader title="Игроки" subtitle={data ? `Всего игроков: ${data.total}` : undefined} />
      <div className="flex flex-wrap gap-3">
        <div className="relative w-full max-w-sm">
          <SearchIcon size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input !rounded-full !pl-10" placeholder="Поиск по никнейму" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Поиск по никнейму" />
        </div>
        <select className="input !w-auto min-w-[12rem] !rounded-full" value={rank} onChange={(e) => { setRank(e.target.value); setPage(0); }}>
          <option value="">Все ранги</option>
          <optgroup label="Привилегии">
            {ranks.filter((r) => r.kind === 'privilege').map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
          </optgroup>
          <optgroup label="Персонал">
            {ranks.filter((r) => r.kind === 'staff').map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
          </optgroup>
        </select>
      </div>
      {error && <p className="rounded-xl border border-err/30 bg-err/10 px-4 py-3 text-sm text-err">{error}</p>}
      {loading && !data ? <div className="panel h-40 animate-pulse" /> : data && data.items.length === 0 ? (
        <EmptyState icon={<FriendsIcon size={22} />} title="Никого не найдено">Попробуйте изменить запрос или фильтр ранга.</EmptyState>
      ) : (
        <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
          {data?.items.map((p) => (
            <Link key={p.nickname} href={`/player/${p.nickname}`} className="rise panel panel-hover flex items-center gap-4 p-4">
              <PlayerHead nick={p.nickname} skinVersion={p.skinVersion} size={60} online={p.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold"><RankNick nick={p.nickname} rank={p.rank} /></p>
                <RankBadge rank={p.rank} className="mt-1 !px-2 !py-0.5 !text-[11px]" />
              </div>
            </Link>
          ))}
        </div>
      )}
      {data && <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />}
    </div>
  );
}
