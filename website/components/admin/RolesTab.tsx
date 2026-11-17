'use client';
import { useState } from 'react';
import { Card, FormBox, Loading, Msg, Row, useAction, useRes } from './ui';

export function RolesTab({ token, catalog, mine }: { token: string; catalog: Record<string, string>; mine: string[] }) {
  const roles = useRes<Row[]>(token, '/admin/roles');
  const { msg, busy, run, call } = useAction(token);
  const [edit, setEdit] = useState<{ code: string; name: string; permissions: string[] } | null>(null);
  const [newMember, setNewMember] = useState<Record<string, string>>({});
  const act = (fn: () => Promise<unknown>, ok: string) => run(async () => { await fn(); await roles.reload(); }, ok);

  const PermBoxes = ({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) => (
    <div className="grid gap-1.5 sm:grid-cols-2">{Object.entries(catalog).map(([p, label]) => (
      <label key={p} className={`flex items-start gap-2 text-xs ${mine.includes(p) ? '' : 'opacity-40'}`} title={mine.includes(p) ? undefined : 'Нельзя выдавать право, которого нет у вас'}>
        <input type="checkbox" className="mt-0.5 h-3.5 w-3.5 accent-[#8B5CF6]" disabled={!mine.includes(p)} checked={value.includes(p)} onChange={(e) => onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))} />
        <span><b>{label}</b><br /><span className="text-mute">{p}</span></span></label>
    ))}</div>
  );

  const [draft, setDraft] = useState<{ code: string; name: string; permissions: string[] }>({ code: '', name: '', permissions: ['admin.access'] });

  return (
    <div className="space-y-4">
      <Msg msg={msg} />
      <Card title="Создать роль">
        <p className="text-xs text-mute">Чтобы выдать игроку доступ в админ-панель, создайте роль с правом «Доступ в админ-панель» и нужными правами, затем добавьте в неё игрока.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs"><span className="mb-1 block text-mute">Код (a-z, 0-9, _)</span><input className="input" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} /></label>
          <label className="text-xs"><span className="mb-1 block text-mute">Название</span><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        </div>
        <PermBoxes value={draft.permissions} onChange={(permissions) => setDraft({ ...draft, permissions })} />
        <button className="btn btn-primary !py-2" disabled={busy || !draft.code || !draft.name} onClick={() => act(() => call('/admin/roles', 'POST', draft).then(() => setDraft({ code: '', name: '', permissions: ['admin.access'] })), 'Роль создана')}>Создать роль</button>
      </Card>

      <Loading error={roles.error} data={roles.data} />
      {roles.data?.map((r) => (
        <Card key={r.code} title={`${r.name} (${r.code})`} right={<div className="flex gap-2">
          <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setEdit(edit?.code === r.code ? null : { code: r.code, name: r.name, permissions: r.permissions })}>{edit?.code === r.code ? 'Свернуть' : 'Права'}</button>
          <button className="btn btn-ghost !px-2 !py-1 !text-[11px] text-err" disabled={busy} onClick={() => window.confirm(`Удалить роль ${r.code}?`) && act(() => call(`/admin/roles/${r.code}`, 'DELETE'), 'Роль удалена')}>Удалить</button></div>}>
          <p className="text-xs text-mute">Права: {r.permissions.length ? r.permissions.join(', ') : 'нет'}</p>
          {edit && edit.code === r.code && (<div className="space-y-2">
            <input className="input max-w-xs" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <PermBoxes value={edit.permissions} onChange={(permissions) => setEdit({ ...edit, permissions })} />
            <button className="btn btn-primary !py-2" disabled={busy} onClick={() => act(() => call(`/admin/roles/${r.code}`, 'PUT', { name: edit.name, permissions: edit.permissions }), 'Роль сохранена')}>Сохранить</button></div>)}
          <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-mute">Участники:</span>
            {r.members.length === 0 && <span className="text-mute">никого</span>}
            {r.members.map((m: string) => <span key={m} className="inline-flex items-center gap-1 rounded-full bg-card2 px-2 py-1">{m}<button className="text-mute hover:text-err" disabled={busy} onClick={() => act(() => call(`/admin/roles/${r.code}/members/${encodeURIComponent(m)}`, 'DELETE'), 'Игрок убран из роли')}>✕</button></span>)}</div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const nick = (newMember[r.code] ?? '').trim(); if (nick) act(() => call(`/admin/roles/${r.code}/members/${encodeURIComponent(nick)}`, 'POST'), 'Роль выдана').then(() => setNewMember({ ...newMember, [r.code]: '' })); }}>
            <input className="input !w-56 !py-1.5" placeholder="Ник игрока" value={newMember[r.code] ?? ''} onChange={(e) => setNewMember({ ...newMember, [r.code]: e.target.value })} /><button className="btn btn-primary !py-1.5 !text-xs" disabled={busy}>Выдать роль</button></form>
        </Card>
      ))}
    </div>
  );
}
