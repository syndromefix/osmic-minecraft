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

export default function Home() {
  const { data, error, loading } = useNetworkStatus();
  const { active, ready } = useAccounts();
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [hl, setHl] = useState<Highlights | null>(null);
  useEffect(() => { api<NewsItem[]>('/news?limit=6').then(setNews).catch(() => setNews([])); api<Highlights>('/home/highlights').then(setHl).catch(() => {}); }, []);

  return (
    <div className="space-y-10">
      {/* Промо-блок: единственное место с градиентом на главной */}
      <section className="rise relative overflow-hidden rounded-2xl border border-line p-8 sm:p-14"
        style={{ background: 'radial-gradient(120% 120% at 100% 0%, #2a1d52 0%, #151220 55%, #0D0B14 100%)' }}>
        <BrandImage src={BRAND.mascot} alt="Маскот OSI"
          className="pointer-events-none absolute bottom-0 right-4 hidden h-[88%] w-auto max-w-[40%] object-contain md:block" />
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-sky">Minecraft 1.21.1</p>
        <h1 className="mt-3 text-5xl font-extrabold tracking-[0.15em] sm:text-7xl">OS<span className="text-accent">MIC</span></h1>
        <p className="mt-4 max-w-xl text-mute">Игровая сеть с мини-играми, анархией и ванильным выживанием. Свой лаунчер, профили, рейтинги и форум.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          {ready && !active && <Link href="/register" className="btn btn-primary">Зарегистрироваться</Link>}
          {ready && active && <Link href="/cabinet" className="btn btn-primary">Личный кабинет</Link>}
          <button className="btn btn-ghost" disabled title="Лаунчер в разработке">Скачать лаунчер · скоро</button>
        </div>
        <div className="mt-10 inline-flex items-baseline gap-3 rounded-xl border border-line bg-bg/60 px-5 py-3">
          <span className="text-3xl font-extrabold tabular-nums">{data ? data.total : '—'}</span>
          <span className="text-sm text-mute">{error ? 'нет данных об онлайне' : 'игроков в сети'}</span>
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-bold">Игровые режимы</h2>
        {error && !data && (
          <p className="mb-4 rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">
            Не удалось получить статус серверов. Данные обновятся автоматически.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => (
            <ModeCard key={m.code} mode={m} loading={loading} status={data?.modes.find((s) => s.code === m.code)} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-2xl font-bold">Новости проекта</h2>
        {news && news.length === 0 && <div className="panel p-6 text-sm text-mute">Новостей пока нет.</div>}
        <div className="grid gap-4 md:grid-cols-2">
          {news?.map((n) => (
            <article key={n.id} className="rise panel p-5">
              <p className="text-xs font-semibold text-accent">{n.kind === 'update' ? 'Обновление' : n.kind === 'event' ? 'Событие' : 'Новость'} · <span className="font-normal text-mute">{new Date(n.created_at).toLocaleDateString('ru-RU')}</span></p>
              <h3 className="mt-1 font-bold">{n.title}</h3>
              <p className="mt-2 whitespace-pre-line text-sm text-mute">{n.body.length > 240 ? `${n.body.slice(0, 240)}…` : n.body}</p>
            </article>
          ))}
        </div>
      </section>

      {hl && (hl.topPlayers.length > 0 || hl.topGuilds.length > 0) && (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="panel p-5"><h3 className="mb-3 font-bold">Популярные игроки</h3>
            {hl.topPlayers.length === 0 && <p className="text-sm text-mute">Пока нет оценок.</p>}
            <ul className="space-y-2">{hl.topPlayers.map((p) => (
              <li key={p.player.nickname}><Link href={`/player/${p.player.nickname}`} className="flex items-center gap-2 text-sm hover:underline"><PlayerHead nick={p.player.nickname} skinVersion={p.player.skinVersion} size={28} /><span className="flex-1 truncate font-semibold"><RankNick nick={p.player.nickname} rank={p.player.rank} /></span><span className="text-xs text-mute">👍 {p.likes}</span></Link></li>))}</ul></div>
          <div className="panel p-5"><h3 className="mb-3 font-bold">Топ гильдий</h3>
            {hl.topGuilds.length === 0 && <p className="text-sm text-mute">Пока нет гильдий.</p>}
            <ul className="space-y-2">{hl.topGuilds.map((g) => (
              <li key={g.name}><Link href={`/guilds/${encodeURIComponent(g.name)}`} className="flex items-center gap-2 text-sm hover:underline"><GuildAvatar name={g.name} emblem={g.emblem} color={g.color} avatarVersion={g.avatarVersion} size={28} /><GuildLabel name={g.name} tag={g.tag} color={g.color} className="flex-1 truncate font-semibold" /><span className="text-xs text-mute">{g.wins} поб.</span></Link></li>))}</ul></div>

        </section>
      )}
    </div>
  );
}
