'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, PackagesResponse } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Orbit } from '@/components/Orbit';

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
      <h1 className="text-3xl font-extrabold">Пополнение ORBIT</h1>
      {data && !data.available && (
        <p className="rounded-xl border border-line bg-card2 px-4 py-3 text-sm text-mute">
          Приём платежей ещё не подключён. Пакеты ниже показаны для ознакомления, покупка станет доступна после подключения платёжной системы.
        </p>
      )}
      {error && <p className="rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.packages.length === 0 && <div className="panel p-8 text-center text-mute">Пакеты пока не настроены.</div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.packages.map((p) => (
          <div key={p.code} className="rise panel p-5">
            <h3 className="font-bold">{p.name}</h3>
            <p className="mt-2 text-3xl font-extrabold text-sky"><Orbit amount={p.orbitAmount} size={26} /></p>
            {p.bonusOrbit > 0 && <p className="text-sm text-ok">+ {p.bonusOrbit} бонус</p>}
            <div className="mt-4 flex items-center justify-between">
              <span className="font-semibold">{money(p.priceMinor, p.currency)}</span>
              <button className="btn btn-primary !py-1.5 !text-xs" disabled={!data.available || !active || busy || !ready} onClick={() => buy(p.code)}>Купить</button>
            </div>
          </div>
        ))}
      </div>
      {ready && !active && <p className="text-sm text-mute"><Link href="/login" className="text-sky hover:underline">Войдите</Link>, чтобы пополнить баланс.</p>}
    </div>
  );
}
