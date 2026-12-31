'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { PageHeader } from '@/components/ui';
import { PlayersTab } from '@/components/admin/PlayersTab';
import { RolesTab } from '@/components/admin/RolesTab';
import { NewsTab } from '@/components/admin/NewsTab';
import { ShopTab } from '@/components/admin/ShopTab';
import { EconomyTab } from '@/components/admin/EconomyTab';
import { ForumTab } from '@/components/admin/ForumTab';
import { PunishTab } from '@/components/admin/PunishTab';
import { ContentTab } from '@/components/admin/ContentTab';
import { AnalyticsTab } from '@/components/admin/AnalyticsTab';
import { AuditTab } from '@/components/admin/AuditTab';

type Info = { permissions: string[]; chief: boolean; catalog: Record<string, string> };

export default function AdminPage() {
  const { ready, active } = useAccounts();
  const token = active?.token;
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('');

  useEffect(() => {
    if (!token) return;
    api<Info>('/admin/me', { token }).then(setInfo).catch((e: ApiError) => setError(e.message));
  }, [token]);

  if (!ready) return <div className="panel h-40 animate-pulse" />;
  if (!active) return <div className="panel p-10 text-center"><Link href="/login" className="btn btn-primary">Войдите в аккаунт с доступом</Link></div>;
  if (error) return <div className="panel p-8 text-center text-err">{error}</div>;
  if (!info) return <div className="panel h-40 animate-pulse" />;
  const p = info.permissions;
  if (!p.includes('admin.access')) return <div className="panel p-8 text-center"><h1 className="text-2xl font-black">Нет доступа</h1><p className="mt-2 text-sm text-mute">У этого аккаунта нет права «Доступ в админ-панель». Попросите Главного Админа выдать роль.</p></div>;

  const t = token!;
  const has = (...x: string[]) => x.some((k) => p.includes(k));
  const TABS: { id: string; label: string; show: boolean; view: React.ReactNode }[] = [
    { id: 'players', label: 'Игроки', show: has('players.view'), view: <PlayersTab token={t} perms={p} /> },
    { id: 'roles', label: 'Роли и права', show: has('roles.manage'), view: <RolesTab token={t} catalog={info.catalog} mine={p} /> },
    { id: 'punish', label: 'Наказания', show: has('punish.manage'), view: <PunishTab token={t} /> },
    { id: 'forum', label: 'Форум', show: has('forum.manage', 'forum.moderate'), view: <ForumTab token={t} perms={p} /> },
    { id: 'news', label: 'Новости', show: has('news.manage'), view: <NewsTab token={t} /> },
    { id: 'shop', label: 'Магазин', show: has('shop.manage'), view: <ShopTab token={t} /> },
    { id: 'economy', label: 'Экономика', show: has('economy.view'), view: <EconomyTab token={t} /> },
    { id: 'content', label: 'Достижения и сезоны', show: has('achievements.manage', 'seasons.manage'), view: <ContentTab token={t} perms={p} /> },
    { id: 'analytics', label: 'Аналитика', show: has('analytics.view'), view: <AnalyticsTab token={t} /> },
    { id: 'audit', label: 'Журнал', show: has('audit.view'), view: <AuditTab token={t} /> },
  ].filter((x) => x.show);
  const current = TABS.find((x) => x.id === tab) ?? TABS[0];

  return (
    <div className="space-y-5">
      <PageHeader title="Админ-панель" actions={<span className="chip">{info.chief ? 'Главный Админ: все права' : `Прав: ${p.length}`} · {active.me.nickname}</span>} />
      {TABS.length === 0 ? <div className="panel p-6 text-sm text-mute">У вас есть доступ в панель, но нет ни одного рабочего права.</div> : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
          <nav className="panel flex gap-1 overflow-x-auto p-2 lg:flex-col" aria-label="Разделы админ-панели">{TABS.map((x) => (
            <button key={x.id} onClick={() => setTab(x.id)} className={`whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${current.id === x.id ? 'bg-accent/20 text-ink shadow-[inset_0_0_0_1px_rgba(139,92,246,.45)]' : 'text-mute hover:bg-white/[0.05] hover:text-ink'}`}>{x.label}</button>))}</nav>
          <div key={current.id + t}>{current.view}</div>
        </div>
      )}
    </div>
  );
}
