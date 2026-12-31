'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, ApiError, Draft, ForumHome } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Editor } from '@/components/forum/Editor';
import { ForumHero } from '@/components/forum/ForumHero';
import { Field } from '@/components/Field';
import { PencilIcon } from '@/components/Icons';

const TIPS: [string, string][] = [
  ['[b]жирный[/b]  [i]курсив[/i]  [u]подчёркнутый[/u]', 'Начертание'],
  ['[color=#ff5555]красный текст[/color]', 'Цвет текста'],
  ['[size=large]крупный[/size]  [size=24]24 пикселя[/size]', 'Размер (10–40)'],
  ['[center]по центру[/center]', 'Выравнивание'],
  ['[spoiler=Заголовок]скрытое[/spoiler]', 'Спойлер: текст, картинки, ссылки, видео'],
  ['[quote=Ник]цитата[/quote]', 'Цитата'],
  ['[url=https://…]ссылка[/url]', 'Ссылка'],
  ['[img]https://…[/img]', 'Картинка (или кнопка 📤)'],
  ['[video]https://youtu.be/…[/video]', 'Видео YouTube, Rutube, .mp4'],
  ['[list][*] один [*] два[/list]', 'Список'],
];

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

  if (ready && !active) return <div className="panel p-10 text-center"><Link href="/login" className="btn btn-primary">Войдите, чтобы создать тему</Link></div>;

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
    <div className="space-y-5">
      <ForumHero crumbs={[{ label: 'Форум', href: '/forum' }, { label: 'Новая тема' }]} title="Новая тема" subtitle="Опишите вопрос или идею понятно: хорошее оформление помогает быстрее получить ответ." icon={<PencilIcon size={28} />} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="panel grid gap-4 p-5 sm:grid-cols-[260px_1fr]">
            <Field label="Раздел">
              <select className="input" value={boardId ?? ''} onChange={(e) => setBoardId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">— выберите раздел —</option>
                {boards.map((b) => <option key={b.id} value={b.id}>{b.cat} / {b.name}{b.staffOnly ? ' (только администрация)' : ''}</option>)}
              </select>
            </Field>
            <Field label="Заголовок"><input className="input text-base font-semibold" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Коротко о главном" /></Field>
          </div>
          <Editor value={body} onChange={setBody} rows={14} placeholder="Текст темы. Используйте панель сверху: цвет, размер, спойлеры, картинки, видео…" />
          {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</p>}
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-primary" disabled={busy || !boardId || title.trim().length < 3 || !body.trim()} onClick={publish}>{busy ? 'Публикуем…' : 'Опубликовать тему'}</button>
            <button className="btn btn-ghost" disabled={busy || (!title.trim() && !body.trim())} onClick={saveDraft}>Сохранить черновик</button>
          </div>
        </div>

        <aside className="space-y-4">
          {drafts.length > 0 && (
            <div className="panel overflow-hidden"><h3 className="border-b border-white/[0.06] px-5 py-3.5 text-sm font-extrabold">Черновики</h3>
              <ul className="divide-y divide-white/[0.06] text-sm">{drafts.map((d) => (
                <li key={d.id} className="flex items-center gap-2 px-4 py-2.5"><button className="flex-1 truncate text-left text-sky hover:underline" onClick={() => { setDraftId(d.id); setTitle(d.title); setBody(d.body); setBoardId(d.boardId); }}>{d.title || '(без названия)'}</button>
                  <button className="text-xs text-mute hover:text-err" onClick={async () => { await api(`/forum/drafts/${d.id}`, { token, method: 'DELETE' }); setDrafts(drafts.filter((x) => x.id !== d.id)); if (draftId === d.id) setDraftId(null); }}>удалить</button></li>
              ))}</ul></div>
          )}
          <div className="panel overflow-hidden"><h3 className="border-b border-white/[0.06] px-5 py-3.5 text-sm font-extrabold">Шпаргалка по оформлению</h3>
            <ul className="divide-y divide-white/[0.06]">{TIPS.map(([code, what]) => (
              <li key={what} className="px-4 py-2.5"><p className="text-xs text-mute">{what}</p><code className="mt-0.5 block break-all font-mono text-[11px] text-sky">{code}</code></li>
            ))}</ul></div>
        </aside>
      </div>
    </div>
  );
}

export default function NewTopicPage() { return <Suspense fallback={<div className="panel h-48 animate-pulse" />}><NewTopic /></Suspense>; }
