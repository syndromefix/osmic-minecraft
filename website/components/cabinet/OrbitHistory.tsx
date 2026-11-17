'use client';
import { useEffect, useState } from 'react';
import { api, ApiError, Page, Tx } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Orbit } from '../Orbit';

const KIND: Record<string, string> = {
  initial_grant: 'Приветственный бонус', topup: 'Пополнение', purchase: 'Покупка',
  nickname_change: 'Смена никнейма', admin_grant: 'Начисление администрацией', admin_debit: 'Списание администрацией', privilege: 'Покупка привилегии',
};

export function OrbitHistory() {
  const { active } = useAccounts();
  const token = active?.token;
  const balance = active?.me.orbitBalance;
  const [page, setPage] = useState(0);
  const [data, setData] = useState<Page<Tx> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    api<Page<Tx>>(`/me/orbit/transactions?page=${page}`, { token }).then((d) => { setData(d); setError(''); }).catch((e: ApiError) => setError(e.message));
  }, [token, page, balance]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  return (
    <div className="panel space-y-3 p-6">
      <h2 className="font-bold">История ORBIT</h2>
      {error && <p className="text-sm text-err">{error}</p>}
      {!data && !error && <div className="h-24 animate-pulse rounded-lg bg-card2" />}
      {data && data.items.length === 0 && <p className="text-sm text-mute">Операций пока нет.</p>}
      {data && data.items.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {data.items.map((t, i) => (
            <li key={i} className="flex items-center justify-between py-2">
              <div><p>{KIND[t.kind] ?? t.kind}</p><p className="text-xs text-mute">{new Date(t.at).toLocaleString('ru-RU')}</p></div>
              <div className="text-right"><p className={`font-semibold tabular-nums ${t.amount > 0 ? 'text-ok' : 'text-err'}`}>{t.amount > 0 ? '+' : ''}{t.amount}</p>
                <p className="text-xs text-mute">баланс <Orbit amount={t.balanceAfter} size={11} /></p></div>
            </li>
          ))}
        </ul>
      )}
      {data && pages > 1 && (
        <div className="flex justify-center gap-2">
          <button className="btn btn-ghost !py-1.5" disabled={page === 0} onClick={() => setPage(page - 1)}>Назад</button>
          <span className="self-center text-sm text-mute">{page + 1} / {pages}</span>
          <button className="btn btn-ghost !py-1.5" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Далее</button>
        </div>
      )}
    </div>
  );
}
