'use client';
import { FormEvent, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { CardTitle } from '../ui';
import { ChatIcon } from '../Icons';

export function StatusForm() {
  const { active, refresh } = useAccounts();
  const [text, setText] = useState(active?.me.statusText ?? '');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!active) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api('/me/status', { method: 'PUT', token: active!.token, body: { text: text.trim() } });
      await refresh();
      setMsg({ ok: true, text: 'Статус сохранён' });
    } catch (err) { setMsg({ ok: false, text: (err as ApiError).message }); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="panel space-y-3 p-6">
      <CardTitle icon={<ChatIcon size={18} />}>Статус</CardTitle>
      <input className="input" maxLength={100} value={text} onChange={(e) => setText(e.target.value)} placeholder="Расскажите о себе (до 100 символов)" />
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={busy}>Сохранить</button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
