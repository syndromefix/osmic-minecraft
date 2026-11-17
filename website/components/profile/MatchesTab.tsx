'use client';
import { useState } from 'react';
import { MatchRow, Page } from '@/lib/api';
import { MODES } from '@/lib/modes';
import { Pagination } from '../Pagination';
import { fmtDateTime, fmtDuration, modeName } from './format';
import { TabState, useTabData } from './useTabData';

const RESULT = { win: { t: 'Победа', c: 'text-ok' }, loss: { t: 'Поражение', c: 'text-err' }, draw: { t: 'Ничья', c: 'text-mute' } };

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
      {data && data.items.length === 0 && <div className="panel p-6 text-sm text-mute">Матчей не найдено.</div>}
      {data && data.items.length > 0 && (
        <div className="panel divide-y divide-line">
          {data.items.map((m, i) => (
            <div key={i} className="flex flex-wrap items-center gap-x-5 gap-y-1 p-3 text-sm">
              <div className="w-40"><p className="font-semibold">{modeName(m.mode)}{m.submode ? ` · ${m.submode}` : ''}</p><p className="text-xs text-mute">{fmtDateTime(m.at)}</p></div>
              <span className={`w-24 font-semibold ${RESULT[m.result].c}`}>{RESULT[m.result].t}</span>
              <span className="text-mute">⏱ {fmtDuration(m.durationSeconds)}</span>
              <span className="text-mute">⚔ {m.kills} / ☠ {m.deaths}</span>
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
