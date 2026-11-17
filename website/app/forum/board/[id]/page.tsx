'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError, BoardPage } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { NickName } from '@/components/NickName';
import { Pagination } from '@/components/Pagination';
import { fmtDateTime } from '@/components/profile/format';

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

  if (error) return <div className="panel p-8 text-center">{error.status === 404 ? 'Раздел не найден' : error.message}<div className="mt-3"><Link href="/forum" className="btn btn-ghost">К форуму</Link></div></div>;
  if (!data) return <div className="panel h-48 animate-pulse" />;

  return (
    <div className="space-y-4">
      <nav className="text-sm text-mute"><Link href="/forum" className="hover:underline">Форум</Link> / {data.name}</nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-extrabold">{data.name}</h1><p className="text-sm text-mute">{data.description}</p></div>
        {data.canCreate ? <Link href={`/forum/new?board=${data.id}`} className="btn btn-primary">Создать тему</Link>
          : !token ? <Link href="/login" className="btn btn-ghost">Войдите, чтобы писать</Link> : <span className="text-xs text-mute">Темы здесь создаёт администрация</span>}
      </div>
      {data.topics.items.length === 0 && <div className="panel p-8 text-center text-mute">В этом разделе пока нет тем.</div>}
      {data.topics.items.length > 0 && (
        <div className="panel divide-y divide-line">
          {data.topics.items.map((t) => (
            <Link key={t.id} href={`/forum/topic/${t.id}`} className="flex items-center gap-3 p-3 transition hover:bg-card2">
              <span className="w-6 text-center">{t.pinned ? '📌' : t.closed ? '🔒' : '💬'}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{t.title}</p><p className="text-xs text-mute">Автор: <NickName nick={t.author} color={t.authorColor} /> · {fmtDateTime(t.createdAt)}</p></div>
              <div className="hidden w-28 text-center text-xs text-mute sm:block"><p><b className="text-ink">{t.replies}</b> ответов</p><p>{t.views} просм.</p></div>
              <div className="hidden w-40 text-right text-xs text-mute md:block"><p>{fmtDateTime(t.lastPostAt)}</p><p className="truncate">{t.lastAuthor}</p></div>
            </Link>
          ))}
        </div>
      )}
      <Pagination page={page} total={data.topics.total} size={data.topics.size} onChange={setPage} />
    </div>
  );
}
