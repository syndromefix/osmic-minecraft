'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, PackagesResponse } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Orbit } from '@/components/Orbit';
import { PageHeader, EmptyState } from '@/components/ui';
import { WalletIcon } from '@/components/Icons';

const money = (minor: number, cur: string) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: cur }).format(minor / 100);

export default function TopUpPage() {
  const { ready, active } = useAccounts();
  const [data, setData] = useState<PackagesResponse | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<PackagesResponse>('/payments/packages').then(setData).catch((e: ApiError) => setError(e.message)); }, []);

  async function buy(code: string) {
    if (!active || busy) return;
    setBusy(true); setError('');
    try {
      const r = await api<{ paymentUrl: string }>('/payments/orders', { token: active.token, body: { packageCode: code } });
      window.location.href = r.paymentUrl;   // оплата на стороне провайдера; баланс обновится после подтверждения платежа
    } catch (e) { setError((e as ApiError).message); setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Пополнение ORBIT" subtitle={active ? <>Ваш баланс: <Orbit amount={active.me.orbitBalance} size={16} /></> : undefined} />
      {data && !data.available && (
        <p className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-mute">
          Приём платежей ещё не подключён. Пакеты ниже показаны для ознакомления, покупка станет доступна после подключения платёжной системы.
        </p>
      )}
      {error && <p className="rounded-xl border border-err/30 bg-err/10 px-4 py-3 text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.packages.length === 0 && <EmptyState icon={<WalletIcon size={22} />} title="Пакеты пока не настроены" />}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {data?.packages.map((p) => (
          <div key={p.code} className="rise panel panel-hover relative isolate overflow-hidden p-6">
            <div aria-hidden className="absolute -right-12 -top-12 -z-10 h-36 w-36 rounded-full bg-accent/20 blur-2xl" />
            <h3 className="text-sm font-bold text-mute">{p.name}</h3>
            <p className="mt-3 text-4xl font-black tracking-tight"><Orbit amount={p.orbitAmount} size={30} /></p>
            <p className="mt-1 h-5 text-sm font-semibold text-ok">{p.bonusOrbit > 0 ? `+ ${p.bonusOrbit} бонус` : ''}</p>
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
              <span className="text-lg font-extrabold">{money(p.priceMinor, p.currency)}</span>
              <button className="btn btn-primary !px-5 !py-2 !text-sm" disabled={!data.available || !active || busy || !ready} onClick={() => buy(p.code)}>Купить</button>
            </div>
          </div>
        ))}
      </div>
      {ready && !active && <p className="text-sm text-mute"><Link href="/login" className="text-sky hover:underline">Войдите</Link>, чтобы пополнить баланс.</p>}
    </div>
  );
}
