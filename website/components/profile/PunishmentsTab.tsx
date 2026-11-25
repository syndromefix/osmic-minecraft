'use client';
import { PunishmentRow } from '@/lib/api';
import { fmtDateTime, modeName } from './format';
import { TabState, useTabData } from './useTabData';
import { CheckIcon } from '../Icons';
import { EmptyState } from '../ui';

const TYPE = { ban: 'Бан', mute: 'Мут', kick: 'Кик', warn: 'Предупреждение' };
const STATUS = { active: { t: 'Активно', c: 'bg-err/15 text-err' }, expired: { t: 'Истекло', c: 'bg-white/[0.07] text-mute' }, revoked: { t: 'Снято', c: 'bg-ok/15 text-ok' } };

export function PunishmentsTab({ nickname }: { nickname: string }) {
  const { data, error, loading } = useTabData<PunishmentRow[]>(`/players/${encodeURIComponent(nickname)}/punishments`, undefined);
  if (loading || error || !data) return <TabState loading={loading} error={error} />;
  if (data.length === 0) return <EmptyState icon={<CheckIcon size={22} />} title="Наказаний нет" />;
  return (
    <div className="space-y-3">
      {data.map((p, i) => (
        <div key={i} className={`panel border-l-2 p-5 text-sm ${p.status === 'active' ? '!border-l-err' : '!border-l-white/10'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <b>{TYPE[p.type]}</b>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[p.status].c}`}>{p.boughtOut ? 'Выкуплено' : STATUS[p.status].t}</span>
            <span className="text-xs text-mute">{p.scope === 'network' ? 'вся сеть' : modeName(p.scope)}</span>
          </div>
          <p className="mt-2">Причина: {p.reason}</p>
          <p className="mt-1 text-xs text-mute">
            Выдано {fmtDateTime(p.issuedAt)}{p.issuedBy ? ` · выдал: ${p.issuedBy}` : ''}
            {p.type === 'ban' || p.type === 'mute' ? ` · ${p.expiresAt ? `действует до ${fmtDateTime(p.expiresAt)}` : 'бессрочно'}` : ''}
          </p>
        </div>
      ))}
    </div>
  );
}
