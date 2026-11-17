'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, capeUrl, DEFAULT_SKIN, ShopItem, skinUrl } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { Skin3D } from '../Skin3D';
import { Orbit } from '../Orbit';

const MAX = 64 * 1024;

/** Скин в 3D + плащи рядом: плащ покупается один раз, потом меняется бесплатно; любой плащ можно примерить на модели. */
export function SkinUpload() {
  const { active, refresh } = useAccounts();
  const token = active?.token;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [model, setModel] = useState<'classic' | 'slim'>('classic');
  const [capes, setCapes] = useState<ShopItem[] | null>(null);
  const [tryOn, setTryOn] = useState<string | null>(null);   // код плаща, который примеряем
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loadCapes = useCallback(async () => {
    if (!token) return;
    try { setCapes(await api<ShopItem[]>('/shop/items?type=cape', { token })); } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); }
  }, [token]);
  useEffect(() => { loadCapes(); }, [loadCapes]);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!active) return null;
  const me = active.me;
  const equipped = capes?.find((c) => c.equipped) ?? null;
  const shown = tryOn ? capes?.find((c) => c.code === tryOn) ?? null : equipped;
  const skinSrc = preview ?? (me.skinVersion == null ? DEFAULT_SKIN : skinUrl(me.nickname, me.skinVersion));
  const skinModel = preview ? model : me.skinModel;
  const capeSrc = shown && shown.textureVersion != null ? capeUrl(shown.code, shown.textureVersion) : null;

  function pick(f: File | null) {
    setMsg(null);
    if (f && f.type !== 'image/png') { setMsg({ ok: false, text: 'Нужен PNG-файл' }); return; }
    if (f && f.size > MAX) { setMsg({ ok: false, text: 'Файл больше 64 КБ' }); return; }
    setFile(f);
  }

  async function upload() {
    if (!file || busy) return;
    setBusy('skin'); setMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('model', model);
      await api('/me/skin', { method: 'PUT', token, form });
      setFile(null);
      await refresh();
      setMsg({ ok: true, text: 'Скин обновлён' });
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(null); }
  }

  async function removeSkin() {
    if (busy) return;
    setBusy('skin'); setMsg(null);
    try { await api('/me/skin', { method: 'DELETE', token }); await refresh(); setMsg({ ok: true, text: 'Скин удалён' }); }
    catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(null); }
  }

  async function capeAction(c: ShopItem, action: 'purchase' | 'equip' | 'unequip') {
    if (busy) return;                                   // защита от двойного нажатия
    if (action === 'purchase' && !window.confirm(`Купить плащ «${c.name}» за ${c.price} ORBIT? Покупка единоразовая.`)) return;
    setBusy(c.code); setMsg(null);
    try {
      await api(`/shop/items/${encodeURIComponent(c.code)}/${action}`, { token, method: 'POST', body: {} });
      await Promise.all([loadCapes(), refresh()]);
      setTryOn(null);
      setMsg({ ok: true, text: action === 'purchase' ? 'Плащ куплен' : action === 'equip' ? 'Плащ надет' : 'Плащ снят' });
    } catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); } finally { setBusy(null); }
  }

  return (
    <div className="panel space-y-4 p-6">
      <h2 className="font-bold">Скин и плащ</h2>
      <div className="grid gap-5 md:grid-cols-[240px_1fr]">
        <div className="space-y-2">
          <Skin3D skinSrc={skinSrc} model={skinModel} capeSrc={capeSrc} width={240} height={320} />
          <p className="text-center text-xs text-mute">Вращайте мышью, колесо — приближение</p>
        </div>

        <div className="space-y-5">
          <div className="space-y-3 text-sm">
            <h3 className="text-xs uppercase tracking-wide text-mute">Скин</h3>
            <input type="file" accept="image/png" onChange={(e) => pick(e.target.files?.[0] ?? null)}
              className="block text-xs text-mute file:mr-3 file:rounded-lg file:border-0 file:bg-card2 file:px-3 file:py-2 file:text-ink" />
            <select className="input !w-48 !py-1.5" value={model} onChange={(e) => setModel(e.target.value as 'classic' | 'slim')}>
              <option value="classic">Классическая модель</option>
              <option value="slim">Тонкие руки (slim)</option>
            </select>
            <div className="flex gap-2">
              <button className="btn btn-primary !py-2" disabled={!file || busy !== null} onClick={upload}>Загрузить</button>
              {me.skinVersion != null && <button className="btn btn-ghost !py-2" disabled={busy !== null} onClick={removeSkin}>Удалить</button>}
            </div>
            <p className="text-xs text-mute">Нет скина — стандартный (Стив). PNG 64×64 или 64×32, до 64 КБ.</p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs uppercase tracking-wide text-mute">Плащи</h3>
            {!capes && <div className="h-16 animate-pulse rounded-lg bg-card2" />}
            {capes && capes.length === 0 && <p className="text-sm text-mute">Плащей пока нет в продаже.</p>}
            <ul className="space-y-2">
              {capes?.map((c) => (
                <li key={c.code} className={`flex flex-wrap items-center gap-2 rounded-lg border p-2 ${tryOn === c.code ? 'border-accent' : 'border-line'}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.name}{c.equipped && <span className="ml-2 text-xs text-ok">надет</span>}</p>
                    <p className="text-xs text-mute">{c.owned ? 'Куплен' : <Orbit amount={c.price} size={14} />}</p>
                  </div>
                  <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" disabled={c.textureVersion == null}
                    title={c.textureVersion == null ? 'У плаща пока нет текстуры' : undefined}
                    onClick={() => setTryOn(tryOn === c.code ? null : c.code)}>{tryOn === c.code ? 'Сбросить' : 'Примерить'}</button>
                  {!c.owned
                    ? <button className="btn btn-primary !px-3 !py-1.5 !text-xs" disabled={busy !== null || me.orbitBalance < c.price} onClick={() => capeAction(c, 'purchase')}>Купить</button>
                    : c.equipped
                      ? <button className="btn btn-ghost !px-3 !py-1.5 !text-xs" disabled={busy !== null} onClick={() => capeAction(c, 'unequip')}>Снять</button>
                      : <button className="btn btn-primary !px-3 !py-1.5 !text-xs" disabled={busy !== null} onClick={() => capeAction(c, 'equip')}>Надеть</button>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-ok' : 'text-err'}`}>{msg.text}</p>}
    </div>
  );
}
