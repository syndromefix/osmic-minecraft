'use client';
import { useEffect, useState } from 'react';
import { api, ApiError, Settings } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';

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
      <h2 className="font-bold">Приватность</h2>
      {!s && !error && <div className="h-24 animate-pulse rounded-lg bg-card2" />}
      {s && ITEMS.map((i) => (
        <label key={i.key} className="flex cursor-pointer items-center justify-between gap-4 text-sm">
          <span>{i.label}{i.hint && <span className="block text-xs text-mute">{i.hint}</span>}</span>
          <input type="checkbox" className="h-4 w-4 accent-[#8B5CF6]" checked={s[i.key]} onChange={() => toggle(i.key)} />
        </label>
      ))}
      {msg && <p className="text-sm text-ok">{msg}</p>}
      {error && <p className="text-sm text-err">{error}</p>}
    </div>
  );
}
