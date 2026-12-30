import { CSSProperties } from 'react';
import { skinPath } from '../lib/http';
import { DEFAULT_SKIN, useApiImage } from '../lib/images';

/**
 * 2D-голова игрока из текстуры скина (как на сайте): лицо (8,8) + внешний слой «шапка» (40,8), область 8×8 пикселей,
 * масштабируется без сглаживания. Подходит для скинов 64×64 и 64×32. Без загруженного скина — стандартная голова.
 * `online` рисует в углу индикатор активности (зелёный — в сети).
 */
export function Head({ nick, skinVersion, size = 40, online, ring = 'rgb(var(--c-card))' }: {
  nick: string; skinVersion: number | null | undefined; size?: number; online?: boolean | null; ring?: string;
}) {
  const remote = useApiImage(skinVersion == null ? null : skinPath(nick, skinVersion));
  const src = remote ?? DEFAULT_SKIN; // пока грузится или скина нет — стандартный скин
  const px = size / 8;
  const layer: CSSProperties = {
    position: 'absolute', inset: 0, backgroundImage: `url(${src})`, backgroundSize: `${64 * px}px auto`,
    backgroundRepeat: 'no-repeat', imageRendering: 'pixelated',
  };
  const dot = Math.max(9, Math.round(size * 0.3));
  const cut = Math.max(2, Math.round(size / 22));
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: size, height: size, flexShrink: 0 }}>
      <span aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: Math.max(3, size / 9) }}>
        <span style={{ ...layer, backgroundPosition: `${-8 * px}px ${-8 * px}px` }} />
        <span style={{ ...layer, backgroundPosition: `${-40 * px}px ${-8 * px}px` }} />
      </span>
      {online != null && (
        <span role="img" aria-label={online ? 'В сети' : 'Не в сети'} style={{
          position: 'absolute', right: -dot * 0.2, bottom: -dot * 0.2, width: dot, height: dot, borderRadius: '50%',
          background: online ? '#43C98B' : '#5E5873', boxShadow: `0 0 0 ${cut}px ${ring}${online ? ', 0 0 8px rgba(67,201,139,.55)' : ''}`,
        }} />
      )}
    </span>
  );
}
