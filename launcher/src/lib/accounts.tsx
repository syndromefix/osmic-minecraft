import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './http';
import { secretDelete, secretGet, secretSet } from './secrets';
import type { Me } from './types';

export type Account = {
  /** Живёт до перезапуска. Ник аккаунт не определяет: он меняется и может перейти к другому аккаунту того же игрока. */
  id: number;
  nickname: string;
  /** Пустая строка — токен пока не прочитан из хранилища ОС (см. secretError). */
  token: string;
  /** null — данные аккаунта пока не получены (например, нет связи с сервером). */
  me: Me | null;
  /** Ник, под которым токен лежит в хранилище ОС. Отстаёт от nickname, если после смены ника переписать токен не удалось. */
  savedAs: string;
  /** Почему хранилище ОС не отдало токен. Аккаунт при этом не удаляется: хранилище могут разблокировать. */
  secretError: string | null;
};

type Ctx = {
  ready: boolean;
  accounts: Account[];
  active: Account | null;
  /** Меняется при каждом переключении аккаунта: ключ для полного сброса интерфейса (ТЗ 18.4). */
  epoch: number;
  addAccount: (token: string, me: Me) => Promise<void>;
  switchTo: (id: number) => void;
  signOut: (id: number) => Promise<void>;
  /** Фоновое обновление активного аккаунта. К хранилищу ОС без нужды не обращается, чтобы не показывать запрос пароля. */
  refresh: () => Promise<void>;
  /** Кнопка «Повторить»: заново читает токены и данные аккаунтов, которые не загрузились. */
  retry: () => Promise<void>;
};

const KEY = 'osmic.launcher.accounts.v1';
type State = { accounts: Account[]; activeId: number | null };
type Stored = { nicknames: string[]; active: string | null };
const secretKey = (nick: string) => `account:${nick.toLowerCase()}`;
const sameNick = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function load(): Stored {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && Array.isArray(p.nicknames)) {
      const all: string[] = p.nicknames.filter((n: unknown) => typeof n === 'string');
      // Прежние версии могли записать один ник дважды, а токен под ним один.
      return { nicknames: all.filter((n, i) => all.findIndex((x) => sameNick(x, n)) === i), active: p.active ?? null };
    }
  } catch { /* повреждено */ }
  return { nicknames: [], active: null };
}
const save = (s: Stored) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } };

/** Читает токен (если его ещё нет) и данные аккаунта. null — аккаунта больше нет: токена нет в хранилище или сервер ответил 401. */
async function check(acc: Account): Promise<Account | null> {
  let token = acc.token;
  if (!token) {
    try { token = (await secretGet(secretKey(acc.savedAs))) ?? ''; }
    catch (e) { return { ...acc, secretError: e instanceof Error ? e.message : String(e) }; }
    if (!token) return null;
  }
  try {
    const me = await api<Me>('/me', { token });
    return { ...acc, nickname: me.nickname, token, me, secretError: null };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    return { ...acc, token, secretError: null };
  }
}

let lastId = 0;

const AccountsContext = createContext<Ctx | null>(null);

/**
 * Несколько независимых аккаунтов OSMIC на одном ПК. В localStorage — только список никнеймов,
 * токены сессий лежат в хранилище ОС (Credential Manager, Secret Service). Пароли не сохраняются нигде.
 * Аккаунт пропадает из списка, только если токена в хранилище точно нет, сервер ответил 401 или игрок вышел сам.
 */
export function AccountsProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [{ accounts, activeId }, setState] = useState<State>({ accounts: [], activeId: null });
  const [epoch, setEpoch] = useState(0);
  // Всегда свежее состояние: после await список мог измениться (вход, выход, фоновое обновление).
  const current = useRef<State>({ accounts: [], activeId: null });

  const commit = useCallback((list: Account[], id: number | null) => {
    current.current = { accounts: list, activeId: id };
    save({ nicknames: list.map((a) => a.savedAs), active: list.find((a) => a.id === id)?.savedAs ?? null });
    setState(current.current);
  }, []);

  /** Удаляет токен, если под этим ником не хранится токен другого аккаунта. */
  const forget = useCallback(async (savedAs: string) => {
    if (current.current.accounts.some((a) => sameNick(a.savedAs, savedAs))) return;
    await secretDelete(secretKey(savedAs)).catch(() => {});
  }, []);

  const remove = useCallback(async (id: number) => {
    const { accounts: list, activeId: open } = current.current;
    const acc = list.find((a) => a.id === id);
    if (!acc) return;
    const next = list.filter((a) => a !== acc);
    const nextActive = open === id ? next[0]?.id ?? null : open;
    commit(next, nextActive);
    if (nextActive !== open) setEpoch((e) => e + 1);
    await forget(acc.savedAs);
  }, [commit, forget]);

  /** После смены ника переносит токен под новый ник. Не вышло — токен остаётся под старым, и savedAs на него указывает. */
  const moveSecret = useCallback(async (id: number) => {
    const acc = current.current.accounts.find((a) => a.id === id);
    if (!acc?.token || sameNick(acc.savedAs, acc.nickname)) return;
    // Новый ник раньше был у другого нашего аккаунта, и его токен ещё не перенесён: перезаписывать нельзя.
    if (current.current.accounts.some((a) => a.id !== id && sameNick(a.savedAs, acc.nickname))) return;
    try { await secretSet(secretKey(acc.nickname), acc.token); } catch { return; }
    const { accounts: list, activeId: open } = current.current;
    if (list.some((a) => a.id === id)) {
      commit(list.map((a) => (a.id === id ? { ...a, savedAs: acc.nickname } : a)), open);
      await forget(acc.savedAs);
    } else await forget(acc.nickname);   // пока сохраняли, из аккаунта вышли
  }, [commit, forget]);

  /** Проверяет аккаунт и вносит результат в список, если за это время из него не вышли. */
  const update = useCallback(async (acc: Account) => {
    const fresh = await check(acc);
    const { accounts: list, activeId: open } = current.current;
    if (!list.some((a) => a.id === acc.id)) return;
    if (!fresh) return remove(acc.id);
    // В этот же аккаунт уже вошли заново — остаётся тот вход. Сравниваем почту: ник мог перейти к другому аккаунту.
    const twin = fresh.me && list.find((a) => a.id !== acc.id && a.me?.email === fresh.me!.email);
    if (twin) {
      if (open === acc.id) commit(list, twin.id);
      return remove(acc.id);
    }
    // savedAs берём текущий: пока шёл запрос, токен могли перенести под новый ник.
    commit(list.map((a) => (a.id === acc.id ? { ...fresh, savedAs: a.savedAs } : a)), open);
  }, [commit, remove]);

  /** По одному: перенос токена зависит от того, какие ники уже освободились. */
  const moveSecrets = useCallback(async () => {
    for (const a of current.current.accounts) await moveSecret(a.id);
  }, [moveSecret]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;   // StrictMode запускает эффект дважды
    started.current = true;
    (async () => {
      const stored = load();
      const list = stored.nicknames.map((n): Account => ({ id: ++lastId, nickname: n, token: '', me: null, savedAs: n, secretError: null }));
      commit(list, (list.find((a) => a.savedAs === stored.active) ?? list[0])?.id ?? null);
      await Promise.all(list.map(update));
      await moveSecrets();
      setReady(true);
    })();
  }, [commit, update, moveSecrets]);

  const addAccount = useCallback(async (token: string, me: Me) => {
    const holder = () => current.current.accounts.find((a) => sameNick(a.savedAs, me.nickname));
    const other = (a?: Account) => !!a?.me && a.me.email !== me.email;
    // Под этим ником может лежать токен другого нашего аккаунта, который сменил ник: сначала переносим его.
    const h = holder();
    if (h && !h.me) await update(h);   // ещё не загружен — узнаём, чей он
    if (h && other(holder())) {
      // Память могла устареть: новый ник прежнего владельца узнаём у сервера.
      await update(holder()!);
      await moveSecret(h.id);
      if (other(holder())) throw new Error(`Не удалось сохранить вход: под ником ${me.nickname} в хранилище паролей лежит вход другого аккаунта. Разблокируйте хранилище и повторите.`);
    }
    await secretSet(secretKey(me.nickname), token);
    const replaced = current.current.accounts.filter((a) => a.me?.email === me.email || sameNick(a.savedAs, me.nickname));
    const added: Account = { id: ++lastId, nickname: me.nickname, token, me, savedAs: me.nickname, secretError: null };
    commit([...current.current.accounts.filter((a) => !replaced.includes(a)), added], added.id);
    setEpoch((e) => e + 1);
    for (const a of replaced) await forget(a.savedAs);
  }, [commit, forget, moveSecret, update]);

  const switchTo = useCallback((id: number) => {
    if (id === current.current.activeId) return;
    commit(current.current.accounts, id);
    setEpoch((e) => e + 1);
  }, [commit]);

  const signOut = useCallback(async (id: number) => {
    const acc = current.current.accounts.find((a) => a.id === id);
    if (acc?.token) await api('/auth/logout', { method: 'POST', token: acc.token }).catch(() => {});
    await remove(id);
  }, [remove]);

  const refresh = useCallback(async () => {
    const find = (id: number | null) => current.current.accounts.find((a) => a.id === id);
    const before = find(current.current.activeId);
    if (!before?.token) return;
    await update(before);
    const after = find(before.id);
    if (after && after.nickname !== before.nickname) await moveSecret(after.id);
  }, [update, moveSecret]);

  const retry = useCallback(async () => {
    await Promise.all(current.current.accounts.filter((a) => !a.me).map(update));
    await moveSecrets();
  }, [update, moveSecrets]);

  const active = accounts.find((a) => a.id === activeId) ?? null;
  const value = useMemo(() => ({ ready, accounts, active, epoch, addAccount, switchTo, signOut, refresh, retry }),
    [ready, accounts, active, epoch, addAccount, switchTo, signOut, refresh, retry]);
  return <AccountsContext.Provider value={value}>{children}</AccountsContext.Provider>;
}

export function useAccounts() {
  const c = useContext(AccountsContext);
  if (!c) throw new Error('AccountsProvider отсутствует');
  return c;
}
