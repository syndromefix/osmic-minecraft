'use client';
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError, GuildBrief, GuildInvite, Page } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Field } from '@/components/Field';
import { Pagination } from '@/components/Pagination';

export default function GuildsPage() {
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<GuildBrief> | null>(null);
  const [error, setError] = useState('');
  const [invites, setInvites] = useState<GuildInvite[]>([]);
  const [form, setForm] = useState({ name: '', tag: '', emblem: '🛡️', description: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => { const id = setTimeout(() => { setDebounced(query); setPage(0); }, 300); return () => clearTimeout(id); }, [query]);

  const load = useCallback(async () => {
    try { setData(await api<Page<GuildBrief>>(`/guilds?query=${encodeURIComponent(debounced)}&page=${page}`)); setError(''); }
    catch (e) { setError((e as ApiError).message); }
  }, [debounced, page]);
  useEffect(() => { load(); }, [load]);

  const loadInvites = useCallback(async () => {
    if (!token) { setInvites([]); return; }
    try { setInvites(await api<GuildInvite[]>('/me/guild-invites', { token })); } catch { /* не критично */ }
  }, [token]);
  useEffect(() => { if (ready) loadInvites(); }, [ready, loadInvites]);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      await api('/guilds', { token, body: form });
      window.location.href = `/guilds/${encodeURIComponent(form.name.trim())}`;
    } catch (err) { setMsg({ ok: false, text: (err as ApiError).message }); setBusy(false); }
  }

  async function answer(name: string, action: 'accept' | 'decline') {
    try { await api(`/guilds/invites/${encodeURIComponent(name)}/${action}`, { token, method: 'POST', body: {} });
      if (action === 'accept') window.location.href = `/guilds/${encodeURIComponent(name)}`; else loadInvites(); }
    catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Гильдии</h1>
        {active && <button className="btn btn-primary" onClick={() => setShowCreate((s) => !s)}>{showCreate ? 'Закрыть' : 'Создать гильдию'}</button>}
      </div>

      {invites.length > 0 && (
        <div className="panel space-y-2 p-4">
          <h2 className="font-bold">Приглашения в гильдии</h2>
          {invites.map((i) => (
            <div key={i.guildName} className="flex items-center gap-3 text-sm"><span className="text-2xl">{i.emblem}</span><span className="flex-1 font-semibold">{i.guildName}</span>
              <button className="btn btn-primary !px-3 !py-1.5 !text-xs" onClick={() => answer(i.guildName, 'accept')}>Принять</button>
              <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => answer(i.guildName, 'decline')}>Отклонить</button></div>
          ))}
        </div>
      )}

      {showCreate && (
        <form onSubmit={create} className="panel grid gap-3 p-5 sm:grid-cols-2" noValidate>
          <Field label="Название (3–24 символа)"><input className="input" value={form.name} maxLength={24} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Тег (2–5 латинских букв/цифр, необязательно)"><input className="input" value={form.tag} maxLength={5} onChange={(e) => setForm({ ...form, tag: e.target.value })} /></Field>
          <Field label="Эмблема (эмодзи)"><input className="input" value={form.emblem} maxLength={8} onChange={(e) => setForm({ ...form, emblem: e.target.value })} /></Field>
          <Field label="Описание (до 300 символов)"><input className="input" value={form.description} maxLength={300} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="sm:col-span-2 flex items-center gap-3"><button className="btn btn-primary" disabled={busy || form.name.trim().length < 3}>{busy ? 'Создаём…' : 'Создать'}</button>
            {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}</div>
        </form>
      )}

      <input className="input max-w-xs" placeholder="Поиск по названию" value={query} onChange={(e) => setQuery(e.target.value)} />
      {error && <p className="rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.items.length === 0 && <div className="panel p-8 text-center text-mute">Гильдий не найдено.{active ? ' Создайте первую!' : ''}</div>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data?.items.map((g) => (
          <Link key={g.name} href={`/guilds/${encodeURIComponent(g.name)}`} className="rise panel flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:border-accent/60">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-bg2 text-3xl">{g.emblem}</span>
            <div className="min-w-0"><p className="truncate font-bold">{g.name}{g.tag && <span className="ml-1 text-xs text-mute">[{g.tag}]</span>}</p><p className="text-xs text-mute">Уровень {g.level} · {g.members} уч.</p></div>
          </Link>
        ))}
      </div>
      {data && <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />}
    </div>
  );
}
