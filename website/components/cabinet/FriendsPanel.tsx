'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, Brief, FriendsOverview } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { PlayerHead } from '../PlayerHead';
import { RankNick } from '../NickName';

export function FriendsPanel() {
  const { active } = useAccounts();
  const token = active?.token;
  const [data, setData] = useState<FriendsOverview | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    try { setData(await api<FriendsOverview>('/me/friends', { token })); setError(''); }
    catch (e) { setError((e as ApiError).message); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  async function act(path: string, method: string) {
    try { await api(path, { token, method, ...(method === 'POST' ? { body: {} } : {}) }); await load(); }
    catch (e) { setError((e as ApiError).message); }
  }

  const Row = ({ p, children }: { p: Brief; children: React.ReactNode }) => (
    <li className="flex items-center gap-3 py-2">
      <PlayerHead nick={p.nickname} skinVersion={p.skinVersion} size={36} />
      <Link href={`/player/${p.nickname}`} className="min-w-0 flex-1 truncate font-semibold hover:underline"><RankNick nick={p.nickname} rank={p.rank} /></Link>
      <span className={`h-2 w-2 rounded-full ${p.online ? 'bg-ok' : 'bg-mute/50'}`} />
      {children}
    </li>
  );

  return (
    <div className="panel space-y-5 p-6">
      <h2 className="font-bold">Друзья</h2>
      {error && <p className="text-sm text-err">{error}</p>}
      {!data && !error && <div className="h-24 animate-pulse rounded-lg bg-card2" />}
      {data && (
        <>
          {data.incoming.length > 0 && (
            <div><h3 className="text-xs uppercase tracking-wide text-mute">Входящие заявки</h3>
              <ul className="divide-y divide-line">{data.incoming.map((p) => (
                <Row key={p.nickname} p={p}>
                  <button className="btn btn-primary !px-3 !py-1.5 !text-xs" onClick={() => act(`/friends/requests/${encodeURIComponent(p.nickname)}/accept`, 'POST')}>Принять</button>
                  <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => act(`/friends/requests/${encodeURIComponent(p.nickname)}`, 'DELETE')}>Отклонить</button>
                </Row>))}</ul></div>
          )}
          {data.outgoing.length > 0 && (
            <div><h3 className="text-xs uppercase tracking-wide text-mute">Отправленные заявки</h3>
              <ul className="divide-y divide-line">{data.outgoing.map((p) => (
                <Row key={p.nickname} p={p}>
                  <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => act(`/friends/requests/${encodeURIComponent(p.nickname)}`, 'DELETE')}>Отменить</button>
                </Row>))}</ul></div>
          )}
          <div><h3 className="text-xs uppercase tracking-wide text-mute">Список друзей ({data.friends.length})</h3>
            {data.friends.length === 0 ? <p className="mt-2 text-sm text-mute">Пока пусто. Найдите игроков в разделе «Игроки».</p> : (
              <ul className="divide-y divide-line">{data.friends.map((p) => (
                <Row key={p.nickname} p={p}>
                  <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" onClick={() => act(`/friends/${encodeURIComponent(p.nickname)}`, 'DELETE')}>Удалить</button>
                </Row>))}</ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
