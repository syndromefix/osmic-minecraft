'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, Highlights, NewsItem } from '@/lib/api';
import { MODES } from '@/lib/modes';
import { useNetworkStatus } from '@/lib/useNetworkStatus';
import { ModeCard } from '@/components/ModeCard';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '@/components/PlayerHead';
import { RankNick } from '@/components/NickName';
import { GuildAvatar, GuildLabel } from '@/components/GuildLabel';
import { BrandImage } from '@/components/BrandImage';
import { BRAND } from '@/lib/brand';
import { ThumbUpIcon } from '@/components/Icons';

export default function Home() {
  const { data, error, loading } = useNetworkStatus();
  const { active, ready } = useAccounts();
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [hl, setHl] = useState<Highlights | null>(null);
  useEffect(() => { api<NewsItem[]>('/news?limit=6').then(setNews).catch(() => setNews([])); api<Highlights>('/home/highlights').then(setHl).catch(() => {}); }, []);

  return (
    <div className="space-y-16">
      <section className="rise relative isolate overflow-hidden rounded-3xl border border-white/10 px-6 py-14 sm:px-14 sm:py-20"
        style={{ background: 'radial-gradient(90% 120% at 100% 0%, rgba(139,92,246,.38) 0%, rgba(20,16,32,.92) 52%, #0B0814 100%)' }}>
        <div aria-hidden className="absolute inset-0 -z-10 opacity-40"
          style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.14) 1px, transparent 1px)', backgroundSize: '26px 26px',
            WebkitMaskImage: 'radial-gradient(75% 90% at 15% 35%, #000, transparent)', maskImage: 'radial-gradient(75% 90% at 15% 35%, #000, transparent)' }} />
        <div aria-hidden className="absolute -left-28 -top-28 -z-10 h-80 w-80 rounded-full bg-accent/25 blur-3xl" />
        <BrandImage src={BRAND.mascot} alt="Маскот OSI"
          className="pointer-events-none absolute bottom-0 right-4 hidden h-[88%] w-auto max-w-[40%] object-contain md:block" />
        <h1 className="select-none text-[4.5rem] font-black leading-[0.9] tracking-[-0.045em] sm:text-[7rem] lg:text-[9.5rem]"
          style={{ filter: 'drop-shadow(0 0 40px rgba(139,92,246,.35))' }}>
          <span className="bg-gradient-to-b from-white to-[#CFC4F5] bg-clip-text text-transparent">OS</span>
          <span className="bg-gradient-to-b from-[#C4B0FF] to-[#8B5CF6] bg-clip-text text-transparent">MIC</span>
        </h1>
        <div className="mt-9 flex flex-wrap gap-3">
          {ready && !active && <Link href="/register" className="btn-hero btn-hero-primary">Зарегистрироваться</Link>}
          {ready && active && <Link href="/cabinet" className="btn-hero btn-hero-primary">Личный кабинет</Link>}
          <button className="btn-hero btn-hero-ghost" disabled title="Лаунчер в разработке">Скачать лаунчер · скоро</button>
        </div>
        <div className="mt-8 inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-2.5 pl-4 pr-6 backdrop-blur-md" title="Общий онлайн сети">
          <span className="relative flex h-2.5 w-2.5">
            {!error && data && data.total > 0 && <span className="live-ping absolute inline-flex h-full w-full rounded-full bg-ok" />}
            <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${!error && data && data.total > 0 ? 'bg-ok' : 'bg-mute/60'}`} />
          </span>
          <span className="text-2xl font-extrabold tabular-nums leading-none">{data ? data.total : '—'}</span>
          <span className="text-sm text-mute">{error ? 'нет данных об онлайне' : 'в сети сейчас'}</span>
        </div>
      </section>

      <section>
        <div className="mb-6 flex items-center gap-4"><h2 className="section-title">Игровые режимы</h2><span aria-hidden className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" /></div>
        {error && !data && (
          <p className="mb-4 rounded-xl border border-err/30 bg-err/10 px-4 py-3 text-sm text-err">
            Не удалось получить статус серверов. Данные обновятся автоматически.
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => (
            <ModeCard key={m.code} mode={m} loading={loading} status={data?.modes.find((s) => s.code === m.code)} />
          ))}
        </div>
      </section>

      <section>
        <div className="mb-6 flex items-center gap-4"><h2 className="section-title">Новости проекта</h2><span aria-hidden className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" /></div>
        {news && news.length === 0 && <div className="panel p-6 text-sm text-mute">Новостей пока нет.</div>}
        <div className="grid gap-4 md:grid-cols-2">
          {news?.map((n) => (
            <article key={n.id} className="rise panel panel-hover p-6">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-accent">{n.kind === 'update' ? 'Обновление' : n.kind === 'event' ? 'Событие' : 'Новость'}</span>
                <span className="text-xs text-mute">{new Date(n.created_at).toLocaleDateString('ru-RU')}</span>
              </div>
              <h3 className="mt-3 text-lg font-bold leading-snug">{n.title}</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-mute">{n.body.length > 240 ? `${n.body.slice(0, 240)}…` : n.body}</p>
            </article>
          ))}
        </div>
      </section>

      {hl && (hl.topPlayers.length > 0 || hl.topGuilds.length > 0) && (
        <section className="grid gap-5 md:grid-cols-2">
          <div className="panel p-6"><h3 className="mb-4 text-lg font-extrabold">Популярные игроки</h3>
            {hl.topPlayers.length === 0 && <p className="text-sm text-mute">Пока нет оценок.</p>}
            <ol className="space-y-1">{hl.topPlayers.map((p, i) => (
              <li key={p.player.nickname}><Link href={`/player/${p.player.nickname}`} className="flex items-center gap-3 rounded-xl p-2 text-sm transition hover:bg-white/[0.05]">
                <span className={`w-5 text-center text-sm font-black tabular-nums ${i === 0 ? 'text-[#F5B83D]' : i === 1 ? 'text-[#C9CED6]' : i === 2 ? 'text-[#D08A52]' : 'text-mute'}`}>{i + 1}</span>
                <PlayerHead nick={p.player.nickname} skinVersion={p.player.skinVersion} size={34} />
                <span className="flex-1 truncate font-semibold"><RankNick nick={p.player.nickname} rank={p.player.rank} /></span>
                <span className="chip !px-2.5 !py-0.5"><ThumbUpIcon size={13} />{p.likes}</span></Link></li>))}</ol></div>
          <div className="panel p-6"><h3 className="mb-4 text-lg font-extrabold">Топ гильдий</h3>
            {hl.topGuilds.length === 0 && <p className="text-sm text-mute">Пока нет гильдий.</p>}
            <ol className="space-y-1">{hl.topGuilds.map((g, i) => (
              <li key={g.name}><Link href={`/guilds/${encodeURIComponent(g.name)}`} className="flex items-center gap-3 rounded-xl p-2 text-sm transition hover:bg-white/[0.05]">
                <span className={`w-5 text-center text-sm font-black tabular-nums ${i === 0 ? 'text-[#F5B83D]' : i === 1 ? 'text-[#C9CED6]' : i === 2 ? 'text-[#D08A52]' : 'text-mute'}`}>{i + 1}</span>
                <GuildAvatar name={g.name} emblem={g.emblem} color={g.color} avatarVersion={g.avatarVersion} size={34} />
                <GuildLabel name={g.name} tag={g.tag} color={g.color} className="flex-1 truncate font-semibold" />
                <span className="chip !px-2.5 !py-0.5">{g.wins} поб.</span></Link></li>))}</ol></div>
        </section>
      )}
    </div>
  );
}
