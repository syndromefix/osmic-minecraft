import { useCallback, useEffect, useRef, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { api, errMsg } from '../lib/http';
import type { Brief, FriendsOverview, Page, Profile } from '../lib/types';
import { useAccounts } from '../lib/accounts';
import { useSettings } from '../lib/settings';
import { useToast } from '../lib/toast';
import { POLL_FRIENDS_MS, modeLabel } from '../lib/config';
import { fmtDate } from '../lib/format';
import { notify } from '../lib/notify';
import { Head } from '../components/Head';
import { NickName, RankBadge } from '../components/Rank';
import { Empty, ErrorBox, Modal, Skeleton, Spinner } from '../components/ui';
import { IconCheck, IconClose, IconExternal, IconPlus, IconSearch } from '../components/Icons';

type Tab = 'all' | 'online' | 'offline' | 'requests';

export function Friends({ onCount }: { onCount: (n: number) => void }) {
  const { active } = useAccounts();
  const { s } = useSettings();
  const toast = useToast();
  const token = active!.token;

  const [data, setData] = useState<FriendsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [viewing, setViewing] = useState<Brief | null>(null);
  const [confirm, setConfirm] = useState<Brief | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const prevOnline = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api<FriendsOverview>('/me/friends', { token });
      setData(d); setError(null); onCount(d.incoming.length);
      // Уведомление, когда друг заходит в сеть (только после первой загрузки)
      const now = new Set(d.friends.filter((f) => f.online).map((f) => f.nickname));
      if (prevOnline.current && s.notifications) {
        for (const n of now) if (!prevOnline.current.has(n)) notify('OSMIC · Друзья', `${n} в сети`);
      }
      prevOnline.current = now;
    } catch (e) { setError(errMsg(e)); }
  }, [token, onCount, s.notifications]);

  useEffect(() => { load(); const id = setInterval(load, POLL_FRIENDS_MS); return () => clearInterval(id); }, [load]);

  // Активность (статус, текущий режим) подгружаем для друзей в сети
  useEffect(() => {
    if (!data) return;
    const need = data.friends.filter((f) => f.online);
    let off = false;
    Promise.all(need.map((f) => api<Profile>(`/players/${encodeURIComponent(f.nickname)}`, { token }).then((p) => [f.nickname, p] as const).catch(() => null)))
      .then((res) => { if (!off) setProfiles((prev) => { const n = { ...prev }; res.forEach((r) => { if (r) n[r[0]] = r[1]; }); return n; }); });
    return () => { off = true; };
  }, [data, token]);

  async function act(key: string, fn: () => Promise<unknown>, okText: string) {
    setBusy(key);
    try { await fn(); toast('ok', okText); await load(); } catch (e) { toast('err', errMsg(e)); } finally { setBusy(null); }
  }
  const enc = encodeURIComponent;

  const friends = data?.friends ?? [];
  const shown = tab === 'online' ? friends.filter((f) => f.online) : tab === 'offline' ? friends.filter((f) => !f.online) : friends;
  const sorted = [...shown].sort((a, b) => Number(b.online) - Number(a.online) || a.nickname.localeCompare(b.nickname));

  return (
    <div className="rise mx-auto max-w-[1080px] p-6">
      <div className="mb-4 flex items-end justify-between">
        <div><div className="eyebrow">Социальное</div><h1 className="text-3xl font-black">Друзья</h1></div>
        <div className="flex gap-1 rounded-xl border border-line bg-card p-1">
          {([['all', `Все${data ? ` · ${friends.length}` : ''}`], ['online', `В сети${data ? ` · ${friends.filter((f) => f.online).length}` : ''}`], ['offline', 'Не в сети'], ['requests', `Заявки${data && data.incoming.length ? ` · ${data.incoming.length}` : ''}`]] as [Tab, string][])
            .map(([id, label]) => <button key={id} className="tab" data-active={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        </div>
      </div>

      <FriendSearch token={token} friends={friends} outgoing={data?.outgoing ?? []} onAdded={load} />

      <div className="mt-5">
        {error && !data ? <ErrorBox text={error} onRetry={load} />
          : !data ? <div className="grid grid-cols-2 gap-3"><Skeleton className="h-[76px]" /><Skeleton className="h-[76px]" /><Skeleton className="h-[76px]" /></div>
          : tab === 'requests' ? (
            <div className="space-y-5">
              <Section title="Входящие заявки" empty="Входящих заявок нет">
                {data.incoming.map((b) => (
                  <Card key={b.nickname} b={b} sub="Хочет добавить вас в друзья" onOpen={() => setViewing(b)}>
                    <button className="btn btn-primary btn-sm" disabled={busy === 'a' + b.nickname} onClick={() => act('a' + b.nickname, () => api(`/friends/requests/${enc(b.nickname)}/accept`, { method: 'POST', token }), `${b.nickname} теперь ваш друг`)}><IconCheck width={14} height={14} />Принять</button>
                    <button className="btn btn-ghost btn-sm" disabled={busy === 'd' + b.nickname} onClick={() => act('d' + b.nickname, () => api(`/friends/requests/${enc(b.nickname)}`, { method: 'DELETE', token }), 'Заявка отклонена')}>Отклонить</button>
                  </Card>
                ))}
              </Section>
              <Section title="Исходящие заявки" empty="Исходящих заявок нет">
                {data.outgoing.map((b) => (
                  <Card key={b.nickname} b={b} sub="Ожидает ответа" onOpen={() => setViewing(b)}>
                    <button className="btn btn-ghost btn-sm" disabled={busy === 'c' + b.nickname} onClick={() => act('c' + b.nickname, () => api(`/friends/requests/${enc(b.nickname)}`, { method: 'DELETE', token }), 'Заявка отменена')}>Отменить</button>
                  </Card>
                ))}
              </Section>
            </div>
          ) : sorted.length === 0 ? (
            <Empty title={tab === 'all' ? 'У вас пока нет друзей' : tab === 'online' ? 'Никто из друзей сейчас не в сети' : 'Все друзья сейчас в сети'}
              text={tab === 'all' ? 'Найдите игрока по никнейму в поиске выше и отправьте заявку.' : undefined} />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {sorted.map((b) => {
                const p = profiles[b.nickname];
                const m = modeLabel(p?.currentMode);
                const sub = !b.online ? 'Не в сети' : m ? `Играет: ${m}` : p?.statusText ? p.statusText : 'В сети';
                return (
                  <Card key={b.nickname} b={b} sub={sub} onOpen={() => setViewing(b)}>
                    <button className="btn btn-ghost btn-sm" title="Удалить из друзей" onClick={(e) => { e.stopPropagation(); setConfirm(b); }}><IconClose width={14} height={14} /></button>
                  </Card>
                );
              })}
            </div>
          )}
      </div>

      {viewing && <PlayerModal brief={viewing} token={token} siteUrl={s.siteUrl} onClose={() => setViewing(null)} />}
      {confirm && (
        <Modal title="Удалить из друзей?" onClose={() => setConfirm(null)} width={380}>
          <p className="text-sm text-mute">Игрок <b className="text-ink">{confirm.nickname}</b> исчезнет из списка друзей — и в лаунчере, и на сайте.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => setConfirm(null)}>Отмена</button>
            <button className="btn btn-danger" onClick={() => { const b = confirm; setConfirm(null); act('r' + b.nickname, () => api(`/friends/${enc(b.nickname)}`, { method: 'DELETE', token }), `${b.nickname} удалён из друзей`); }}>Удалить</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-extrabold text-mute">{title}</h2>
      {children.length ? <div className="grid grid-cols-2 gap-3">{children}</div> : <Empty title={empty} />}
    </div>
  );
}

function Card({ b, sub, onOpen, children }: { b: Brief; sub: string; onOpen: () => void; children?: React.ReactNode }) {
  return (
    <div onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className="group panel panel-hover flex cursor-pointer items-center gap-3 p-3">
      <Head nick={b.nickname} skinVersion={b.skinVersion} size={46} online={b.online} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2"><NickName nick={b.nickname} color={b.rank.nickColor} className="truncate text-sm font-extrabold" /><RankBadge rank={b.rank} /></div>
        <div className={`mt-0.5 truncate text-xs ${b.online ? 'font-semibold text-ok' : 'text-mute'}`}>{sub}</div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

function FriendSearch({ token, friends, outgoing, onAdded }: { token: string; friends: Brief[]; outgoing: Brief[]; onAdded: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Brief[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<Set<string>>(new Set());

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setRes(null); return; }
    setLoading(true);
    const id = setTimeout(() => {
      api<Page<Brief>>(`/players?query=${encodeURIComponent(query)}&size=6`, { token })
        .then((p) => setRes(p.items)).catch(() => setRes([])).finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(id);
  }, [q, token]);

  const isFriend = (n: string) => friends.some((f) => f.nickname.toLowerCase() === n.toLowerCase());
  const isOut = (n: string) => sent.has(n) || outgoing.some((f) => f.nickname.toLowerCase() === n.toLowerCase());

  async function add(n: string) {
    try { await api(`/friends/requests/${encodeURIComponent(n)}`, { method: 'POST', token }); setSent((s) => new Set(s).add(n)); toast('ok', `Заявка отправлена: ${n}`); onAdded(); }
    catch (e) { toast('err', errMsg(e)); }
  }

  return (
    <div className="relative">
      <IconSearch width={18} height={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />
      <input className="input pl-10" placeholder="Найти игрока по никнейму…" value={q} onChange={(e) => setQ(e.target.value)} />
      {loading && <span className="absolute right-3.5 top-1/2 -translate-y-1/2"><Spinner size={16} /></span>}
      {res && (
        <div className="pop panel absolute z-30 mt-2 w-full p-2">
          {res.length === 0 ? <div className="px-3 py-2 text-sm text-mute">Никого не найдено</div> : res.map((b) => (
            <div key={b.nickname} className="flex items-center gap-3 rounded-xl p-2 hover:bg-card2">
              <Head nick={b.nickname} skinVersion={b.skinVersion} size={34} online={b.online} />
              <div className="min-w-0 flex-1"><NickName nick={b.nickname} color={b.rank.nickColor} className="block truncate text-sm font-bold" /></div>
              {isFriend(b.nickname) ? <span className="chip">Друг</span>
                : isOut(b.nickname) ? <span className="chip">Заявка отправлена</span>
                : <button className="btn btn-primary btn-sm" onClick={() => add(b.nickname)}><IconPlus width={14} height={14} />В друзья</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PlayerModal({ brief, token, siteUrl, onClose }: { brief: Brief; token: string; siteUrl: string; onClose: () => void }) {
  const [p, setP] = useState<Profile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<Profile>(`/players/${encodeURIComponent(brief.nickname)}`, { token }).then(setP).catch((e) => setErr(errMsg(e))); }, [brief.nickname, token]);
  const m = modeLabel(p?.currentMode);
  return (
    <Modal title="Профиль игрока" onClose={onClose} width={460}>
      <div className="flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-bg2/70 p-4">
        <Head nick={brief.nickname} skinVersion={brief.skinVersion} size={72} online={brief.online} ring="rgb(var(--c-bg2))" />
        <div className="min-w-0">
          <NickName nick={brief.nickname} color={brief.rank.nickColor} className="block truncate text-2xl font-black" />
          <RankBadge rank={brief.rank} className="mt-1" />
          <div className={`mt-1.5 text-xs font-semibold ${brief.online ? 'text-ok' : 'text-mute'}`}>{brief.online ? (m ? `Играет: ${m}` : 'В сети') : 'Не в сети'}</div>
        </div>
      </div>
      {err ? <div className="mt-4"><ErrorBox text={err} /></div> : !p ? <Skeleton className="mt-4 h-24" /> : (
        <div className="mt-4 space-y-3">
          {p.statusText && <div className="rounded-xl border border-line bg-bg2 px-3 py-2 text-sm italic text-mute">«{p.statusText}»</div>}
          <div className="grid grid-cols-2 gap-2 text-center">
            <Stat label="Друзья" value={p.friendsCount ?? 'скрыто'} />
            <Stat label="Регистрация" value={fmtDate(p.registeredAt)} small />
          </div>
          {p.guild && <div className="flex justify-between rounded-xl border border-line bg-bg2 px-3 py-2 text-xs text-mute"><span>Гильдия</span><b style={{ color: p.guild.color }}>{p.guild.name}{p.guild.tag ? ` [${p.guild.tag}]` : ''}</b></div>}
        </div>
      )}
      <button className="btn btn-ghost mt-5 w-full" onClick={() => openUrl(`${siteUrl.replace(/\/+$/, '')}/player/${encodeURIComponent(brief.nickname)}`).catch(() => {})}><IconExternal width={16} height={16} />Открыть полный профиль на сайте</button>
    </Modal>
  );
}
const Stat = ({ label, value, small }: { label: string; value: number | string; small?: boolean }) => (
  <div className="rounded-xl border border-line bg-bg2 px-2 py-3"><div className={`${small ? 'text-sm' : 'text-xl'} font-black tabular-nums`}>{value}</div><div className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-mute">{label}</div></div>
);
