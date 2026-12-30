'use client';
import { FormEvent, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Field } from '../Field';
import { CardTitle } from '../ui';
import { ShieldIcon } from '../Icons';

type M = { ok: boolean; text: string } | null;

/** Безопасность: смена пароля (остальные сессии завершаются) и смена почты с подтверждением кодом на НОВУЮ почту. */
export function SecurityForm() {
  const { active, refresh } = useAccounts();
  const token = active?.token;
  const [cur, setCur] = useState(''); const [nw, setNw] = useState(''); const [nw2, setNw2] = useState('');
  const [pwMsg, setPwMsg] = useState<M>(null); const [pwBusy, setPwBusy] = useState(false);
  const [newEmail, setNewEmail] = useState(''); const [emailPw, setEmailPw] = useState(''); const [code, setCode] = useState('');
  const [emailStep, setEmailStep] = useState<'form' | 'code'>('form');
  const [emMsg, setEmMsg] = useState<M>(null); const [emBusy, setEmBusy] = useState(false);
  // bcrypt учитывает только первые 72 байта; то же правило на сервере — NewPassword.
  const nwErr = new TextEncoder().encode(nw).length > 72 ? 'Не больше 72 байт: 72 латинских символа или 36 русских букв' : '';
  if (!active) return null;

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (pwBusy || nwErr) return;
    if (nw !== nw2) { setPwMsg({ ok: false, text: 'Новые пароли не совпадают' }); return; }
    setPwBusy(true); setPwMsg(null);
    try { await api('/me/security/password', { token, body: { currentPassword: cur, newPassword: nw } }); setCur(''); setNw(''); setNw2(''); setPwMsg({ ok: true, text: 'Пароль изменён. На других устройствах нужно войти заново.' }); }
    catch (err) { setPwMsg({ ok: false, text: (err as ApiError).message }); } finally { setPwBusy(false); }
  }

  async function requestEmail(e: FormEvent) {
    e.preventDefault();
    if (emBusy) return;
    setEmBusy(true); setEmMsg(null);
    try { await api('/me/security/email', { token, body: { newEmail: newEmail.trim(), password: emailPw } }); setEmailStep('code'); setEmMsg({ ok: true, text: 'Код отправлен на новую почту.' }); }
    catch (err) { setEmMsg({ ok: false, text: (err as ApiError).message }); } finally { setEmBusy(false); }
  }

  async function confirmEmail(e: FormEvent) {
    e.preventDefault();
    if (emBusy) return;
    setEmBusy(true); setEmMsg(null);
    try { await api('/me/security/email/confirm', { token, body: { code } }); await refresh(); setEmailStep('form'); setNewEmail(''); setEmailPw(''); setCode(''); setEmMsg({ ok: true, text: 'Почта изменена.' }); }
    catch (err) { setEmMsg({ ok: false, text: (err as ApiError).message }); } finally { setEmBusy(false); }
  }

  const note = (m: M) => m && <p role="status" className={`text-sm ${m.ok ? 'text-ok' : 'text-err'}`}>{m.text}</p>;
  return (
    <div className="panel space-y-6 p-6">
      <CardTitle icon={<ShieldIcon size={18} />}>Безопасность</CardTitle>
      <form onSubmit={changePassword} className="space-y-3" noValidate>
        <h3 className="card-sub">Смена пароля</h3>
        <Field label="Текущий пароль"><input className="input" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label="Новый пароль (от 8 символов)" error={nwErr}><input className="input" type="password" autoComplete="new-password" value={nw} onChange={(e) => setNw(e.target.value)} /></Field>
        <Field label="Повторите новый пароль"><input className="input" type="password" autoComplete="new-password" value={nw2} onChange={(e) => setNw2(e.target.value)} /></Field>
        <button className="btn btn-primary" disabled={pwBusy || !cur || nw.length < 8 || !!nwErr}>Сменить пароль</button>{note(pwMsg)}
      </form>
      {emailStep === 'form' ? (
        <form onSubmit={requestEmail} className="space-y-3" noValidate>
          <h3 className="card-sub">Смена почты</h3>
          <p className="text-xs text-mute">Текущая почта: {active.me.email}. Код подтверждения придёт на новый адрес.</p>
          <Field label="Новая почта"><input className="input" type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} /></Field>
          <Field label="Пароль для подтверждения"><input className="input" type="password" autoComplete="current-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} /></Field>
          <button className="btn btn-primary" disabled={emBusy || !newEmail.includes('@') || !emailPw}>Отправить код</button>{note(emMsg)}
        </form>
      ) : (
        <form onSubmit={confirmEmail} className="space-y-3" noValidate>
          <h3 className="card-sub">Подтверждение новой почты</h3>
          <Field label={`Код из письма (${newEmail})`}><input className="input text-center tracking-[0.5em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></Field>
          <div className="flex gap-2"><button className="btn btn-primary" disabled={emBusy || code.length !== 6}>Подтвердить</button><button type="button" className="btn btn-ghost" onClick={() => { setEmailStep('form'); setEmMsg(null); }}>Назад</button></div>{note(emMsg)}
        </form>
      )}
    </div>
  );
}
