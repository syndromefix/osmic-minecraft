'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, ShopItem } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { ItemArt } from '../ItemArt';
import { CardTitle } from '../ui';
import { SparkIcon } from '../Icons';

const TYPE: Record<string, string> = { pet: 'Питомец', wings: 'Крылья', aura: 'Аура', hands: 'Руки', legs: 'Ноги', head: 'Голова', effect: 'Эффект' };

/** Купленная косметика: надеть/снять без поиска по вкладкам магазина. Одновременно надет один предмет каждого типа. */
export function MyItems() {
  const { active } = useAccounts();
  const token = active?.token;
  const [items, setItems] = useState<ShopItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const all = await api<ShopItem[]>('/shop/items', { token });
      setItems(all.filter((i) => i.owned && i.type !== 'cape'));   // плащ — отдельный блок рядом со скином
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  async function toggle(i: ShopItem) {
    if (busy) return;
    setBusy(i.code); setMsg(null);
    try {
      await api(`/shop/items/${encodeURIComponent(i.code)}/${i.equipped ? 'unequip' : 'equip'}`, { token, method: 'POST', body: {} });
      await load();
      setMsg({ ok: true, text: i.equipped ? `«${i.name}» снят` : `«${i.name}» надет` });
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(null); }
  }

  if (!active) return null;
  return (
    <div className="panel space-y-3 p-6">
      <CardTitle icon={<SparkIcon size={18} />}>Мои предметы</CardTitle>
      {!items && !msg && <div className="h-24 animate-pulse rounded-xl bg-white/[0.05]" />}
      {items && items.length === 0 && (
        <p className="text-sm text-mute">Вы ещё ничего не купили. <Link href="/shop" className="text-sky hover:underline">Открыть магазин →</Link></p>
      )}
      {items && items.length > 0 && (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.code} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
              <ItemArt item={i} size={48} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{i.name}</p>
                <p className="text-xs text-mute">{TYPE[i.type] ?? i.type}{i.equipped && <span className="ml-2 font-semibold text-ok">Надето</span>}</p>
              </div>
              <button className={`btn ${i.equipped ? 'btn-ghost' : 'btn-primary'} !py-1.5 !text-xs`} disabled={busy !== null} onClick={() => toggle(i)}>
                {i.equipped ? 'Снять' : 'Надеть'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</p>}
      {items && items.length > 0 && <p className="text-xs text-mute">Одновременно надет один предмет каждого типа. В игре косметика появится вместе с клиентом OSMIC.</p>}
    </div>
  );
}
