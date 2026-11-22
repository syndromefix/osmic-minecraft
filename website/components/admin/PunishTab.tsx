'use client';
import { useState } from 'react';
import { Page } from '@/lib/api';
import { MODES } from '@/lib/modes';
import { Card, FormBox, Loading, Msg, Row, Table, useAction, useRes } from './ui';

export function PunishTab({ token }: { token: string }) {
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(0);
  const list = useRes<Page<Row>>(token, `/admin/punishments?query=${encodeURIComponent(applied)}&page=${page}`);
  const { msg, busy, run, call } = useAction(token);
  const act = (fn: () => Promise<unknown>, ok: string) => run(async () => { await fn(); await list.reload(); }, ok);
  return (
    <div className="space-y-4"><Msg msg={msg} />
      <Card title="Выдать наказание">
        <FormBox busy={busy} submitLabel="Выдать" initial={{ type: 'ban', scope: 'network' }}
          fields={[{ key: 'nickname', label: 'Ник игрока' }, { key: 'type', label: 'Тип', type: 'select', options: [['ban', 'Бан'], ['mute', 'Мут'], ['kick', 'Кик'], ['warn', 'Предупреждение']] },
            { key: 'reason', label: 'Причина (видна публично)' }, { key: 'scope', label: 'Где действует', type: 'select', options: [['network', 'Вся сеть'], ...MODES.map((m) => [m.code, m.name] as [string, string])] },
            { key: 'durationHours', label: 'Срок, часов (пусто = бессрочно; для бан/мут)', type: 'number' }, { key: 'note', label: 'Служебная заметка (публично не показывается)' }, { key: 'noBuyout', label: 'Нельзя выкупить за ORBIT (разбан/размут)', type: 'checkbox' }]}
          onSubmit={(v) => act(() => call('/admin/punishments', 'POST', v), 'Наказание выдано')} />
      </Card>
      <Card title="История наказаний" right={<div className="flex items-center gap-2 text-xs"><button className="btn btn-ghost !px-2 !py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>{page + 1}<button className="btn btn-ghost !px-2 !py-1" disabled={!list.data || (page + 1) * list.data.size >= list.data.total} onClick={() => setPage(page + 1)}>→</button></div>}>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setApplied(q.trim()); setPage(0); }}><input className="input max-w-xs" placeholder="Ник игрока" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn btn-primary !py-2">Найти</button></form>
        <Loading error={list.error} data={list.data} />
        {list.data && <Table rows={list.data.items} cols={[['issuedAt', 'Выдано'], ['nickname', 'Игрок'], ['type', 'Тип'], ['reason', 'Причина'], ['scope', 'Где'], ['issuedBy', 'Выдал'], ['expiresAt', 'До'], ['status', 'Статус'], ['noBuyout', 'Без выкупа'], ['boughtOut', 'Выкуплено'], ['note', 'Заметка']]}
          actions={(r) => r.status === 'active' && (r.type === 'ban' || r.type === 'mute') ? <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" disabled={busy} onClick={() => window.confirm('Снять наказание?') && act(() => call(`/admin/punishments/${r.id}/revoke`), 'Наказание снято')}>Снять</button> : null} />}
      </Card>
    </div>
  );
}
