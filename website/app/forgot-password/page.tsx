'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Field } from '@/components/Field';

export default function ForgotPassword() {
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  // bcrypt учитывает только первые 72 байта; то же правило на сервере — NewPassword.
  const pwErr = new TextEncoder().encode(pw).length > 72 ? 'Не больше 72 байт: 72 латинских символа или 36 русских букв' : '';

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try { await api('/auth/forgot-password', { body: { email: email.trim() } }); setStep('reset'); }
    catch (err) { setError((err as ApiError).message); } finally { setBusy(false); }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    if (busy || pwErr) return;
    if (pw !== pw2) { setError('Пароли не совпадают'); return; }
    setBusy(true); setError('');
    try { await api('/auth/reset-password', { body: { email: email.trim(), code, password: pw } }); router.push('/login'); }
    catch (err) { setError((err as ApiError).message); setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-md py-4 sm:py-8">
      {step === 'email' ? (
        <form onSubmit={sendCode} className="rise panel space-y-5 p-7 sm:p-8" noValidate>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Восстановление пароля</h1>
          <p className="text-sm text-mute">Введите почту аккаунта: мы отправим код для смены пароля.</p>
          <Field label="Электронная почта"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {error && <p role="alert" className="rounded-xl border border-err/30 bg-err/10 px-3.5 py-2.5 text-sm text-err">{error}</p>}
          <button className="btn btn-primary w-full !py-3" disabled={busy || !email.includes('@')}>{busy ? 'Отправляем…' : 'Отправить код'}</button>
          <p className="text-center text-sm"><Link href="/login" className="text-sky hover:underline">Вернуться ко входу</Link></p>
        </form>
      ) : (
        <form onSubmit={reset} className="rise panel space-y-5 p-7 sm:p-8" noValidate>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Новый пароль</h1>
          <p className="text-sm text-mute">Если аккаунт с почтой <b className="text-ink">{email}</b> существует, на неё отправлен код (действует 15 минут).</p>
          <Field label="Код из письма"><input className="input text-center tracking-[0.5em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Новый пароль (от 8 символов)" error={pwErr}><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Field label="Повторите пароль"><input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
          {error && <p role="alert" className="rounded-xl border border-err/30 bg-err/10 px-3.5 py-2.5 text-sm text-err">{error}</p>}
          <button className="btn btn-primary w-full !py-3" disabled={busy || code.length !== 6 || pw.length < 8 || !!pwErr}>{busy ? 'Сохраняем…' : 'Сменить пароль'}</button>
          <p className="text-xs text-mute">После смены пароля нужно войти заново на всех устройствах.</p>
        </form>
      )}
    </div>
  );
}
