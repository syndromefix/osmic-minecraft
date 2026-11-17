'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, ApiError, Draft, ForumHome } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Editor } from '@/components/forum/Editor';
import { Field } from '@/components/Field';

function NewTopic() {
  const router = useRouter();
  const params = useSearchParams();
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [home, setHome] = useState<ForumHome | null>(null);
  const [boardId, setBoardId] = useState<number | null>(params.get('board') ? Number(params.get('board')) : null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [draftId, setDraftId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<ForumHome>('/forum').then(setHome).catch(() => {}); }, []);
  useEffect(() => { if (token) api<Draft[]>('/forum/drafts', { token }).then(setDrafts).catch(() => {}); }, [token]);

  if (ready && !active) return <div className="panel p-8 text-center"><Link href="/login" className="btn btn-primary">Войдите, чтобы создать тему</Link></div>;

  async function saveDraft() {
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ id: number }>('/forum/drafts', { token, method: 'PUT', body: { id: draftId, boardId, title, body } });
      setDraftId(r.id);
      setDrafts(await api<Draft[]>('/forum/drafts', { token }));
      setMsg({ ok: true, text: 'Черновик сохранён' });
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(false); }
  }

  async function publish() {
    if (busy || !boardId) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ id: number }>(`/forum/boards/${boardId}/topics`, { token, body: { title, body, draftId } });
      router.push(`/forum/topic/${r.id}`);
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); setBusy(false); }
  }

  const boards = home?.categories.flatMap((c) => c.boards.map((b) => ({ ...b, cat: c.name }))) ?? [];
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl font-extrabold">Новая тема</h1>
      {drafts.length > 0 && (
        <div className="panel p-3 text-sm"><p className="mb-1 font-semibold">Черновики</p>
          <ul className="space-y-1">{drafts.map((d) => (
            <li key={d.id} className="flex items-center gap-2"><button className="flex-1 truncate text-left text-sky hover:underline" onClick={() => { setDraftId(d.id); setTitle(d.title); setBody(d.body); setBoardId(d.boardId); }}>{d.title || '(без названия)'}</button>
              <button className="text-xs text-mute hover:text-err" onClick={async () => { await api(`/forum/drafts/${d.id}`, { token, method: 'DELETE' }); setDrafts(drafts.filter((x) => x.id !== d.id)); if (draftId === d.id) setDraftId(null); }}>удалить</button></li>
          ))}</ul></div>
      )}
      <div className="panel space-y-4 p-5">
        <Field label="Раздел">
          <select className="input" value={boardId ?? ''} onChange={(e) => setBoardId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">— выберите раздел —</option>
            {boards.map((b) => <option key={b.id} value={b.id}>{b.cat} / {b.name}{b.staffOnly ? ' (только администрация)' : ''}</option>)}
          </select>
        </Field>
        <Field label="Заголовок"><input className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Editor value={body} onChange={setBody} rows={10} placeholder="Текст темы" />
        {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</p>}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary" disabled={busy || !boardId || title.trim().length < 3 || !body.trim()} onClick={publish}>{busy ? 'Публикуем…' : 'Опубликовать'}</button>
          <button className="btn btn-ghost" disabled={busy || (!title.trim() && !body.trim())} onClick={saveDraft}>Сохранить черновик</button>
        </div>
      </div>
    </div>
  );
}

export default function NewTopicPage() { return <Suspense fallback={<div className="panel h-48 animate-pulse" />}><NewTopic /></Suspense>; }
