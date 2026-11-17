'use client';
import { CSSProperties } from 'react';

/**
 * 2D-голова игрока из текстуры скина: лицо (8,8) + внешний слой/«шапка» (40,8), область 8x8 пикселей.
 * Масштабируется без сглаживания. Подходит для скинов 64x64 и 64x32.
 */
export function SkinHead({ src, size = 40 }: { src: string; size?: number }) {
  const px = size / 8; // размер одного пикселя текстуры на экране
  const layer: CSSProperties = {
    position: 'absolute', inset: 0,
    backgroundImage: `url(${src})`,
    backgroundSize: `${64 * px}px auto`,
    backgroundRepeat: 'no-repeat',
    imageRendering: 'pixelated',
  };
  return (
    <span aria-hidden style={{ position: 'relative', display: 'inline-block', width: size, height: size, flexShrink: 0,
      borderRadius: Math.max(2, size / 10), overflow: 'hidden' }}>
      <span style={{ ...layer, backgroundPosition: `${-8 * px}px ${-8 * px}px` }} />
      <span style={{ ...layer, backgroundPosition: `${-40 * px}px ${-8 * px}px` }} />
    </span>
  );
}
