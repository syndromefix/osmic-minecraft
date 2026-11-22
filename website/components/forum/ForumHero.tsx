import Link from 'next/link';
import { ReactNode } from 'react';

/** Шапка страниц форума: хлебные крошки, заголовок, описание, действия. Единственный градиент страницы — в этом блоке. */
export function ForumHero({ crumbs, title, subtitle, icon, actions, chips }: {
  crumbs: { label: string; href?: string }[]; title: ReactNode; subtitle?: ReactNode; icon?: string; actions?: ReactNode; chips?: ReactNode;
}) {
  return (
    <section className="rise relative overflow-hidden rounded-2xl border border-line p-6 sm:p-8" style={{ background: 'radial-gradient(120% 140% at 100% 0%, #2a1d52 0%, #151220 55%, #0D0B14 100%)' }}>
      <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-mute">
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-line">/</span>}
            {c.href ? <Link href={c.href} className="transition hover:text-ink">{c.label}</Link> : <span className="text-ink/80">{c.label}</span>}
          </span>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-5">
        {icon && <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-4xl ring-1 ring-white/10">{icon}</span>}
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold leading-tight sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-mute">{subtitle}</p>}
          {chips && <div className="mt-3 flex flex-wrap gap-2">{chips}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </section>
  );
}

export function Chip({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-semibold ring-1 ring-white/10">{children}</span>;
}
