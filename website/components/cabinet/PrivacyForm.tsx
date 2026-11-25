'use client';
import { useEffect, useState } from 'react';
import { api, ApiError, Settings } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { CardTitle, Switch } from '../ui';
import { LockIcon } from '../Icons';

const ITEMS: { key: keyof Settings; label: string; hint?: string }[] = [
  { key: 'showFriends', label: 'Показывать список друзей' },
  { key: 'showCurrentMode', label: 'Показывать текущий режим' },
  { key: 'showActivity', label: 'Показывать активность' },
  { key: 'statsPublic', label: 'Публичная статистика и матчи' },
  { key: 'acceptFriendRequests', label: 'Принимать заявки в друзья' },
  { key: 'notifySocial', label: 'Уведомления: друзья и гильдии' },
  { key: 'notifyForum', label: 'Уведомления: форум (ответы, упоминания, цитаты)' },
];

export function PrivacyForm() {
  const { active } = useAccounts();
  const token = active?.token;
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    api<Settings>('/me/settings', { token }).then(setS).catch((e: ApiError) => setError(e.message));
  }, [token]);

  async function toggle(key: keyof Settings) {
    if (!s || !token) return;
    const next = { ...s, [key]: !s[key] };
    setS(next); setMsg(''); setError('');
    try { setS(await api<Settings>('/me/settings', { method: 'PUT', token, body: next })); setMsg('Сохранено'); }
    catch (e) { setS(s); setError((e as ApiError).message); }
  }

  return (
    <div className="panel space-y-3 p-6">
      <CardTitle icon={<LockIcon size={18} />}>Приватность</CardTitle>
      {!s && !error && <div className="h-24 animate-pulse rounded-xl bg-white/[0.05]" />}
      {s && <div className="-mx-2 divide-y divide-white/[0.05]">{ITEMS.map((i) => (
        <label key={i.key} className="flex cursor-pointer items-center justify-between gap-4 rounded-xl px-2 py-3 text-sm transition hover:bg-white/[0.03]">
          <span>{i.label}{i.hint && <span className="block text-xs text-mute">{i.hint}</span>}</span>
          <Switch checked={s[i.key]} onChange={() => toggle(i.key)} />
        </label>
      ))}</div>}
      {msg && <p className="text-sm text-ok">{msg}</p>}
      {error && <p className="text-sm text-err">{error}</p>}
    </div>
  );
}
