'use client';
import Link from 'next/link';
import { PlayerGuild } from '@/lib/api';
import { GuildAvatar, GuildLabel } from '../GuildLabel';
import { useTabData } from './useTabData';

const ROLE: Record<string, string> = { leader: 'Лидер', officer: 'Офицер', member: 'Участник' };

/** Карточка гильдии игрока для вкладки «Обзор». */
export function OverviewGuild({ nickname }: { nickname: string }) {
  const { data, error, loading } = useTabData<PlayerGuild | null>(`/players/${encodeURIComponent(nickname)}/guild`, undefined);
  if (loading) return <div className="panel h-40 animate-pulse" />;
  return (
    <div className="panel flex h-full flex-col p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-mute">Гильдия</p>
      {error || !data ? <p className="mt-4 text-sm text-mute">{error ? 'Не удалось загрузить гильдию.' : 'Игрок не состоит в гильдии.'}</p> : (
        <Link href={`/guilds/${encodeURIComponent(data.name)}`} className="group mt-4 flex flex-1 items-center gap-4">
          <GuildAvatar name={data.name} emblem={data.emblem} color={data.color} avatarVersion={data.avatarVersion} size={64} />
          <div className="min-w-0">
            <p className="truncate text-xl font-extrabold group-hover:underline"><GuildLabel name={data.name} tag={data.tag} color={data.color} /></p>
            <p className="mt-0.5 text-sm text-mute">{ROLE[data.role] ?? data.role} · уровень {data.level} · {data.members} уч.</p>
            <p className="mt-1 text-xs text-mute">{data.totals.wins} побед · {data.totals.kills} убийств</p>
          </div>
        </Link>
      )}
    </div>
  );
}
