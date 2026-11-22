'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, GuildBrief, GuildInvite, Page } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Pagination } from '@/components/Pagination';
import { GuildAvatar, GuildLabel } from '@/components/GuildLabel';

const SORTS: [string, string][] = [['level', 'По уровню'], ['members', 'По участникам'], ['wins', 'По победам'], ['new', 'Новые'], ['name', 'По названию']];

/** Гильдии создаются только в игре; на сайте — список, сортировка, фильтры и управление своей гильдией. */
export default function GuildsPage() {
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sort, setSort] = useState('level');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<GuildBrief> | null>(null);
  const [error, setError] = useState('');
  const [invites, setInvites] = useState<GuildInvite[]>([]);
  const [msg, setMsg] = useState('');

  useEffect(() => { const id = setTimeout(() => { setDebounced(query); setPage(0); }, 300); return () => clearTimeout(id); }, [query]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ query: debounced, sort, dir: sort === 'name' ? 'asc' : 'desc', page: String(page) });
    try { setData(await api<Page<GuildBrief>>(`/guilds?${qs}`)); setError(''); } catch (e) { setError((e as ApiError).message); }
  }, [debounced, sort, page]);
  useEffect(() => { load(); }, [load]);

  const loadInvites = useCallback(async () => {
    if (!token) { setInvites([]); return; }
    try { setInvites(await api<GuildInvite[]>('/me/guild-invites', { token })); } catch { /* не критично */ }
  }, [token]);
  useEffect(() => { if (ready) loadInvites(); }, [ready, loadInvites]);

  async function answer(name: string, action: 'accept' | 'decline') {
    try { await api(`/guilds/invites/${encodeURIComponent(name)}/${action}`, { token, method: 'POST', body: {} });
      if (action === 'accept') window.location.href = `/guilds/${encodeURIComponent(name)}`; else loadInvites(); }
    catch (e) { setMsg((e as ApiError).message); }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-extrabold">Гильдии</h1>

      {invites.length > 0 && (
        <div className="panel space-y-2 p-4">
          <h2 className="font-bold">Приглашения в гильдии</h2>
          {invites.map((i) => (
            <div key={i.guildName} className="flex items-center gap-3 text-sm"><span className="text-2xl">{i.emblem}</span><GuildLabel name={i.guildName} color={i.color} showTag={false} className="flex-1 font-semibold" />
              <button className="btn btn-primary !px-3 !py-1.5 !text-xs" onClick={() => answer(i.guildName, 'accept')}>Принять</button>
              <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => answer(i.guildName, 'decline')}>Отклонить</button></div>
          ))}
          {msg && <p className="text-sm text-err">{msg}</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input className="input max-w-xs flex-1" placeholder="🔍 Поиск гильдии" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Поиск гильдии" />
        <select className="input !w-auto" value={sort} aria-label="Сортировка" onChange={(e) => { setSort(e.target.value); setPage(0); }}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {data && <span className="text-xs text-mute">Найдено: {data.total}</span>}
      </div>

      {error && <p className="rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.items.length === 0 && <div className="panel p-8 text-center text-mute">Гильдий не найдено.</div>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data?.items.map((g) => (
          <Link key={g.name} href={`/guilds/${encodeURIComponent(g.name)}`} className="rise panel flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:border-accent/60">
            <GuildAvatar name={g.name} emblem={g.emblem} color={g.color} avatarVersion={g.avatarVersion} size={56} />
            <div className="min-w-0">
              <GuildLabel name={g.name} tag={g.tag} color={g.color} className="block truncate font-bold" />
              <p className="text-xs text-mute">Ур. {g.level} · {g.members} уч. · {g.wins} побед</p>
            </div>
          </Link>
        ))}
      </div>
      {data && <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />}
    </div>
  );
}
