'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, Me } from './api';

export type Account = { token: string; me: Me };

type Ctx = {
  ready: boolean;
  accounts: Account[];
  active: Account | null;
  addAccount: (token: string, me: Me) => void;
  switchTo: (token: string) => void;
  signOut: (token: string) => Promise<void>;
  refresh: () => Promise<void>;
};

const KEY = 'osmic.accounts.v1';
type State = { accounts: Account[]; activeToken: string | null };
type Stored = { tokens: string[]; active: string | null };

function load(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p.tokens)) return { tokens: p.tokens.filter((t: unknown) => typeof t === 'string'), active: p.active ?? null };
    }
  } catch { /* повреждённое хранилище */ }
  return { tokens: [], active: null };
}
function save(s: Stored) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* приватный режим */ }
}

/**
 * Меняет сохранённый список, а не переписывает его из памяти: там могут быть токены, которых в памяти нет, —
 * аккаунт не загрузился из-за сети или добавлен в другой вкладке.
 */
function change(f: (s: Stored) => Stored) { save(f(load())); }

type Checked = { token: string; me: Me | null; invalid: boolean };
/** invalid — сервер ответил 401. Любая другая ошибка о самом токене ничего не говорит. */
async function check(token: string): Promise<Checked> {
  try { return { token, me: await api<Me>('/me', { token }), invalid: false }; }
  catch (e) { return { token, me: null, invalid: e instanceof ApiError && e.status === 401 }; }
}

const RETRY_MIN = 5_000, RETRY_MAX = 60_000;

const AccountsContext = createContext<Ctx | null>(null);

/**
 * Несколько независимых аккаунтов на одном устройстве: хранится только список токенов сессий
 * (пароли не хранятся). Данные аккаунтов всегда запрашиваются у сервера.
 * Не загрузившиеся аккаунты (кроме 401) остаются сохранёнными и появляются сами, когда сервер ответит.
 * Компромисс: токен в localStorage доступен скриптам страницы → важна защита от XSS.
 */
export function AccountsProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [{ accounts, activeToken }, setState] = useState<State>({ accounts: [], activeToken: null });
  // Всегда свежее состояние: после await список мог измениться.
  const current = useRef<State>({ accounts: [], activeToken: null });
  const retryNow = useRef<() => void>(() => {});
  const commit = useCallback((list: Account[], token: string | null) => {
    current.current = { accounts: list, activeToken: token };
    setState(current.current);
  }, []);

  /** Вносит результаты проверки токенов в память и хранилище. */
  const settle = useCallback((results: Checked[]) => {
    const { accounts: known, activeToken: token } = current.current;
    const saved = load();
    const list = [...known];
    const drop = new Map<string, string | null>();   // токен → чем заменить его в active
    for (const r of results) {
      if (r.invalid) { drop.set(r.token, null); continue; }
      if (!r.me || !saved.tokens.includes(r.token)) continue;   // не ответил или из аккаунта уже вышли
      const me = r.me;
      // В этот аккаунт уже вошли заново: остаётся тот вход. Сравниваем почту: ник мог перейти к другому аккаунту.
      const twin = list.find((a) => a.me.email === me.email);
      if (twin) { if (twin.token !== r.token) drop.set(r.token, twin.token); } else list.push({ token: r.token, me });
    }
    if (drop.size) change((s) => ({ tokens: s.tokens.filter((t) => !drop.has(t)), active: s.active && drop.has(s.active) ? drop.get(s.active) ?? null : s.active }));
    const { tokens, active } = load();
    list.sort((a, b) => tokens.indexOf(a.token) - tokens.indexOf(b.token));
    // Открытый аккаунт не меняем, даже если загрузился сохранённый как активный: страница пересоздалась бы посреди работы.
    commit(list, token ?? (list.find((a) => a.token === active) ?? list[0])?.token ?? null);
  }, [commit]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting = load().tokens;
    let busy = false, delay = RETRY_MIN;
    const run = async () => {
      if (busy || cancelled) return;
      clearTimeout(timer);
      busy = true;
      const results = await Promise.all(waiting.map(check));
      busy = false;
      if (cancelled) return;
      settle(results);
      setReady(true);
      waiting = results.filter((r) => !r.me && !r.invalid && load().tokens.includes(r.token)).map((r) => r.token);
      if (waiting.length) { timer = setTimeout(run, delay); delay = Math.min(delay * 2, RETRY_MAX); }
    };
    retryNow.current = () => { if (waiting.length) { delay = RETRY_MIN; run(); } };
    const online = () => retryNow.current();
    window.addEventListener('online', online);
    run();
    return () => { cancelled = true; clearTimeout(timer); window.removeEventListener('online', online); };
  }, [settle]);

  const addAccount = useCallback((token: string, me: Me) => {
    // та же почта = тот же аккаунт: заменяем старый токен
    const same = (a: Account) => a.me.email === me.email;
    const { accounts: known } = current.current;
    const old = known.filter(same).map((a) => a.token);
    change((s) => ({ tokens: [...s.tokens.filter((t) => t !== token && !old.includes(t)), token], active: token }));
    commit([...known.filter((a) => !same(a)), { token, me }], token);
    // Сервер отвечает: сразу проверяем ждущие токены. Среди них может быть старый вход в этот же аккаунт.
    retryNow.current();
  }, [commit]);

  const switchTo = useCallback((token: string) => {
    change((s) => ({ ...s, active: token }));
    commit(current.current.accounts, token);
  }, [commit]);

  const signOut = useCallback(async (token: string) => {
    try { await api('/auth/logout', { method: 'POST', token }); } catch { /* сессия могла истечь */ }
    const { accounts: known, activeToken: open } = current.current;
    const next = known.filter((a) => a.token !== token);
    const active = open === token ? next[0]?.token ?? null : open;
    change((s) => ({ tokens: s.tokens.filter((t) => t !== token), active: s.active === token ? active : s.active }));
    commit(next, active);
  }, [commit]);

  const refresh = useCallback(async () => {
    const token = current.current.activeToken;
    if (!token) return;
    try {
      const me = await api<Me>('/me', { token });
      const { accounts: known, activeToken: open } = current.current;
      commit(known.map((a) => (a.token === token ? { ...a, me } : a)), open);
    } catch { /* оставляем прежние данные */ }
  }, [commit]);

  const value = useMemo<Ctx>(() => ({
    ready, accounts, active: accounts.find((a) => a.token === activeToken) ?? null,
    addAccount, switchTo, signOut, refresh,
  }), [ready, accounts, activeToken, addAccount, switchTo, signOut, refresh]);

  return <AccountsContext.Provider value={value}>{children}</AccountsContext.Provider>;
}

export function useAccounts(): Ctx {
  const c = useContext(AccountsContext);
  if (!c) throw new Error('AccountsProvider отсутствует');
  return c;
}
