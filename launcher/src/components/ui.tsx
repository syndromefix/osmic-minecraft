import { ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './Icons';
import { sfx } from '../lib/sound';

export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="spinner inline-block rounded-full border-2 border-accent/30 border-t-accent" style={{ width: size, height: size }} />;
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-xl ${className}`} />;
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <div className="text-sm font-extrabold">{title}</div>
      {text && <div className="mt-1 max-w-sm text-xs text-mute">{text}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-err/40 bg-err/10 px-4 py-3 text-sm text-err">
      <span>{text}</span>
      {onRetry && <button className="btn btn-ghost btn-sm" onClick={onRetry}>Повторить</button>}
    </div>
  );
}

/** Окно по центру приложения: рисуется через портал поверх всего интерфейса, фон затемняется, Esc и клик вне окна закрывают. */
export function Modal({ title, onClose, children, width = 420 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div className="fade fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-6 backdrop-blur-[3px]" onMouseDown={onClose}>
      <div className="pop panel max-h-full w-full overflow-y-auto p-6" style={{ maxWidth: width }} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-extrabold">{title}</h3>
          <button className="rounded-lg p-1 text-mute hover:bg-card2 hover:text-ink" onClick={onClose} aria-label="Закрыть"><IconClose width={18} height={18} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label}
      onClick={() => { sfx.click(); onChange(!checked); }}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition ${checked ? 'border-accent bg-accent' : 'border-line bg-bg2'}`}>
      <span className={`absolute top-0.5 rounded-full transition-all ${checked ? 'left-[22px] bg-onaccent' : 'left-0.5 bg-mute'}`}
        style={{ width: 18, height: 18 }} />
    </button>
  );
}

export function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-bold">{title}</div>
        {hint && <div className="mt-0.5 text-xs text-mute">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function StatusDot({ on, pulse = false }: { on: boolean; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2.5 w-2.5">
      {on && pulse && <span className="live-ping absolute inset-0 rounded-full bg-ok" />}
      <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${on ? 'bg-ok' : 'bg-[#5E5873]'}`} />
    </span>
  );
}
