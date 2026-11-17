'use client';
import { useState } from 'react';
import { Card, Loading, Row, Table, useRes } from './ui';

export function EconomyTab({ token }: { token: string }) {
  const [nick, setNick] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(0);
  const [opage, setOpage] = useState(0);
  const orders = useRes<Row[]>(token, `/admin/orders?page=${opage}`);
  const tx = useRes<Row[]>(token, `/admin/transactions?nickname=${encodeURIComponent(applied)}&page=${page}`);
  const pager = (p: number, set: (n: number) => void, len: number) => (
    <div className="flex items-center gap-2 text-xs"><button className="btn btn-ghost !px-2 !py-1" disabled={p === 0} onClick={() => set(p - 1)}>←</button><span>{p + 1}</span><button className="btn btn-ghost !px-2 !py-1" disabled={len < 25} onClick={() => set(p + 1)}>→</button></div>);
  return (
    <div className="space-y-4">
      <Card title="История транзакций ORBIT" right={pager(page, setPage, tx.data?.length ?? 0)}>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setApplied(nick.trim()); setPage(0); }}><input className="input max-w-xs" placeholder="Ник игрока (пусто = все)" value={nick} onChange={(e) => setNick(e.target.value)} /><button className="btn btn-primary !py-2">Показать</button></form>
        <Loading error={tx.error} data={tx.data} />{tx.data && <Table rows={tx.data} cols={[['created_at', 'Время'], ['nickname', 'Игрок'], ['amount', 'Сумма'], ['balance_after', 'Баланс после'], ['kind', 'Тип']]} />}</Card>
      <Card title="Заказы пополнения" right={pager(opage, setOpage, orders.data?.length ?? 0)}>
        <Loading error={orders.error} data={orders.data} />{orders.data && <Table rows={orders.data} cols={[['created_at', 'Создан'], ['nickname', 'Игрок'], ['package', 'Пакет'], ['orbit_total', 'ORBIT'], ['amount_minor', 'Сумма'], ['currency', 'Валюта'], ['status', 'Статус'], ['paid_at', 'Оплачен']]} />}</Card>
    </div>
  );
}
