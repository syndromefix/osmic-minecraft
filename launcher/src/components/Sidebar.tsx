import type { ReactNode } from 'react';
import logo from '../assets/logo.png';
import { IconHome, IconSettings, IconUser, IconUsers } from './Icons';
import { AccountSwitcher } from './AccountSwitcher';
import { StatusDot } from './ui';
import { useNetwork } from '../lib/network';
import { sfx } from '../lib/sound';

export type PageId = 'home' | 'friends' | 'profile' | 'settings';
const NAV: { id: PageId; label: string; icon: ReactNode }[] = [
  { id: 'home', label: 'Главная', icon: <IconHome width={18} height={18} /> },
  { id: 'friends', label: 'Друзья', icon: <IconUsers width={18} height={18} /> },
  { id: 'profile', label: 'Профиль', icon: <IconUser width={18} height={18} /> },
  { id: 'settings', label: 'Настройки', icon: <IconSettings width={18} height={18} /> },
];

/** Плавающая боковая панель: логотип, навигация, онлайн сети, переключатель аккаунтов. */
export function Sidebar({ page, onPage, badge, onAddAccount }: { page: PageId; onPage: (p: PageId) => void; badge?: Partial<Record<PageId, number>>; onAddAccount: () => void }) {
  const net = useNetwork();
  const live = !!net.data && !net.error && net.data.total > 0;
  return (
    <aside className="m-3 mr-0 flex w-[236px] shrink-0 flex-col rounded-3xl border border-white/[0.06] bg-card/80 p-3 shadow-soft">
      <div className="mb-5 flex items-center gap-3 px-2 pt-2">
        <img src={logo} alt="OSMIC" className="h-10 w-10 drop-shadow-[0_6px_14px_rgb(var(--c-accent)/.5)]" draggable={false} />
        <div>
          <div className="text-xl font-black leading-none tracking-wide">OSMIC</div>
          <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.22em] text-mute">Launcher</div>
        </div>
      </div>
      <nav className="space-y-1">
        {NAV.map((n) => (
          <button key={n.id} className="nav-item" data-active={page === n.id} onClick={() => { sfx.click(); onPage(n.id); }}>
            <span className="nav-ico">{n.icon}</span><span className="flex-1 text-left">{n.label}</span>
            {!!badge?.[n.id] && <span className="rounded-full bg-accent px-1.5 text-[10px] font-extrabold text-onaccent">{badge[n.id]}</span>}
          </button>
        ))}
      </nav>
      <div className="mt-auto space-y-3">
        <div className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-bg2/70 px-3.5 py-3">
          <div className="flex items-center gap-2 text-xs font-bold text-mute"><StatusDot on={live} pulse />Онлайн сети</div>
          <div className="text-base font-black tabular-nums">{net.error && !net.data ? '—' : net.data?.total ?? '…'}</div>
        </div>
        <AccountSwitcher onAdd={onAddAccount} />
      </div>
    </aside>
  );
}
