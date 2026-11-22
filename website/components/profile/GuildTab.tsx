'use client';
import Link from 'next/link';
import { PlayerGuild } from '@/lib/api';
import { GuildAvatar, GuildLabel } from '../GuildLabel';
import { TabState, useTabData } from './useTabData';

const ROLE: Record<string, string> = { leader: 'Лидер', officer: 'Офицер', member: 'Участник' };

export function GuildTab({ nickname }: { nickname: string }) {
  const { data, error, loading } = useTabData<PlayerGuild | null>(`/players/${encodeURIComponent(nickname)}/guild`, undefined);
  if (loading || error) return <TabState loading={loading} error={error} />;
  if (!data) return <div className="panel p-6 text-sm text-mute">Игрок не состоит в гильдии.</div>;
  return (
    <Link href={`/guilds/${encodeURIComponent(data.name)}`} className="panel flex flex-wrap items-center gap-5 p-6 transition hover:border-accent/60">
      <GuildAvatar name={data.name} emblem={data.emblem} color={data.color} avatarVersion={null} size={64} />
      <div className="min-w-0 flex-1">
        <h3 className="text-xl font-bold"><GuildLabel name={data.name} tag={data.tag} color={data.color} /></h3>
        <p className="text-sm text-mute">Уровень {data.level} · участников: {data.members} · роль: <b className="text-ink">{ROLE[data.role] ?? data.role}</b></p>
      </div>
      <div className="grid grid-cols-3 gap-4 text-center text-sm">
        <div><p className="text-xl font-extrabold">{data.totals.games}</p><p className="text-xs text-mute">игр</p></div>
        <div><p className="text-xl font-extrabold">{data.totals.wins}</p><p className="text-xs text-mute">побед</p></div>
        <div><p className="text-xl font-extrabold">{data.totals.kills}</p><p className="text-xs text-mute">убийств</p></div>
      </div>
    </Link>
  );
}
