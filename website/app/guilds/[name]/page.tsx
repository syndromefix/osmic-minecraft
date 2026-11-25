'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, GuildDetail, guildImageUrl } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '@/components/PlayerHead';
import { RankNick } from '@/components/NickName';
import { CameraIcon, CrownIcon, PencilIcon, ShieldIcon, TrashIcon, UserIcon } from '@/components/Icons';
import { GuildAvatar, GuildLabel, readableColor } from '@/components/GuildLabel';
import { ImageCropper } from '@/components/ImageCropper';
import { RichText } from '@/components/RichText';
import { Editor } from '@/components/forum/Editor';

/** Роли гильдии: у каждой свой цвет по важности (золото → фиолетовый → голубой) и значок. */
const ROLE_STYLE: Record<string, { label: string; color: string; Icon: typeof CrownIcon; order: number }> = {
  leader: { label: 'Лидер', color: '#F5B83D', Icon: CrownIcon, order: 0 },
  officer: { label: 'Офицер', color: '#A78BFA', Icon: ShieldIcon, order: 1 },
  member: { label: 'Участник', color: '#62B6FF', Icon: UserIcon, order: 2 },
};
type Kind = 'avatar' | 'banner';
const CROP: Record<Kind, { aspect: number; w: number; h: number; max: number; title: string }> = {
  avatar: { aspect: 1, w: 512, h: 512, max: 512 * 1024, title: 'Аватар гильдии' },
  banner: { aspect: 15 / 4, w: 1500, h: 400, max: 1024 * 1024, title: 'Баннер гильдии' },
};

export default function GuildPage() {
  const params = useParams<{ name: string }>();
  const name = decodeURIComponent(params.name);
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [g, setG] = useState<GuildDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [inviteNick, setInviteNick] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [crop, setCrop] = useState<{ kind: Kind; file: File } | null>(null);
  const [editDesc, setEditDesc] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const kindRef = useRef<Kind>('avatar');

  const load = useCallback(async () => {
    try { setG(await api<GuildDetail>(`/guilds/${encodeURIComponent(name)}`, { token })); setError(''); setNotFound(false); }
    catch (e) { const ae = e as ApiError; if (ae.status === 404) setNotFound(true); else setError(ae.message); }
  }, [name, token]);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  async function run(path: string, method = 'POST', body: unknown = {}, ok = 'Готово', redirect?: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { await api(path, { token, method, ...(method !== 'DELETE' ? { body } : {}) });
      if (redirect) { window.location.href = redirect; return; }
      await load(); setMsg({ ok: true, text: ok }); }
    catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(false); }
  }

  function pick(kind: Kind) { kindRef.current = kind; fileRef.current?.click(); }

  async function saveImage(blob: Blob, fileName: string) {
    if (!crop) return;
    setBusy(true); setMsg(null);
    try {
      const form = new FormData(); form.append('file', blob, fileName);
      await api(`/guilds/mine/${crop.kind}`, { token, method: 'PUT', form });
      setCrop(null); await load();
      setMsg({ ok: true, text: crop.kind === 'avatar' ? 'Аватар обновлён' : 'Баннер обновлён' });
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(false); }
  }

  if (!ready || (!g && !notFound && !error)) return <div className="panel h-56 animate-pulse" />;
  if (notFound) return <div className="panel p-8 text-center"><h1 className="text-2xl font-bold">Гильдия не найдена</h1><Link href="/guilds" className="btn btn-ghost mt-4">К списку гильдий</Link></div>;
  if (!g) return <div className="panel p-8 text-center text-err">{error}</div>;

  const my = g.viewer?.myRole ?? null;
  const canManage = my === 'leader', canInvite = my === 'leader' || my === 'officer';
  const c = readableColor(g.color);

  /** Круглая кнопка загрузки, появляется при наведении (на телефоне видна всегда). */
  const HoverBtn = ({ kind, label, className }: { kind: Kind; label: string; className: string }) => (
    <div className={`absolute z-10 flex gap-1.5 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 ${className}`}>
      <button type="button" title={label} aria-label={label} disabled={busy} onClick={() => pick(kind)}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-base text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-accent"><CameraIcon size={18} /></button>
      {(kind === 'avatar' ? g.avatarVersion : g.bannerVersion) != null && (
        <button type="button" title="Убрать картинку" aria-label="Убрать картинку" disabled={busy} onClick={() => window.confirm('Убрать картинку?') && run(`/guilds/mine/${kind}`, 'DELETE', undefined, 'Картинка убрана')}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-sm text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-err"><TrashIcon size={16} /></button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setCrop({ kind: kindRef.current, file: f }); }} />
      {crop && <ImageCropper file={crop.file} aspect={CROP[crop.kind].aspect} outW={CROP[crop.kind].w} outH={CROP[crop.kind].h} maxBytes={CROP[crop.kind].max} title={CROP[crop.kind].title}
        busy={busy} onCancel={() => setCrop(null)} onSave={saveImage} />}

      <section className="rise panel overflow-hidden !rounded-3xl">
        {/* баннер: при наведении у лидера появляется иконка загрузки */}
        <div className="group relative h-40 sm:h-56" style={g.bannerVersion == null ? { background: `linear-gradient(120deg, ${c}55, #151220 70%)` } : undefined}>
          {g.bannerVersion != null && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={guildImageUrl(g.name, 'banner', g.bannerVersion)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-card via-transparent to-transparent" aria-hidden />
          {canManage && <HoverBtn kind="banner" label="Изменить баннер" className="right-3 top-3" />}
        </div>
        <div className="relative flex flex-wrap items-end gap-5 px-6 pb-6">
          <div className="group relative -mt-14 rounded-2xl bg-card p-1 shadow-soft ring-1 ring-white/10">
            <GuildAvatar name={g.name} emblem={g.emblem} color={g.color} avatarVersion={g.avatarVersion} size={104} />
            {canManage && <HoverBtn kind="avatar" label="Изменить аватар" className="inset-0 items-center justify-center rounded-2xl bg-black/40" />}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl"><GuildLabel name={g.name} tag={g.tag} color={g.color} /></h1>
            <p className="mt-1 text-sm text-mute">Уровень {g.level} · {g.xp} опыта · основана {new Date(g.createdAt).toLocaleDateString('ru-RU')}</p>
          </div>
          <div className="grid grid-cols-3 divide-x divide-white/[0.07] rounded-2xl border border-white/[0.07] bg-black/20 py-3 text-center">
            <div className="px-5"><p className="text-2xl font-black tabular-nums">{g.totals.games}</p><p className="text-xs text-mute">игр</p></div>
            <div className="px-5"><p className="text-2xl font-black tabular-nums">{g.totals.wins}</p><p className="text-xs text-mute">побед</p></div>
            <div className="px-5"><p className="text-2xl font-black tabular-nums">{g.totals.kills}</p><p className="text-xs text-mute">убийств</p></div>
          </div>
        </div>
      </section>

      {msg && <p role="status" className={`rounded-xl border px-4 py-2.5 text-sm ${msg.ok ? 'border-ok/30 bg-ok/10 text-ok' : 'border-err/30 bg-err/10 text-err'}`}>{msg.text}</p>}

      {/* описание: цвет, размер, ссылки, списки, спойлеры (без картинок и видео) */}
      {(g.description || canManage) && (
        <section className="panel p-6">
          <div className="mb-3 flex items-center justify-between"><h2 className="card-title">О гильдии</h2>
            {canManage && editDesc === null && <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => setEditDesc(g.description)}><PencilIcon size={14} />Изменить описание</button>}</div>
          {editDesc !== null ? (
            <div className="space-y-3">
              <Editor value={editDesc} onChange={setEditDesc} rows={8} media={false} max={2000} placeholder="Расскажите о гильдии: цели, правила, как вступить…" />
              <div className="flex gap-2">
                <button className="btn btn-primary !py-2" disabled={busy} onClick={async () => { await run('/guilds/mine', 'PUT', { description: editDesc, emblem: g.emblem }, 'Описание сохранено'); setEditDesc(null); }}>Сохранить</button>
                <button className="btn btn-ghost !py-2" onClick={() => setEditDesc(null)}>Отмена</button>
              </div>
            </div>
          ) : g.description ? <RichText text={g.description} media={false} /> : <p className="text-sm text-mute">Описание пока не добавлено.</p>}
        </section>
      )}

      {g.viewer?.invited && !my && (
        <div className="panel flex items-center gap-3 border-accent/30 bg-accent/10 p-4"><span className="flex-1 text-sm">Вас пригласили в эту гильдию.</span>
          <button className="btn btn-primary" disabled={busy} onClick={() => run(`/guilds/invites/${encodeURIComponent(g.name)}/accept`, 'POST', {}, '', `/guilds/${encodeURIComponent(g.name)}`)}>Вступить</button></div>
      )}

      {my && (
        <div className="panel flex flex-wrap items-center gap-3 p-4">
          {canInvite && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (inviteNick.trim()) run(`/guilds/mine/invite/${encodeURIComponent(inviteNick.trim())}`, 'POST', {}, 'Приглашение отправлено').then(() => setInviteNick('')); }}>
              <input className="input !w-48 !py-1.5" placeholder="Никнейм игрока" value={inviteNick} onChange={(e) => setInviteNick(e.target.value)} />
              <button className="btn btn-primary !py-1.5 !text-xs" disabled={busy || !inviteNick.trim()}>Пригласить</button>
            </form>
          )}
          <span className="flex-1" />
          {!canManage && <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={() => window.confirm('Покинуть гильдию?') && run('/guilds/mine/leave', 'POST', {}, '', '/guilds')}>Покинуть</button>}
          {canManage && <button className="btn btn-ghost !py-1.5 !text-xs" disabled={busy} onClick={() => window.confirm('Распустить гильдию? Это необратимо.') && run('/guilds/mine', 'DELETE', undefined, '', '/guilds')}>Распустить гильдию</button>}
        </div>
      )}

      <section className="panel">
        <h2 className="card-title p-6 pb-3">Участники <span className="ml-1 text-sm font-normal text-mute">{g.members.length}</span></h2>
        <div className="grid grid-cols-2 gap-3 p-4 pt-2 sm:grid-cols-3 lg:grid-cols-4">
          {[...g.members].sort((x, y) => (ROLE_STYLE[x.role]?.order ?? 9) - (ROLE_STYLE[y.role]?.order ?? 9)).map((m) => {
            const rs = ROLE_STYLE[m.role] ?? ROLE_STYLE.member;
            const canAct = my && m.role !== 'leader' && (canManage || (my === 'officer' && m.role === 'member'));
            return (
              <div key={m.nickname} className="flex flex-col items-center rounded-2xl border bg-bg2 px-3 py-5 text-center transition hover:-translate-y-0.5"
                style={{ borderColor: m.role === 'member' ? '#2A2142' : `${rs.color}44` }}>
                <Link href={`/player/${m.nickname}`} className="group flex min-w-0 max-w-full flex-col items-center">
                  <PlayerHead nick={m.nickname} skinVersion={m.skinVersion} size={80} online={m.online} ring="#0F0B1A" />
                  <span className="mt-4 max-w-full truncate font-bold group-hover:underline"><RankNick nick={m.nickname} rank={m.rank} /></span>
                </Link>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold"
                  style={{ color: rs.color, borderColor: `${rs.color}55`, background: `${rs.color}1A` }}>
                  <rs.Icon size={13} />{rs.label}
                </span>
                {canAct && (
                  <div className="mt-3 flex flex-wrap justify-center gap-1">
                    {canManage && <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" disabled={busy} onClick={() => run(`/guilds/mine/role/${encodeURIComponent(m.nickname)}`, 'POST', { role: m.role === 'officer' ? 'member' : 'officer' }, 'Роль изменена')}>{m.role === 'officer' ? 'Снять офицера' : 'Сделать офицером'}</button>}
                    {canManage && <button className="btn btn-ghost !px-2 !py-1 !text-[11px]" disabled={busy} onClick={() => window.confirm(`Передать лидерство игроку ${m.nickname}?`) && run(`/guilds/mine/transfer/${encodeURIComponent(m.nickname)}`, 'POST', {}, 'Лидерство передано')}>Передать лидерство</button>}
                    <button className="btn btn-ghost !px-2 !py-1 !text-[11px] text-err" disabled={busy} onClick={() => window.confirm(`Исключить ${m.nickname}?`) && run(`/guilds/mine/kick/${encodeURIComponent(m.nickname)}`, 'POST', {}, 'Игрок исключён')}>Исключить</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
