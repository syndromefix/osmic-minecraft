'use client';
import { DEFAULT_SKIN, skinUrl } from '@/lib/api';
import { SkinHead } from './SkinHead';

/**
 * 2D-голова игрока. Если скин не загружен — голова стандартного скина (Стив).
 * Если передан `online`, в правом нижнем углу головы показывается индикатор активности
 * (зелёный — в сети, приглушённый — не в сети). `ring` — цвет подложки, на которой лежит голова (для «выреза» вокруг точки).
 */
export function PlayerHead({ nick, skinVersion, size = 40, online, ring = '#141020', title }: {
  nick: string; skinVersion: number | null | undefined; size?: number; online?: boolean | null; ring?: string; title?: string;
}) {
  const head = <SkinHead src={skinVersion == null ? DEFAULT_SKIN : skinUrl(nick, skinVersion)} size={size} />;
  if (online == null) return head;
  const dot = Math.max(9, Math.round(size * 0.3));
  const cut = Math.max(2, Math.round(size / 22));
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: size, height: size, flexShrink: 0 }}>
      {head}
      <span role="img" aria-label={online ? 'В сети' : 'Не в сети'} title={title ?? (online ? 'В сети' : 'Не в сети')}
        style={{
          position: 'absolute', right: -dot * 0.22, bottom: -dot * 0.22, width: dot, height: dot, borderRadius: '50%',
          background: online ? '#43C98B' : '#5E5873', boxShadow: `0 0 0 ${cut}px ${ring}${online ? ', 0 0 8px rgba(67,201,139,.55)' : ''}`,
        }} />
    </span>
  );
}
