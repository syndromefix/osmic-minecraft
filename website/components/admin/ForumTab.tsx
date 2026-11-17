'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ForumCategoryRow } from './types';
import { Card, FormBox, Loading, Msg, Row, useAction, useRes } from './ui';

export function ForumTab({ token, perms }: { token: string; perms: string[] }) {
  const canManage = perms.includes('forum.manage'), canMod = perms.includes('forum.moderate');
  const structure = useRes<any[][]>(token, canManage ? '/admin/forum/structure' : null);
  const reports = useRes<Row[]>(token, canMod ? '/admin/forum/reports' : null);
  const { msg, busy, run, call } = useAction(token);
  const [cat, setCat] = useState<Row | null>(null);
  const [board, setBoard] = useState<Row | null>(null);
  const act = (fn: () => Promise<unknown>, reload: () => Promise<void>, ok: string) => run(async () => { await fn(); await reload(); }, ok);

  const cats: ForumCategoryRow[] = [];
  for (const r of structure.data ?? []) {
    let c = cats.find((x) => x.id === r[0]);
    if (!c) { c = { id: r[0], name: r[1], sort: r[2], boards: [] }; cats.push(c); }
    if (r[3] != null) c.boards.push({ id: r[3], name: r[4], description: r[5], icon: r[6], sort: r[7], staffOnly: r[8] });
  }

  return (
    <div className="space-y-4"><Msg msg={msg} />
      {canMod && (
        <Card title={`Жалобы на сообщения (${reports.data?.length ?? 0})`}>
          <Loading error={reports.error} data={reports.data} />
          {reports.data?.length === 0 && <p className="text-sm text-mute">Открытых жалоб нет.</p>}
          {reports.data?.map((r: any) => (
            <div key={r.id} className="rounded-lg border border-line p-3 text-xs">
              <p><b>{r.reporter}</b> жалуется на сообщение <b>{r.postAuthor}</b> в теме <Link className="text-sky hover:underline" href={`/forum/topic/${r.topicId}#post-${r.postId}`}>{r.topicTitle}</Link></p>
              <p className="mt-1 text-mute">Причина: {r.reason}</p><p className="mt-1 italic text-mute">«{r.excerpt}»</p>
              <button className="btn btn-ghost mt-2 !px-2 !py-1 !text-[11px]" disabled={busy} onClick={() => act(() => call(`/admin/forum/reports/${r.id}/close`), reports.reload, 'Жалоба закрыта')}>Закрыть жалобу</button>
            </div>))}
        </Card>
      )}
      {canManage && (<>
        <Card title={cat ? 'Категория' : 'Новая категория'}>
          <FormBox busy={busy} submitLabel="Сохранить" initial={cat ?? { sortOrder: 0 }} onCancel={cat ? () => setCat(null) : undefined} fields={[{ key: 'name', label: 'Название' }, { key: 'sortOrder', label: 'Порядок', type: 'number' }]}
            onSubmit={(v) => act(() => call('/admin/forum/categories', 'POST', { ...v, id: cat?.id ?? null }), structure.reload, 'Сохранено').then(() => setCat(null))} />
        </Card>
        <Card title={board ? 'Раздел' : 'Новый раздел'}>
          <FormBox busy={busy} submitLabel="Сохранить" initial={board ?? { sortOrder: 0, icon: '💬' }} onCancel={board ? () => setBoard(null) : undefined}
            fields={[{ key: 'categoryId', label: 'Категория', type: 'select', options: cats.map((c) => [String(c.id), c.name]) }, { key: 'name', label: 'Название' }, { key: 'description', label: 'Описание' }, { key: 'icon', label: 'Иконка (эмодзи)' },
              { key: 'sortOrder', label: 'Порядок', type: 'number' }, { key: 'staffOnly', label: 'Темы создаёт только администрация', type: 'checkbox' }]}
            onSubmit={(v) => act(() => call('/admin/forum/boards', 'POST', { ...v, id: board?.id ?? null, categoryId: Number(v.categoryId) }), structure.reload, 'Сохранено').then(() => setBoard(null))} />
        </Card>
        <Card title="Структура форума"><Loading error={structure.error} data={structure.data} />
          {cats.map((c) => (
            <div key={c.id} className="rounded-lg border border-line p-3">
              <div className="flex items-center gap-2"><b className="flex-1">{c.name} <span className="text-xs text-mute">(порядок {c.sort})</span></b>
                <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setCat({ id: c.id, name: c.name, sortOrder: c.sort })}>Изменить</button>
                <button className="btn btn-ghost !px-2 !py-1 !text-[11px] text-err" disabled={busy} onClick={() => window.confirm(`Удалить категорию «${c.name}» вместе со всеми разделами и темами?`) && act(() => call(`/admin/forum/categories/${c.id}`, 'DELETE'), structure.reload, 'Удалено')}>Удалить</button></div>
              <ul className="mt-2 space-y-1 text-xs">{c.boards.map((b) => (
                <li key={b.id} className="flex items-center gap-2"><span>{b.icon}</span><span className="flex-1">{b.name}{b.staffOnly && <span className="ml-1 text-mute">(только администрация)</span>}</span>
                  <button className="text-sky hover:underline" onClick={() => setBoard({ id: b.id, categoryId: String(c.id), name: b.name, description: b.description, icon: b.icon, sortOrder: b.sort, staffOnly: b.staffOnly })}>изменить</button>
                  <button className="text-err hover:underline" disabled={busy} onClick={() => window.confirm(`Удалить раздел «${b.name}» со всеми темами?`) && act(() => call(`/admin/forum/boards/${b.id}`, 'DELETE'), structure.reload, 'Удалено')}>удалить</button></li>))}</ul>
            </div>))}
        </Card>
      </>)}
    </div>
  );
}
