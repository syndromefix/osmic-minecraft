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
import { Chip, ForumHero } from '@/components/forum/ForumHero';
import { BanIcon, BellIcon, BellOffIcon, ChatIcon, ClockIcon, EyeIcon, FlagIcon, LockIcon, PencilIcon, PinIcon, QuoteIcon, TrashIcon, WarnIcon } from '@/components/Icons';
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
    if (data && window.location.hash.startsWith('#post-')) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

  if (error) return <div className="panel p-10 text-center">{error.status === 404 ? 'Тема не найдена' : error.message}<div className="mt-3"><Link href="/forum" className="btn btn-ghost">К форуму</Link></div></div>;
  if (!data) return <div className="space-y-4"><div className="panel h-36 animate-pulse" /><div className="panel h-64 animate-pulse" /></div>;

  const mod = data.canModerate;
  return (
    <div className="space-y-5">
      <ForumHero crumbs={[{ label: 'Форум', href: '/forum' }, { label: data.boardName, href: `/forum/board/${data.boardId}` }, { label: 'Тема' }]}
        title={<>{data.pinned && <PinIcon size={26} className="mr-2 inline align-[-0.1em] text-accent" aria-label="Закреплена" />}{data.closed && <LockIcon size={26} className="mr-2 inline align-[-0.1em] text-mute" aria-label="Закрыта" />}{data.title}</>}
        chips={<><Chip><EyeIcon size={14} />{data.views} просмотров</Chip><Chip><ChatIcon size={14} />{Math.max(0, data.posts.total - 1)} ответов</Chip><Chip><ClockIcon size={14} />{fmtDateTime(data.createdAt)}</Chip></>}
        actions={<>
          {token && <button className="btn btn-ghost !py-2 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/topics/${id}/subscribe`, { token, method: data.subscribed ? 'DELETE' : 'POST', ...(data.subscribed ? {} : { body: {} }) }), data.subscribed ? 'Подписка отменена' : 'Вы подписаны на тему')}>{data.subscribed ? <><BellOffIcon size={15} />Отписаться</> : <><BellIcon size={15} />Подписаться</>}</button>}
          {mod && <>
            <button className="btn btn-ghost !py-2 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/topics/${id}/pin`, { token, body: { value: !data.pinned } }))}>{data.pinned ? 'Открепить' : 'Закрепить'}</button>
            <button className="btn btn-ghost !py-2 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/topics/${id}/close`, { token, body: { value: !data.closed } }))}>{data.closed ? 'Открыть' : 'Закрыть'}</button>
            <button className="btn btn-ghost !py-2 !text-xs" disabled={busy} onClick={modMove}>Перенести</button>
            <button className="btn btn-ghost !py-2 !text-xs text-err" disabled={busy} onClick={() => window.confirm('Удалить тему целиком?') && act(() => api(`/forum/topics/${id}`, { token, method: 'DELETE' }).then(() => { window.location.href = `/forum/board/${data.boardId}`; }))}>Удалить тему</button>
          </>}
        </>} />

      {msg && <p role="status" className={`rounded-xl border px-4 py-2.5 text-sm ${msg.ok ? 'border-ok/30 bg-ok/10 text-ok' : 'border-err/30 bg-err/10 text-err'}`}>{msg.text}</p>}

      <div className="space-y-4">
        {data.posts.items.map((p, idx) => {
          const isOp = page === 0 && idx === 0;
          const number = page * data.posts.size + idx + 1;
          return (
            <article key={p.id} id={`post-${p.id}`} className={`overflow-hidden rounded-2xl border bg-card/75 shadow-soft ${isOp ? 'border-accent/40' : 'border-white/[0.07]'}`}>
              <div className="grid sm:grid-cols-[200px_1fr]">
                <aside className="flex items-center gap-3 border-b border-white/[0.06] bg-black/20 p-4 sm:flex-col sm:items-center sm:gap-2 sm:border-b-0 sm:border-r sm:text-center">
                  <PlayerHead nick={p.author.nickname} skinVersion={p.author.skinVersion} size={80} />
                  <div className="min-w-0">
                    <Link href={`/player/${p.author.nickname}`} className="block truncate text-base font-extrabold hover:underline"><RankNick nick={p.author.nickname} rank={p.author.rank} /></Link>
                    <div className="mt-1"><RankBadge rank={p.author.rank} className="!px-2 !py-0.5 !text-[11px]" /></div>
                    <p className="mt-2 text-[11px] leading-snug text-mute">Регистрация: {fmtDate(p.author.registeredAt)}<br />Сообщений: {p.author.postCount}</p>
                  </div>
                </aside>
                <div className="flex min-w-0 flex-col p-5">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-mute">
                    {isOp && <span className="rounded-md bg-accent/20 px-2 py-0.5 text-[10px] font-bold uppercase text-accent">Автор темы</span>}
                    <span>{fmtDateTime(p.createdAt)}</span>{p.editedAt && <span>· изменено {fmtDateTime(p.editedAt)}</span>}
                    <span className="flex-1" />
                    <button className="transition hover:text-ink" title="Скопировать ссылку на сообщение" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/forum/topic/${id}#post-${p.id}`)}>#{number}</button>
                  </div>
                  <div className="flex-1">
                    {p.deleted ? <p className="text-sm italic text-mute">Сообщение удалено.</p> : editing?.id === p.id ? (
                      <div className="space-y-3"><Editor value={editing.body} onChange={(v) => setEditing({ id: p.id, body: v })} rows={8} />
                        <div className="flex gap-2"><button className="btn btn-primary !py-1.5 !text-xs" disabled={busy} onClick={() => act(() => api(`/forum/posts/${p.id}`, { token, method: 'PUT', body: { body: editing.body } }).then(() => setEditing(null)), 'Сохранено')}>Сохранить</button>
                          <button className="btn btn-ghost !py-1.5 !text-xs" onClick={() => setEditing(null)}>Отмена</button></div></div>
                    ) : (<>
                      {p.quote && <a href={`#post-${p.quote.id}`} className="mb-3 block rounded-xl border-l-4 border-accent/70 bg-white/[0.04] px-3 py-2 text-xs text-mute transition hover:bg-white/[0.04]"><b className="text-ink">{p.quote.author}</b> писал(а): {p.quote.excerpt}</a>}
                      <RichText text={p.body} />
                    </>)}
                  </div>
                  {!p.deleted && (
                    <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-3 text-xs">
                      {REACTIONS.map(([k, e]) => (
                        <button key={k} disabled={!token || busy} onClick={() => act(() => api(`/forum/posts/${p.id}/react`, { token, body: { kind: p.myReaction === k ? null : k } }))}
                          className={`rounded-full border px-2.5 py-1 transition ${p.myReaction === k ? 'border-accent bg-accent/20' : 'border-white/10 hover:border-accent/50 hover:bg-white/[0.06]'} disabled:opacity-60`}>{e} <span className="font-semibold tabular-nums">{p.reactions[k] ?? 0}</span></button>
                      ))}
                      <span className="flex-1" />
                      {token && data.canReply && <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-mute transition hover:bg-white/[0.04] hover:text-ink" onClick={() => { setQuote(p); document.getElementById('reply-box')?.scrollIntoView({ behavior: 'smooth' }); }}><QuoteIcon size={14} />Цитировать</button>}
                      {p.canEdit && <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-mute transition hover:bg-white/[0.04] hover:text-ink" onClick={() => setEditing({ id: p.id, body: p.body })}><PencilIcon size={14} />Изменить</button>}
                      {p.canDelete && <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-mute transition hover:bg-white/[0.04] hover:text-err" onClick={() => window.confirm('Удалить сообщение?') && act(() => api(`/forum/posts/${p.id}`, { token, method: 'DELETE' }))}><TrashIcon size={14} />Удалить</button>}
                      {token && <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-mute transition hover:bg-white/[0.04] hover:text-err" onClick={() => { const r = window.prompt('Причина жалобы:'); if (r) act(() => api(`/forum/posts/${p.id}/report`, { token, body: { reason: r } }), 'Жалоба отправлена'); }}><FlagIcon size={14} />Пожаловаться</button>}
                      {mod && <>
                        <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-mute transition hover:bg-white/[0.04] hover:text-ink" onClick={() => { const r = window.prompt(`Предупреждение для ${p.author.nickname}. Причина:`); if (r) act(() => api(`/forum/users/${encodeURIComponent(p.author.nickname)}/warn`, { token, body: { reason: r } }), 'Предупреждение выдано'); }}><WarnIcon size={14} />Предупредить</button>
                        <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-mute transition hover:bg-white/[0.04] hover:text-err" onClick={() => { const r = window.prompt(`Блокировка ${p.author.nickname} на форуме. Причина:`); if (!r) return; const d = window.prompt('На сколько дней? (пусто = бессрочно)'); act(() => api(`/forum/users/${encodeURIComponent(p.author.nickname)}/block`, { token, body: { days: d ? parseInt(d, 10) : null, reason: r } }), 'Пользователь заблокирован на форуме'); }}><BanIcon size={14} />Заблокировать</button>
                      </>}
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <Pagination page={page} total={data.posts.total} size={data.posts.size} onChange={(p) => { setPage(p); }} />

      <section id="reply-box" className="panel space-y-3 p-5 sm:p-6">
        {!token ? <p className="text-sm text-mute"><Link href="/login" className="text-sky hover:underline">Войдите</Link>, чтобы ответить.</p>
          : !data.canReply ? <p className="flex items-center gap-2 text-sm text-mute"><LockIcon size={16} />Тема закрыта.</p> : (<>
            <h2 className="text-lg font-extrabold">Ваш ответ</h2>
            {quote && <div className="flex items-start gap-2 rounded-xl border-l-4 border-accent bg-white/[0.04] p-3 text-xs"><span className="flex-1 text-mute">Цитата: <b className="text-ink">{quote.author.nickname}</b>: {quote.body.slice(0, 160)}</span><button onClick={() => setQuote(null)} className="text-mute hover:text-err" aria-label="Убрать цитату">✕</button></div>}
            <Editor value={reply} onChange={setReply} rows={7} placeholder="Ваше сообщение. Чтобы упомянуть игрока, напишите @ник" />
            <button className="btn btn-primary" disabled={busy || !reply.trim()} onClick={sendReply}>{busy ? 'Отправляем…' : 'Отправить ответ'}</button>
          </>)}
      </section>
    </div>
  );
}
