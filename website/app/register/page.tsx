'use client';
import { Suspense, useEffect, useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { Field } from '@/components/Field';
import { BrandImage } from '@/components/BrandImage';
import { BRAND } from '@/lib/brand';

const NICK = /^[A-Za-z0-9_]{3,16}$/;

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const verifyEmail = params.get('verify');

  const [step, setStep] = useState<'form' | 'code'>(verifyEmail ? 'code' : 'form');
  const [email, setEmail] = useState(verifyEmail ?? '');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const nickErr = nickname && !NICK.test(nickname) ? '3–16 символов: латиница, цифры, _' : '';
  const passErr = password && (password.length < 8 || password.length > 72) ? 'От 8 до 72 символов' : '';
  const formOk = email.includes('@') && NICK.test(nickname) && password.length >= 8 && password.length <= 72;

  async function register(e: FormEvent) {
    e.preventDefault();
    if (busy || !formOk) return;
    setError(''); setBusy(true);
    try {
      await api('/auth/register', { body: { email: email.trim(), nickname, password } });
      setStep('code'); setCooldown(60);
    } catch (err) { setError((err as ApiError).message); }
    finally { setBusy(false); }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy || code.length !== 6) return;
    setError(''); setBusy(true);
    try {
      await api('/auth/verify-email', { body: { email: email.trim(), code } });
      router.push('/login');
    } catch (err) { setError((err as ApiError).message); }
    finally { setBusy(false); }
  }

  async function resend() {
    if (cooldown > 0) return;
    setError(''); setInfo('');
    try {
      await api('/auth/resend-code', { body: { email: email.trim() } });
      setInfo('Если аккаунт ожидает подтверждения, новый код отправлен.');
      setCooldown(60);
    } catch (err) { setError((err as ApiError).message); }
  }

  if (step === 'code') {
    return (
      <form onSubmit={verify} className="rise panel space-y-5 p-7 sm:p-8" noValidate>
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Подтверждение почты</h1>
        <p className="text-sm text-mute">Мы отправили 6-значный код на <b className="text-ink">{email}</b>. Он действует 10 минут.</p>
        <Field label="Код из письма">
          <input className="input tracking-[0.5em] text-center text-lg" inputMode="numeric" maxLength={6} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
        </Field>
        {error && <p role="alert" className="rounded-xl border border-err/30 bg-err/10 px-3.5 py-2.5 text-sm text-err">{error}</p>}
        {info && <p className="text-sm text-ok">{info}</p>}
        <button className="btn btn-primary w-full !py-3" disabled={busy || code.length !== 6}>{busy ? 'Проверяем…' : 'Подтвердить'}</button>
        <button type="button" onClick={resend} disabled={cooldown > 0} className="btn btn-ghost w-full">
          {cooldown > 0 ? `Отправить код повторно (${cooldown} с)` : 'Отправить код повторно'}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={register} className="rise panel space-y-5 p-7 sm:p-8" noValidate>
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Регистрация</h1>
      <Field label="Электронная почта"><input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Никнейм" error={nickErr}><input className="input" autoComplete="username" value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={16} /></Field>
      <Field label="Пароль" error={passErr}><input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      {error && <p role="alert" className="rounded-xl border border-err/30 bg-err/10 px-3.5 py-2.5 text-sm text-err">{error}</p>}
      <button className="btn btn-primary w-full !py-3" disabled={busy || !formOk}>{busy ? 'Создаём…' : 'Зарегистрироваться'}</button>
      <p className="text-center text-sm text-mute">Уже есть аккаунт? <Link href="/login" className="text-sky hover:underline">Войти</Link></p>
    </form>
  );
}

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md py-4 sm:py-8">
      <BrandImage src={BRAND.mascotAvatar} alt="OSI" className="mx-auto mb-5 h-20 w-20 rounded-3xl object-cover shadow-glow ring-1 ring-white/10" />
      <Suspense fallback={<div className="panel h-64 animate-pulse" />}>
        <RegisterForm />
      </Suspense>
    </div>
  );
}
