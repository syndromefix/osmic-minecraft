import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export type LaunchOptions = {
  nickname: string;
  gameDir: string;
  javaPath: string;
  ramMb: number;
  width: number;
  height: number;
  fullscreen: boolean;
  server: string;
  mode: string;
  verifyFiles: boolean;
  launchToken: string | null;
};

export type GameProgress = { stage: string; label: string; percent: number; done: number; total: number };
export type GameExit = { code: number | null; crashed: boolean };

export const gameLaunch = (opts: LaunchOptions) => invoke<void>('game_launch', { opts });
export const gameStop = () => invoke<void>('game_stop');
export const gameIsRunning = () => invoke<boolean>('game_is_running');
export const javaDetect = (javaPath: string) => invoke<string | null>('java_detect', { javaPath });
export const systemMemoryMb = () => invoke<number>('system_memory_mb');
export const defaultGameDir = () => invoke<string>('default_game_dir');
export const openPath = (path: string) => invoke<void>('open_path', { path });
export const clearCache = () => invoke<number>('clear_cache');

export const onProgress = (cb: (p: GameProgress) => void): Promise<UnlistenFn> => listen<GameProgress>('game://progress', (e) => cb(e.payload));
export const onLog = (cb: (line: string) => void): Promise<UnlistenFn> => listen<string>('game://log', (e) => cb(e.payload));
export const onStarted = (cb: () => void): Promise<UnlistenFn> => listen('game://started', () => cb());
export const onExit = (cb: (x: GameExit) => void): Promise<UnlistenFn> => listen<GameExit>('game://exit', (e) => cb(e.payload));
