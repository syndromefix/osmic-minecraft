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
    <div className="mx-auto max-w-md">
      <BrandImage src={BRAND.mascotAvatar} alt="OSI" className="mx-auto mb-4 h-24 w-24 rounded-2xl object-cover" />
      <form onSubmit={submit} className="rise panel space-y-4 p-6" noValidate>
        <h1 className="text-2xl font-bold">{accounts.length > 0 ? 'Добавить аккаунт' : 'Вход'}</h1>
        {accounts.length > 0 && <p className="text-sm text-mute">Войдите в другой аккаунт — со своей почтой и паролем. Аккаунты не объединяются.</p>}
        <Field label="Электронная почта">
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Пароль">
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {error && <p role="alert" className="rounded-lg border border-err/40 bg-err/10 px-3 py-2 text-sm text-err">{error}</p>}
        {needVerify && <Link href={`/register?verify=${encodeURIComponent(email)}`} className="block text-sm text-sky hover:underline">Ввести код подтверждения</Link>}
        <button className="btn btn-primary w-full" disabled={busy || !email || !password}>{busy ? 'Входим…' : 'Войти'}</button>
        <p className="text-center text-sm"><Link href="/forgot-password" className="text-mute hover:text-sky hover:underline">Забыли пароль?</Link></p>
        <p className="text-center text-sm text-mute">Нет аккаунта? <Link href="/register" className="text-sky hover:underline">Зарегистрироваться</Link></p>
      </form>
    </div>
  );
}
