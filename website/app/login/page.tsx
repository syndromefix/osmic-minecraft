'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { api, ApiError, LoginResponse } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Field } from '@/components/Field';
import { BrandImage } from '@/components/BrandImage';
import { BRAND } from '@/lib/brand';

export default function LoginPage() {
  const router = useRouter();
  const { addAccount, accounts } = useAccounts();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [needVerify, setNeedVerify] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(''); setNeedVerify(false); setBusy(true);
    try {
      const r = await api<LoginResponse>('/auth/login', { body: { email: email.trim(), password } });
      addAccount(r.token, r.account);
      router.push('/cabinet');
    } catch (err) {
      const ae = err as ApiError;
      setNeedVerify(ae.code === 'email_not_verified');
      setError(ae.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-4 sm:py-8">
      <BrandImage src={BRAND.mascotAvatar} alt="OSI" className="mx-auto mb-5 h-20 w-20 rounded-3xl object-cover shadow-glow ring-1 ring-white/10" />
      <form onSubmit={submit} className="rise panel space-y-5 p-7 shadow-[0_30px_80px_-30px_rgba(139,92,246,.45)] sm:p-8" noValidate>
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{accounts.length > 0 ? 'Добавить аккаунт' : 'Вход'}</h1>
        {accounts.length > 0 && <p className="text-sm text-mute">Войдите в другой аккаунт — со своей почтой и паролем. Аккаунты не объединяются.</p>}
        <Field label="Электронная почта">
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Пароль">
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {error && <p role="alert" className="rounded-xl border border-err/30 bg-err/10 px-3.5 py-2.5 text-sm text-err">{error}</p>}
        {needVerify && <Link href={`/register?verify=${encodeURIComponent(email)}`} className="block text-sm text-sky hover:underline">Ввести код подтверждения</Link>}
        <button className="btn btn-primary w-full !py-3" disabled={busy || !email || !password}>{busy ? 'Входим…' : 'Войти'}</button>
        <p className="text-center text-sm"><Link href="/forgot-password" className="text-mute hover:text-sky hover:underline">Забыли пароль?</Link></p>
        <p className="text-center text-sm text-mute">Нет аккаунта? <Link href="/register" className="text-sky hover:underline">Зарегистрироваться</Link></p>
      </form>
    </div>
  );
}
