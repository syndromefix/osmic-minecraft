'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, BuyoutOverview, ItemType, PrivilegeItem, ShopItem } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Orbit } from '@/components/Orbit';
import { RankBadge } from '@/components/NickName';
import { ItemArt } from '@/components/ItemArt';
import { fmtDateTime, modeName } from '@/components/profile/format';

type Tab = 'privileges' | Exclude<ItemType, 'cape'> | 'buyouts';
const TABS: { type: Tab; label: string; icon: string }[] = [
  { type: 'privileges', label: 'Привилегии', icon: '👑' },
  { type: 'pet', label: 'Питомцы', icon: '🐾' },
  { type: 'wings', label: 'Крылья', icon: '🦋' },
  { type: 'aura', label: 'Аура', icon: '✨' },
  { type: 'hands', label: 'Руки', icon: '🧤' },
  { type: 'legs', label: 'Ноги', icon: '👟' },
  { type: 'head', label: 'Голова', icon: '🎩' },
  { type: 'effect', label: 'Эффекты', icon: '💫' },
  { type: 'buyouts', label: 'Разбан/Размут', icon: '🔓' },
];

export default function ShopPage() {
  const { ready, active, refresh } = useAccounts();
  const token = active?.token;
  const [tab, setTab] = useState<Tab>('privileges');
  const [items, setItems] = useState<ShopItem[] | null>(null);
  const [privs, setPrivs] = useState<PrivilegeItem[] | null>(null);
  const [buyouts, setBuyouts] = useState<BuyoutOverview | null>(null);
  const [picked, setPicked] = useState<{ ban?: number; mute?: number }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [i, p] = await Promise.all([api<ShopItem[]>('/shop/items', { token }), api<PrivilegeItem[]>('/shop/privileges', { token })]);
      setItems(i.filter((x) => x.type !== 'cape'));   // плащи — в личном кабинете, рядом со скином
      setPrivs(p);
      setBuyouts(token ? await api<BuyoutOverview>('/shop/buyouts', { token }) : null);
      setError('');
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
          <div className="flex items-center gap-3"><Orbit amount={balance} size={18} /><Link href="/topup" className="btn btn-primary !py-1.5 !text-xs">Пополнить</Link></div>
        ) : ready && <Link href="/login" className="btn btn-primary">Войдите, чтобы покупать</Link>}
      </div>

      <nav className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.type} onClick={() => setTab(t.type)}
            className={`rounded-lg border px-4 py-2 text-sm transition ${tab === t.type ? 'border-accent bg-accent/15' : 'border-line text-mute hover:bg-card'}`}>{t.icon} {t.label}</button>
        ))}
      </nav>

      {msg && <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-err/40 bg-err/10 text-err'}`}>{msg.text}</p>}
      {error && <p className="rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">{error} <button className="underline" onClick={load}>Повторить</button></p>}
      {!items && !error && <div className="panel h-40 animate-pulse" />}

      {/* ---------- привилегии: только надпись «Ваша» у текущей (у персонала её нет) ---------- */}
      {tab === 'privileges' && privs && (
        <>
          {privs.length === 0 && <div className="panel p-8 text-center text-mute">Привилегии пока не поступили в продажу.</div>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {privs.map((p) => (
              <div key={p.code} className="rise panel p-5">
                <div className="flex items-start justify-between">
                  <RankBadge rank={{ code: p.code, name: p.name, kind: 'privilege', colorFrom: p.colorFrom, colorVia: p.colorVia, colorTo: p.colorTo, nickColor: p.nickColor }} className="!text-sm" />
                  {p.current && <span className="rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok">Ваша</span>}
                </div>
                {p.description && <ul className="mt-3 space-y-1 text-sm text-mute">{p.description.split('\n').filter(Boolean).map((l, i) => <li key={i}>▸ {l}</li>)}</ul>}
                <div className="mt-4 flex items-center justify-between">
                  <Orbit amount={p.price} size={18} className="font-extrabold" />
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

      {/* ---------- разбан / размут: товары магазина (цены и «продаётся» задаются в админ-панели) ---------- */}
      {tab === 'buyouts' && (
        <section className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {([['ban', '🔓', 'Разбан', 'Снимает выбранный активный бан сразу после покупки.'], ['mute', '🔊', 'Размут', 'Снимает выбранный активный мут сразу после покупки.']] as const).map(([type, icon, title, text]) => {
              const cost = buyouts ? (type === 'ban' ? buyouts.unbanCost : buyouts.unmuteCost) : 0;
              const on = buyouts ? (type === 'ban' ? buyouts.unbanEnabled : buyouts.unmuteEnabled) && cost > 0 : false;
              const mine = (buyouts?.items ?? []).filter((x) => x.type === type);
              const chosen = mine.find((x) => x.id === picked[type]) ?? null;
              return (
                <div key={type} className="rise panel space-y-4 p-5">
                  <div className="flex items-start gap-4">
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-accent/10 text-4xl ring-1 ring-accent/25">{icon}</span>
                    <div className="min-w-0 flex-1"><h3 className="text-xl font-extrabold">{title}</h3><p className="mt-1 text-sm text-mute">{text}</p></div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${on ? 'bg-ok/15 text-ok' : 'bg-line text-mute'}`}>{on ? 'Продаётся' : 'Не продаётся'}</span>
                  </div>
                  <p className="text-2xl">{buyouts ? (cost > 0 ? <Orbit amount={cost} size={22} className="font-extrabold" /> : <span className="text-base text-mute">цена не назначена</span>) : '…'}</p>
                  {!token && <Link href="/login" className="btn btn-primary w-full">Войдите, чтобы купить</Link>}
                  {token && buyouts && (
                    <>
                      {mine.length === 0 ? <p className="rounded-xl bg-ok/10 px-3 py-2.5 text-sm text-ok">✅ У вас нет активных {type === 'ban' ? 'банов' : 'мутов'}.</p> : (
                        <label className="block text-xs"><span className="mb-1.5 block text-mute">Выберите {type === 'ban' ? 'бан' : 'мут'}</span>
                          <select className="input" value={picked[type] ?? ''} onChange={(e) => setPicked({ ...picked, [type]: e.target.value ? Number(e.target.value) : undefined })}>
                            <option value="">— выберите —</option>
                            {mine.map((x) => <option key={x.id} value={x.id} disabled={!x.purchasable}>{x.scope === 'network' ? 'Вся сеть' : modeName(x.scope)} · {x.reason.slice(0, 40)} · {x.expiresAt ? `до ${fmtDateTime(x.expiresAt)}` : 'бессрочно'}{x.note ? ` (${x.note})` : ''}</option>)}
                          </select></label>
                      )}
                      {chosen && <p className="rounded-xl bg-bg2 px-3 py-2 text-xs text-mute">Причина: {chosen.reason}</p>}
                      <button className="btn btn-primary w-full" disabled={busy !== null || !chosen || !chosen.purchasable || balance < cost}
                        title={!chosen ? 'Сначала выберите наказание' : balance < cost ? 'Недостаточно ORBIT' : undefined}
                        onClick={() => chosen && run(`b${chosen.id}`, `/shop/buyouts/${chosen.id}`, `Купить ${title.toLowerCase()} за ${cost} ORBIT?`, type === 'ban' ? 'Бан снят' : 'Мут снят').then(() => setPicked({ ...picked, [type]: undefined }))}>
                        Купить {title.toLowerCase()}
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-mute">Наказание снимается сразу после покупки. Персонал может запретить выкуп отдельных наказаний (например, за читы).</p>
        </section>
      )}

      {/* ---------- косметика ---------- */}
      {tab !== 'privileges' && tab !== 'buyouts' && items && list.length === 0 && <div className="panel p-8 text-center text-mute">В этом разделе пока нет товаров.</div>}
      {tab !== 'privileges' && tab !== 'buyouts' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((i) => (
            <div key={i.code} className="rise panel p-5">
              <div className="flex items-start justify-between gap-3">
                <ItemArt item={i} size={120} />
                {i.equipped ? <span className="rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok">Надето</span>
                  : i.owned ? <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">Куплено</span> : null}
              </div>
              <h3 className="mt-3 font-bold">{i.name}</h3>
              {i.description && <p className="mt-1 text-sm text-mute">{i.description}</p>}
              <div className="mt-4 flex items-center justify-between">
                <Orbit amount={i.price} size={18} className="font-extrabold" />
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
