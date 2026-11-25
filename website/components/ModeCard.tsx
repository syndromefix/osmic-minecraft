'use client';
import Link from 'next/link';
import { ModeInfo } from '@/lib/modes';
import { ModeStatus } from '@/lib/api';
import { BrandImage } from './BrandImage';
import { modeImage } from '@/lib/brand';

export function ModeCard({ mode, status, loading }: { mode: ModeInfo; status?: ModeStatus; loading: boolean }) {
  const online = status?.status === 'online';
  return (
    <div className="rise group panel panel-hover relative isolate overflow-hidden p-6">
      <BrandImage src={modeImage(mode.code)} alt="" className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-30 transition duration-500 group-hover:scale-105 group-hover:opacity-45" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-card via-card/70 to-card/20" />
      <div aria-hidden className="absolute -right-10 -top-10 -z-10 h-32 w-32 rounded-full bg-accent/20 blur-2xl transition group-hover:bg-accent/35" />
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-xl font-extrabold tracking-tight">{mode.name}</h3>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${online ? 'border-ok/25 bg-ok/10 text-ok' : 'border-white/10 bg-white/[0.04] text-mute'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${online ? 'bg-ok shadow-[0_0_8px_rgba(67,201,139,.8)]' : 'bg-mute'}`} />
          {loading ? '…' : online ? 'Онлайн' : 'Недоступен'}
        </span>
      </div>
      <p className="mt-3 min-h-[2.75rem] text-sm leading-relaxed text-mute">{mode.short}</p>
      <div className="mt-6 flex items-end justify-between">
        <div>
          <p className="text-4xl font-black tabular-nums leading-none">{loading || !status ? '—' : status.online}</p>
          <p className="mt-1.5 text-xs text-mute">игроков сейчас</p>
        </div>
        <Link href={`/modes/${mode.code}`} className="btn btn-ghost !rounded-full !px-4 !py-2 !text-xs after:absolute after:inset-0 after:content-['']">
          Подробнее
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition group-hover:translate-x-0.5" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </Link>
      </div>
    </div>
  );
}
