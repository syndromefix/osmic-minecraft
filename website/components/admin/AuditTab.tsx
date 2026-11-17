'use client';
import { useState } from 'react';
import { Card, Loading, Row, Table, useRes } from './ui';

export function AuditTab({ token }: { token: string }) {
  const [prefix, setPrefix] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(0);
  const { data, error } = useRes<Row[]>(token, `/admin/audit?prefix=${encodeURIComponent(applied)}&page=${page}`);
  return (
    <Card title="Журнал аудита" right={<div className="flex items-center gap-2 text-xs"><button className="btn btn-ghost !px-2 !py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>{page + 1}<button className="btn btn-ghost !px-2 !py-1" disabled={(data?.length ?? 0) < 50} onClick={() => setPage(page + 1)}>→</button></div>}>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setApplied(prefix.trim()); setPage(0); }}>
        <input className="input max-w-xs" placeholder="Начало действия: forum., admin., punish., roles., shop. …" value={prefix} onChange={(e) => setPrefix(e.target.value)} /><button className="btn btn-primary !py-2">Фильтр</button></form>
      <Loading error={error} data={data} />
      {data && <Table rows={data} cols={[['created_at', 'Время'], ['actor', 'Кто'], ['action', 'Действие'], ['target', 'Цель'], ['details', 'Детали']]} />}
    </Card>
  );
}
