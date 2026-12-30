import { useRef } from 'react';
import type { ModeInfo } from '../lib/config';
import { sfx } from '../lib/sound';
import { StatusDot } from './ui';
import { modeImages } from '../lib/modeImages';

/** Карточка режима: эмблема на цветном свечении режима, онлайн и статус из реального API. */
export function ModeCard({ mode, online, up, selected, onSelect }: { mode: ModeInfo; online: number; up: boolean; selected: boolean; onSelect: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const move = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect();
    ref.current!.style.setProperty('--mx', `${e.clientX - r.left}px`);
    ref.current!.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <button ref={ref} onMouseMove={move} onClick={() => { sfx.click(); onSelect(); }} data-selected={selected}
      className="group spot panel relative flex-1 overflow-hidden p-4 text-left transition duration-200 hover:-translate-y-0.5 data-[selected=true]:border-accent data-[selected=true]:shadow-glow"
      style={{ ['--hue' as any]: mode.hue }}>
      <div className="pointer-events-none absolute inset-0 opacity-60 transition group-hover:opacity-100"
        style={{ background: 'radial-gradient(80% 90% at 85% 10%, rgb(var(--hue) / .30), transparent 70%)' }} />
      <div className="relative flex items-center gap-3">
        <img src={modeImages[mode.code]} alt="" draggable={false}
          className="h-[72px] w-[72px] shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,.5)] transition duration-300 group-hover:scale-110 group-hover:-rotate-3" />
        <div className="min-w-0">
          <div className="truncate text-[15px] font-extrabold">{mode.name}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-mute">
            <StatusDot on={up} pulse />
            {up ? <span><b className="tabular-nums text-ink">{online}</b> онлайн</span> : <span>недоступен</span>}
          </div>
        </div>
      </div>
    </button>
  );
}
