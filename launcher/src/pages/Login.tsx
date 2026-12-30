import { FormEvent, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import mascot from '../assets/mascot.png';
import logo from '../assets/logo.png';
import { api, errMsg } from '../lib/http';
import type { LoginResponse } from '../lib/types';
import { useAccounts } from '../lib/accounts';
import { useSettings } from '../lib/settings';
import { Spinner } from '../components/ui';

const EMAIL = /^[^@\s]{1,64}@(?:[\p{L}\p{N}-]+\.)+(?:\p{L}{2,}|xn--[\p{L}\p{N}-]+)$/u;

/**
 * Вход в аккаунт OSMIC (email + пароль, те же данные, что на сайте). Каждый аккаунт независим:
 * для «Добавить аккаунт» вводятся его собственные почта и пароль. Пароль нигде не сохраняется — только токен сессии в хранилище ОС.
 */
export function Login({ adding, onCancel }: { adding: boolean; onCancel?: () => void }) {
  const { addAccount } = useAccounts();
  const { s } = useSettings();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return setError('Введите корректный адрес почты');
    if (password.length < 8) return setError('Пароль: от 8 символов');
    setBusy(true); setError(null);
    try {
      const r = await api<LoginResponse>('/auth/login', { body: { email: email.trim(), password } });
      await addAccount(r.token, r.account);
      setPassword('');
    } catch (err) { setError(errMsg(err)); }
    finally { setBusy(false); }
  }

  const site = (path: string) => openUrl(`${s.siteUrl.replace(/\/+$/, '')}${path}`).catch(() => {});

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(55% 55% at 78% 20%, rgb(var(--c-accent) / .28), transparent 65%), radial-gradient(40% 40% at 10% 90%, rgb(var(--c-sky) / .12), transparent 65%)' }} />
      <img src={mascot} alt="" className="float pointer-events-none absolute -right-6 bottom-0 hidden h-[420px] w-[420px] object-contain opacity-90 lg:block" draggable={false} />
      <form onSubmit={submit} className="rise panel relative w-[400px] p-7" noValidate>
        <div className="mb-6 flex items-center gap-3">
          <img src={logo} alt="" className="h-11 w-11" draggable={false} />
          <div>
            <div className="eyebrow">OSMIC</div>
            <h1 className="text-2xl font-black">{adding ? 'Добавить аккаунт' : 'Вход в лаунчер'}</h1>
          </div>
        </div>
        <label className="mb-1 block text-xs font-bold text-mute">Почта</label>
        <input className="input mb-3" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <label className="mb-1 block text-xs font-bold text-mute">Пароль</label>
        <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        {error && <div role="alert" className="mt-3 rounded-xl border border-err/40 bg-err/10 px-3 py-2 text-xs font-semibold text-err">{error}</div>}
        <button className="btn btn-primary mt-5 w-full py-3" disabled={busy}>{busy ? <Spinner size={16} /> : null}{busy ? 'Входим…' : 'Войти'}</button>
        {adding && onCancel && <button type="button" className="btn btn-ghost mt-2 w-full" onClick={onCancel}>Отмена</button>}
        <div className="mt-5 flex items-center justify-between text-xs font-semibold">
          <button type="button" className="text-accent hover:underline" onClick={() => site('/register')}>Создать аккаунт на сайте</button>
          <button type="button" className="text-mute hover:text-ink" onClick={() => site('/forgot-password')}>Забыли пароль?</button>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-mute/80">Аккаунты OSMIC независимы: у каждого своя почта, баланс, друзья и привилегия. Пароль не сохраняется — лаунчер хранит только токен сессии в защищённом хранилище Windows.</p>
      </form>
    </div>
  );
}
