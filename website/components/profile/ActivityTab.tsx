'use client';
import { useState } from 'react';
import { ActivityRow, Page } from '@/lib/api';
import { Pagination } from '../Pagination';
import { fmtDateTime } from './format';
import { TabState, useTabData } from './useTabData';
import { EmptyState } from '../ui';

// цвет маркера события
const DOT: Record<string, string> = { join: '#43C98B', leave: '#5E5873', achievement: '#FBBF24', win: '#F5B83D', privilege: '#B388FF', purchase: '#62B6FF', guild: '#8B5CF6', status: '#A7A1B5' };

export function ActivityTab({ nickname, token }: { nickname: string; token?: string }) {
  const [page, setPage] = useState(0);
  const { data, error, loading } = useTabData<Page<ActivityRow>>(`/players/${encodeURIComponent(nickname)}/activity?page=${page}`, token);
  if (loading || error || !data) return <TabState loading={loading} error={error} />;
  if (data.items.length === 0) return <EmptyState title="Активности пока нет" />;
  return (
    <div className="space-y-2">
      <ul className="panel divide-y divide-white/[0.06]">
        {data.items.map((a, i) => (
          <li key={i} className="flex items-center gap-3 p-3.5 text-sm"><span className="flex w-6 justify-center"><span className="h-2.5 w-2.5 rounded-full" style={{ background: DOT[a.type] ?? '#A7A1B5', boxShadow: `0 0 10px ${DOT[a.type] ?? '#A7A1B5'}66` }} /></span><span className="flex-1">{a.text}</span><span className="text-xs text-mute">{fmtDateTime(a.at)}</span></li>
        ))}
      </ul>
      <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />
    </div>
  );
}
