'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

type Props = {
  file: File;
  aspect: number;            // ширина / высота рамки
  outW: number;              // размер итоговой картинки
  outH: number;
  maxBytes: number;
  title: string;
  onCancel: () => void;
  onSave: (blob: Blob, fileName: string) => void;
  busy?: boolean;
};

/**
 * Редактор картинки как в соцсетях: перетаскивайте картинку мышью/пальцем, масштаб — ползунком или колесом.
 * Рамка фиксированной пропорции; результат вырезается на canvas нужного размера.
 */
export function ImageCropper({ file, aspect, outW, outH, maxBytes, title, onCancel, onSave, busy }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [error, setError] = useState('');
  const imgRef = useRef<HTMLImageElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const FW = Math.min(480, typeof window === 'undefined' ? 480 : window.innerWidth - 64);
  const FH = Math.round(FW / aspect);
  const base = nat ? Math.max(FW / nat.w, FH / nat.h) : 1;     // «cover»: картинка всегда закрывает рамку
  const scale = base * zoom;

  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);

  const clamp = useCallback((x: number, y: number, s: number) => {
    if (!nat) return { x, y };
    return { x: Math.min(0, Math.max(FW - nat.w * s, x)), y: Math.min(0, Math.max(FH - nat.h * s, y)) };
  }, [nat, FW, FH]);

  function onLoad() {
    const el = imgRef.current; if (!el) return;
    const n = { w: el.naturalWidth, h: el.naturalHeight };
    setNat(n);
    const s = Math.max(FW / n.w, FH / n.h);
    setPos({ x: (FW - n.w * s) / 2, y: (FH - n.h * s) / 2 });   // по центру
  }

  function changeZoom(z: number) {
    if (!nat) return;
    const nz = Math.min(4, Math.max(1, z));
    const ns = base * nz;
    // масштабируем вокруг центра рамки
    const cx = (FW / 2 - pos.x) / scale, cy = (FH / 2 - pos.y) / scale;
    setPos(clamp(FW / 2 - cx * ns, FH / 2 - cy * ns, ns));
    setZoom(nz);
  }

  async function save() {
    if (!nat || !imgRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = outW; canvas.height = outH;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imgRef.current, -pos.x / scale, -pos.y / scale, FW / scale, FH / scale, 0, 0, outW, outH);
    const toBlob = (type: string, q?: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, q));
    let blob = await toBlob('image/png');
    let name = 'image.png';
    if (!blob || blob.size > maxBytes) { blob = await toBlob('image/jpeg', 0.92); name = 'image.jpg'; }
    if (!blob || blob.size > maxBytes) blob = await toBlob('image/jpeg', 0.8);
    if (!blob || blob.size > maxBytes) { setError(`Не удалось уместить картинку в ${Math.round(maxBytes / 1024)} КБ: выберите файл поменьше.`); return; }
    onSave(blob, name);
  }

  const animated = /gif|webp/.test(file.type);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}>
      <div className="rise w-full max-w-[34rem] space-y-4 rounded-3xl border border-white/10 bg-card p-6 shadow-[0_40px_100px_-30px_rgba(0,0,0,.9)]">
        <h3 className="text-lg font-extrabold">{title}</h3>
        <p className="text-xs text-mute">Перетащите картинку, чтобы выбрать нужную часть. Масштаб: ползунок или колесо мыши.</p>

        <div className="mx-auto select-none overflow-hidden rounded-2xl border border-white/10 bg-black"
          style={{ width: FW, height: FH, position: 'relative', touchAction: 'none', cursor: 'grab' }}
          onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y }; }}
          onPointerMove={(e) => { const d = drag.current; if (d) setPos(clamp(d.x + e.clientX - d.px, d.y + e.clientY - d.py, scale)); }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
          onWheel={(e) => changeZoom(zoom + (e.deltaY < 0 ? 0.1 : -0.1))}>
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={imgRef} src={url} alt="" draggable={false} onLoad={onLoad}
              style={{ position: 'absolute', left: pos.x, top: pos.y, width: nat ? nat.w * scale : 'auto', height: nat ? nat.h * scale : 'auto', maxWidth: 'none', userSelect: 'none', pointerEvents: 'none' }} />
          )}
          {/* сетка третей: помогает скадрировать */}
          <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(to right, transparent 33%, rgba(255,255,255,.18) 33%, rgba(255,255,255,.18) calc(33% + 1px), transparent calc(33% + 1px), transparent 66%, rgba(255,255,255,.18) 66%, rgba(255,255,255,.18) calc(66% + 1px), transparent calc(66% + 1px)), linear-gradient(to bottom, transparent 33%, rgba(255,255,255,.18) 33%, rgba(255,255,255,.18) calc(33% + 1px), transparent calc(33% + 1px), transparent 66%, rgba(255,255,255,.18) 66%, rgba(255,255,255,.18) calc(66% + 1px), transparent calc(66% + 1px))' }} />
        </div>

        <label className="flex items-center gap-3 text-xs text-mute"><span>🔍−</span>
          <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => changeZoom(Number(e.target.value))} className="flex-1 accent-[#8B5CF6]" aria-label="Масштаб" /><span>🔍+</span></label>

        {error && <p className="text-sm text-err">{error}</p>}
        {animated && <p className="text-xs text-mute">При обрезке анимация GIF/WebP не сохраняется. Чтобы сохранить анимацию, загрузите файл без обработки.</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>Отмена</button>
          {animated && file.size <= maxBytes && <button className="btn btn-ghost" disabled={busy} onClick={() => onSave(file, file.name)}>Без обработки</button>}
          <button className="btn btn-primary" disabled={busy || !nat} onClick={save}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
        </div>
      </div>
    </div>
  );
}
