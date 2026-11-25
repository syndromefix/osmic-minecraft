'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from './PlayerHead';
import { RankNick } from './NickName';

export function AccountSwitcher() {
  const { ready, accounts, active, switchTo, signOut } = useAccounts();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  if (!ready) return <div className="h-9 w-28 animate-pulse rounded-full bg-white/[0.06]" aria-label="Загрузка" />;

  if (!active) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className="btn btn-ghost !rounded-full !px-4 !py-2">Войти</Link>
        <Link href="/register" className="btn btn-primary !hidden !rounded-full !px-4 !py-2 sm:!inline-flex">Регистрация</Link>
      </div>
    );
  }

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 transition hover:bg-white/[0.08]">
        <PlayerHead nick={active.me.nickname} skinVersion={active.me.skinVersion} size={28} />
        <span className="hidden text-sm font-semibold sm:inline"><RankNick nick={active.me.nickname} rank={active.me.rank} /></span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`text-mute transition ${open ? 'rotate-180' : ''}`} aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="rise panel absolute right-0 z-50 mt-3 w-80 max-w-[90vw] !bg-card p-2 shadow-2xl shadow-black/60">
          <p className="card-sub px-2 py-1.5">Аккаунты</p>
          <ul>
            {accounts.map((a) => {
              const isActive = a.token === active.token;
              return (
                <li key={a.token} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/[0.05]">
                  <PlayerHead nick={a.me.nickname} skinVersion={a.me.skinVersion} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold"><RankNick nick={a.me.nickname} rank={a.me.rank} /></p>
                    <p className="text-xs text-mute">{a.me.rank.name}{isActive ? ' · активен' : ''}</p>
                  </div>
                  {!isActive && (
                    <button onClick={() => { switchTo(a.token); setOpen(false); }} className="btn btn-ghost !px-3 !py-1.5 !text-xs">
                      Переключиться
                    </button>
                  )}
                  <button onClick={() => signOut(a.token)} title="Выйти из аккаунта" className="px-2 text-mute hover:text-err">✕</button>
                </li>
              );
            })}
          </ul>
          <Link href="/login" onClick={() => setOpen(false)} className="btn btn-ghost mt-2 w-full !py-2">
            + Добавить аккаунт
          </Link>
          <Link href="/cabinet" onClick={() => setOpen(false)} className="btn btn-primary mt-2 w-full !py-2">
            Личный кабинет
          </Link>
        </div>
      )}
    </div>
  );
}
