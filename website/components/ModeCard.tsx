'use client';
import Link from 'next/link';
import { ModeInfo } from '@/lib/modes';
import { ModeStatus } from '@/lib/api';
import { BrandImage } from './BrandImage';
import { modeImage } from '@/lib/brand';

export function ModeCard({ mode, status, loading }: { mode: ModeInfo; status?: ModeStatus; loading: boolean }) {
  const online = status?.status === 'online';
  return (
    <div className="rise group panel relative overflow-hidden p-5 transition duration-200 hover:-translate-y-0.5 hover:border-accent/60">
      <BrandImage src={modeImage(mode.code)} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30 transition group-hover:opacity-45" />
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-accent/10 transition group-hover:bg-accent/20" aria-hidden />
      <div className="relative">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{mode.name}</h3>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${online ? 'bg-ok/15 text-ok' : 'bg-line text-mute'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-ok' : 'bg-mute'}`} />
            {loading ? '…' : online ? 'Онлайн' : 'Недоступен'}
          </span>
        </div>
        <p className="mt-2 min-h-[2.5rem] text-sm text-mute">{mode.short}</p>
        <div className="mt-4 flex items-end justify-between">
          <div>
            <p className="text-3xl font-extrabold tabular-nums">{loading || !status ? '—' : status.online}</p>
            <p className="text-xs text-mute">игроков сейчас</p>
          </div>
          <Link href={`/modes/${mode.code}`} className="btn btn-ghost !py-1.5 !text-xs">Подробнее</Link>
        </div>
      </div>
    </div>
  );
}
