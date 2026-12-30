import { open as pickPath } from '@tauri-apps/plugin-dialog';
import { useEffect, useState } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { THEMES, useSettings } from '../lib/settings';
import { useAccounts } from '../lib/accounts';
import { useUpdater } from '../lib/updater';
import { clearCache, defaultGameDir, javaDetect, openPath, systemMemoryMb } from '../lib/game';
import { clearImageCache } from '../lib/images';
import { MC_VERSION } from '../lib/config';
import { useToast } from '../lib/toast';
import { errMsg } from '../lib/http';
import { fmtBytes } from '../lib/format';
import { Row, Switch } from '../components/ui';
import { IconFolder } from '../components/Icons';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel p-5">
      <h2 className="card-title mb-1">{title}</h2>
      <div className="divide-y divide-line/60">{children}</div>
    </section>
  );
}

export function Settings() {
  const { s, update, reset } = useSettings();
  const toast = useToast();
  const { active } = useAccounts();
  const upd = useUpdater();
  const [appVersion, setAppVersion] = useState('…');
  // Блок «Подключение» (адреса API, сайта, сервера) — только для разработчиков и главных администраторов.
  // Это скрытие интерфейса, а не защита: у обычных игроков адреса вшиты при сборке (VITE_API_BASE и др.).
  const me = active?.me;
  const isDev = me?.rank.kind === 'staff' && ['chief_admin', 'developer'].includes(me.rank.code);
  const [memMb, setMemMb] = useState(8192);
  const [javaFound, setJavaFound] = useState<string | null | undefined>(undefined);
  const [defDir, setDefDir] = useState('');

  useEffect(() => { getVersion().then(setAppVersion).catch(() => {}); systemMemoryMb().then(setMemMb).catch(() => {}); defaultGameDir().then(setDefDir).catch(() => {}); }, []);
  useEffect(() => { setJavaFound(undefined); javaDetect(s.javaPath).then(setJavaFound).catch(() => setJavaFound(null)); }, [s.javaPath]);

  const maxRam = Math.max(2048, Math.floor((memMb * 0.75) / 512) * 512);
  const browse = async (directory: boolean, key: 'gameDir' | 'javaPath') => {
    try {
      const r = await pickPath({ directory, multiple: false, ...(directory ? {} : { filters: [{ name: 'Java', extensions: ['exe'] }] }) });
      if (typeof r === 'string') update({ [key]: r } as any);
    } catch (e) { toast('err', errMsg(e)); }
  };

  return (
    <div className="rise mx-auto flex max-w-[860px] flex-col gap-4 p-6">
      <div><div className="eyebrow">Лаунчер</div><h1 className="text-3xl font-black">Настройки</h1></div>

      <Section title="Игра">
        <Row title="Оперативная память" hint={`Выделено ${fmtBytes(s.ramMb * 1024 * 1024)} из ${fmtBytes(memMb * 1024 * 1024)} в системе`}>
          <input type="range" min={2048} max={maxRam} step={512} value={Math.min(s.ramMb, maxRam)} onChange={(e) => update({ ramMb: +e.target.value })} className="w-56 accent-[rgb(var(--c-accent))]" aria-label="Оперативная память" />
        </Row>
        <Row title="Java Runtime" hint={javaFound === undefined ? 'Проверяем…' : javaFound ? `Найдена Java 21: ${javaFound}` : 'Java 21 не найдена — лаунчер скачает её сам при первом запуске'}>
          <div className="flex gap-2">
            <input className="input w-64" placeholder="Авто (рекомендуется)" value={s.javaPath} onChange={(e) => update({ javaPath: e.target.value })} />
            <button className="btn btn-ghost" onClick={() => browse(false, 'javaPath')}><IconFolder width={16} height={16} /></button>
          </div>
        </Row>
        <Row title="Папка игры и путь установки" hint={s.gameDir ? 'Своя папка' : defDir || 'По умолчанию'}>
          <div className="flex gap-2">
            <input className="input w-64" placeholder="По умолчанию" value={s.gameDir} onChange={(e) => update({ gameDir: e.target.value })} />
            <button className="btn btn-ghost" onClick={() => browse(true, 'gameDir')}><IconFolder width={16} height={16} /></button>
            <button className="btn btn-ghost" onClick={() => openPath(s.gameDir || defDir).catch((e) => toast('err', errMsg(e)))}>Открыть</button>
          </div>
        </Row>
        <Row title="Разрешение окна игры">
          <div className="flex items-center gap-2">
            <input className="input w-24 text-center" type="number" min={640} max={7680} value={s.width} disabled={s.fullscreen} onChange={(e) => update({ width: Math.max(640, +e.target.value || 1280) })} />
            <span className="text-mute">×</span>
            <input className="input w-24 text-center" type="number" min={480} max={4320} value={s.height} disabled={s.fullscreen} onChange={(e) => update({ height: Math.max(480, +e.target.value || 720) })} />
          </div>
        </Row>
        <Row title="Полноэкранный режим"><Switch checked={s.fullscreen} onChange={(v) => update({ fullscreen: v })} label="Полноэкранный режим" /></Row>
        <Row title="Полная проверка файлов" hint="Сверять SHA-1 всех файлов перед запуском (дольше, но находит повреждённые файлы)"><Switch checked={s.verifyFiles} onChange={(v) => update({ verifyFiles: v })} label="Полная проверка файлов" /></Row>
      </Section>

      <Section title="Оформление и звук">
        <div className="grid grid-cols-5 gap-3 py-3">
          {THEMES.map((t) => (
            <button key={t.id} onClick={() => update({ theme: t.id })} data-active={s.theme === t.id} aria-label={`Тема ${t.name}`}
              className="rounded-2xl border border-line bg-bg2 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-accent/60 data-[active=true]:border-accent data-[active=true]:shadow-glow">
              <div className="relative h-14 overflow-hidden rounded-xl border border-white/10" style={{ background: t.colors[0] }}>
                <span className="absolute -right-3 -top-3 h-12 w-12 rounded-full opacity-90 blur-[2px]" style={{ background: t.colors[1] }} />
                <span className="absolute -bottom-4 left-2 h-10 w-10 rounded-full opacity-70 blur-[6px]" style={{ background: t.colors[2] }} />
                <span className="absolute bottom-2 right-2 h-2 w-8 rounded-full" style={{ background: t.colors[1] }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs font-extrabold">{t.name}{s.theme === t.id && <span className="text-accent">●</span>}</div>
            </button>
          ))}
        </div>
        <Row title="Анимации" hint="Плавные переходы, свечения, появление карточек"><Switch checked={s.animations} onChange={(v) => update({ animations: v })} label="Анимации" /></Row>
        <Row title="Звуки интерфейса" hint="Мягкие «волшебные» колокольчики при нажатиях и событиях"><Switch checked={s.sounds} onChange={(v) => update({ sounds: v })} label="Звуки интерфейса" /></Row>
        <Row title="Фоновая музыка" hint="Мистическая музыка, пока открыт лаунчер; во время игры замолкает"><Switch checked={s.music} onChange={(v) => update({ music: v })} label="Фоновая музыка" /></Row>
        <Row title="Громкость музыки" hint={`${s.musicVolume}%`}>
          <input type="range" min={0} max={100} step={5} value={s.musicVolume} disabled={!s.music} onChange={(e) => update({ musicVolume: +e.target.value })} className="w-56 accent-[rgb(var(--c-accent))] disabled:opacity-40" aria-label="Громкость музыки" />
        </Row>
      </Section>

      <Section title="Лаунчер">
        <Row title="Сворачивать в трей" hint="Закрытие окна прячет лаунчер в трей; во время игры он тоже уходит в трей (на Linux нужен индикатор трея)"><Switch checked={s.closeToTray} onChange={(v) => update({ closeToTray: v })} label="Сворачивать в трей" /></Row>
        <Row title="Автообновление лаунчера" hint="Проверять новую версию при запуске"><Switch checked={s.autoUpdate} onChange={(v) => update({ autoUpdate: v })} label="Автообновление лаунчера" /></Row>
        <Row title="Версия лаунчера" hint={upd.manual === 'latest' ? 'У вас последняя версия' : upd.manual ?? (upd.version ? `Доступна версия ${upd.version}` : undefined)}>
          <div className="flex items-center gap-2"><span className="text-sm font-bold tabular-nums">{appVersion}</span>
            {upd.version ? <button className="btn btn-primary btn-sm" onClick={upd.install} disabled={upd.installing}>Обновить до {upd.version}</button>
              : <button className="btn btn-ghost btn-sm" onClick={() => upd.checkNow(true)} disabled={upd.checking}>{upd.checking ? 'Проверяем…' : 'Проверить'}</button>}
          </div>
        </Row>
        <Row title="Системные уведомления" hint="Друг зашёл в сеть, игра закрылась"><Switch checked={s.notifications} onChange={(v) => update({ notifications: v })} label="Системные уведомления" /></Row>
      </Section>

      {isDev && (
        <Section title="Подключение">
          <Row title="Адрес API" hint="Backend OSMIC. Для боевого сервера — только https://"><input className="input w-72" value={s.apiBase} onChange={(e) => update({ apiBase: e.target.value.trim() })} /></Row>
          <Row title="Адрес сайта"><input className="input w-72" value={s.siteUrl} onChange={(e) => update({ siteUrl: e.target.value.trim() })} /></Row>
          <Row title="Игровой сервер" hint="host:port Velocity. Пусто — игра откроется в главном меню"><input className="input w-72" placeholder="play.example.net:25565" value={s.serverAddress} onChange={(e) => update({ serverAddress: e.target.value.trim() })} /></Row>
        </Section>
      )}

      <Section title="Обслуживание">
        <Row title="Очистить кэш" hint="Кэш манифестов Mojang и картинок. Игровые файлы и миры не удаляются">
          <button className="btn btn-ghost" onClick={async () => { try { clearImageCache(); const n = await clearCache(); toast('ok', `Кэш очищен (${fmtBytes(n)})`); } catch (e) { toast('err', errMsg(e)); } }}>Очистить</button>
        </Row>
        <Row title="Сбросить настройки" hint="Аккаунты не затрагиваются"><button className="btn btn-danger" onClick={() => { reset(); toast('info', 'Настройки сброшены'); }}>Сбросить</button></Row>
        <Row title="О программе" hint={`OSMIC Launcher ${appVersion} · Minecraft Java ${MC_VERSION}`}><span /></Row>
      </Section>
    </div>
  );
}
