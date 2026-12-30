import { useEffect, useRef, useState } from 'react';
import mascot from '../assets/mascot.png';
import { useGame } from '../lib/game-state';
import { IconStop } from './Icons';
import { modeByCode } from '../lib/config';
import { useSettings } from '../lib/settings';

/** Экран загрузки игры: этапы установки/проверки файлов, прогресс, лог, отмена. */
export function LaunchOverlay() {
  const { phase, progress, logs, error, notice, stop, dismiss } = useGame();
  const { s } = useSettings();
  const [showLog, setShowLog] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);
  useEffect(() => { if (showLog) logRef.current?.scrollTo({ top: 1e9 }); }, [logs, showLog]);

  if (phase === 'idle' || phase === 'running') return null;
  const pct = Math.round(progress?.percent ?? 0);
  const mode = modeByCode(s.selectedMode);

  return (
    <div className="fade fixed inset-0 z-[70] flex items-center justify-center bg-bg/95 pt-9">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(60% 50% at 50% 35%, rgb(var(--c-accent) / .22), transparent 70%)' }} />
      <div className="relative flex w-[560px] max-w-full flex-col items-center px-6 text-center">
        <img src={mascot} alt="OSI" className="float h-36 w-36 object-contain drop-shadow-[0_18px_30px_rgba(0,0,0,.55)]" draggable={false} />
        {phase === 'preparing' ? (
          <>
            <div className="eyebrow mt-4">Запуск · {mode?.name}</div>
            <h2 className="mt-1 text-2xl font-black">{progress?.label ?? 'Подготовка…'}</h2>
            <div className="mt-6 h-3 w-full overflow-hidden rounded-full border border-line bg-bg2">
              <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 flex w-full justify-between text-xs font-semibold text-mute">
              <span>{progress && progress.total > 0 ? `${progress.done} / ${progress.total}` : ''}</span>
              <span className="tabular-nums">{pct}%</span>
            </div>
            {notice && <div className="mt-4 rounded-xl border border-line bg-card px-3 py-2 text-xs text-mute">{notice}</div>}
            <div className="mt-6 flex gap-2">
              <button className="btn btn-ghost" onClick={() => setShowLog((v) => !v)}>{showLog ? 'Скрыть лог' : 'Показать лог'}</button>
              <button className="btn btn-danger" onClick={stop}><IconStop width={14} height={14} />Отмена</button>
            </div>
          </>
        ) : (
          <>
            <div className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-err">Не удалось запустить</div>
            <p className="mt-2 max-w-md text-sm text-ink/90">{error}</p>
            <div className="mt-6 flex gap-2">
              <button className="btn btn-ghost" onClick={() => setShowLog((v) => !v)}>{showLog ? 'Скрыть лог' : 'Показать лог'}</button>
              <button className="btn btn-primary" onClick={dismiss}>Понятно</button>
            </div>
          </>
        )}
        {showLog && (
          <pre ref={logRef} className="mt-4 h-44 w-full select-text overflow-auto rounded-xl border border-line bg-bg2 p-3 text-left text-[11px] leading-relaxed text-mute">
            {logs.length ? logs.join('\n') : 'Лог пока пуст.'}
          </pre>
        )}
      </div>
    </div>
  );
}
