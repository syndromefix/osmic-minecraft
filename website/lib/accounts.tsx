'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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

const AccountsContext = createContext<Ctx | null>(null);

/**
 * Несколько независимых аккаунтов на одном устройстве: хранится только список токенов сессий
 * (пароли не хранятся). Данные аккаунтов всегда запрашиваются у сервера.
 * Компромисс: токен в localStorage доступен скриптам страницы → важна защита от XSS.
 */
export function AccountsProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeToken, setActiveToken] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = load();
      const results = await Promise.all(
        stored.tokens.map(async (token) => {
          try {
            return { token, me: await api<Me>('/me', { token }), invalid: false };
          } catch (e) {
            return { token, me: null, invalid: e instanceof ApiError && e.status === 401 };
          }
        }),
      );
      if (cancelled) return;
      const valid: Account[] = results.filter((r) => r.me).map((r) => ({ token: r.token, me: r.me as Me }));
      const keep = results.filter((r) => !r.invalid).map((r) => r.token); // при сетевой ошибке токен не теряем
      const active = valid.find((a) => a.token === stored.active)?.token ?? valid[0]?.token ?? null;
      save({ tokens: keep, active });
      setAccounts(valid);
      setActiveToken(active);
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, []);

  const persist = (list: Account[], active: string | null) => save({ tokens: list.map((a) => a.token), active });

  const addAccount = useCallback((token: string, me: Me) => {
    setAccounts((prev) => {
      // тот же никнейм = тот же аккаунт: заменяем старый токен
      const next = [...prev.filter((a) => a.me.nickname.toLowerCase() !== me.nickname.toLowerCase()), { token, me }];
      persist(next, token);
      return next;
    });
    setActiveToken(token);
  }, []);

  const switchTo = useCallback((token: string) => {
    setActiveToken(token);
    setAccounts((prev) => { persist(prev, token); return prev; });
  }, []);

  const signOut = useCallback(async (token: string) => {
    try { await api('/auth/logout', { method: 'POST', token }); } catch { /* сессия могла истечь */ }
    setAccounts((prev) => {
      const next = prev.filter((a) => a.token !== token);
      setActiveToken((cur) => {
        const active = cur === token ? next[0]?.token ?? null : cur;
        persist(next, active);
        return active;
      });
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    const token = activeToken;
    if (!token) return;
    try {
      const me = await api<Me>('/me', { token });
      setAccounts((prev) => prev.map((a) => (a.token === token ? { ...a, me } : a)));
    } catch { /* оставляем прежние данные */ }
  }, [activeToken]);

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
