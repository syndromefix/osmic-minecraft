'use client';
import { useState } from 'react';
import { Card, FormBox, Loading, Msg, Row, Table, useAction, useRes } from './ui';

export function NewsTab({ token }: { token: string }) {
  const list = useRes<Row[]>(token, '/admin/news');
  const { msg, busy, run, call } = useAction(token);
  const [edit, setEdit] = useState<Row | null>(null);
  const act = (fn: () => Promise<unknown>, ok: string) => run(async () => { await fn(); await list.reload(); setEdit(null); }, ok);
  return (
    <div className="space-y-4"><Msg msg={msg} />
      <Card title={edit ? `Редактирование: ${edit.title}` : 'Новая запись'}>
        <FormBox busy={busy} submitLabel={edit ? 'Сохранить' : 'Опубликовать'} initial={edit ?? { kind: 'news', published: true }} onCancel={edit ? () => setEdit(null) : undefined}
          fields={[{ key: 'kind', label: 'Тип', type: 'select', options: [['news', 'Новость'], ['update', 'Обновление'], ['event', 'Событие']] }, { key: 'title', label: 'Заголовок' }, { key: 'body', label: 'Текст', type: 'textarea' }, { key: 'published', label: 'Опубликовано', type: 'checkbox' }]}
          onSubmit={(v) => act(() => edit ? call(`/admin/news/${edit.id}`, 'PUT', v) : call('/admin/news', 'POST', v), 'Сохранено')} />
      </Card>
      <Card title="Записи"><Loading error={list.error} data={list.data} />
        {list.data && <Table rows={list.data} cols={[['kind', 'Тип'], ['title', 'Заголовок'], ['published', 'Опубл.'], ['author', 'Автор'], ['created_at', 'Дата']]}
          actions={(r) => <><button className="btn btn-ghost !px-2 !py-1 !text-[11px]" onClick={() => setEdit(r)}>Изменить</button> <button className="btn btn-ghost !px-2 !py-1 !text-[11px] text-err" onClick={() => window.confirm('Удалить запись?') && act(() => call(`/admin/news/${r.id}`, 'DELETE'), 'Удалено')}>Удалить</button></>} />}</Card></div>
  );
}
