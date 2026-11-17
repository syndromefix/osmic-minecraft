'use client';
import { useEffect, useState } from 'react';
import { api, Rank } from '@/lib/api';
import { Card, FormBox, Msg, Row, Table, useAction, useRes } from './ui';

export function PlayersTab({ token, perms }: { token: string; perms: string[] }) {
  const has = (p: string) => perms.includes(p);
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const items = useRes(token, has('players.orbit') ? '/admin/shop/items' : null);
  const { msg, busy, run, call } = useAction(token);

  const search = async () => { try { setRows(await api<Row[]>(`/admin/players?query=${encodeURIComponent(query)}`, { token })); } catch { setRows([]); } };
  useEffect(() => { search(); api<Rank[]>('/ranks').then(setRanks).catch(() => {}); /* eslint-disable-next-line */ }, []);
  const player = rows?.find((r) => r.nickname === sel) ?? null;
  const n = sel ? encodeURIComponent(sel) : '';
  const act = (fn: () => Promise<unknown>, ok: string) => run(async () => { await fn(); await search(); }, ok);

  return (
    <div className="space-y-4">
      <Card title="Поиск игроков (по нику или почте)">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}><input className="input max-w-xs" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ник или email" /><button className="btn btn-primary !py-2">Найти</button></form>
        {rows && <Table rows={rows} cols={[['nickname', 'Ник'], ['rank', 'Ранг'], ['email', 'Email'], ['orbit_balance', 'ORBIT'], ['status', 'Статус'], ['roles', 'Роли'], ['created_at', 'Регистрация']]}
          actions={(r) => <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setSel(r.nickname)}>Управлять</button>} />}
      </Card>

      {player && (
        <Card title={`Управление: ${player.nickname}`} right={<button className="text-xs text-mute hover:text-ink" onClick={() => setSel(null)}>закрыть ✕</button>}>
          <p className="text-xs text-mute">Ранг: <b className="text-ink">{player.rank}</b> · привилегия: {player.privilege} · должность: {player.staff ?? '—'} · баланс: {player.orbit_balance} · статус: {player.status}</p>
          <Msg msg={msg} />
          <div className="grid gap-4 md:grid-cols-2">
            {has('players.privilege') && <FormBox busy={busy} submitLabel="Выдать привилегию" fields={[{ key: 'code', label: 'Привилегия', type: 'select', options: ranks.filter((r) => r.kind === 'privilege').map((r) => [r.code, r.name]) }]}
              onSubmit={(v) => v.code && act(() => call(`/admin/players/${n}/privilege`, 'POST', { code: v.code }), 'Привилегия изменена')} />}
            {has('staff.assign') && <FormBox busy={busy} submitLabel="Назначить должность" fields={[{ key: 'code', label: 'Должность (пусто = снять)', type: 'select', options: ranks.filter((r) => r.kind === 'staff').map((r) => [r.code, r.name]) }]}
              onSubmit={(v) => act(() => call(`/admin/players/${n}/staff`, 'POST', { code: v.code }), 'Должность изменена')} />}
            {has('players.orbit') && <FormBox busy={busy} submitLabel="Изменить баланс" fields={[{ key: 'amount', label: 'Сумма (+ начислить, − списать)', type: 'number' }, { key: 'reason', label: 'Причина (обязательно, попадёт в аудит)' }]}
              onSubmit={(v) => act(() => call(`/admin/players/${n}/orbit`, 'POST', { amount: v.amount, reason: v.reason }), 'Баланс изменён')} />}
            {has('players.orbit') && <FormBox busy={busy} submitLabel="Выдать предмет" fields={[{ key: 'itemCode', label: 'Предмет', type: 'select', options: (items.data ?? []).map((i) => [i.code, `${i.name} (${i.type})`]) }]}
              onSubmit={(v) => v.itemCode && act(() => call(`/admin/players/${n}/grant-item`, 'POST', { itemCode: v.itemCode }), 'Предмет выдан')} />}
            {has('players.orbit') && <FormBox busy={busy} submitLabel="Забрать предмет" fields={[{ key: 'itemCode', label: 'Предмет', type: 'select', options: (items.data ?? []).map((i) => [i.code, `${i.name} (${i.type})`]) }]}
              onSubmit={(v) => v.itemCode && window.confirm('Забрать предмет у игрока?') && act(() => call(`/admin/players/${n}/revoke-item`, 'POST', { itemCode: v.itemCode }), 'Предмет изъят')} />}
            {has('punish.manage') && (
              <div className="space-y-2 text-sm"><p className="text-xs text-mute">Аккаунт: {player.status === 'active' ? 'активен' : 'отключён'}</p>
                <button className="btn btn-ghost !py-2" disabled={busy} onClick={() => window.confirm(player.status === 'active' ? 'Отключить аккаунт и завершить его сессии?' : 'Включить аккаунт?') &&
                  act(() => call(`/admin/players/${n}/status`, 'POST', { status: player.status === 'active' ? 'disabled' : 'active' }), 'Статус изменён')}>{player.status === 'active' ? 'Отключить аккаунт' : 'Включить аккаунт'}</button></div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
