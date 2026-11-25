'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { BellIcon } from './Icons';

/** Колокольчик со счётчиком непрочитанных. Обновляется раз в 30 с и по событию osmic:notifications. */
export function NotificationsBell() {
  const { active } = useAccounts();
  const token = active?.token;
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!token) { setUnread(0); return; }
    let stop = false;
    const tick = () => api<{ unread: number }>('/me/notifications/count', { token }).then((d) => { if (!stop) setUnread(d.unread); }).catch(() => {});
    tick();
    const id = setInterval(tick, 30000);
    window.addEventListener('osmic:notifications', tick);
    return () => { stop = true; clearInterval(id); window.removeEventListener('osmic:notifications', tick); };
  }, [token]);

  if (!token) return null;
  return (
    <Link href="/notifications" aria-label={`Уведомления${unread ? `: ${unread} непрочитанных` : ''}`}
      className="relative flex h-9 w-9 items-center justify-center rounded-full text-mute transition hover:bg-card hover:text-ink">
      <BellIcon size={19} />
      {unread > 0 && <span className="absolute right-0.5 top-0.5 min-w-[16px] rounded-full bg-accent px-1 text-center text-[10px] font-bold leading-4 text-white ring-2 ring-bg">{unread > 99 ? '99+' : unread}</span>}
    </Link>
  );
}
