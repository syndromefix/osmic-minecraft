'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, ForumHome, ForumPost, TopicPage } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '@/components/PlayerHead';
import { RankBadge, RankNick } from '@/components/NickName';
import { RichText } from '@/components/RichText';
import { Editor } from '@/components/forum/Editor';
import { Pagination } from '@/components/Pagination';
import { fmtDate, fmtDateTime } from '@/components/profile/format';

const REACTIONS: [string, string][] = [['like', '👍'], ['love', '❤️'], ['laugh', '😂'], ['wow', '😮']];

export default function TopicView() {
  const { id } = useParams<{ id: string }>();
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [page, setPage] = useState(0);
  const [data, setData] = useState<TopicPage | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reply, setReply] = useState('');
  const [quote, setQuote] = useState<ForumPost | null>(null);
  const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p = page) => {
    try { setData(await api<TopicPage>(`/forum/topics/${id}?page=${p}`, { token })); setError(null); } catch (e) { setError(e as ApiError); }
  }, [id, page, token]);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  useEffect(() => {   // переход по якорю #post-N после загрузки
    if (data && window.location.hash.startsWith('#post-')) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [data]);

  async function act(fn: () => Promise<unknown>, ok?: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { await fn(); await load(); if (ok) setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(false); }
  }

  async function sendReply() {
    if (busy || !reply.trim()) return;
    setBusy(true); setMsg(null);
    try {
      await api(`/forum/topics/${id}/posts`, { token, body: { body: reply, quotePostId: quote?.id ?? null } });
      setReply(''); setQuote(null);
      const fresh = await api<TopicPage>(`/forum/topics/${id}?page=0`, { token });   // чтобы узнать число страниц
      const last = Math.max(0, Math.ceil(fresh.posts.total / fresh.posts.size) - 1);
      setPage(last);
      setData(last === 0 ? fresh : await api<TopicPage>(`/forum/topics/${id}?page=${last}`, { token }));
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(false); }
  }

  async function modMove() {
    const home = await api<ForumHome>('/forum');
    const list = home.categories.flatMap((c) => c.boards.map((b) => `${b.id}: ${c.name} / ${b.name}`)).join('\n');
    const v = window.prompt(`Введите номер раздела для переноса:\n${list}`);
    const n = v ? parseInt(v, 10) : NaN;
    if (!Number.isNaN(n)) act(() => api(`/forum/topics/${id}/move`, { token, body: { boardId: n } }), 'Тема перенесена');
  }

  if (error) return <div className="panel p-8 text-center">{error.status === 404 ? 'Тема не найдена' : error.message}<div className="mt-3"><Link href="/forum" className="btn btn-ghost">К форуму</Link></div></div>;
  if (!data) return <div className="panel h-48 animate-pulse" />;

  const mod = data.canModerate;
  return (
    <div className="space-y-4">
      <nav className="text-sm text-mute"><Link href="/forum" className="hover:underline">Форум</Link> / <Link href={`/forum/board/${data.boardId}`} className="hover:underline">{data.boardName}</Link></nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="text-2xl font-extrabold">{data.pinned && '📌 '}{data.closed && '🔒 '}{data.title}</h1><p className="text-xs text-mute">{data.views} просмотров · создана {fmtDateTime(data.createdAt)}</p></div>
        <div className="flex flex-wrap gap-2">
          {token && <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/topics/${id}/subscribe`, { token, method: data.subscribed ? 'DELETE' : 'POST', ...(data.subscribed ? {} : { body: {} }) }), data.subscribed ? 'Подписка отменена' : 'Вы подписаны на тему')}>{data.subscribed ? '🔕 Отписаться' : '🔔 Подписаться'}</button>}
          {mod && <>
            <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/topics/${id}/pin`, { token, body: { value: !data.pinned } }))}>{data.pinned ? 'Открепить' : 'Закрепить'}</button>
            <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/topics/${id}/close`, { token, body: { value: !data.closed } }))}>{data.closed ? 'Открыть' : 'Закрыть'}</button>
            <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={modMove}>Перенести</button>
            <button className="btn btn-ghost !py-1.5 !text-xs text-err" disabled={busy} onClick={() => window.confirm('Удалить тему целиком?') && act(() => api(`/forum/topics/${id}`, { token, method: 'DELETE' }).then(() => { window.location.href = `/forum/board/${data.boardId}`; }))}>Удалить тему</button>
          </>}
        </div>
      </div>
      {msg && <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-err/40 bg-err/10 text-err'}`}>{msg.text}</p>}

      <div className="space-y-3">
        {data.posts.items.map((p) => (
          <article key={p.id} id={`post-${p.id}`} className="panel grid gap-4 p-4 sm:grid-cols-[170px_1fr]">
            <aside className="flex items-center gap-3 sm:flex-col sm:items-center sm:gap-1 sm:text-center">
              <PlayerHead nick={p.author.nickname} skinVersion={p.author.skinVersion} size={64} />
              <div><Link href={`/player/${p.author.nickname}`} className="font-bold hover:underline"><RankNick nick={p.author.nickname} rank={p.author.rank} /></Link>
                <div className="mt-1"><RankBadge rank={p.author.rank} className="!px-2 !py-0.5 !text-[11px]" /></div>
                <p className="mt-1 text-[11px] text-mute">с {fmtDate(p.author.registeredAt)} · {p.author.postCount} сообщ.</p></div>
            </aside>
            <div className="min-w-0">
              <p className="mb-2 text-xs text-mute">{fmtDateTime(p.createdAt)}{p.editedAt && ` · изменено ${fmtDateTime(p.editedAt)}`}</p>
              {p.deleted ? <p className="text-sm italic text-mute">Сообщение удалено.</p> : editing?.id === p.id ? (
                <div className="space-y-2"><Editor value={editing.body} onChange={(v) => setEditing({ id: p.id, body: v })} rows={6} />
                  <div className="flex gap-2"><button className="btn btn-primary !py-1.5 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/posts/${p.id}`, { token, method: 'PUT', body: { body: editing.body } }).then(() => setEditing(null)), 'Сохранено')}>Сохранить</button>
                    <button className="btn btn-ghost !py-1.5 !text-xs" onClick={() => setEditing(null)}>Отмена</button></div></div>
              ) : (<>
                {p.quote && <a href={`#post-${p.quote.id}`} className="mb-2 block rounded-lg border-l-2 border-accent bg-bg2 p-2 text-xs text-mute"><b className="text-ink">{p.quote.author}</b>: {p.quote.excerpt}</a>}
                <RichText text={p.body} />
              </>)}
              {!p.deleted && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-xs">
                  {REACTIONS.map(([k, e]) => (
                    <button key={k} disabled={!token || busy} onClick={() => act(() => api(`/forum/posts/${p.id}/react`, { token, body: { kind: p.myReaction === k ? null : k } }))}
                      className={`rounded-full border px-2 py-0.5 transition ${p.myReaction === k ? 'border-accent bg-accent/15' : 'border-line hover:bg-card2'}`}>{e} {p.reactions[k] ?? 0}</button>
                  ))}
                  <span className="flex-1" />
                  {token && data.canReply && <button className="text-mute hover:text-ink" onClick={() => { setQuote(p); document.getElementById('reply-box')?.scrollIntoView({ behavior: 'smooth' }); }}>Цитировать</button>}
                  {p.canEdit && <button className="text-mute hover:text-ink" onClick={() => setEditing({ id: p.id, body: p.body })}>Изменить</button>}
                  {p.canDelete && <button className="text-mute hover:text-err" onClick={() => window.confirm('Удалить сообщение?') && act(() => api(`/forum/posts/${p.id}`, { token, method: 'DELETE' }))}>Удалить</button>}
                  {token && <button className="text-mute hover:text-err" onClick={() => { const r = window.prompt('Причина жалобы:'); if (r) act(() => api(`/forum/posts/${p.id}/report`, { token, body: { reason: r } }), 'Жалоба отправлена'); }}>Пожаловаться</button>}
                  {mod && <>
                    <button className="text-mute hover:text-ink" onClick={() => { const r = window.prompt(`Предупреждение для ${p.author.nickname}. Причина:`); if (r) act(() => api(`/forum/users/${encodeURIComponent(p.author.nickname)}/warn`, { token, body: { reason: r } }), 'Предупреждение выдано'); }}>Предупредить</button>
                    <button className="text-mute hover:text-err" onClick={() => { const r = window.prompt(`Блокировка ${p.author.nickname} на форуме. Причина:`); if (!r) return; const d = window.prompt('На сколько дней? (пусто = бессрочно)'); act(() => api(`/forum/users/${encodeURIComponent(p.author.nickname)}/block`, { token, body: { days: d ? parseInt(d, 10) : null, reason: r } }), 'Пользователь заблокирован на форуме'); }}>Заблокировать</button>
                  </>}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
      <Pagination page={page} total={data.posts.total} size={data.posts.size} onChange={(p) => { setPage(p); }} />

      <section id="reply-box" className="panel space-y-3 p-4">
        {!token ? <p className="text-sm text-mute"><Link href="/login" className="text-sky hover:underline">Войдите</Link>, чтобы ответить.</p>
          : !data.canReply ? <p className="text-sm text-mute">🔒 Тема закрыта.</p> : (<>
            <h2 className="font-bold">Ответить</h2>
            {quote && <div className="flex items-start gap-2 rounded-lg border-l-2 border-accent bg-bg2 p-2 text-xs"><span className="flex-1 text-mute">Цитата: <b className="text-ink">{quote.author.nickname}</b>: {quote.body.slice(0, 140)}</span><button onClick={() => setQuote(null)} className="text-mute hover:text-err">✕</button></div>}
            <Editor value={reply} onChange={setReply} rows={6} placeholder="Ваше сообщение. Чтобы упомянуть игрока, напишите @ник" />
            <button className="btn btn-primary" disabled={busy || !reply.trim()} onClick={sendReply}>{busy ? 'Отправляем…' : 'Отправить'}</button>
          </>)}
      </section>
    </div>
  );
}
