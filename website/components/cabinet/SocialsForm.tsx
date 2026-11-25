'use client';
import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError, Socials } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { CardTitle, Notice } from '../ui';
import { ArrowRightIcon, CheckIcon, LinkIcon } from '../Icons';
import { Network, SOCIALS, SocialBadge } from '../Socials';

const NETWORKS: Network[] = ['vk', 'telegram'];

/** Имя профиля из того, что ввёл игрок (имя, @имя или ссылка): только для показа в окне подтверждения. Окончательно проверяет сервер. */
function preview(network: Network, raw: string): string {
  let s = raw.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  s = network === 'vk' ? s.replace(/^(m\.)?vk\.(com|ru)\//i, '') : s.replace(/^(t|telegram)\.me\//i, '');
  return s.replace(/^@/, '').split(/[/?]/)[0];
}

type Change = { network: Network; handle: string };   // handle пустой = отвязать

/** Привязка профиля к соцсетям. Перед сохранением показывается окно подтверждения со ссылкой для проверки. */
export function SocialsForm() {
  const { active } = useAccounts();
  const token = active?.token;
  const [saved, setSaved] = useState<Socials | null>(null);
  const [form, setForm] = useState<Socials>({ vk: '', telegram: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Change[] | null>(null);

  useEffect(() => {
    if (!token) return;
    api<Socials>('/me/socials', { token }).then((d) => { setSaved(d); setForm(d); }).catch((e: ApiError) => setMsg({ ok: false, text: e.message }));
  }, [token]);

  useEffect(() => {
    if (!confirm) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setConfirm(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirm]);

  if (!active) return null;
  const changes: Change[] = saved ? NETWORKS.map((n) => ({ network: n, handle: preview(n, form[n]) })).filter((c) => c.handle !== saved[c.network]) : [];

  function ask(e: FormEvent) {
    e.preventDefault();
    if (busy || changes.length === 0) return;
    setMsg(null);
    setConfirm(changes);
  }

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const d = await api<Socials>('/me/socials', { token, method: 'PUT', body: form });
      setSaved(d); setForm(d);
      setMsg({ ok: true, text: 'Соцсети сохранены' });
    } catch (err) { setMsg({ ok: false, text: (err as ApiError).message }); }
    finally { setBusy(false); setConfirm(null); }
  }

  return (
    <>
      <form onSubmit={ask} className="panel space-y-5 p-6" noValidate>
        <CardTitle icon={<LinkIcon size={18} />}>Соцсети</CardTitle>
        <p className="-mt-2 text-xs text-mute">В публичном профиле появятся кнопки VK и TG. Можно указать имя, @имя или ссылку целиком. Один профиль соцсети привязывается только к одному аккаунту.</p>
        <div className="space-y-3">
          {NETWORKS.map((n) => {
            const s = SOCIALS[n];
            const linked = !!saved?.[n] && saved[n] === form[n];
            return (
              <div key={n} className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 ring-1 ring-accent/20"><SocialBadge network={n} size={24} /></span>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2 text-xs">
                    <span className="font-semibold text-ink/90">{s.label}</span>
                    {linked && <span className="inline-flex items-center gap-1 rounded-full bg-ok/12 px-2 py-0.5 font-semibold text-ok"><CheckIcon size={11} />привязано</span>}
                  </div>
                  <div className="flex items-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] transition focus-within:border-accent/80 focus-within:ring-4 focus-within:ring-accent/15">
                    <span className="select-none pl-3.5 text-sm text-mute">{s.prefix}</span>
                    <input className="w-full bg-transparent py-2.5 pl-0.5 pr-3.5 text-sm outline-none placeholder:text-mute/60" maxLength={200} value={form[n]} placeholder={s.placeholder}
                      onChange={(e) => setForm({ ...form, [n]: e.target.value })} aria-label={`${s.label}: имя профиля`} autoComplete="off" spellCheck={false} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {msg && <Notice ok={msg.ok}>{msg.text}</Notice>}
        <button className="btn btn-primary" disabled={busy || changes.length === 0}>Сохранить</button>
      </form>

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => !busy && setConfirm(null)}>
          <div role="dialog" aria-modal="true" aria-label="Подтверждение привязки" onClick={(e) => e.stopPropagation()}
            className="rise w-full max-w-md space-y-5 rounded-3xl border border-white/10 bg-card p-6 shadow-[0_40px_100px_-30px_rgba(0,0,0,.9)]">
            <h3 className="text-xl font-extrabold tracking-tight">{confirm.every((c) => !c.handle) ? 'Отвязать соцсети?' : 'Подтвердите привязку'}</h3>
            <ul className="space-y-2.5">
              {confirm.map((c) => {
                const s = SOCIALS[c.network];
                return (
                  <li key={c.network} className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 ring-1 ring-accent/20"><SocialBadge network={c.network} size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-mute">{s.label} · {c.handle ? 'привязать' : 'отвязать'}</p>
                      <p className="truncate text-sm font-semibold">{c.handle ? `${s.prefix}${c.handle}` : `${s.prefix}${saved?.[c.network] ?? ''}`}</p>
                    </div>
                    {c.handle && (
                      <a href={`https://${s.prefix}${c.handle}`} target="_blank" rel="noopener noreferrer nofollow"
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-sky transition hover:gap-1.5">Проверить<ArrowRightIcon size={13} /></a>
                    )}
                  </li>
                );
              })}
            </ul>
            {confirm.some((c) => c.handle) && <p className="text-xs text-mute">Откройте ссылку и убедитесь, что это ваш профиль: он станет виден всем в вашем публичном профиле.</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirm(null)}>Отмена</button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={save} autoFocus>{busy ? 'Сохраняем…' : confirm.every((c) => !c.handle) ? 'Отвязать' : 'Привязать'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
