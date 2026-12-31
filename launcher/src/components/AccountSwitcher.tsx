import { useEffect, useRef, useState } from 'react';
import { useAccounts } from '../lib/accounts';
import { Head } from './Head';
import { NickName, RankBadge } from './Rank';
import { IconChevron, IconLogout, IconPlus } from './Icons';
import { Spinner } from './ui';
import { sfx } from '../lib/sound';
import { useToast } from '../lib/toast';

/** Переключатель аккаунтов (ТЗ 4.2): список аккаунтов, переключение без пароля, добавление, выход. */
export function AccountSwitcher({ onAdd }: { onAdd: () => void }) {
  const { accounts, active, switchTo, signOut } = useAccounts();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', f);
    return () => window.removeEventListener('mousedown', f);
  }, [open]);

  if (!active) return null;
  const me = active.me;

  return (
    <div ref={box} className="relative">
      <button onClick={() => { sfx.click(); setOpen((v) => !v); }}
        className="group flex w-full items-center gap-3 rounded-xl border border-line bg-card2/60 p-2.5 text-left transition hover:border-accent/50">
        <Head nick={active.nickname} skinVersion={me?.skinVersion} size={36} online ring="rgb(var(--c-card2))" />
        <span className="min-w-0 flex-1">
          <NickName nick={active.nickname} color={me?.rank.nickColor} className="block truncate text-sm font-extrabold" />
          {me ? <RankBadge rank={me.rank} className="mt-0.5" /> : <span className="text-[11px] text-mute">{active.secretError ? 'хранилище паролей недоступно' : 'нет связи'}</span>}
        </span>
        <IconChevron width={16} height={16} className={`text-mute transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="pop panel absolute bottom-full left-0 z-50 mb-2 w-72 p-2 shadow-soft">
          <div className="px-2 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-widest text-mute">Аккаунты</div>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {accounts.map((a) => {
              const isActive = a.id === active.id;
              return (
                <div key={a.id} className={`flex items-center gap-2.5 rounded-xl p-2 ${isActive ? 'bg-accent/15' : 'hover:bg-card2'}`}>
                  <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" disabled={isActive}
                    onClick={() => { sfx.click(); switchTo(a.id); setOpen(false); }}>
                    <Head nick={a.nickname} skinVersion={a.me?.skinVersion} size={32} />
                    <span className="min-w-0">
                      <NickName nick={a.nickname} color={a.me?.rank.nickColor} className="block truncate text-sm font-bold" />
                      <span className="block text-[11px] text-mute">{isActive ? 'Активен' : a.me ? a.me.rank.name : a.secretError ? 'хранилище паролей недоступно' : 'нет связи'}</span>
                    </span>
                  </button>
                  <button title="Выйти из аккаунта" aria-label={`Выйти из аккаунта ${a.nickname}`}
                    className="rounded-lg p-1.5 text-mute transition hover:bg-err/15 hover:text-err"
                    disabled={busy === a.id}
                    onClick={async () => { setBusy(a.id); try { await signOut(a.id); toast('info', `Выход из аккаунта ${a.nickname}`); } finally { setBusy(null); } }}>
                    {busy === a.id ? <Spinner size={14} /> : <IconLogout width={16} height={16} />}
                  </button>
                </div>
              );
            })}
          </div>
          <button className="btn btn-ghost mt-2 w-full" onClick={() => { setOpen(false); onAdd(); }}><IconPlus width={16} height={16} />Добавить аккаунт</button>
        </div>
      )}
    </div>
  );
}
