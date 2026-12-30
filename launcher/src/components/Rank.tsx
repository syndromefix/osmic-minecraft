import type { Rank } from '../lib/types';
import { okColor } from '../lib/format';

/** Никнейм в цвет ранга (как на сайте: один сплошной цвет). */
export function NickName({ nick, color, className = '' }: { nick: string; color?: string | null; className?: string }) {
  const c = okColor(color);
  return <span className={className} style={c ? { color: c } : undefined}>{nick}</span>;
}

/** Бейдж ранга: название закрашено градиентом из трёх цветов ранга. «Игрок» без цветов — нейтральный. */
export function RankBadge({ rank, className = '' }: { rank: Rank; className?: string }) {
  const a = okColor(rank.colorFrom), b = okColor(rank.colorVia), c = okColor(rank.colorTo);
  if (!a || !b || !c) {
    return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-line bg-bg2 px-2.5 py-0.5 text-[11px] font-semibold leading-4 text-mute ${className}`}>{rank.name}</span>;
  }
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-4 ${className}`} style={{ borderColor: `${b}66`, background: `${b}1A` }}>
      <span style={{ backgroundImage: `linear-gradient(90deg, ${a}, ${b}, ${c})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{rank.name}</span>
    </span>
  );
}
