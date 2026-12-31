import { useEffect, useState } from 'react';
import { useAccounts } from './lib/accounts';
import { NetworkProvider } from './lib/network';
import { GameProvider, useGame } from './lib/game-state';
import { useSettings } from './lib/settings';
import { music } from './lib/music';
import { TitleBar } from './components/TitleBar';
import { AccountSwitcher } from './components/AccountSwitcher';
import { Sidebar, type PageId } from './components/Sidebar';
import { LaunchOverlay } from './components/LaunchOverlay';
import { UpdateBanner } from './components/UpdateBanner';
import { Spinner } from './components/ui';
import { Login } from './pages/Login';
import { Home } from './pages/Home';
import { Friends } from './pages/Friends';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import mascot from './assets/mascot.png';

function Shell({ onAddAccount }: { onAddAccount: () => void }) {
  const { accounts, active, refresh, retry } = useAccounts();
  const [retrying, setRetrying] = useState(false);
  const [page, setPage] = useState<PageId>('home');
  const [requests, setRequests] = useState(0);

  // Баланс, привилегия, скин и ник синхронизируются с сайтом: периодический опрос /me
  useEffect(() => { const id = setInterval(refresh, 45_000); return () => clearInterval(id); }, [refresh]);

  if (!active?.me) {
    const locked = active?.secretError;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <img src={mascot} alt="" className="float h-28 w-28" draggable={false} />
        <div className="text-lg font-extrabold">{locked ? 'Хранилище паролей недоступно' : 'Нет связи с сервером OSMIC'}</div>
        {locked ? (
          <div role="alert" className="max-w-md text-sm text-mute">
            Не удалось прочитать сохранённый вход аккаунта {active.nickname}. Аккаунт не удалён: разблокируйте хранилище паролей системы и нажмите «Повторить».
            <div className="mt-2 text-xs [overflow-wrap:anywhere]">Причина: {locked}</div>
          </div>
        ) : (
          <div className="max-w-sm text-sm text-mute">Не удалось получить данные аккаунта {active?.nickname}. Проверьте подключение и адрес API в настройках.</div>
        )}
        <div className="flex gap-2">
          <button className="btn btn-primary" disabled={retrying} onClick={async () => { setRetrying(true); try { await retry(); } finally { setRetrying(false); } }}>Повторить</button>
          {locked && <button className="btn btn-ghost" disabled={retrying} onClick={onAddAccount}>Войти заново</button>}
        </div>
        {/* Остальные аккаунты могут работать: не запираем игрока на этом экране */}
        {accounts.length > 1 && <div className="w-72 text-left"><AccountSwitcher onAdd={onAddAccount} /></div>}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <Sidebar page={page} onPage={setPage} badge={{ friends: requests }} onAddAccount={onAddAccount} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div key={page}>
          {page === 'home' && <Home />}
          {page === 'friends' && <Friends onCount={setRequests} />}
          {page === 'profile' && <Profile />}
          {page === 'settings' && <Settings />}
        </div>
      </main>
    </div>
  );
}

/** Фоновая музыка: играет, пока открыт лаунчер (если включена в настройках); на время запущенной игры замолкает. */
function MusicController() {
  const { s } = useSettings();
  const { phase } = useGame();
  const on = s.music && phase !== 'running';
  useEffect(() => { if (on) music.start(); else music.stop(); }, [on]);
  return null;
}

export default function App() {
  const { ready, active, epoch } = useAccounts();
  const [adding, setAdding] = useState(false);

  useEffect(() => { setAdding(false); }, [epoch]);

  return (
    <GameProvider>
    <MusicController />
    <div className="flex h-full flex-col">
      <div className="app-bg"><div className="app-dots" /></div>
      <TitleBar />
      <UpdateBanner />
      <div className="min-h-0 flex-1">
        {!ready ? <div className="flex h-full items-center justify-center"><Spinner size={28} /></div>
          : !active || adding ? <Login adding={!!active} onCancel={() => setAdding(false)} />
          : (
            <NetworkProvider>
              <>
                {/* key = аккаунт + epoch: при переключении всё дерево пересоздаётся, данные прошлого аккаунта не остаются (ТЗ 18.4) */}
                <Shell key={`${active.nickname}:${epoch}`} onAddAccount={() => setAdding(true)} />
                <LaunchOverlay />
              </>
            </NetworkProvider>
          )}
      </div>
    </div>
    </GameProvider>
  );
}
