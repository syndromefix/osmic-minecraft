'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, GuildDetail } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '@/components/PlayerHead';
import { RankNick } from '@/components/NickName';

const ROLE: Record<string, string> = { leader: 'Лидер', officer: 'Офицер', member: 'Участник' };

export default function GuildPage() {
  const params = useParams<{ name: string }>();
  const name = decodeURIComponent(params.name);
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [g, setG] = useState<GuildDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [inviteNick, setInviteNick] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setG(await api<GuildDetail>(`/guilds/${encodeURIComponent(name)}`, { token })); setError(''); setNotFound(false); }
    catch (e) { const ae = e as ApiError; if (ae.status === 404) setNotFound(true); else setError(ae.message); }
  }, [name, token]);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  async function run(path: string, method = 'POST', body: unknown = {}, ok = 'Готово', redirect?: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { await api(path, { token, method, ...(method !== 'DELETE' ? { body } : {}) });
      if (redirect) { window.location.href = redirect; return; }
      await load(); setMsg({ ok: true, text: ok }); }
    catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(false); }
  }

  if (!ready || (!g && !notFound && !error)) return <div className="panel h-56 animate-pulse" />;
  if (notFound) return <div className="panel p-8 text-center"><h1 className="text-2xl font-bold">Гильдия не найдена</h1><Link href="/guilds" className="btn btn-ghost mt-4">К списку гильдий</Link></div>;
  if (!g) return <div className="panel p-8 text-center text-err">{error}</div>;

  const my = g.viewer?.myRole ?? null;
  const canManage = my === 'leader', canInvite = my === 'leader' || my === 'officer';

  return (
    <div className="space-y-6">
      <section className="rise panel flex flex-wrap items-center gap-6 p-6">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-bg2 text-5xl">{g.emblem}</div>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-extrabold">{g.name}{g.tag && <span className="ml-2 text-lg text-mute">[{g.tag}]</span>}</h1>
          <p className="mt-1 text-sm text-mute">Уровень {g.level} · {g.xp} опыта · основана {new Date(g.createdAt).toLocaleDateString('ru-RU')}</p>
          {g.description && <p className="mt-2 text-sm">{g.description}</p>}
        </div>
        <div className="grid grid-cols-3 gap-5 text-center">
          <div><p className="text-2xl font-extrabold">{g.totals.games}</p><p className="text-xs text-mute">игр</p></div>
          <div><p className="text-2xl font-extrabold">{g.totals.wins}</p><p className="text-xs text-mute">побед</p></div>
          <div><p className="text-2xl font-extrabold">{g.totals.kills}</p><p className="text-xs text-mute">убийств</p></div>
        </div>
      </section>

      {msg && <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-err/40 bg-err/10 text-err'}`}>{msg.text}</p>}

      {g.viewer?.invited && !my && (
        <div className="panel flex items-center gap-3 p-4"><span className="flex-1 text-sm">Вас пригласили в эту гильдию.</span>
          <button className="btn btn-primary" disabled={busy} onClick={() => run(`/guilds/invites/${encodeURIComponent(g.name)}/accept`, 'POST', {}, '', `/guilds/${encodeURIComponent(g.name)}`)}>Вступить</button></div>
      )}

      {my && (
        <div className="panel flex flex-wrap items-center gap-3 p-4">
          {canInvite && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (inviteNick.trim()) run(`/guilds/mine/invite/${encodeURIComponent(inviteNick.trim())}`, 'POST', {}, 'Приглашение отправлено').then(() => setInviteNick('')); }}>
              <input className="input !w-48 !py-1.5" placeholder="Никнейм игрока" value={inviteNick} onChange={(e) => setInviteNick(e.target.value)} />
              <button className="btn btn-primary !py-1.5 !text-xs" disabled={busy || !inviteNick.trim()}>Пригласить</button>
            </form>
          )}
          <span className="flex-1" />
          {!canManage && <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={() => window.confirm('Покинуть гильдию?') && run('/guilds/mine/leave', 'POST', {}, '', '/guilds')}>Покинуть</button>}
          {canManage && <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={() => window.confirm('Распустить гильдию? Это необратимо.') && run('/guilds/mine', 'DELETE', undefined, '', '/guilds')}>Распустить гильдию</button>}
        </div>
      )}

      <section className="panel divide-y divide-line">
        <h2 className="p-4 font-bold">Участники ({g.members.length})</h2>
        {g.members.map((m) => (
          <div key={m.nickname} className="flex flex-wrap items-center gap-3 p-3">
            <PlayerHead nick={m.nickname} skinVersion={m.skinVersion} size={36} />
            <Link href={`/player/${m.nickname}`} className="min-w-0 flex-1 truncate font-semibold hover:underline"><RankNick nick={m.nickname} rank={m.rank} /></Link>
            <span className={`h-2 w-2 rounded-full ${m.online ? 'bg-ok' : 'bg-mute/50'}`} />
            <span className="w-24 text-xs text-mute">{ROLE[m.role]}</span>
            {my && m.role !== 'leader' && (canManage || (my === 'officer' && m.role === 'member')) && (
              <div className="flex gap-1">
                {canManage && <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" disabled={busy} onClick={() => run(`/guilds/mine/role/${encodeURIComponent(m.nickname)}`, 'POST', { role: m.role === 'officer' ? 'member' : 'officer' }, 'Роль изменена')}>{m.role === 'officer' ? 'Снять офицера' : 'Сделать офицером'}</button>}
                {canManage && <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" disabled={busy} onClick={() => window.confirm(`Передать лидерство игроку ${m.nickname}?`) && run(`/guilds/mine/transfer/${encodeURIComponent(m.nickname)}`, 'POST', {}, 'Лидерство передано')}>Передать лидерство</button>}
                <button className="btn btn-ghost !px-2 !py-1 !text-[11px] text-err" disabled={busy} onClick={() => window.confirm(`Исключить ${m.nickname}?`) && run(`/guilds/mine/kick/${encodeURIComponent(m.nickname)}`, 'POST', {}, 'Игрок исключён')}>Исключить</button>
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
