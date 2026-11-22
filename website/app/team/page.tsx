'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, TeamGroup } from '@/lib/api';
import { PlayerHead } from '@/components/PlayerHead';
import { RankBadge, RankNick } from '@/components/NickName';

export default function TeamPage() {
  const [data, setData] = useState<TeamGroup[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<TeamGroup[]>('/team').then(setData).catch((e: ApiError) => setError(e.message)); }, []);
  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-extrabold">Команда OSMIC</h1><p className="mt-1 text-sm text-mute">Люди, которые делают проект. Порядок должностей настраивается администрацией.</p></div>
      {error && <p className="text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.length === 0 && <div className="panel p-8 text-center text-mute">Список команды пока пуст.</div>}
      {data?.map((g) => (
        <section key={g.rank.code} className="space-y-3">
          <h2><RankBadge rank={g.rank} className="!px-3 !py-1.5 !text-sm" /> <span className="ml-2 text-xs text-mute">{g.members.length}</span></h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {g.members.map((m) => (
              <Link key={m.nickname} href={`/player/${m.nickname}`} className="rise panel flex items-center gap-3 p-3 transition hover:-translate-y-0.5 hover:border-accent/60">
                <PlayerHead nick={m.nickname} skinVersion={m.skinVersion} size={48} />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold"><RankNick nick={m.nickname} rank={m.rank} /></p><p className="text-xs text-mute">{m.rank.name}</p></div>
                <span className={`h-2 w-2 rounded-full ${m.online ? 'bg-ok' : 'bg-mute/50'}`} title={m.online ? 'В сети' : 'Не в сети'} />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
