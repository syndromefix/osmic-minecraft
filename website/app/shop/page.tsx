'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, ItemType, PrivilegeItem, ShopItem } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Orbit } from '@/components/Orbit';
import { RankBadge } from '@/components/NickName';

type Tab = 'privileges' | Exclude<ItemType, 'cape'>;
const TABS: { type: Tab; label: string; icon: string }[] = [
  { type: 'privileges', label: 'Привилегии', icon: '👑' },
  { type: 'pet', label: 'Питомцы', icon: '🐾' },
  { type: 'wings', label: 'Крылья', icon: '🦋' },
  { type: 'aura', label: 'Аура', icon: '✨' },
  { type: 'hands', label: 'Руки', icon: '🧤' },
  { type: 'legs', label: 'Ноги', icon: '👟' },
  { type: 'head', label: 'Голова', icon: '🎩' },
  { type: 'effect', label: 'Эффекты', icon: '💫' },
];

export default function ShopPage() {
  const { ready, active, refresh } = useAccounts();
  const token = active?.token;
  const [tab, setTab] = useState<Tab>('privileges');
  const [items, setItems] = useState<ShopItem[] | null>(null);
  const [privs, setPrivs] = useState<PrivilegeItem[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [i, p] = await Promise.all([api<ShopItem[]>('/shop/items', { token }), api<PrivilegeItem[]>('/shop/privileges', { token })]);
      setItems(i.filter((x) => x.type !== 'cape'));   // плащи — в личном кабинете, рядом со скином
      setPrivs(p); setError('');
    } catch (e) { setError((e as ApiError).message); }
  }, [token]);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  async function run(key: string, path: string, confirmText: string | null, okText: string) {
    if (busy) return;                       // защита от двойного нажатия
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key); setMsg(null);
    try { await api(path, { token, method: 'POST', body: {} }); await Promise.all([load(), refresh()]); setMsg({ ok: true, text: okText }); }
    catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(null); }
  }

  const balance = active?.me.orbitBalance ?? 0;
  const list = (items ?? []).filter((i) => i.type === tab);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Магазин</h1>
        {active ? (
          <div className="flex items-center gap-3">
            <span className="font-semibold text-sky"><Orbit amount={balance} size={18} /></span>
            <Link href="/topup" className="btn btn-primary !py-1.5 !text-xs">Пополнить</Link>
          </div>
        ) : ready && <Link href="/login" className="btn btn-primary">Войдите, чтобы покупать</Link>}
      </div>

      <nav className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.type} onClick={() => setTab(t.type)}
            className={`rounded-lg border px-4 py-2 text-sm transition ${tab === t.type ? 'border-accent bg-accent/15' : 'border-line text-mute hover:bg-card'}`}>{t.icon} {t.label}</button>
        ))}
        <span title="Появится позже" className="cursor-default rounded-lg border border-line/50 px-4 py-2 text-sm text-mute/50">Разбан/Размут · скоро</span>
      </nav>

      {msg && <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-err/40 bg-err/10 text-err'}`}>{msg.text}</p>}
      {error && <p className="rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">{error} <button className="underline" onClick={load}>Повторить</button></p>}
      {!items && !error && <div className="panel h-40 animate-pulse" />}

      {tab === 'privileges' && privs && (
        <>
          {privs.length === 0 && <div className="panel p-8 text-center text-mute">Привилегии пока не поступили в продажу.</div>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {privs.map((p) => (
              <div key={p.code} className="rise panel p-5">
                <div className="flex items-start justify-between">
                  <RankBadge rank={{ code: p.code, name: p.name, kind: 'privilege', colorFrom: p.colorFrom, colorVia: p.colorVia, colorTo: p.colorTo, nickColor: p.nickColor }} className="!text-sm" />
                  {p.current ? <span className="rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok">Ваша</span>
                    : p.owned ? <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">Включена</span> : null}
                </div>
                {p.description && <ul className="mt-3 space-y-1 text-sm text-mute">{p.description.split('\n').filter(Boolean).map((l, i) => <li key={i}>▸ {l}</li>)}</ul>}
                <div className="mt-4 flex items-center justify-between">
                  <span className="font-extrabold text-sky"><Orbit amount={p.price} size={18} /></span>
                  {active && !p.owned && (
                    <button className="btn btn-primary !py-1.5 !text-xs" disabled={busy !== null || balance < p.price}
                      title={balance < p.price ? 'Недостаточно ORBIT' : undefined}
                      onClick={() => run(p.code, `/shop/privileges/${encodeURIComponent(p.code)}/purchase`, `Купить привилегию ${p.name} за ${p.price} ORBIT?`, 'Привилегия получена')}>Купить</button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-mute">Покупается привилегия выше текущей. Доплата с зачётом стоимости текущей привилегии пока не поддерживается: списывается полная цена выбранной.</p>
        </>
      )}

      {tab !== 'privileges' && items && list.length === 0 && <div className="panel p-8 text-center text-mute">В этом разделе пока нет товаров.</div>}
      {tab !== 'privileges' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((i) => (
            <div key={i.code} className="rise panel p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-bg2 text-3xl">{TABS.find((t) => t.type === i.type)?.icon}</div>
                {i.equipped ? <span className="rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok">Надето</span>
                  : i.owned ? <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">Куплено</span> : null}
              </div>
              <h3 className="mt-3 font-bold">{i.name}</h3>
              {i.description && <p className="mt-1 text-sm text-mute">{i.description}</p>}
              <div className="mt-4 flex items-center justify-between">
                <span className="font-extrabold text-sky"><Orbit amount={i.price} size={18} /></span>
                {!active ? null : i.owned ? (
                  i.equipped
                    ? <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy !== null} onClick={() => run(i.code, `/shop/items/${encodeURIComponent(i.code)}/unequip`, null, 'Предмет снят')}>Снять</button>
                    : <button className="btn btn-primary !py-1.5 !text-xs" disabled={busy !== null} onClick={() => run(i.code, `/shop/items/${encodeURIComponent(i.code)}/equip`, null, 'Предмет надет')}>Надеть</button>
                ) : (
                  <button className="btn btn-primary !py-1.5 !text-xs" disabled={busy !== null || balance < i.price} title={balance < i.price ? 'Недостаточно ORBIT' : undefined}
                    onClick={() => run(i.code, `/shop/items/${encodeURIComponent(i.code)}/purchase`, `Купить «${i.name}» за ${i.price} ORBIT?`, 'Покупка выполнена')}>Купить</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-mute">Плащи покупаются и примеряются в <Link href="/cabinet" className="underline">личном кабинете</Link>, рядом со скином. Покупка единоразовая: купленное можно менять бесплатно сколько угодно раз.</p>
    </div>
  );
}
