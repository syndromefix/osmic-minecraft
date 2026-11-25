'use client';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError, NicknameInfo } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Orbit } from '../Orbit';
import { CardTitle } from '../ui';
import { UserIcon } from '../Icons';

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
  const previous = info?.previous ?? [];
  const isReturn = previous.some((p) => p.toLowerCase() === nick.toLowerCase());   // вводимый ник — один из прежних: бесплатно
  const lockedRaw = !!info?.nextChangeAt;
  const locked = lockedRaw && !isReturn;   // кулдаун не мешает вернуть прежний ник
  const noFunds = info ? balance < info.cost && !isReturn : false;


  async function apply(target: string, confirmText: string, okText: string) {
    if (busy || !info) return;
    if (!window.confirm(confirmText)) return;
    setBusy(true); setMsg(null);
    try {
      await api('/me/nickname-change', { token, body: { nickname: target } });
      setNick('');
      await refresh();
      await load();
      setMsg({ ok: true, text: okText });
    } catch (err) { setMsg({ ok: false, text: (err as ApiError).message }); }
    finally { setBusy(false); }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || !info) return;
    if (isReturn) apply(nick, `Вернуть никнейм «${nick}» бесплатно?`, 'Прежний никнейм возвращён');
    else apply(nick, `Сменить никнейм на «${nick}» за ${info.cost} ORBIT?`, 'Никнейм изменён');
  }

  return (
    <form onSubmit={submit} className="panel space-y-3 p-6" noValidate>
      <CardTitle icon={<UserIcon size={18} />}>Смена никнейма</CardTitle>
      <dl className="grid grid-cols-2 gap-1 text-sm">
        <dt className="text-mute">Текущий никнейм</dt><dd className="text-right">{active.me.nickname}</dd>
        <dt className="text-mute">Стоимость</dt><dd className="text-right">{info ? <Orbit amount={info.cost} size={14} /> : '…'}</dd>
        <dt className="text-mute">Ваш баланс</dt><dd className="text-right"><Orbit amount={balance} size={14} /></dd>
      </dl>
      <input className="input" maxLength={16} placeholder="Новый никнейм" value={nick} onChange={(e) => setNick(e.target.value)} disabled={busy} />
      {nick && !NICK.test(nick) && <p className="text-xs text-err">3–16 символов: латиница, цифры, _</p>}
      {lockedRaw && info?.nextChangeAt && <p className="text-xs text-mute">Следующая платная смена доступна {new Date(info.nextChangeAt).toLocaleString('ru-RU')}</p>}
      {noFunds && !locked && <p className="text-xs text-err">Недостаточно ORBIT. <a href="/topup" className="underline">Пополнить</a></p>}
      {previous.length > 0 && (
        <div className="space-y-2 rounded-xl border border-line bg-bg2/60 p-3">
          <p className="text-xs text-mute">Прежние никнеймы — вернуть можно бесплатно и в любой момент</p>
          <div className="flex flex-wrap gap-2">
            {previous.map((p) => (
              <button key={p} type="button" disabled={busy}
                onClick={() => apply(p, `Вернуть никнейм «${p}» бесплатно?`, 'Прежний никнейм возвращён')}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold transition hover:border-accent/60 hover:bg-card2 disabled:opacity-50">
                {p}<span className="text-[11px] font-medium text-ok">бесплатно</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={busy || !valid || locked || noFunds}>{busy ? 'Меняем…' : isReturn ? 'Вернуть бесплатно' : 'Сменить за ORBIT'}</button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
