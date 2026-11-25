'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError, TeamGroup } from '@/lib/api';
import { PlayerHead } from '@/components/PlayerHead';
import { RankBadge, RankNick } from '@/components/NickName';
import { EmptyState, PageHeader } from '@/components/ui';

export default function TeamPage() {
  const [data, setData] = useState<TeamGroup[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<TeamGroup[]>('/team').then(setData).catch((e: ApiError) => setError(e.message)); }, []);
  return (
    <div className="space-y-6">
      <PageHeader title="Команда OSMIC" subtitle="Люди, которые делают проект. Порядок должностей настраивается администрацией." />
      {error && <p className="text-sm text-err">{error}</p>}
      {!data && !error && <div className="panel h-40 animate-pulse" />}
      {data && data.length === 0 && <EmptyState title="Список команды пока пуст" />}
      {data?.map((g) => (
        <section key={g.rank.code} className="space-y-4">
          <h2 className="flex items-center gap-3"><RankBadge rank={g.rank} className="!px-3 !py-1.5 !text-sm" /><span className="text-xs text-mute">{g.members.length}</span><span aria-hidden className="h-px flex-1 bg-gradient-to-r from-white/10 to-transparent" /></h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {g.members.map((m) => (
              <Link key={m.nickname} href={`/player/${m.nickname}`} className="rise panel panel-hover flex items-center gap-4 p-4">
                <PlayerHead nick={m.nickname} skinVersion={m.skinVersion} size={56} online={m.online} />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold"><RankNick nick={m.nickname} rank={m.rank} /></p><p className="text-xs text-mute">{m.rank.name}</p></div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
