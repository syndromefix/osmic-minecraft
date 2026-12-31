'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, ForumHome, TopicBrief } from '@/lib/api';
import { NickName } from '@/components/NickName';
import { fmtDateTime } from '@/components/profile/format';
import { Chip, ForumHero } from '@/components/forum/ForumHero';
import { ChatIcon, ClockIcon, EyeIcon, FriendsIcon, MailIcon, PencilIcon, SparkIcon } from '@/components/Icons';

export default function ForumPage() {
  const [data, setData] = useState<ForumHome | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<ForumHome>('/forum').then(setData).catch((e: ApiError) => setError(e.message)); }, []);

  if (error) return <div className="panel p-10 text-center text-err">{error}</div>;
  if (!data) return <div className="space-y-4"><div className="panel h-40 animate-pulse" /><div className="panel h-64 animate-pulse" /></div>;

  return (
    <div className="space-y-6">
      <ForumHero crumbs={[{ label: 'Форум' }]} title={<>Форум <span className="text-accent">OSMIC</span></>}
        subtitle="Новости, помощь, обсуждения режимов, жалобы и предложения. Здесь общается всё сообщество проекта."
        chips={<><Chip><ChatIcon size={14} />{data.stats.topics} тем</Chip><Chip><MailIcon size={14} />{data.stats.posts} сообщений</Chip><Chip><FriendsIcon size={14} />{data.stats.members} участников</Chip></>}
        actions={<Link href="/forum/new" className="btn btn-primary"><PencilIcon size={16} />Создать тему</Link>} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className="space-y-8">
          {data.categories.map((c) => (
            <section key={c.id} className="space-y-3">
              <h2 className="card-sub flex items-center gap-3 !text-[13px]"><span className="h-4 w-1 rounded-full bg-accent" />{c.name}</h2>
              <div className="panel divide-y divide-white/[0.06] overflow-hidden">
                {c.boards.length === 0 && <p className="p-4 text-sm text-mute">В категории пока нет разделов.</p>}
                {c.boards.map((b) => (
                  <Link key={b.id} href={`/forum/board/${b.id}`} className="group flex items-center gap-4 px-5 py-4 transition hover:bg-white/[0.04]">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/10 text-2xl ring-1 ring-accent/25 transition group-hover:bg-accent/20 group-hover:ring-accent/40">{b.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold transition group-hover:text-accent">{b.name}{b.staffOnly && <span className="ml-2 rounded bg-line px-1.5 py-0.5 align-middle text-[10px] font-semibold text-mute">официально</span>}</p>
                      <p className="truncate text-xs text-mute">{b.description}</p>
                    </div>
                    <div className="hidden w-24 text-center text-xs sm:block"><p className="text-base font-extrabold tabular-nums">{b.topics}</p><p className="text-mute">тем</p></div>
                    <div className="hidden w-24 text-center text-xs sm:block"><p className="text-base font-extrabold tabular-nums">{b.posts}</p><p className="text-mute">сообщений</p></div>
                    <div className="hidden w-52 min-w-0 text-xs xl:block">
                      {b.last ? <><p className="truncate font-semibold">{b.last.title}</p><p className="truncate text-mute"><NickName nick={b.last.author} color={b.last.nickColor} /> · {fmtDateTime(b.last.at)}</p></> : <p className="text-mute">Пока нет сообщений</p>}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-5">
          <TopicList title="Последняя активность" icon={<ClockIcon size={16} />} topics={data.latest} />
          <TopicList title="Популярные темы" icon={<SparkIcon size={16} />} topics={data.popular} />
        </aside>
      </div>
    </div>
  );
}

function TopicList({ title, icon, topics }: { title: string; icon: React.ReactNode; topics: TopicBrief[] }) {
  return (
    <div className="panel overflow-hidden">
      <h3 className="flex items-center gap-2 border-b border-white/[0.06] px-5 py-3.5 text-sm font-extrabold"><span className="text-accent">{icon}</span>{title}</h3>
      {topics.length === 0 && <p className="p-4 text-sm text-mute">Пока пусто.</p>}
      <ul className="divide-y divide-white/[0.06]">{topics.map((t) => (
        <li key={t.id}><Link href={`/forum/topic/${t.id}`} className="block px-5 py-3 transition hover:bg-white/[0.04]">
          <span className="line-clamp-2 text-sm font-semibold">{t.title}</span>
          <span className="mt-0.5 block text-xs text-mute"><NickName nick={t.author} color={t.authorColor} /> · <ChatIcon size={12} className="mb-0.5 inline" /> {t.replies} · <EyeIcon size={12} className="mb-0.5 inline" /> {t.views}</span></Link></li>
      ))}</ul>
    </div>
  );
}
