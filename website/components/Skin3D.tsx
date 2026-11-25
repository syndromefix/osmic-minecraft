'use client';
import { useEffect, useRef, useState } from 'react';

type Props = { skinSrc: string; model?: 'classic' | 'slim' | null; capeSrc?: string | null; width?: number; height?: number };

/**
 * 3D-просмотр персонажа (библиотека skinview3d): вращение мышью, приближение колесом, плащ.
 * Загружается только в браузере (динамический import).
 */
export function Skin3D({ skinSrc, model, capeSrc, width = 240, height = 320 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<any>(null);
  const latest = useRef({ skinSrc, model, capeSrc });
  latest.current = { skinSrc, model, capeSrc };
  const [failed, setFailed] = useState(false);

  function apply() {
    const v = viewer.current;
    if (!v) return;
    const { skinSrc: s, model: m, capeSrc: c } = latest.current;
    Promise.resolve(v.loadSkin(s, { model: m === 'slim' ? 'slim' : 'default' })).catch(() => {});
    Promise.resolve(c ? v.loadCape(c) : v.loadCape(null)).catch(() => {});
  }

  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        const sv: any = await import('skinview3d');
        if (disposed || !canvas.current) return;
        const v = new sv.SkinViewer({ canvas: canvas.current, width, height });
        v.fov = 40;
        v.zoom = 0.85;
        v.animation = new sv.IdleAnimation();
        v.controls.enableZoom = true;
        v.controls.enableRotate = true;
        viewer.current = v;
        apply();
      } catch {
        if (!disposed) setFailed(true);
      }
    })();
    return () => { disposed = true; viewer.current?.dispose?.(); viewer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height]);

  useEffect(() => { apply(); }, [skinSrc, model, capeSrc]);

  if (failed) return <div style={{ width, height }} className="flex items-center justify-center rounded-xl bg-bg2 p-4 text-center text-xs text-mute">3D-просмотр недоступен в этом браузере</div>;
  return <canvas ref={canvas} width={width} height={height} className="cursor-grab rounded-2xl border border-white/[0.07] bg-gradient-to-b from-accent/10 to-transparent active:cursor-grabbing" aria-label="3D-модель персонажа" />;
}
