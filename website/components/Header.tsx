'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AccountSwitcher } from './AccountSwitcher';
import { useNetworkStatus } from '@/lib/useNetworkStatus';
import { BrandImage } from './BrandImage';
import { NotificationsBell } from './NotificationsBell';
import { BRAND } from '@/lib/brand';

// Разделы без готовых страниц помечены soon и не являются ссылками (нет «мёртвых» переходов).
const NAV: { label: string; href?: string; soon?: boolean }[] = [
  { label: 'Главная', href: '/' },
  { label: 'Режимы', href: '/modes/bedwars' },
  { label: 'Игроки', href: '/players' },
  { label: 'Магазин', href: '/shop' },
  { label: 'Гильдии', href: '/guilds' },
  { label: 'Форум', href: '/forum' },
  { label: 'Лидерборды', href: '/leaderboards' },
  { label: 'Команда', href: '/team' },
];

export function Header() {
  const [menu, setMenu] = useState(false);
  const { data, error } = useNetworkStatus();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="flex items-center" aria-label="OSMIC">
          <BrandImage src={BRAND.logo} alt="OSMIC" className="h-9 w-auto"
            fallback={<span className="text-xl font-extrabold tracking-[0.2em]">OS<span className="text-accent">MIC</span></span>} />
        </Link>
        <nav className="ml-4 hidden gap-1 md:flex">
          {NAV.map((n) =>
            n.soon ? (
              <span key={n.label} title="Раздел в разработке" className="cursor-default rounded-lg px-3 py-2 text-sm text-mute/60">
                {n.label}
              </span>
            ) : (
              <Link key={n.label} href={n.href!} className="rounded-lg px-3 py-2 text-sm text-mute transition hover:bg-card hover:text-ink">
                {n.label}
              </Link>
            ),
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden items-center gap-2 text-sm text-mute sm:flex" title="Общий онлайн сети">
            <span className={`h-2 w-2 rounded-full ${data && data.total > 0 ? 'bg-ok' : 'bg-mute/50'}`} />
            {error ? 'онлайн —' : data ? `онлайн ${data.total}` : 'онлайн …'}
          </span>
          <NotificationsBell />
          <AccountSwitcher />
          <button className="rounded-lg border border-line p-2 md:hidden" onClick={() => setMenu((m) => !m)} aria-label="Меню">☰</button>
        </div>
      </div>
      {menu && (
        <nav className="rise border-t border-line bg-bg2 px-4 py-2 md:hidden">
          {NAV.map((n) =>
            n.soon ? (
              <span key={n.label} className="block py-2 text-sm text-mute/50">{n.label} · скоро</span>
            ) : (
              <Link key={n.label} href={n.href!} onClick={() => setMenu(false)} className="block py-2 text-sm">{n.label}</Link>
            ),
          )}
        </nav>
      )}
    </header>
  );
}
