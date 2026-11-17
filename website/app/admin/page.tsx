'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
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
  if (!active) return <div className="panel p-8 text-center"><Link href="/login" className="btn btn-primary">Войдите в аккаунт с доступом</Link></div>;
  if (error) return <div className="panel p-8 text-center text-err">{error}</div>;
  if (!info) return <div className="panel h-40 animate-pulse" />;
  const p = info.permissions;
  if (!p.includes('admin.access')) return <div className="panel p-8 text-center"><h1 className="text-2xl font-bold">Нет доступа</h1><p className="mt-2 text-sm text-mute">У этого аккаунта нет права «Доступ в админ-панель». Попросите Главного Админа выдать роль.</p></div>;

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-3xl font-extrabold">Админ-панель</h1>
        <span className="text-xs text-mute">{info.chief ? 'Главный Админ: все права' : `Прав: ${p.length}`} · {active.me.nickname}</span></div>
      {TABS.length === 0 ? <div className="panel p-6 text-sm text-mute">У вас есть доступ в панель, но нет ни одного рабочего права.</div> : (
        <div className="grid gap-4 lg:grid-cols-[200px_1fr]">
          <nav className="flex gap-2 overflow-x-auto lg:flex-col">{TABS.map((x) => (
            <button key={x.id} onClick={() => setTab(x.id)} className={`whitespace-nowrap rounded-lg border px-3 py-2 text-left text-sm transition ${current.id === x.id ? 'border-accent bg-accent/15' : 'border-line text-mute hover:bg-card'}`}>{x.label}</button>))}</nav>
          <div key={current.id + t}>{current.view}</div>
        </div>
      )}
    </div>
  );
}
