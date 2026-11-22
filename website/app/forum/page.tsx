'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, ForumHome, TopicBrief } from '@/lib/api';
import { NickName } from '@/components/NickName';
import { fmtDateTime } from '@/components/profile/format';
import { Chip, ForumHero } from '@/components/forum/ForumHero';

export default function ForumPage() {
  const [data, setData] = useState<ForumHome | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<ForumHome>('/forum').then(setData).catch((e: ApiError) => setError(e.message)); }, []);

  if (error) return <div className="panel p-8 text-center text-err">{error}</div>;
  if (!data) return <div className="space-y-4"><div className="panel h-40 animate-pulse" /><div className="panel h-64 animate-pulse" /></div>;

  return (
    <div className="space-y-6">
      <ForumHero crumbs={[{ label: 'Форум' }]} title={<>Форум <span className="text-accent">OSMIC</span></>}
        subtitle="Новости, помощь, обсуждения режимов, жалобы и предложения. Здесь общается всё сообщество проекта."
        chips={<><Chip>💬 {data.stats.topics} тем</Chip><Chip>✉️ {data.stats.posts} сообщений</Chip><Chip>👥 {data.stats.members} участников</Chip></>}
        actions={<Link href="/forum/new" className="btn btn-primary">✏️ Создать тему</Link>} />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-7">
          {data.categories.map((c) => (
            <section key={c.id} className="space-y-3">
              <h2 className="flex items-center gap-3 text-sm font-extrabold uppercase tracking-[0.14em] text-mute"><span className="h-5 w-1 rounded bg-accent" />{c.name}</h2>
              <div className="panel divide-y divide-line overflow-hidden">
                {c.boards.length === 0 && <p className="p-4 text-sm text-mute">В категории пока нет разделов.</p>}
                {c.boards.map((b) => (
                  <Link key={b.id} href={`/forum/board/${b.id}`} className="group flex items-center gap-4 px-4 py-4 transition hover:bg-card2">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/10 text-2xl ring-1 ring-accent/25 transition group-hover:bg-accent/20">{b.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold transition group-hover:text-accent">{b.name}{b.staffOnly && <span className="ml-2 rounded bg-line px-1.5 py-0.5 align-middle text-[10px] font-semibold text-mute">официально</span>}</p>
                      <p className="truncate text-xs text-mute">{b.description}</p>
                    </div>
                    <div className="hidden w-24 text-center text-xs sm:block"><p className="text-base font-extrabold tabular-nums">{b.topics}</p><p className="text-mute">тем</p></div>
                    <div className="hidden w-24 text-center text-xs sm:block"><p className="text-base font-extrabold tabular-nums">{b.posts}</p><p className="text-mute">сообщений</p></div>
                    <div className="hidden w-52 min-w-0 text-xs lg:block">
                      {b.last ? <><p className="truncate font-semibold">{b.last.title}</p><p className="truncate text-mute"><NickName nick={b.last.author} color={b.last.nickColor} /> · {fmtDateTime(b.last.at)}</p></> : <p className="text-mute">Пока нет сообщений</p>}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-5">
          <TopicList title="Последняя активность" icon="🕒" topics={data.latest} />
          <TopicList title="Популярные темы" icon="🔥" topics={data.popular} />
        </aside>
      </div>
    </div>
  );
}

function TopicList({ title, icon, topics }: { title: string; icon: string; topics: TopicBrief[] }) {
  return (
    <div className="panel overflow-hidden">
      <h3 className="flex items-center gap-2 border-b border-line bg-card2/60 px-4 py-3 text-sm font-bold"><span>{icon}</span>{title}</h3>
      {topics.length === 0 && <p className="p-4 text-sm text-mute">Пока пусто.</p>}
      <ul className="divide-y divide-line">{topics.map((t) => (
        <li key={t.id}><Link href={`/forum/topic/${t.id}`} className="block px-4 py-3 transition hover:bg-card2">
          <span className="line-clamp-2 text-sm font-semibold">{t.title}</span>
          <span className="mt-0.5 block text-xs text-mute"><NickName nick={t.author} color={t.authorColor} /> · 💬 {t.replies} · 👁 {t.views}</span></Link></li>
      ))}</ul>
    </div>
  );
}
