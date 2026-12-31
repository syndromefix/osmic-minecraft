'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AccountSwitcher } from './AccountSwitcher';
import { BrandImage } from './BrandImage';
import { NotificationsBell } from './NotificationsBell';
import { BRAND } from '@/lib/brand';

// match — префикс пути, по которому раздел подсвечивается как активный
export const NAV: { label: string; href: string; match: string }[] = [
  { label: 'Главная', href: '/', match: '/' },
  { label: 'Режимы', href: '/modes/bedwars', match: '/modes' },
  { label: 'Игроки', href: '/players', match: '/players' },
  { label: 'Магазин', href: '/shop', match: '/shop' },
  { label: 'Гильдии', href: '/guilds', match: '/guilds' },
  { label: 'Форум', href: '/forum', match: '/forum' },
  { label: 'Лидерборды', href: '/leaderboards', match: '/leaderboards' },
  { label: 'Команда', href: '/team', match: '/team' },
];

export function Header() {
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const path = usePathname() ?? '/';
  const isActive = (m: string) => (m === '/' ? path === '/' : path === m || path.startsWith(`${m}/`));

  useEffect(() => { setMenu(false); }, [path]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4">
      <div className={`mx-auto max-w-6xl rounded-2xl border transition duration-300 ${scrolled ? 'border-white/10 bg-bg/75 shadow-soft' : 'border-white/[0.06] bg-bg/40'} backdrop-blur-xl`}>
        <div className="flex h-14 items-center gap-3 px-3 sm:px-4">
          <Link href="/" className="flex shrink-0 items-center" aria-label="OSMIC">
            <BrandImage src={BRAND.logo} alt="OSMIC" className="h-8 w-auto"
              fallback={<span className="text-lg font-black tracking-[0.18em]">OS<span className="text-accent">MIC</span></span>} />
          </Link>
          <nav className="ml-1 hidden items-center gap-0.5 lg:flex xl:ml-3" aria-label="Основная навигация">
            {NAV.map((n) => (
              <Link key={n.label} href={n.href} aria-current={isActive(n.match) ? 'page' : undefined}
                className={`whitespace-nowrap rounded-full px-2 py-1.5 text-sm font-medium transition xl:px-3.5 ${isActive(n.match) ? 'bg-white/[0.09] text-ink' : 'text-mute hover:bg-white/[0.05] hover:text-ink'}`}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <NotificationsBell />
            <AccountSwitcher />
            <button className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-mute transition hover:bg-white/[0.06] hover:text-ink lg:hidden"
              onClick={() => setMenu((m) => !m)} aria-label="Меню" aria-expanded={menu}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                {menu ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>
        {menu && (
          <nav className="rise grid grid-cols-2 gap-1 border-t border-white/[0.06] p-2 lg:hidden" aria-label="Мобильная навигация">
            {NAV.map((n) => (
              <Link key={n.label} href={n.href} aria-current={isActive(n.match) ? 'page' : undefined}
                className={`rounded-xl px-4 py-3 text-sm font-medium ${isActive(n.match) ? 'bg-accent/15 text-ink' : 'text-mute hover:bg-white/[0.05] hover:text-ink'}`}>
                {n.label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
