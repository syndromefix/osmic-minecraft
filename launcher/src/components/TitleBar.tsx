import { getCurrentWindow } from '@tauri-apps/api/window';
import { IconClose, IconMax, IconMin } from './Icons';
import logo from '../assets/logo.png';
import { LAUNCHER_VERSION } from '../lib/config';

/** Своя шапка окна (системная рамка отключена в tauri.conf.json): перетаскивание, свернуть, развернуть, закрыть (или в трей). */
/** На Linux используется системная рамка окна (у безрамочных окон там нет надёжного изменения размера), своя шапка не нужна. */
export const IS_LINUX = typeof navigator !== 'undefined' && /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);

export function TitleBar() {
  if (IS_LINUX) return null;
  const w = getCurrentWindow();
  return (
    <div data-tauri-drag-region className="relative z-[75] flex h-9 shrink-0 select-none items-center justify-between bg-transparent pl-3">
      <div className="pointer-events-none flex items-center gap-2 text-xs font-bold tracking-wide text-mute">
        <img src={logo} alt="" className="h-4 w-4" draggable={false} />
        <span>OSMIC Launcher</span>
        <span className="font-medium text-mute/60">v{LAUNCHER_VERSION}</span>
      </div>
      <div className="flex h-full">
        <button aria-label="Свернуть" className="flex w-11 items-center justify-center text-mute transition hover:bg-card2 hover:text-ink" onClick={() => w.minimize()}><IconMin width={14} height={14} /></button>
        <button aria-label="Развернуть" className="flex w-11 items-center justify-center text-mute transition hover:bg-card2 hover:text-ink" onClick={() => w.toggleMaximize()}><IconMax width={13} height={13} /></button>
        <button aria-label="Закрыть" className="flex w-11 items-center justify-center text-mute transition hover:bg-err hover:text-white" onClick={() => w.close()}><IconClose width={14} height={14} /></button>
      </div>
    </div>
  );
}
