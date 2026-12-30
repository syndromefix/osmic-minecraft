import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { getRelease, type PlatformKey, type ReleaseFile } from '@/lib/launcher';
import { BrandImage } from '@/components/BrandImage';
import { BRAND } from '@/lib/brand';
import { EmptyState, PageHeader } from '@/components/ui';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Скачать лаунчер · OSMIC', description: 'Лаунчер OSMIC для Windows и Linux: вход в аккаунт, друзья, скин и плащ, запуск игры.' };

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} МБ`;
const fmtDate = (s: string) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); };

type Card = { key: PlatformKey; os: 'windows' | 'linux'; title: string; sub: string; cta: string };
const CARDS: Card[] = [
  { key: 'windows', os: 'windows', title: 'Windows', sub: 'Windows 10 / 11, 64-бит · установщик .exe', cta: 'Скачать для Windows' },
  { key: 'linux-appimage', os: 'linux', title: 'Linux · AppImage', sub: 'Любой дистрибутив · запуск без установки', cta: 'Скачать AppImage' },
  { key: 'linux-deb', os: 'linux', title: 'Linux · .deb', sub: 'Debian, Ubuntu, Mint', cta: 'Скачать .deb' },
  { key: 'linux-rpm', os: 'linux', title: 'Linux · .rpm', sub: 'Fedora, openSUSE', cta: 'Скачать .rpm' },
];

function FileBlock({ c, f, recommended }: { c: Card; f: ReleaseFile; recommended: boolean }) {
  return (
    <div className={`panel flex flex-col p-6 ${recommended ? 'border-accent/60 shadow-[0_0_0_1px_rgba(139,92,246,.35),0_20px_50px_-24px_rgba(139,92,246,.6)]' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div><h2 className="card-title">{c.title}</h2><p className="mt-1 text-sm text-mute">{c.sub}</p></div>
        {recommended && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-accent">Для вашей системы</span>}
      </div>
      <a href={`/download/file/${encodeURIComponent(f.name)}`} className="btn-hero btn-hero-primary mt-5 w-full" download>{c.cta} · {mb(f.size)}</a>
      <details className="mt-4 text-xs text-mute">
        <summary className="cursor-pointer select-none font-semibold hover:text-ink">Контрольная сумма SHA-256</summary>
        <code className="mt-2 block break-all rounded-lg bg-black/30 p-2.5 text-[11px] text-ink/80">{f.sha256}</code>
      </details>
    </div>
  );
}

export default async function DownloadPage() {
  const rel = await getRelease();
  const ua = (await headers()).get('user-agent') ?? '';
  const myOs: 'windows' | 'linux' | null = /Windows/i.test(ua) ? 'windows' : /Linux/i.test(ua) && !/Android/i.test(ua) ? 'linux' : null;

  return (
    <div className="space-y-10">
      <section className="relative isolate overflow-hidden rounded-3xl border border-white/10 px-6 py-12 sm:px-12"
        style={{ background: 'radial-gradient(90% 120% at 100% 0%, rgba(139,92,246,.34) 0%, rgba(20,16,32,.92) 55%, #0B0814 100%)' }}>
        <BrandImage src={BRAND.mascot} alt="" className="pointer-events-none absolute bottom-0 right-6 hidden h-[92%] w-auto object-contain md:block" />
        <p className="eyebrow">Лаунчер</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">Играйте через лаунчер OSMIC</h1>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink/80">
          Вход в аккаунт, друзья и онлайн сети, скин и плащ в 3D, установка и запуск Minecraft 1.21.1 в пару кликов. Тот же аккаунт и те же данные, что на сайте.
        </p>
        {rel && <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm"><span className="font-bold">Версия {rel.version}</span>{fmtDate(rel.date) && <span className="text-mute">· {fmtDate(rel.date)}</span>}</p>}
      </section>

      {!rel ? (
        <EmptyState title="Первый релиз ещё не опубликован">
          Установщики появятся здесь сразу после выхода первой версии. Следите за новостями проекта на <Link href="/" className="text-accent hover:underline">главной</Link>.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {CARDS.filter((c) => rel.files[c.key]).sort((a, b) => Number(b.os === myOs) - Number(a.os === myOs)).map((c) => (
              <FileBlock key={c.key} c={c} f={rel.files[c.key]!} recommended={c.os === myOs && (c.key === 'windows' || c.key === 'linux-appimage')} />
            ))}
          </div>

          {rel.notes && (
            <section className="panel p-6">
              <h2 className="card-title">Что нового</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-mute">{rel.notes}</p>
            </section>
          )}
        </>
      )}

      <section className="grid gap-5 md:grid-cols-3">
        <div className="panel p-6">
          <h3 className="card-title">Установка · Windows</h3>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-mute">
            <li>Скачайте и запустите установщик.</li>
            <li>Если Windows покажет «Защитник SmartScreen» — «Подробнее» → «Выполнить в любом случае». Пока установщик не подписан сертификатом издателя, это нормально.</li>
            <li>Откройте OSMIC Launcher и войдите в аккаунт.</li>
          </ol>
        </div>
        <div className="panel p-6">
          <h3 className="card-title">Установка · Linux</h3>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-mute">
            <li>AppImage: <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">chmod +x OSMIC-Launcher*.AppImage</code> и запустите.</li>
            <li>.deb / .rpm: установите менеджером пакетов.</li>
            <li>Для сохранения входа нужен GNOME Keyring или KWallet.</li>
          </ol>
        </div>
        <div className="panel p-6">
          <h3 className="card-title">Как проверить файл</h3>
          <p className="mt-3 text-sm leading-relaxed text-mute">Сравните SHA-256 скачанного файла с суммой на карточке. Windows: <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">Get-FileHash файл</code>, Linux: <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">sha256sum файл</code>. Скачивайте лаунчер только с этой страницы.</p>
        </div>
      </section>
    </div>
  );
}
