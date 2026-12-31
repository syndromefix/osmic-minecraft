import Link from 'next/link';
import { ReactNode } from 'react';

/** Шапка страниц форума: хлебные крошки, заголовок, описание, действия. */
export function ForumHero({ crumbs, title, subtitle, icon, actions, chips }: {
  crumbs: { label: string; href?: string }[]; title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode; chips?: ReactNode;
}) {
  return (
    <section className="rise relative isolate overflow-hidden rounded-3xl border border-white/10 p-6 sm:p-9" style={{ background: 'radial-gradient(90% 130% at 100% 0%, rgba(139,92,246,.36) 0%, rgba(20,16,32,.92) 55%, #0B0814 100%)' }}>
      <div aria-hidden className="absolute inset-0 -z-10 opacity-40" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.12) 1px, transparent 1px)', backgroundSize: '24px 24px', WebkitMaskImage: 'radial-gradient(70% 100% at 10% 20%, #000, transparent)', maskImage: 'radial-gradient(70% 100% at 10% 20%, #000, transparent)' }} />
      <nav className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-mute" aria-label="Хлебные крошки">
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-mute/40">/</span>}
            {c.href ? <Link href={c.href} className="transition hover:text-ink">{c.label}</Link> : <span className="text-ink/80">{c.label}</span>}
          </span>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-5">
        {icon && <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/[0.06] text-accent ring-1 ring-white/10">{icon}</span>}
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
          <h1 className="text-2xl font-black leading-tight tracking-tight sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 max-w-2xl text-sm text-mute sm:text-base">{subtitle}</p>}
          {chips && <div className="mt-4 flex flex-wrap gap-2">{chips}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </section>
  );
}

export function Chip({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-xs font-semibold text-ink/90 backdrop-blur-sm">{children}</span>;
}
