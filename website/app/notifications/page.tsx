'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, NotificationRow, Page } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Pagination } from '@/components/Pagination';
import { fmtDateTime } from '@/components/profile/format';
import { BellIcon, ChatIcon, FriendsIcon, ShieldIcon, SparkIcon } from '@/components/Icons';
import { EmptyState, PageHeader } from '@/components/ui';

const ICON: Record<string, React.ReactNode> = {
  friend_request: <FriendsIcon size={18} />, friend_accept: <FriendsIcon size={18} />, achievement: <SparkIcon size={18} />, guild_invite: <ShieldIcon size={18} />,
  forum_reply: <ChatIcon size={18} />, forum_mention: <ChatIcon size={18} />, forum_quote: <ChatIcon size={18} />, system: <BellIcon size={18} />,
};

export default function NotificationsPage() {
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<NotificationRow> | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    try { setData(await api<Page<NotificationRow>>(`/me/notifications?page=${page}`, { token })); setError(''); } catch (e) { setError((e as ApiError).message); }
  }, [token, page]);
  useEffect(() => { load(); }, [load]);

  async function readAll() { await api('/me/notifications/read-all', { token, method: 'POST', body: {} }); await load(); window.dispatchEvent(new Event('osmic:notifications')); }
  async function readOne(n: NotificationRow) { if (!n.read) { await api(`/me/notifications/${n.id}/read`, { token, method: 'POST', body: {} }).catch(() => {}); window.dispatchEvent(new Event('osmic:notifications')); } }

  if (ready && !active) return <div className="panel p-10 text-center"><Link href="/login" className="btn btn-primary">Войдите, чтобы увидеть уведомления</Link></div>;
  return (
    <div className="space-y-4">
      <PageHeader title="Уведомления" actions={<button className="btn btn-ghost !py-2 !text-xs" onClick={readAll}>Отметить все прочитанными</button>} />
      {error && <p className="text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.items.length === 0 && <EmptyState icon={<BellIcon size={22} />} title="Уведомлений пока нет" />}
      {data && data.items.length > 0 && (
        <ul className="panel divide-y divide-white/[0.06]">
          {data.items.map((n) => {
            const inner = (<><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${n.read ? 'bg-white/[0.05] text-mute' : 'bg-accent/15 text-accent'}`}>{ICON[n.type] ?? <BellIcon size={18} />}</span><span className={`flex-1 text-sm ${n.read ? 'text-mute' : 'font-semibold'}`}>{n.text}</span><span className="text-xs text-mute">{fmtDateTime(n.at)}</span>{!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-accent shadow-[0_0_10px_rgba(139,92,246,.9)]" />}</>);
            return <li key={n.id}>{n.link ? <Link href={n.link} onClick={() => readOne(n)} className="flex items-center gap-3 p-3.5 transition hover:bg-white/[0.04]">{inner}</Link> : <div onClick={() => readOne(n)} className="flex items-center gap-3 p-3.5">{inner}</div>}</li>;
          })}
        </ul>
      )}
      {data && <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />}
    </div>
  );
}
