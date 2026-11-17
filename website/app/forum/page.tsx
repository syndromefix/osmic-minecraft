'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, ForumHome, TopicBrief } from '@/lib/api';
import { NickName } from '@/components/NickName';
import { fmtDateTime } from '@/components/profile/format';

export default function ForumPage() {
  const [data, setData] = useState<ForumHome | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<ForumHome>('/forum').then(setData).catch((e: ApiError) => setError(e.message)); }, []);

  if (error) return <div className="panel p-8 text-center text-err">{error}</div>;
  if (!data) return <div className="panel h-64 animate-pulse" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-6">
        <h1 className="text-3xl font-extrabold">Форум OSMIC</h1>
        {data.categories.map((c) => (
          <section key={c.id} className="panel overflow-hidden">
            <h2 className="border-b border-line bg-card2 px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-mute">{c.name}</h2>
            {c.boards.length === 0 && <p className="p-4 text-sm text-mute">В категории пока нет разделов.</p>}
            <div className="divide-y divide-line">
              {c.boards.map((b) => (
                <Link key={b.id} href={`/forum/board/${b.id}`} className="flex items-center gap-4 p-4 transition hover:bg-card2">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-bg2 text-2xl">{b.icon}</span>
                  <div className="min-w-0 flex-1"><p className="font-semibold">{b.name}</p><p className="truncate text-xs text-mute">{b.description}</p></div>
                  <div className="hidden w-24 text-center text-xs text-mute sm:block"><p><b className="text-ink">{b.topics}</b> тем</p><p><b className="text-ink">{b.posts}</b> сообщ.</p></div>
                  <div className="hidden w-56 min-w-0 text-xs md:block">
                    {b.last ? <><p className="truncate font-semibold">{b.last.title}</p><p className="truncate text-mute"><NickName nick={b.last.author} color={b.last.nickColor} /> · {fmtDateTime(b.last.at)}</p></> : <p className="text-mute">Нет сообщений</p>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <aside className="space-y-4">
        <div className="panel p-4 text-sm"><h3 className="mb-2 font-bold">Статистика</h3>
          <p className="flex justify-between"><span className="text-mute">Тем</span><b>{data.stats.topics}</b></p>
          <p className="flex justify-between"><span className="text-mute">Сообщений</span><b>{data.stats.posts}</b></p>
          <p className="flex justify-between"><span className="text-mute">Участников</span><b>{data.stats.members}</b></p></div>
        <TopicList title="Последняя активность" topics={data.latest} />
        <TopicList title="Популярные темы" topics={data.popular} />
      </aside>
    </div>
  );
}

function TopicList({ title, topics }: { title: string; topics: TopicBrief[] }) {
  return (
    <div className="panel p-4"><h3 className="mb-2 font-bold">{title}</h3>
      {topics.length === 0 && <p className="text-sm text-mute">Пока пусто.</p>}
      <ul className="space-y-2">{topics.map((t) => (
        <li key={t.id}><Link href={`/forum/topic/${t.id}`} className="block text-sm hover:underline"><span className="line-clamp-2 font-semibold">{t.title}</span>
          <span className="text-xs text-mute"><NickName nick={t.author} color={t.authorColor} /> · {t.replies} отв. · {t.views} просм.</span></Link></li>
      ))}</ul></div>
  );
}
