import { useEffect, useState } from 'react';
import { MODES, MC_VERSION, modeByCode, modeOnline } from '../lib/config';
import { modeBanners, modeImages } from '../lib/modeImages';
import { api } from '../lib/http';
import type { NewsItem } from '../lib/types';
import { useNetwork } from '../lib/network';
import { useSettings } from '../lib/settings';
import { useGame } from '../lib/game-state';
import { ModeCard } from '../components/ModeCard';
import { Empty, ErrorBox, Skeleton, StatusDot } from '../components/ui';
import { IconPlay, IconSignal } from '../components/Icons';
import { fmtAgo } from '../lib/format';

const KIND_LABEL: Record<string, string> = { news: 'Новости', update: 'Обновления', event: 'События' };

export function Home() {
  const { s, update } = useSettings();
  const net = useNetwork();
  const game = useGame();
  const mode = modeByCode(s.selectedMode) ?? MODES[0];
  const { up, online } = modeOnline(net.data, mode);
  const banner = modeBanners[mode.code];

  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [newsErr, setNewsErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'news' | 'update' | 'event'>('news');
  const [open, setOpen] = useState<number | null>(null);

  const loadNews = () => {
    setNewsErr(null);
    api<NewsItem[]>('/news?limit=20').then(setNews).catch((e) => { setNews([]); setNewsErr(e instanceof Error ? e.message : 'Не удалось загрузить новости'); });
  };
  useEffect(loadNews, []);

  const list = (news ?? []).filter((n) => n.kind === tab);
  const noServer = s.serverAddress.trim() === '';
  const busy = game.phase === 'preparing' || game.phase === 'running';

  return (
    <div className="rise mx-auto flex max-w-[1100px] flex-col gap-5 p-6">
      {/* Большой баннер выбранного режима */}
      <section key={mode.code} className="fade relative isolate overflow-hidden rounded-[28px] border border-white/[0.07]" style={{ ['--hue' as any]: mode.hue }}>
        {banner ? (
          <>
            <img src={banner} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" draggable={false} />
            <div className="absolute inset-0 -z-10" style={{ background: 'linear-gradient(90deg, rgb(var(--c-bg)) 0%, rgb(var(--c-bg) / .85) 32%, rgb(var(--c-bg) / .1) 72%)' }} />
          </>
        ) : (
          <>
            <div className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(60% 130% at 82% 45%, rgb(var(--hue) / .42), transparent 68%), linear-gradient(115deg, rgb(var(--c-card)) 30%, rgb(var(--c-bg2)))' }} />
            <div className="absolute inset-0 -z-10 opacity-60" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.08) 1px, transparent 1px)', backgroundSize: '22px 22px', WebkitMaskImage: 'linear-gradient(90deg, transparent 30%, #000)', maskImage: 'linear-gradient(90deg, transparent 30%, #000)' }} />
            {/* Эмблема: правая половина баннера, по центру. Контейнер центрирует, сама картинка только «плавает» (анимация не ломает позицию) */}
            <div className="pointer-events-none absolute inset-y-0 right-0 -z-10 flex w-[46%] items-center justify-center">
              <div className="absolute h-[260px] w-[260px] rounded-full opacity-70 blur-3xl" style={{ background: 'rgb(var(--hue) / .45)' }} />
              <img src={modeImages[mode.code]} alt="" draggable={false} className="float relative h-[300px] w-[300px] object-contain drop-shadow-[0_24px_36px_rgba(0,0,0,.55)]" />
            </div>
          </>
        )}
        <div className="relative flex min-h-[340px] max-w-[560px] flex-col justify-between p-8">
          <div>
            <div className="flex items-center gap-2">
              <span className="chip border-accent/40 bg-accent/10 text-ink">Minecraft {MC_VERSION}</span>
              <span className="chip"><StatusDot on={up} pulse />{up ? `${online} в сети` : 'недоступен'}</span>
            </div>
            <h1 className="rise mt-4 text-5xl font-black leading-none tracking-tight">{mode.name}</h1>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink/80">{mode.short}</p>
            <div className="mt-4 flex flex-wrap gap-2">{mode.features.map((f) => <span key={f} className="chip">{f}</span>)}</div>
          </div>
          <div className="mt-7 flex items-center gap-4">
            <button className="play-glow shine btn btn-primary rounded-2xl px-10 py-4 text-base font-extrabold tracking-wide" disabled={busy} onClick={() => game.play(mode.code)}>
              <IconPlay width={18} height={18} />{game.phase === 'running' ? 'Игра запущена' : game.phase === 'preparing' ? 'Подготовка…' : 'Играть'}
            </button>
            {noServer && <div className="max-w-[220px] text-[11px] leading-snug text-mute">Адрес сервера не задан — игра откроется в главном меню</div>}
          </div>
        </div>
      </section>

      {/* Выбор режима */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="card-title">Игровые режимы</h2>
          {net.error && <span className="text-xs font-semibold text-err">Нет связи — показаны последние данные</span>}
        </div>
        <div className="flex gap-3">
          {MODES.map((m) => {
            const o = modeOnline(net.data, m);
            return <ModeCard key={m.code} mode={m} online={o.online} up={o.up} selected={m.code === mode.code} onSelect={() => update({ selectedMode: m.code })} />;
          })}
        </div>
      </section>

      <div className="grid grid-cols-[1fr_310px] gap-5">
        {/* Новости и обновления */}
        <section className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="card-title">Лента проекта</h2>
            <div className="flex gap-1 rounded-xl border border-white/[0.06] bg-bg2/80 p-1">
              {(['news', 'update', 'event'] as const).map((k) => <button key={k} className="tab" data-active={tab === k} onClick={() => setTab(k)}>{KIND_LABEL[k]}</button>)}
            </div>
          </div>
          {news === null ? <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
            : newsErr ? <ErrorBox text={newsErr} onRetry={loadNews} />
            : list.length === 0 ? <Empty title="Пока пусто" text={`В разделе «${KIND_LABEL[tab]}» ещё нет записей.`} />
            : <div className="space-y-2">
                {list.map((n) => (
                  <button key={n.id} onClick={() => setOpen(open === n.id ? null : n.id)} className="block w-full rounded-2xl border border-white/[0.06] bg-bg2/70 p-4 text-left transition hover:border-accent/50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-sm font-extrabold">{n.title}</div>
                      <div className="shrink-0 text-[11px] font-semibold text-mute">{fmtAgo(n.created_at)}</div>
                    </div>
                    <p className={`mt-1 whitespace-pre-line text-xs leading-relaxed text-mute ${open === n.id ? '' : 'line-clamp-2'}`}>{n.body}</p>
                  </button>
                ))}
              </div>}
        </section>

        {/* Онлайн и статус серверов */}
        <section className="panel p-5">
          <div className="mb-3 flex items-center gap-2"><IconSignal width={18} height={18} className="text-accent" /><h2 className="card-title">Серверы</h2></div>
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-bg2/70 p-4">
            <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-accent/25 blur-2xl" />
            <div className="text-[11px] font-bold uppercase tracking-widest text-mute">Общий онлайн</div>
            <div className="mt-1 text-4xl font-black tabular-nums">{net.data ? net.data.total : net.loading ? '…' : '—'}</div>
          </div>
          <div className="mt-3 space-y-2">
            {MODES.map((m) => {
              const o = modeOnline(net.data, m);
              return (
                <div key={m.code} className="rounded-2xl border border-white/[0.06] bg-bg2/50 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-extrabold"><StatusDot on={o.up} />{m.name}</span>
                    <span className={`text-sm font-black tabular-nums ${o.up ? '' : 'text-mute'}`}>{o.up ? o.online : 'офлайн'}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {net.error && <div className="mt-3"><ErrorBox text="Нет связи с сервером OSMIC" onRetry={net.reload} /></div>}
        </section>
      </div>
    </div>
  );
}
