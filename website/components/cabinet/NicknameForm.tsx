'use client';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError, NicknameInfo } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Orbit } from '../Orbit';

const NICK = /^[A-Za-z0-9_]{3,16}$/;

export function NicknameForm() {
  const { active, refresh } = useAccounts();
  const token = active?.token;
  const [info, setInfo] = useState<NicknameInfo | null>(null);
  const [nick, setNick] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try { setInfo(await api<NicknameInfo>('/me/nickname-change', { token })); } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  if (!active) return null;
  const balance = active.me.orbitBalance;
  const valid = NICK.test(nick) && nick !== active.me.nickname;
  const locked = !!info?.nextChangeAt;
  const noFunds = info ? balance < info.cost : false;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !valid || !info) return;
    if (!window.confirm(`Сменить никнейм на «${nick}» за ${info.cost} ORBIT?`)) return;
    setBusy(true); setMsg(null);
    try {
      await api('/me/nickname-change', { token, body: { nickname: nick } });
      setNick('');
      await refresh();
      await load();
      setMsg({ ok: true, text: 'Никнейм изменён' });
    } catch (err) { setMsg({ ok: false, text: (err as ApiError).message }); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="panel space-y-3 p-6" noValidate>
      <h2 className="font-bold">Смена никнейма</h2>
      <dl className="grid grid-cols-2 gap-1 text-sm">
        <dt className="text-mute">Текущий никнейм</dt><dd className="text-right">{active.me.nickname}</dd>
        <dt className="text-mute">Стоимость</dt><dd className="text-right">{info ? <Orbit amount={info.cost} size={14} /> : '…'}</dd>
        <dt className="text-mute">Ваш баланс</dt><dd className="text-right"><Orbit amount={balance} size={14} /></dd>
      </dl>
      <input className="input" maxLength={16} placeholder="Новый никнейм" value={nick} onChange={(e) => setNick(e.target.value)} disabled={locked} />
      {nick && !NICK.test(nick) && <p className="text-xs text-err">3–16 символов: латиница, цифры, _</p>}
      {locked && info?.nextChangeAt && <p className="text-xs text-mute">Следующая смена доступна {new Date(info.nextChangeAt).toLocaleString('ru-RU')}</p>}
      {noFunds && !locked && <p className="text-xs text-err">Недостаточно ORBIT. <a href="/topup" className="underline">Пополнить</a></p>}
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={busy || !valid || locked || noFunds}>{busy ? 'Меняем…' : 'Сменить за ORBIT'}</button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
