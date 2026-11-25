'use client';
import { useState } from 'react';
import { itemImageUrl, ShopItem } from '@/lib/api';

export const ITEM_ICON: Record<string, string> = { cape: '🧥', pet: '🐾', wings: '🦋', aura: '✨', hands: '🧤', legs: '👟', head: '🎩', effect: '💫' };

/**
 * Картинка предмета с анимацией. Статичная картинка получает анимацию по типу (крылья «машут», питомец «подпрыгивает»,
 * аура «пульсирует» и т.д.); анимированные GIF/APNG/WebP воспроизводятся как есть. Нет картинки — значок типа.
 */
export function ItemArt({ item, size = 112 }: { item: Pick<ShopItem, 'code' | 'type' | 'name' | 'imageVersion' | 'imageAnimated'>; size?: number }) {
  const [failed, setFailed] = useState(false);
  const anim = `art-anim art-${item.type}`;
  const box = { width: size, height: size };
  if (item.imageVersion == null || failed) {
    return <div style={box} className="flex items-center justify-center overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03]"><span className={anim} style={{ fontSize: size * 0.5 }}>{ITEM_ICON[item.type]}</span></div>;
  }
  return (
    <div style={box} className="flex items-center justify-center overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03] p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={itemImageUrl(item.code, item.imageVersion)} alt={item.name} onError={() => setFailed(true)}
        className={`max-h-full max-w-full object-contain ${item.imageAnimated ? '' : anim}`} loading="lazy" />
    </div>
  );
}
