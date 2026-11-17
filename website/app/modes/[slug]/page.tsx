import { notFound } from 'next/navigation';
import Link from 'next/link';
import { MODES, modeByCode } from '@/lib/modes';
import { ModeOnline } from './ModeOnline';
import { BrandImage } from '@/components/BrandImage';
import { modeImage } from '@/lib/brand';

export function generateStaticParams() {
  return MODES.map((m) => ({ slug: m.code }));
}

export default function ModePage({ params }: { params: { slug: string } }) {
  const mode = modeByCode(params.slug);
  if (!mode) notFound();

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <Link key={m.code} href={`/modes/${m.code}`}
            className={`rounded-lg border px-3 py-1.5 text-sm transition ${m.code === mode.code ? 'border-accent bg-accent/15 text-ink' : 'border-line text-mute hover:bg-card'}`}>
            {m.name}
          </Link>
        ))}
      </nav>

      {/* Баннер режима: как промо-блок на главной. Картинка: website/public/brand/modes/{код}.png (см. docs/BRANDING.md) */}
      <section className="rise relative overflow-hidden rounded-2xl border border-line p-8 sm:p-12"
        style={{ background: 'radial-gradient(120% 120% at 100% 0%, #2a1d52 0%, #151220 55%, #0D0B14 100%)' }}>
        <BrandImage src={modeImage(mode.code)} alt={mode.name}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-60" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-bg/90 via-bg/50 to-transparent" aria-hidden />
        <div className="relative">
          <h1 className="text-4xl font-extrabold sm:text-5xl">{mode.name}</h1>
          <p className="mt-3 max-w-2xl text-mute">{mode.description}</p>
          <ModeOnline code={mode.code} />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="panel p-6">
          <h2 className="font-bold">Особенности</h2>
          <ul className="mt-3 space-y-2 text-sm text-mute">
            {mode.features.map((f) => <li key={f} className="flex gap-2"><span className="text-accent">▸</span>{f}</li>)}
          </ul>
        </div>
        <div className="panel p-6">
          <h2 className="font-bold">Топ игроков</h2>
          <p className="mt-3 text-sm text-mute">Рейтинг появится после подключения игровой статистики.</p>
        </div>
      </section>
    </div>
  );
}
