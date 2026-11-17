'use client';
import { DEFAULT_SKIN, skinUrl } from '@/lib/api';
import { SkinHead } from './SkinHead';

/** 2D-голова игрока. Если скин не загружен — голова стандартного скина (Стив). */
export function PlayerHead({ nick, skinVersion, size = 40 }: { nick: string; skinVersion: number | null | undefined; size?: number }) {
  return <SkinHead src={skinVersion == null ? DEFAULT_SKIN : skinUrl(nick, skinVersion)} size={size} />;
}
