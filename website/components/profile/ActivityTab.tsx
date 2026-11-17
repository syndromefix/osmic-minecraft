'use client';
import { useState } from 'react';
import { ActivityRow, Page } from '@/lib/api';
import { Pagination } from '../Pagination';
import { fmtDateTime } from './format';
import { TabState, useTabData } from './useTabData';

const ICON: Record<string, string> = { join: '🟢', leave: '⚪', achievement: '🏆', win: '🥇', privilege: '👑', purchase: '🛒', guild: '🛡️', status: '💬' };

export function ActivityTab({ nickname, token }: { nickname: string; token?: string }) {
  const [page, setPage] = useState(0);
  const { data, error, loading } = useTabData<Page<ActivityRow>>(`/players/${encodeURIComponent(nickname)}/activity?page=${page}`, token);
  if (loading || error || !data) return <TabState loading={loading} error={error} />;
  if (data.items.length === 0) return <div className="panel p-6 text-sm text-mute">Активности пока нет.</div>;
  return (
    <div className="space-y-2">
      <ul className="panel divide-y divide-line">
        {data.items.map((a, i) => (
          <li key={i} className="flex items-center gap-3 p-3 text-sm"><span className="w-6 text-center">{ICON[a.type] ?? '•'}</span><span className="flex-1">{a.text}</span><span className="text-xs text-mute">{fmtDateTime(a.at)}</span></li>
        ))}
      </ul>
      <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />
    </div>
  );
}
