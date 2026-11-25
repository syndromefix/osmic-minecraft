'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError, BoardPage } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { NickName } from '@/components/NickName';
import { Pagination } from '@/components/Pagination';
import { fmtDateTime } from '@/components/profile/format';
import { Chip, ForumHero } from '@/components/forum/ForumHero';
import { ChatIcon, LockIcon, PencilIcon, PinIcon } from '@/components/Icons';
import { EmptyState } from '@/components/ui';

export default function BoardPageView() {
  const { id } = useParams<{ id: string }>();
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [page, setPage] = useState(0);
  const [data, setData] = useState<BoardPage | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!ready) return;
    setError(null);
    api<BoardPage>(`/forum/boards/${id}?page=${page}`, { token }).then(setData).catch((e: ApiError) => setError(e));
  }, [id, page, token, ready]);

  if (error) return <div className="panel p-10 text-center">{error.status === 404 ? 'Раздел не найден' : error.message}<div className="mt-3"><Link href="/forum" className="btn btn-ghost">К форуму</Link></div></div>;
  if (!data) return <div className="space-y-4"><div className="panel h-36 animate-pulse" /><div className="panel h-64 animate-pulse" /></div>;

  return (
    <div className="space-y-5">
      <ForumHero crumbs={[{ label: 'Форум', href: '/forum' }, { label: data.name }]} title={data.name} subtitle={data.description}
        chips={<Chip><ChatIcon size={14} />{data.topics.total} тем</Chip>}
        actions={data.canCreate ? <Link href={`/forum/new?board=${data.id}`} className="btn btn-primary"><PencilIcon size={16} />Создать тему</Link>
          : !token ? <Link href="/login" className="btn btn-ghost">Войдите, чтобы писать</Link> : <span className="self-center text-xs text-mute">Темы здесь создаёт администрация</span>} />

      {data.topics.items.length === 0 && <EmptyState icon={<ChatIcon size={22} />} title="Здесь пока нет тем">Станьте первым, кто начнёт обсуждение.</EmptyState>}
      <div className="space-y-2.5">
        {data.topics.items.map((t) => (
          <Link key={t.id} href={`/forum/topic/${t.id}`}
            className={`group flex items-center gap-4 rounded-2xl border bg-card/75 p-4 shadow-soft transition hover:-translate-y-0.5 hover:border-accent/50 hover:bg-card2/80 ${t.pinned ? 'border-accent/40' : 'border-white/[0.07]'}`}>
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ${t.pinned ? 'bg-accent/15 text-accent ring-1 ring-accent/30' : 'bg-white/[0.05] text-mute'}`}>{t.pinned ? <PinIcon size={20} /> : t.closed ? <LockIcon size={20} /> : <ChatIcon size={20} />}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold transition group-hover:text-accent">
                {t.pinned && <span className="mr-2 rounded bg-accent/20 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase text-accent">закреплено</span>}
                {t.closed && <span className="mr-2 rounded bg-line px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase text-mute">закрыта</span>}{t.title}</p>
              <p className="mt-0.5 text-xs text-mute">Автор: <NickName nick={t.author} color={t.authorColor} className="font-semibold" /> · {fmtDateTime(t.createdAt)}</p>
            </div>
            <div className="hidden w-24 text-center text-xs sm:block"><p className="text-base font-extrabold tabular-nums">{t.replies}</p><p className="text-mute">ответов</p></div>
            <div className="hidden w-24 text-center text-xs sm:block"><p className="text-base font-extrabold tabular-nums">{t.views}</p><p className="text-mute">просмотров</p></div>
            <div className="hidden w-40 text-right text-xs text-mute md:block"><p>{fmtDateTime(t.lastPostAt)}</p><p className="truncate">{t.lastAuthor}</p></div>
          </Link>
        ))}
      </div>
      <Pagination page={page} total={data.topics.total} size={data.topics.size} onChange={setPage} />
    </div>
  );
}
