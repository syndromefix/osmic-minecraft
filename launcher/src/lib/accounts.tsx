import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from './http';
import { secretDelete, secretGet, secretSet } from './secrets';
import type { Me } from './types';

/** me = null — данные аккаунта пока не получены (например, нет связи с сервером). */
export type Account = { nickname: string; token: string; me: Me | null };

type Ctx = {
  ready: boolean;
  accounts: Account[];
  active: Account | null;
  /** Меняется при каждом переключении аккаунта: ключ для полного сброса интерфейса (ТЗ 18.4). */
  epoch: number;
  addAccount: (token: string, me: Me) => Promise<void>;
  switchTo: (nickname: string) => void;
  signOut: (nickname: string) => Promise<void>;
  refresh: () => Promise<void>;
  reloadAll: () => Promise<void>;
};

const KEY = 'osmic.launcher.accounts.v1';
type Stored = { nicknames: string[]; active: string | null };
const secretKey = (nick: string) => `account:${nick.toLowerCase()}`;

function load(): Stored {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && Array.isArray(p.nicknames)) return { nicknames: p.nicknames.filter((n: unknown) => typeof n === 'string'), active: p.active ?? null };
  } catch { /* повреждено */ }
  return { nicknames: [], active: null };
}
const save = (s: Stored) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

const AccountsContext = createContext<Ctx | null>(null);

/**
 * Несколько независимых аккаунтов OSMIC на одном ПК. В localStorage — только список никнеймов,
 * токены сессий лежат в хранилище ОС (Credential Manager). Пароли не сохраняются нигде.
 */
export function AccountsProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeNick, setActiveNick] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);

  const persist = (list: Account[], active: string | null) => save({ nicknames: list.map((a) => a.nickname), active });

  const loadAll = useCallback(async () => {
    const stored = load();
    const results = await Promise.all(stored.nicknames.map(async (nickname) => {
      const token = await secretGet(secretKey(nickname)).catch(() => null);
      if (!token) return { nickname, token: '', me: null as Me | null, dead: true };
      try { return { nickname, token, me: await api<Me>('/me', { token }), dead: false }; }
      catch (e) { return { nickname, token, me: null, dead: e instanceof ApiError && e.status === 401 }; }
    }));
    // Протухший токен (401) выбрасываем; при сетевой ошибке аккаунт остаётся.
    for (const r of results) if (r.dead) await secretDelete(secretKey(r.nickname)).catch(() => {});
    const list: Account[] = results.filter((r) => !r.dead).map((r) => ({ nickname: r.me?.nickname ?? r.nickname, token: r.token, me: r.me }));
    const active = list.find((a) => a.nickname === stored.active)?.nickname ?? list[0]?.nickname ?? null;
    persist(list, active);
    setAccounts(list);
    setActiveNick(active);
    setReady(true);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const addAccount = useCallback(async (token: string, me: Me) => {
    await secretSet(secretKey(me.nickname), token);
    const next = [...accounts.filter((a) => a.nickname.toLowerCase() !== me.nickname.toLowerCase()), { nickname: me.nickname, token, me }];
    persist(next, me.nickname);
    setAccounts(next);
    setActiveNick(me.nickname);
    setEpoch((e) => e + 1);
  }, [accounts]);

  const switchTo = useCallback((nickname: string) => {
    if (nickname === activeNick) return;
    persist(accounts, nickname);
    setActiveNick(nickname);
    setEpoch((e) => e + 1);
  }, [accounts, activeNick]);

  const signOut = useCallback(async (nickname: string) => {
    const acc = accounts.find((a) => a.nickname === nickname);
    if (acc?.token) await api('/auth/logout', { method: 'POST', token: acc.token }).catch(() => {});
    await secretDelete(secretKey(nickname)).catch(() => {});
    const next = accounts.filter((a) => a.nickname !== nickname);
    const nextActive = activeNick === nickname ? next[0]?.nickname ?? null : activeNick;
    persist(next, nextActive);
    setAccounts(next);
    if (nextActive !== activeNick) { setActiveNick(nextActive); setEpoch((e) => e + 1); }
  }, [accounts, activeNick]);

  const refresh = useCallback(async () => {
    const acc = accounts.find((a) => a.nickname === activeNick);
    if (!acc) return;
    try {
      const me = await api<Me>('/me', { token: acc.token });
      setAccounts((list) => list.map((a) => (a.nickname === acc.nickname ? { ...a, nickname: me.nickname, me } : a)));
      if (me.nickname !== acc.nickname) { await secretSet(secretKey(me.nickname), acc.token).catch(() => {}); setActiveNick(me.nickname); }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await signOut(acc.nickname);
    }
  }, [accounts, activeNick, signOut]);

  const active = accounts.find((a) => a.nickname === activeNick) ?? null;
  const value = useMemo(() => ({ ready, accounts, active, epoch, addAccount, switchTo, signOut, refresh, reloadAll: loadAll }),
    [ready, accounts, active, epoch, addAccount, switchTo, signOut, refresh, loadAll]);
  return <AccountsContext.Provider value={value}>{children}</AccountsContext.Provider>;
}

export function useAccounts() {
  const c = useContext(AccountsContext);
  if (!c) throw new Error('AccountsProvider отсутствует');
  return c;
}
