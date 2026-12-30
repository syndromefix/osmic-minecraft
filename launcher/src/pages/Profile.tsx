import { useCallback, useEffect, useRef, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { api, capePath, errMsg, skinPath } from '../lib/http';
import type { CapeInfo } from '../lib/types';
import { useAccounts } from '../lib/accounts';
import { useSettings } from '../lib/settings';
import { useToast } from '../lib/toast';
import { fmtDate, fmtNum } from '../lib/format';
import { DEFAULT_SKIN, useApiImage } from '../lib/images';
import { checkPng, uploadFile } from '../lib/upload';
import { Head } from '../components/Head';
import { NickName, RankBadge } from '../components/Rank';
import { Orbit } from '../components/Orbit';
import { Skin3D } from '../components/Skin3D';
import { Modal, Spinner } from '../components/ui';
import { IconCube, IconExternal, IconRefresh } from '../components/Icons';

type Pending = { file: File; url: string };

/** Профиль: 3D-персонаж, скин и плащ (как в кабинете на сайте). Косметики в магазине больше нет. */
export function Profile() {
  const { active, refresh } = useAccounts();
  const { s } = useSettings();
  const toast = useToast();
  const token = active!.token;
  const me = active!.me;
  const nick = active!.nickname;

  const [cape, setCape] = useState<CapeInfo | null>(null);
  const [model, setModel] = useState<'classic' | 'slim'>(me?.skinModel === 'slim' ? 'slim' : 'classic');
  const [pSkin, setPSkin] = useState<Pending | null>(null);
  const [pCape, setPCape] = useState<Pending | null>(null);
  const [buy, setBuy] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [walking, setWalking] = useState(false);
  const skinInput = useRef<HTMLInputElement>(null);
  const capeInput = useRef<HTMLInputElement>(null);

  const loadCape = useCallback(() => api<CapeInfo>('/me/cape', { token }).then(setCape).catch(() => setCape(null)), [token]);
  const loadAll = useCallback(async () => { await Promise.all([loadCape(), refresh()]); }, [loadCape, refresh]);
  useEffect(() => { loadAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- что показываем на модели: новый (ещё не сохранённый) файл имеет приоритет — это «примерка» ----
  const ownSkin = useApiImage(me?.skinVersion != null ? skinPath(nick, me.skinVersion) : null);
  const ownCape = useApiImage(cape?.hasCape && cape.version != null ? capePath(nick, cape.version) : null);
  const skinSrc = pSkin?.url ?? ownSkin ?? DEFAULT_SKIN;
  const capeSrc = pCape?.url ?? ownCape ?? null;
  const shownModel = pSkin ? model : me?.skinModel ?? 'classic';

  async function pick(kind: 'skin' | 'cape', file: File | undefined) {
    if (!file) return;
    const r = await checkPng(file, kind === 'skin' ? [[64, 64], [64, 32]] : [[64, 32]], kind === 'skin' ? 'скина' : 'плаща');
    if ('error' in r) return toast('err', r.error);
    if (kind === 'skin') { if (pSkin) URL.revokeObjectURL(pSkin.url); setPSkin({ file, url: r.url }); }
    else { if (pCape) URL.revokeObjectURL(pCape.url); setPCape({ file, url: r.url }); }
  }

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try { await fn(); toast('ok', ok); await Promise.all([loadCape(), refresh()]); } catch (e) { toast('err', errMsg(e)); } finally { setBusy(null); }
  }

  const saveSkin = () => run('skin', async () => { await uploadFile('PUT', '/me/skin', token, pSkin!.file, 'skin.png', { model }); setPSkin(null); }, 'Скин сохранён — он уже виден и на сайте');
  const saveCape = () => run('cape', async () => { await uploadFile('PUT', '/me/cape', token, pCape!.file, 'cape.png'); setPCape(null); }, 'Плащ сохранён');
  const del = (path: string, ok: string, key: string) => run(key, () => api(path, { method: 'DELETE', token }), ok);

  return (
    <div className="rise mx-auto flex max-w-[1100px] flex-col gap-5 p-6">
      {/* Шапка профиля: ник всегда виден целиком (переносится, не обрезается), привилегия — ровная плашка под ним */}
      <section className="panel flex items-center gap-5 p-5">
        <Head nick={nick} skinVersion={me?.skinVersion} size={76} online ring="rgb(var(--c-card))" />
        <div className="min-w-0 flex-1">
          <NickName nick={nick} color={me?.rank.nickColor} className="block break-all text-3xl font-black leading-tight" />
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {me && <RankBadge rank={me.rank} />}
            <span className="text-xs text-mute">Регистрация: <b className="text-ink">{fmtDate(me?.registeredAt)}</b></span>
          </div>
        </div>
        <div className="shrink-0 rounded-2xl border border-white/[0.06] bg-bg2/70 px-5 py-3 text-center">
          <Orbit amount={me?.orbitBalance ?? 0} size={18} className="text-xl font-black" />
          <div className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-mute">Баланс</div>
        </div>
      </section>

      <div className="grid grid-cols-[1fr_380px] gap-5">
        {/* 3D-персонаж */}
        <section className="panel relative flex flex-col items-center overflow-hidden p-4">
          <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(55% 45% at 50% 42%, rgb(var(--c-accent) / .24), transparent 72%)' }} />
          <div className="relative flex w-full items-center justify-between">
            <div className="chip"><IconCube width={14} height={14} />Тяните — вращение · колесо — масштаб</div>
            <button className="btn btn-ghost btn-sm" onClick={() => setWalking((w) => !w)}>{walking ? 'Стоять' : 'Идти'}</button>
          </div>
          <div className="relative mt-1"><Skin3D skinSrc={skinSrc} model={shownModel} capeSrc={capeSrc} walking={walking} width={400} height={470} /></div>
          {(pSkin || pCape) && <div className="chip relative border-accent/40 bg-accent/10 text-ink">Примерка: изменения ещё не сохранены</div>}
        </section>

        <div className="flex flex-col gap-5">
          {/* Скин */}
          <section className="panel p-5">
            <h2 className="card-title">Скин</h2>
            <p className="mt-1 text-xs text-mute">PNG 64×64 или 64×32, до 64 КБ. Сохранённый скин сразу меняется и на сайте, и в игре.</p>
            <div className="mt-3 flex gap-1 rounded-xl border border-white/[0.06] bg-bg2/80 p-1">
              {(['classic', 'slim'] as const).map((m) => (
                <button key={m} className="tab flex-1" data-active={(pSkin ? model : me?.skinModel ?? 'classic') === m} disabled={!pSkin} onClick={() => setModel(m)}>{m === 'classic' ? 'Классика (4 px)' : 'Тонкие руки (3 px)'}</button>
              ))}
            </div>
            <input ref={skinInput} type="file" accept="image/png" hidden onChange={(e) => { pick('skin', e.target.files?.[0]); e.target.value = ''; }} />
            <div className="mt-3 flex flex-wrap gap-2">
              {pSkin ? (
                <>
                  <button className="btn btn-primary flex-1" disabled={busy === 'skin'} onClick={saveSkin}>{busy === 'skin' ? <Spinner size={14} /> : null}Сохранить</button>
                  <button className="btn btn-ghost" onClick={() => { URL.revokeObjectURL(pSkin.url); setPSkin(null); }}>Отмена</button>
                </>
              ) : (
                <>
                  <button className="btn btn-primary flex-1" onClick={() => skinInput.current?.click()}>Выбрать PNG…</button>
                  {me?.skinVersion != null && <button className="btn btn-danger" disabled={busy === 'dskin'} onClick={() => del('/me/skin', 'Скин удалён', 'dskin')}>Удалить</button>}
                </>
              )}
            </div>
          </section>

          {/* Плащ */}
          <section className="panel p-5">
            <h2 className="card-title">Плащ</h2>
            {!cape ? <div className="mt-3 text-xs text-mute">Загрузка…</div> : !cape.unlocked ? (
              <>
                <p className="mt-1 text-xs text-mute">Плащ — отдельная покупка: после неё вы сможете загрузить свою текстуру плаща 64×32 (PNG).</p>
                <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-bg2 px-3 py-2.5 text-sm"><span className="text-mute">Цена</span><Orbit amount={cape.price} size={16} /></div>
                <button className="btn btn-primary mt-3 w-full" onClick={() => setBuy(true)}>Купить плащ</button>
              </>
            ) : (
              <>
                <p className="mt-1 text-xs text-mute">Текстура плаща: PNG ровно 64×32, до 64 КБ. {cape.hasCape ? 'Сейчас плащ установлен.' : 'Плащ пока не загружен.'}</p>
                <input ref={capeInput} type="file" accept="image/png" hidden onChange={(e) => { pick('cape', e.target.files?.[0]); e.target.value = ''; }} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {pCape ? (
                    <>
                      <button className="btn btn-primary flex-1" disabled={busy === 'cape'} onClick={saveCape}>{busy === 'cape' ? <Spinner size={14} /> : null}Сохранить</button>
                      <button className="btn btn-ghost" onClick={() => { URL.revokeObjectURL(pCape.url); setPCape(null); }}>Отмена</button>
                    </>
                  ) : (
                    <>
                      <button className="btn btn-primary flex-1" onClick={() => capeInput.current?.click()}>{cape.hasCape ? 'Заменить PNG…' : 'Выбрать PNG…'}</button>
                      {cape.hasCape && <button className="btn btn-danger" disabled={busy === 'dcape'} onClick={() => del('/me/cape', 'Плащ снят', 'dcape')}>Снять</button>}
                    </>
                  )}
                </div>
              </>
            )}
          </section>

          <div className="flex gap-2">
            <button className="btn btn-ghost flex-1" onClick={() => openUrl(`${s.siteUrl.replace(/\/+$/, '')}/cabinet`).catch(() => {})}><IconExternal width={16} height={16} />Кабинет на сайте</button>
            <button className="btn btn-ghost" onClick={loadAll} title="Обновить данные"><IconRefresh width={16} height={16} /></button>
          </div>
        </div>
      </div>

      {buy && cape && (
        <Modal title="Покупка плаща" onClose={() => setBuy(false)} width={380}>
          <div className="space-y-1.5 rounded-xl border border-line bg-bg2 p-3 text-sm">
            <div className="flex justify-between"><span className="text-mute">Цена</span><Orbit amount={cape.price} size={16} /></div>
            <div className="flex justify-between"><span className="text-mute">Баланс</span><Orbit amount={me?.orbitBalance ?? 0} size={16} /></div>
            <div className="flex justify-between border-t border-line pt-1.5"><span className="text-mute">Останется</span>{(me?.orbitBalance ?? 0) >= cape.price ? <Orbit amount={(me?.orbitBalance ?? 0) - cape.price} size={16} /> : <span className="font-bold text-err">не хватает {fmtNum(cape.price - (me?.orbitBalance ?? 0))}</span>}</div>
          </div>
          <p className="mt-3 text-[11px] text-mute">Списание выполняет сервер по актуальной цене. Покупка сразу появится и на сайте.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => setBuy(false)}>Отмена</button>
            <button className="btn btn-primary" disabled={(me?.orbitBalance ?? 0) < cape.price} onClick={() => { setBuy(false); run('buy', () => api('/me/cape/purchase', { method: 'POST', token }), 'Плащ куплен — теперь можно загрузить текстуру'); }}>Купить</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
