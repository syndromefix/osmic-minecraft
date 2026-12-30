import { useEffect, useRef, useState } from 'react';

type Props = { skinSrc: string; model?: 'classic' | 'slim' | null; capeSrc?: string | null; width?: number; height?: number; walking?: boolean };

/**
 * Полноценный 3D-просмотр персонажа (skinview3d, как на сайте): вращение мышью, колесо — приближение,
 * текущий скин и плащ. Вид со всех сторон — перетаскиванием. Текстуры приходят как blob: URL (см. lib/images.ts).
 */
export function Skin3D({ skinSrc, model, capeSrc, width = 300, height = 420, walking = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<any>(null);
  const lib = useRef<any>(null);
  const latest = useRef({ skinSrc, model, capeSrc, walking });
  latest.current = { skinSrc, model, capeSrc, walking };
  const [failed, setFailed] = useState(false);

  function apply() {
    const v = viewer.current;
    if (!v) return;
    const { skinSrc: s, model: m, capeSrc: c, walking: w } = latest.current;
    Promise.resolve(v.loadSkin(s, { model: m === 'slim' ? 'slim' : 'default' })).catch(() => {});
    Promise.resolve(c ? v.loadCape(c, { backEquipment: 'cape' }) : v.loadCape(null)).catch(() => {});
    if (lib.current) v.animation = w ? new lib.current.WalkingAnimation() : new lib.current.IdleAnimation();
    if (v.animation) v.animation.speed = 0.8;
  }

  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        const sv: any = await import('skinview3d');
        if (disposed || !canvas.current) return;
        lib.current = sv;
        const v = new sv.SkinViewer({ canvas: canvas.current, width, height });
        v.fov = 38;
        v.zoom = 0.8;
        v.controls.enableZoom = true;
        v.controls.enableRotate = true;
        v.controls.enablePan = false;
        v.autoRotate = false;
        viewer.current = v;
        apply();
      } catch { if (!disposed) setFailed(true); }
    })();
    return () => { disposed = true; viewer.current?.dispose?.(); viewer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height]);

  useEffect(() => { apply(); }, [skinSrc, model, capeSrc, walking]);

  if (failed) {
    return <div style={{ width, height }} className="flex items-center justify-center rounded-2xl bg-bg2 p-4 text-center text-xs text-mute">3D-просмотр недоступен (WebGL выключен)</div>;
  }
  return <canvas ref={canvas} width={width} height={height} className="cursor-grab active:cursor-grabbing" aria-label="3D-модель персонажа" />;
}
