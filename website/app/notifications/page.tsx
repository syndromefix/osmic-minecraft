'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, NotificationRow, Page } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Pagination } from '@/components/Pagination';
import { fmtDateTime } from '@/components/profile/format';

const ICON: Record<string, string> = { friend_request: '👥', friend_accept: '🤝', achievement: '🏆', guild_invite: '🛡️', forum_reply: '💬', forum_mention: '@', forum_quote: '❝', system: '📢' };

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

  if (ready && !active) return <div className="panel p-8 text-center"><Link href="/login" className="btn btn-primary">Войдите, чтобы увидеть уведомления</Link></div>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-3xl font-extrabold">Уведомления</h1><button className="btn btn-ghost !py-1.5 !text-xs" onClick={readAll}>Отметить все прочитанными</button></div>
      {error && <p className="text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.items.length === 0 && <div className="panel p-8 text-center text-mute">Уведомлений пока нет.</div>}
      {data && data.items.length > 0 && (
        <ul className="panel divide-y divide-line">
          {data.items.map((n) => {
            const inner = (<><span className="w-8 text-center text-xl">{ICON[n.type] ?? '•'}</span><span className={`flex-1 text-sm ${n.read ? 'text-mute' : 'font-semibold'}`}>{n.text}</span><span className="text-xs text-mute">{fmtDateTime(n.at)}</span>{!n.read && <span className="h-2 w-2 rounded-full bg-accent" />}</>);
            return <li key={n.id}>{n.link ? <Link href={n.link} onClick={() => readOne(n)} className="flex items-center gap-3 p-3 hover:bg-card2">{inner}</Link> : <div onClick={() => readOne(n)} className="flex items-center gap-3 p-3">{inner}</div>}</li>;
          })}
        </ul>
      )}
      {data && <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />}
    </div>
  );
}
