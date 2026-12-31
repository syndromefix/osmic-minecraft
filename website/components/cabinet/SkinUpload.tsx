'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, CapeInfo, capeOfUrl, DEFAULT_SKIN, skinUrl } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Skin3D } from '../Skin3D';
import { Orbit } from '../Orbit';
import { CardTitle } from '../ui';
import { UserIcon } from '../Icons';

const MAX = 64 * 1024;

/** Проверка PNG прямо в браузере: размер файла и габариты (скин 64×64 или 64×32, плащ 64×32). */
function checkPng(file: File, sizes: [number, number][]): Promise<string | null> {
  return new Promise((resolve) => {
    if (file.type !== 'image/png') return resolve('Нужен PNG-файл');
    if (file.size > MAX) return resolve('Файл больше 64 КБ');
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(sizes.some(([w, h]) => img.naturalWidth === w && img.naturalHeight === h) ? null : `Размер должен быть ${sizes.map(([w, h]) => `${w}×${h}`).join(' или ')} px`); };
    img.onerror = () => { URL.revokeObjectURL(url); resolve('Не удалось прочитать картинку'); };
    img.src = url;
  });
}

/**
 * Скин в 3D и плащ рядом (как на VimeWorld): плащ покупается один раз, после покупки кнопка меняется на
 * «Загрузить плащ», и плащ можно менять на любой бесконечное число раз. Загруженный плащ сразу виден на 3D-модели.
 */
export function SkinUpload() {
  const { active, refresh } = useAccounts();
  const token = active?.token;
  const [skinFile, setSkinFile] = useState<File | null>(null);
  const [skinPreview, setSkinPreview] = useState<string | null>(null);
  const [capeFile, setCapeFile] = useState<File | null>(null);
  const [capePreview, setCapePreview] = useState<string | null>(null);
  const [model, setModel] = useState<'classic' | 'slim'>('classic');
  const [cape, setCape] = useState<CapeInfo | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadCape = useCallback(async () => {
    if (!token) return;
    try { setCape(await api<CapeInfo>('/me/cape', { token })); } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); }
  }, [token]);
  useEffect(() => { loadCape(); }, [loadCape]);

  useEffect(() => {
    if (!skinFile) { setSkinPreview(null); return; }
    const url = URL.createObjectURL(skinFile); setSkinPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [skinFile]);
  useEffect(() => {
    if (!capeFile) { setCapePreview(null); return; }
    const url = URL.createObjectURL(capeFile); setCapePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [capeFile]);

  if (!active) return null;
  const me = active.me;
  const skinSrc = skinPreview ?? (me.skinVersion == null ? DEFAULT_SKIN : skinUrl(me.nickname, me.skinVersion));
  const skinModel = skinPreview ? model : me.skinModel;
  const capeSrc = capePreview ?? (cape?.hasCape && cape.version != null ? capeOfUrl(me.nickname, cape.version) : null);

  async function pickSkin(f: File | null) {
    setMsg(null);
    if (!f) return;
    const err = await checkPng(f, [[64, 64], [64, 32]]);
    if (err) { setMsg({ ok: false, text: err }); return; }
    setSkinFile(f);
  }
  async function pickCape(f: File | null) {
    setMsg(null);
    if (!f) return;
    const err = await checkPng(f, [[64, 32]]);
    if (err) { setMsg({ ok: false, text: `Плащ: ${err}` }); return; }
    setCapeFile(f);
  }

  async function run(fn: () => Promise<unknown>, ok: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(false); }
  }
  const putFile = (path: string, file: File, extra?: Record<string, string>) => {
    const form = new FormData(); form.append('file', file);
    if (extra) Object.entries(extra).forEach(([k, v]) => form.append(k, v));
    return api(path, { method: 'PUT', token, form });
  };

  return (
    <div className="panel space-y-5 p-6">
      <CardTitle icon={<UserIcon size={18} />}>Скин и плащ</CardTitle>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[240px_minmax(0,1fr)]">
        <div className="mx-auto w-60 max-w-full space-y-2">
          <Skin3D skinSrc={skinSrc} model={skinModel} capeSrc={capeSrc} width={240} height={330} />
          <p className="text-center text-xs text-mute">Вращайте мышью, колесо — приближение</p>
        </div>

        <div className="space-y-6">
          {/* ---- скин ---- */}
          <div className="space-y-3 text-sm">
            <h3 className="card-sub">Скин</h3>
            <div className="flex flex-wrap items-center gap-2">
              <label className="btn btn-ghost !py-2 cursor-pointer">Выбрать файл<input type="file" accept="image/png" className="hidden" onChange={(e) => { pickSkin(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
              <select className="input !w-48 !py-2" value={model} onChange={(e) => setModel(e.target.value as 'classic' | 'slim')}>
                <option value="classic">Классическая модель</option><option value="slim">Тонкие руки (slim)</option>
              </select>
            </div>
            {skinFile && <div className="flex gap-2"><button className="btn btn-primary !py-2" disabled={busy} onClick={() => run(async () => { await putFile('/me/skin', skinFile, { model }); setSkinFile(null); await refresh(); }, 'Скин обновлён')}>Сохранить скин</button><button className="btn btn-ghost !py-2" onClick={() => setSkinFile(null)}>Отмена</button></div>}
            {!skinFile && me.skinVersion != null && <button className="btn btn-ghost !py-2" disabled={busy} onClick={() => run(async () => { await api('/me/skin', { method: 'DELETE', token }); await refresh(); }, 'Скин удалён')}>Удалить скин</button>}
            <p className="text-xs text-mute">Нет скина — стандартный (Стив). PNG 64×64 или 64×32, до 64 КБ.</p>
          </div>

          {/* ---- плащ ---- */}
          <div className="space-y-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-extrabold">Плащ</h3>
              {cape?.unlocked && <span className="rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok">Куплен навсегда</span>}
            </div>
            {!cape && <div className="h-10 animate-pulse rounded-xl bg-white/[0.05]" />}

            {cape && !cape.unlocked && (<>
              <p className="text-mute">Плащ покупается один раз и навсегда. После покупки вы сможете загружать и менять плащи на любые бесконечное число раз.</p>
              {cape.price > 0 ? (
                <button className="btn btn-primary" disabled={busy || me.orbitBalance < cape.price} title={me.orbitBalance < cape.price ? 'Недостаточно ORBIT' : undefined}
                  onClick={() => window.confirm(`Купить плащ за ${cape.price} ORBIT? Покупка единоразовая.`) && run(async () => { await api('/me/cape/purchase', { method: 'POST', token, body: {} }); await Promise.all([loadCape(), refresh()]); }, 'Плащ куплен: теперь можно загрузить свой')}>
                  Купить плащ · <Orbit amount={cape.price} size={14} className="text-white" />
                </button>
              ) : <p className="text-xs text-mute">Плащи пока не продаются.</p>}
            </>)}

            {cape?.unlocked && (<>
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn btn-primary !py-2 cursor-pointer">Загрузить плащ<input type="file" accept="image/png" className="hidden" disabled={busy} onChange={(e) => { pickCape(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label>
                {cape.hasCape && !capeFile && <button className="btn btn-ghost !py-2" disabled={busy} onClick={() => run(async () => { await api('/me/cape', { method: 'DELETE', token }); await loadCape(); }, 'Плащ убран')}>Убрать плащ</button>}
              </div>
              {capeFile && <div className="flex items-center gap-2"><span className="text-xs text-mute">Так плащ выглядит на модели.</span>
                <button className="btn btn-primary !py-2" disabled={busy} onClick={() => run(async () => { await putFile('/me/cape', capeFile); setCapeFile(null); await loadCape(); }, 'Плащ сохранён')}>Сохранить плащ</button>
                <button className="btn btn-ghost !py-2" onClick={() => setCapeFile(null)}>Отмена</button></div>}
              <p className="text-xs text-mute">Плащ: PNG 64×32 px, до 64 КБ. Меняйте плащ сколько угодно, повторно платить не нужно.</p>
            </>)}
          </div>
        </div>
      </div>
      {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</p>}
    </div>
  );
}
