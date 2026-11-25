'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, SearchResult } from '@/lib/api';
import { PlayerHead } from './PlayerHead';
import { RankNick } from './NickName';
import { GuildAvatar, GuildLabel } from './GuildLabel';
import { SearchIcon } from './Icons';

/** Глобальный поиск: игроки (по нику) и гильдии, результаты по категориям. */
export function SiteSearch() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SearchResult | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setRes(null); return; }
    let stop = false;
    const id = setTimeout(() => { api<SearchResult>(`/search?q=${encodeURIComponent(s)}`).then((r) => { if (!stop) { setRes(r); setOpen(true); } }).catch(() => {}); }, 250);
    return () => { stop = true; clearTimeout(id); };
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const close = () => { setOpen(false); setQ(''); };
  const empty = res && res.players.length === 0 && res.guilds.length === 0;
  return (
    <div className="relative" ref={box}>
      <SearchIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
      <input className="input !w-44 !rounded-full !py-1.5 !pl-9 lg:!w-56" placeholder="Поиск игроков и гильдий" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => res && setOpen(true)} aria-label="Поиск" />
      {open && res && (
        <div className="rise absolute right-0 z-50 mt-2 w-80 max-w-[90vw] panel p-2 shadow-xl shadow-black/40">
          {empty && <p className="p-3 text-sm text-mute">Ничего не найдено.</p>}
          {res.players.length > 0 && <p className="px-2 pt-1 text-[11px] uppercase tracking-wide text-mute">Игроки</p>}
          {res.players.map((p) => (
            <Link key={p.nickname} href={`/player/${p.nickname}`} onClick={close} className="flex items-center gap-2 rounded-lg p-2 hover:bg-white/[0.06]"><PlayerHead nick={p.nickname} skinVersion={p.skinVersion} size={28} /><span className="truncate text-sm font-semibold"><RankNick nick={p.nickname} rank={p.rank} /></span></Link>
          ))}
          {res.guilds.length > 0 && <p className="px-2 pt-2 text-[11px] uppercase tracking-wide text-mute">Гильдии</p>}
          {res.guilds.map((g) => (
            <Link key={g.name} href={`/guilds/${encodeURIComponent(g.name)}`} onClick={close} className="flex items-center gap-2 rounded-lg p-2 hover:bg-white/[0.06]"><GuildAvatar name={g.name} emblem={g.emblem} color={g.color} avatarVersion={g.avatarVersion} size={28} /><GuildLabel name={g.name} tag={g.tag} color={g.color} className="truncate text-sm font-semibold" /></Link>
          ))}
        </div>
      )}
    </div>
  );
}
