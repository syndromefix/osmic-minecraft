import { ReactNode } from 'react';

/** Заголовок страницы: крупный титул, необязательное описание и блок действий справа. */
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-mute sm:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

/** Карточка раздела с заголовком (иконка + название) и необязательным описанием. */
export function Card({ title, icon, hint, children, className = '' }: { title?: ReactNode; icon?: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel space-y-4 p-6 ${className}`}>
      {title && (
        <header className="flex items-start gap-3">
          {icon && <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent ring-1 ring-accent/20">{icon}</span>}
          <div className="min-w-0">
            <h2 className="card-title">{title}</h2>
            {hint && <p className="mt-0.5 text-xs text-mute">{hint}</p>}
          </div>
        </header>
      )}
      {children}
    </section>
  );
}

/** Сообщение об успехе/ошибке. */
export function Notice({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <p role="status" className={`rounded-xl border px-3.5 py-2.5 text-sm ${ok ? 'border-ok/30 bg-ok/10 text-ok' : 'border-err/30 bg-err/10 text-err'}`}>{children}</p>
  );
}

/** Пустое состояние списка. */
export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="panel flex flex-col items-center gap-2 px-6 py-12 text-center">
      {icon && <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.05] text-mute">{icon}</span>}
      <p className="font-bold">{title}</p>
      {children && <div className="max-w-md text-sm text-mute">{children}</div>}
    </div>
  );
}

/** Переключатель (вместо стандартного чекбокса). */
export function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <span className="relative inline-flex h-6 w-11 shrink-0">
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={onChange} disabled={disabled} />
      <span className="absolute inset-0 rounded-full bg-white/10 transition peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/60 peer-disabled:opacity-50" />
      <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
    </span>
  );
}

/** Плитка со статистикой. */
export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4">
      <p className="text-2xl font-black tabular-nums" style={tone ? { color: tone } : undefined}>{value}</p>
      <p className="mt-1 text-xs text-mute">{label}</p>
    </div>
  );
}

/** Заголовок карточки с иконкой в мягком фиолетовом квадрате. */
export function CardTitle({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      {icon && <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent ring-1 ring-accent/20">{icon}</span>}
      <h2 className="card-title">{children}</h2>
    </div>
  );
}
