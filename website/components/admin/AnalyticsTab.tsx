'use client';
import { Card, Loading, Row, useRes } from './ui';

function Bars({ rows, label, value }: { rows: Row[]; label: string; value: string }) {
  if (!rows?.length) return <p className="text-sm text-mute">Данных пока нет.</p>;
  const max = Math.max(1, ...rows.map((r) => Number(r[value])));
  return <ul className="space-y-1.5 text-xs">{rows.map((r, i) => (
    <li key={i} className="flex items-center gap-2"><span className="w-28 shrink-0 truncate text-mute">{String(r[label]).slice(0, 10)}</span>
      <div className="h-3 flex-1 overflow-hidden rounded bg-line"><div className="h-full bg-accent" style={{ width: `${(Number(r[value]) / max) * 100}%` }} /></div><b className="w-12 text-right tabular-nums">{r[value]}</b></li>))}</ul>;
}

export function AnalyticsTab({ token }: { token: string }) {
  const { data, error } = useRes<Row>(token, '/admin/analytics');
  return (
    <div className="space-y-4"><Loading error={error} data={data} />
      {data && (<>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {([['accounts', 'Аккаунтов'], ['onlineNow', 'Онлайн сейчас'], ['guilds', 'Гильдий'], ['forumTopics', 'Тем форума'], ['forumPosts', 'Сообщений'], ['activePunishments', 'Активных наказаний']] as const).map(([k, l]) => (
            <div key={k} className="panel p-4 text-center"><p className="text-2xl font-extrabold tabular-nums">{data[k]}</p><p className="text-xs text-mute">{l}</p></div>))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Регистрации (14 дней)"><Bars rows={data.registrationsPerDay} label="day" value="count" /></Card>
          <Card title="Активные игроки по дням (14 дней)"><Bars rows={data.activeAccountsPerDay} label="day" value="count" /></Card>
          <Card title="Покупки за ORBIT: потрачено по дням"><Bars rows={data.purchasesPerDay} label="day" value="orbit_spent" /></Card>
          <Card title="Популярные режимы (матчи за 30 дней)"><Bars rows={data.popularModes} label="mode" value="matches" /></Card>
          <Card title="Распределение рангов"><Bars rows={data.rankDistribution} label="rank" value="count" /></Card>
        </div>
      </>)}
    </div>
  );
}
