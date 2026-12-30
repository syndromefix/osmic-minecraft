import Link from 'next/link';
import { BrandImage } from './BrandImage';
import { BRAND } from '@/lib/brand';

const COLS: { title: string; links: { label: string; href: string }[] }[] = [
  { title: 'Игра', links: [{ label: 'Режимы', href: '/modes/bedwars' }, { label: 'Лидерборды', href: '/leaderboards' }, { label: 'Магазин', href: '/shop' }, { label: 'Скачать лаунчер', href: '/download' }] },
  { title: 'Сообщество', links: [{ label: 'Игроки', href: '/players' }, { label: 'Гильдии', href: '/guilds' }, { label: 'Форум', href: '/forum' }] },
  { title: 'Проект', links: [{ label: 'Команда', href: '/team' }, { label: 'Личный кабинет', href: '/cabinet' }] },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t border-white/[0.06] bg-gradient-to-b from-transparent to-black/30">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <BrandImage src={BRAND.logo} alt="OSMIC" className="h-8 w-auto"
            fallback={<span className="text-xl font-black tracking-[0.18em]">OS<span className="text-accent">MIC</span></span>} />
        </div>
        {COLS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="eyebrow !text-mute">{c.title}</p>
            <ul className="mt-4 space-y-2.5">
              {c.links.map((l) => (
                <li key={l.href}><Link href={l.href} className="text-sm text-mute transition hover:text-ink">{l.label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/[0.05]">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-mute/80">© OSMIC. Не является продуктом Mojang / Microsoft.</p>
      </div>
    </footer>
  );
}
