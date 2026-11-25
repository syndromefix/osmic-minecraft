'use client';
import { useState } from 'react';
import { MatchRow, Page } from '@/lib/api';
import { MODES } from '@/lib/modes';
import { Pagination } from '../Pagination';
import { fmtDateTime, fmtDuration, modeName } from './format';
import { TabState, useTabData } from './useTabData';
import { EmptyState } from '../ui';

const RESULT = { win: { t: 'Победа', c: 'bg-ok/12 text-ok' }, loss: { t: 'Поражение', c: 'bg-err/12 text-err' }, draw: { t: 'Ничья', c: 'bg-white/[0.06] text-mute' } };

export function MatchesTab({ nickname, token }: { nickname: string; token?: string }) {
  const [mode, setMode] = useState('');
  const [result, setResult] = useState('');
  const [page, setPage] = useState(0);
  const qs = new URLSearchParams({ page: String(page) });
  if (mode) qs.set('mode', mode);
  if (result) qs.set('result', result);
  const { data, error, loading } = useTabData<Page<MatchRow>>(`/players/${encodeURIComponent(nickname)}/matches?${qs}`, token);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select className="input max-w-[12rem]" value={mode} onChange={(e) => { setMode(e.target.value); setPage(0); }}>
          <option value="">Все режимы</option>{MODES.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
        </select>
        <select className="input max-w-[12rem]" value={result} onChange={(e) => { setResult(e.target.value); setPage(0); }}>
          <option value="">Любой результат</option><option value="win">Победы</option><option value="loss">Поражения</option><option value="draw">Ничьи</option>
        </select>
      </div>
      {(loading || error) && <TabState loading={loading} error={error} />}
      {data && data.items.length === 0 && <EmptyState title="Матчей не найдено" />}
      {data && data.items.length > 0 && (
        <div className="panel divide-y divide-white/[0.06]">
          {data.items.map((m, i) => (
            <div key={i} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4 text-sm transition hover:bg-white/[0.03]">
              <div className="w-40"><p className="font-semibold">{modeName(m.mode)}{m.submode ? ` · ${m.submode}` : ''}</p><p className="text-xs text-mute">{fmtDateTime(m.at)}</p></div>
              <span className={`w-28 rounded-full px-3 py-1 text-center text-xs font-bold ${RESULT[m.result].c}`}>{RESULT[m.result].t}</span>
              <span className="text-mute">Время: <b className="font-semibold text-ink">{fmtDuration(m.durationSeconds)}</b></span>
              <span className="text-mute">У/С: <b className="font-semibold tabular-nums text-ink">{m.kills} / {m.deaths}</b></span>
              {m.place != null && <span className="text-mute">Место: {m.place}</span>}
              {m.participants.length > 0 && <span className="min-w-0 flex-1 truncate text-xs text-mute" title={m.participants.join(', ')}>Участники: {m.participants.join(', ')}</span>}
            </div>
          ))}
        </div>
      )}
      {data && <Pagination page={page} total={data.total} size={data.size} onChange={setPage} />}
    </div>
  );
}
