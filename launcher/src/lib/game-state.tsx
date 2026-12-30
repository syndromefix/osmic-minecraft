import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { invoke } from '@tauri-apps/api/core';
import { gameLaunch, gameStop, onExit, onLog, onProgress, onStarted, type GameProgress } from './game';
import { useSettings } from './settings';
import { useAccounts } from './accounts';
import { requestLaunchToken } from './launch';
import { errMsg } from './http';
import { notify } from './notify';
import { sfx } from './sound';

export type Phase = 'idle' | 'preparing' | 'running' | 'error';
type Ctx = {
  phase: Phase;
  progress: GameProgress | null;
  logs: string[];
  error: string | null;
  notice: string | null;       // нефатальное предупреждение (например, нет токена входа)
  play: (mode: string) => Promise<void>;
  stop: () => Promise<void>;
  dismiss: () => void;
};
const GameContext = createContext<Ctx | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const { s } = useSettings();
  const { active } = useAccounts();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<GameProgress | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const cfg = useRef({ s, active });
  cfg.current = { s, active };

  useEffect(() => {
    const un: Promise<() => void>[] = [
      onProgress((p) => setProgress(p)),
      onLog((l) => setLogs((x) => (x.length > 400 ? [...x.slice(-300), l] : [...x, l]))),
      onStarted(() => {
        setPhase('running');
        sfx.launch(); // музыка лаунчера замолкает сама (MusicController в App)
        if (cfg.current.s.closeToTray) invoke('hide_to_tray').catch(() => {}); // игра идёт — лаунчер уходит в трей (или сворачивается, если трея нет)
      }),
      onExit((x) => {
        setPhase(x.crashed ? 'error' : 'idle');
        if (x.crashed) setError(`Игра завершилась с ошибкой (код ${x.code ?? '?'}). Последние строки лога — ниже.`);
        const w = getCurrentWindow();
        w.show().catch(() => {}); w.unminimize().catch(() => {}); w.setFocus().catch(() => {});
        if (cfg.current.s.notifications) notify('OSMIC', x.crashed ? 'Игра завершилась с ошибкой' : 'Игра закрыта');
      }),
    ];
    return () => { un.forEach((p) => p.then((f) => f())); };
  }, []);

  const play = useCallback(async (mode: string) => {
    const { s: st, active: acc } = cfg.current;
    if (!acc) return;
    setError(null); setNotice(null); setLogs([]); setProgress({ stage: 'init', label: 'Подготовка…', percent: 0, done: 0, total: 0 });
    setPhase('preparing');
    try {
      const token = await requestLaunchToken(acc.token, mode);
      if (!token) setNotice('Сервер OSMIC не выдал токен входа (обновите backend): игра запустится без него.');
      await gameLaunch({
        nickname: acc.nickname, gameDir: st.gameDir, javaPath: st.javaPath, ramMb: st.ramMb,
        width: st.width, height: st.height, fullscreen: st.fullscreen, server: st.serverAddress.trim(),
        mode, verifyFiles: st.verifyFiles, launchToken: token,
      });
    } catch (e) {
      setError(errMsg(e)); setPhase('error'); sfx.error();
    }
  }, []);

  const stop = useCallback(async () => { try { await gameStop(); } catch (e) { setError(errMsg(e)); } setPhase('idle'); }, []);
  const dismiss = useCallback(() => { setError(null); setPhase('idle'); }, []);

  const value = useMemo(() => ({ phase, progress, logs, error, notice, play, stop, dismiss }), [phase, progress, logs, error, notice, play, stop, dismiss]);
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
export const useGame = () => {
  const c = useContext(GameContext);
  if (!c) throw new Error('GameProvider отсутствует');
  return c;
};
