'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, Brief, Page, Profile, Reaction } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '@/components/PlayerHead';
import { NickName, RankBadge, RankNick, RankTitle } from '@/components/NickName';
import { modeByCode } from '@/lib/modes';
import { GuildLabel } from '@/components/GuildLabel';
import { OverviewGuild } from '@/components/profile/OverviewGuild';
import { StatsTab } from '@/components/profile/StatsTab';
import { AchievementsTab } from '@/components/profile/AchievementsTab';
import { MatchesTab } from '@/components/profile/MatchesTab';
import { ActivityTab } from '@/components/profile/ActivityTab';
import { GuildTab } from '@/components/profile/GuildTab';
import { PunishmentsTab } from '@/components/profile/PunishmentsTab';

type Tab = 'overview' | 'stats' | 'achievements' | 'matches' | 'activity' | 'friends' | 'guild' | 'punishments' | 'reactions';
const TABS: [Tab, string][] = [['overview', 'Обзор'], ['stats', 'Статистика'], ['achievements', 'Достижения'], ['matches', 'Матчи'], ['activity', 'Активность'], ['friends', 'Друзья'], ['guild', 'Гильдия'], ['punishments', 'Наказания'], ['reactions', 'Лайки и дизлайки']];
const fmt = (iso: string) => new Date(iso).toLocaleDateString('ru-RU');

export default function PlayerPage() {
  const { nickname } = useParams<{ nickname: string }>();
  const { ready, active } = useAccounts();
  const token = active?.token;

  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('overview');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setProfile(await api<Profile>(`/players/${encodeURIComponent(nickname)}`, { token }));
      setError(''); setNotFound(false);
    } catch (e) {
      const ae = e as ApiError;
      if (ae.status === 404) setNotFound(true); else setError(ae.message);
    } finally { setLoading(false); }
  }, [nickname, token]);

  useEffect(() => { if (ready) load(); }, [ready, load]);

  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true); setActionError('');
    try { await fn(); await load(); } catch (e) { setActionError((e as ApiError).message); } finally { setBusy(false); }
  }

  if (!ready || loading) return <div className="panel h-56 animate-pulse" />;
  if (notFound) return <div className="panel p-8 text-center"><h1 className="text-2xl font-bold">Игрок не найден</h1><Link href="/players" className="btn btn-ghost mt-4">К списку игроков</Link></div>;
  if (error || !profile) return <div className="panel p-8 text-center text-err">{error || 'Не удалось загрузить профиль'} <button onClick={load} className="btn btn-ghost ml-3">Повторить</button></div>;

  const v = profile.viewer;
  const nick = encodeURIComponent(profile.nickname);
  const mode = profile.currentMode ? modeByCode(profile.currentMode)?.name ?? profile.currentMode : null;

  return (
    <div className="space-y-6">
      <section className="rise panel p-6">
        <div className="flex flex-wrap items-center gap-6">
          <PlayerHead nick={profile.nickname} skinVersion={profile.skinVersion} size={96} />
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-extrabold"><RankNick nick={profile.nickname} rank={profile.rank} /></h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <RankBadge rank={profile.rank} />
              {profile.guild && <Link href={`/guilds/${encodeURIComponent(profile.guild.name)}`} className="rounded-full border border-line bg-card2 px-2.5 py-1 hover:bg-line"><GuildLabel name={profile.guild.name} tag={profile.guild.tag} color={profile.guild.color} /></Link>}
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${profile.online ? 'bg-ok/15 text-ok' : 'bg-line text-mute'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${profile.online ? 'bg-ok' : 'bg-mute'}`} />{profile.online ? (mode ? `В игре · ${mode}` : 'Онлайн') : 'Не в сети'}
              </span>
            </div>
            {profile.statusText && <p className="mt-3 text-sm text-mute">«{profile.statusText}»</p>}
            <p className="mt-2 text-xs text-mute">Дата регистрации: {fmt(profile.registeredAt)}</p>
          </div>
          <div className="flex flex-col items-end gap-3">
            <div className="flex gap-2">
              <button disabled={!token || v?.isSelf || busy} title={!token ? 'Войдите, чтобы оценить' : undefined}
                onClick={() => run(() => api(`/players/${nick}/reaction`, { token, body: { value: v?.myReaction === 1 ? 0 : 1 } }))}
                className={`btn ${v?.myReaction === 1 ? 'btn-primary' : 'btn-ghost'} !px-4`}>👍 {profile.likes}</button>
              <button disabled={!token || v?.isSelf || busy} title={!token ? 'Войдите, чтобы оценить' : undefined}
                onClick={() => run(() => api(`/players/${nick}/reaction`, { token, body: { value: v?.myReaction === -1 ? 0 : -1 } }))}
                className={`btn ${v?.myReaction === -1 ? 'bg-err text-white' : 'btn-ghost'} !px-4`}>👎 {profile.dislikes}</button>
            </div>
            {!token && <Link href="/login" className="btn btn-primary">Войти, чтобы добавить в друзья</Link>}
            {token && v?.isSelf && <Link href="/cabinet" className="btn btn-ghost">Настройки профиля</Link>}
            {token && v && !v.isSelf && (
              v.friendStatus === 'none' ? <button disabled={busy} className="btn btn-primary" onClick={() => run(() => api(`/friends/requests/${nick}`, { token, method: 'POST', body: {} }))}>Добавить в друзья</button> :
              v.friendStatus === 'pending_out' ? <button disabled={busy} className="btn btn-ghost" onClick={() => run(() => api(`/friends/requests/${nick}`, { token, method: 'DELETE' }))}>Отменить заявку</button> :
              v.friendStatus === 'pending_in' ? (
                <div className="flex gap-2">
                  <button disabled={busy} className="btn btn-primary" onClick={() => run(() => api(`/friends/requests/${nick}/accept`, { token, method: 'POST', body: {} }))}>Принять заявку</button>
                  <button disabled={busy} className="btn btn-ghost" onClick={() => run(() => api(`/friends/requests/${nick}`, { token, method: 'DELETE' }))}>Отклонить</button>
                </div>
              ) : <button disabled={busy} className="btn btn-ghost" onClick={() => run(() => api(`/friends/${nick}`, { token, method: 'DELETE' }))}>Удалить из друзей</button>
            )}
          </div>
        </div>
        {actionError && <p role="alert" className="mt-4 rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-sm text-err">{actionError}</p>}
      </section>

      <nav className="flex flex-wrap gap-2">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`rounded-lg border px-4 py-2 text-sm transition ${tab === k ? 'border-accent bg-accent/15' : 'border-line text-mute hover:bg-card'}`}>{label}</button>
        ))}
      </nav>

      {tab === 'overview' && (
        <section className="grid gap-4 md:grid-cols-3">
          <div className="panel flex flex-col justify-center p-6 md:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-mute">Ранг</p>
            <RankTitle rank={profile.rank} />
          </div>
          <OverviewGuild nickname={profile.nickname} />
          <Stat label="Друзей" value={profile.friendsVisible && profile.friendsCount != null ? String(profile.friendsCount) : 'скрыто'} />
          <Stat label="Рейтинг профиля" value={String(profile.likes - profile.dislikes)} />
          <Stat label="Регистрация" value={fmt(profile.registeredAt)} />
          <div className="panel p-5 text-sm text-mute md:col-span-3">Подробности — на вкладках выше: статистика, достижения, матчи, активность, гильдия и наказания.</div>
        </section>
      )}
      {tab === 'stats' && <StatsTab nickname={profile.nickname} token={token} />}
      {tab === 'achievements' && <AchievementsTab nickname={profile.nickname} token={token} />}
      {tab === 'matches' && <MatchesTab nickname={profile.nickname} token={token} />}
      {tab === 'activity' && <ActivityTab nickname={profile.nickname} token={token} />}
      {tab === 'guild' && <GuildTab nickname={profile.nickname} />}
      {tab === 'punishments' && <PunishmentsTab nickname={profile.nickname} />}
      {tab === 'friends' && <FriendsTab nickname={profile.nickname} token={token} />}
      {tab === 'reactions' && <ReactionsTab nickname={profile.nickname} refreshKey={profile.likes + profile.dislikes} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="panel p-5"><p className="text-xs text-mute">{label}</p><div className="mt-1 text-2xl font-extrabold">{value}</div></div>;
}

function FriendsTab({ nickname, token }: { nickname: string; token?: string }) {
  const [list, setList] = useState<Brief[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Brief[]>(`/players/${encodeURIComponent(nickname)}/friends`, { token }).then(setList).catch((e: ApiError) => setError(e.message));
  }, [nickname, token]);
  if (error) return <div className="panel p-6 text-sm text-mute">{error}</div>;
  if (!list) return <div className="panel h-32 animate-pulse" />;
  if (list.length === 0) return <div className="panel p-6 text-sm text-mute">Пока нет друзей.</div>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((f) => (
        <Link key={f.nickname} href={`/player/${f.nickname}`} className="panel flex items-center gap-3 p-3 transition hover:border-accent/60">
          <PlayerHead nick={f.nickname} skinVersion={f.skinVersion} size={40} />
          <div className="min-w-0"><p className="truncate font-semibold"><RankNick nick={f.nickname} rank={f.rank} /></p>
            <p className="text-xs text-mute">{f.online ? 'Онлайн' : 'Не в сети'}</p></div>
        </Link>
      ))}
    </div>
  );
}

function ReactionsTab({ nickname, refreshKey }: { nickname: string; refreshKey: number }) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<Reaction> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Page<Reaction>>(`/players/${encodeURIComponent(nickname)}/reactions?page=${page}`).then(setData).catch((e: ApiError) => setError(e.message));
  }, [nickname, page, refreshKey]);
  if (error) return <div className="panel p-6 text-sm text-err">{error}</div>;
  if (!data) return <div className="panel h-32 animate-pulse" />;
  if (data.items.length === 0) return <div className="panel p-6 text-sm text-mute">Оценок пока нет.</div>;
  const pages = Math.ceil(data.total / data.size);
  return (
    <div className="panel divide-y divide-line">
      {data.items.map((r) => (
        <Link key={r.nickname} href={`/player/${r.nickname}`} className="flex items-center gap-3 p-3 hover:bg-card2">
          <PlayerHead nick={r.nickname} skinVersion={r.skinVersion} size={36} />
          <NickName nick={r.nickname} color={r.nickColor} className="flex-1 font-semibold" />
          <span className={r.value === 1 ? 'text-ok' : 'text-err'}>{r.value === 1 ? '👍 лайк' : '👎 дизлайк'}</span>
          <span className="text-xs text-mute">{fmt(r.at)}</span>
        </Link>
      ))}
      {pages > 1 && (
        <div className="flex justify-center gap-2 p-3">
          <button className="btn btn-ghost !py-1.5" disabled={page === 0} onClick={() => setPage(page - 1)}>Назад</button>
          <span className="self-center text-sm text-mute">{page + 1} / {pages}</span>
          <button className="btn btn-ghost !py-1.5" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Далее</button>
        </div>
      )}
    </div>
  );
}
