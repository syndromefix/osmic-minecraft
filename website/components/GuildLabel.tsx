import { guildImageUrl } from '@/lib/api';
import { CameraIcon } from './Icons';

/** Если цвет слишком тёмный для тёмной темы, слегка осветляем (чтобы название читалось). */
export function readableColor(hex?: string | null): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return '#A78BFA';
  const n = parseInt(m[1], 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.22) { const t = 0.5; r = Math.round(r + (255 - r) * t); g = Math.round(g + (255 - g) * t); b = Math.round(b + (255 - b) * t); }
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** [ТЕГ] Название в цвете гильдии (цвет задаётся в игре при создании гильдии). */
export function GuildLabel({ name, tag, color, className = '', showTag = true }: { name: string; tag?: string | null; color: string; className?: string; showTag?: boolean }) {
  const c = readableColor(color);
  return (
    <span className={className} style={{ color: c }}>
      {showTag && tag && <span className="mr-1 font-bold">[{tag}]</span>}{name}
    </span>
  );
}

/** Аватар гильдии: загруженная картинка или эмблема-эмодзи в рамке цвета гильдии. */
export function GuildAvatar({ name, emblem, color, avatarVersion, size = 48 }: { name: string; emblem: string; color: string; avatarVersion: number | null; size?: number }) {
  const c = readableColor(color);
  const style = { width: size, height: size, borderColor: `${c}88` };
  if (avatarVersion != null) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={guildImageUrl(name, 'avatar', avatarVersion)} alt={name} style={style} className="shrink-0 rounded-xl border-2 bg-bg2 object-cover" loading="lazy" />;
  }
  return <span style={{ ...style, fontSize: size * 0.55, background: `${c}18` }} className="flex shrink-0 items-center justify-center rounded-xl border-2">{emblem}</span>;
}

/**
 * Только аватарка гильдии (без эмблемы-эмодзи). Нет аватарки — пустая рамка со значком фотоаппарата.
 * Используется в публичном профиле игрока.
 */
export function GuildPhoto({ name, color, avatarVersion, size = 64 }: { name: string; color: string; avatarVersion: number | null; size?: number }) {
  const c = readableColor(color);
  const style = { width: size, height: size, borderColor: avatarVersion != null ? `${c}88` : undefined };
  if (avatarVersion != null) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={guildImageUrl(name, 'avatar', avatarVersion)} alt={name} style={style} className="shrink-0 rounded-xl border-2 bg-bg2 object-cover" loading="lazy" />;
  }
  return (
    <span style={style} role="img" aria-label="У гильдии нет аватарки" className="flex shrink-0 items-center justify-center rounded-xl border border-dashed border-line bg-bg2 text-mute/70">
      <CameraIcon size={Math.round(size * 0.38)} />
    </span>
  );
}
