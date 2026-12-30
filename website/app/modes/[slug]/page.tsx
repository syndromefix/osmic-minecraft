import { notFound } from 'next/navigation';
import Link from 'next/link';
import { MODES, modeByCode } from '@/lib/modes';
import { ModeOnline } from './ModeOnline';
import { BrandImage } from '@/components/BrandImage';
import { modeImage } from '@/lib/brand';
import { CheckIcon } from '@/components/Icons';

export function generateStaticParams() {
  return MODES.map((m) => ({ slug: m.code }));
}

export default async function ModePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const mode = modeByCode(slug);
  if (!mode) notFound();

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <Link key={m.code} href={`/modes/${m.code}`}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${m.code === mode.code ? 'border-accent/70 bg-accent/20 text-ink shadow-[0_0_22px_-8px_rgba(139,92,246,.9)]' : 'border-white/10 text-mute hover:bg-white/[0.06] hover:text-ink'}`}>
            {m.name}
          </Link>
        ))}
      </nav>

      {/* Баннер режима: как промо-блок на главной. Картинка: website/public/brand/modes/{код}.png (см. docs/BRANDING.md) */}
      <section className="rise relative isolate overflow-hidden rounded-3xl border border-white/10 p-8 sm:p-14"
        style={{ background: 'radial-gradient(90% 120% at 100% 0%, rgba(139,92,246,.38) 0%, rgba(20,16,32,.9) 52%, #0B0814 100%)' }}>
        <BrandImage src={modeImage(mode.code)} alt={mode.name}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-60" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-bg/90 via-bg/50 to-transparent" aria-hidden />
        <div className="relative">
          <h1 className="text-5xl font-black tracking-[-0.035em] sm:text-7xl">{mode.name}</h1>
          <p className="mt-4 max-w-2xl text-base text-mute sm:text-lg">{mode.description}</p>
          <ModeOnline code={mode.code} />
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <div className="panel p-6">
          <h2 className="card-title">Особенности</h2>
          <ul className="mt-4 space-y-3 text-sm text-mute">
            {mode.features.map((f) => <li key={f} className="flex items-start gap-3"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><CheckIcon size={12} /></span>{f}</li>)}
          </ul>
        </div>
        <div className="panel p-6">
          <h2 className="card-title">Топ игроков</h2>
          <p className="mt-3 text-sm text-mute">Рейтинг появится после подключения игровой статистики.</p>
        </div>
      </section>
    </div>
  );
}
