import { Rank } from '@/lib/api';

const HEX = /^#[0-9a-fA-F]{6}$/;
const ok = (c?: string | null) => (c && HEX.test(c) ? c : null);

/** Никнейм: один сплошной цвет (nickColor ранга). Без цвета — обычный цвет текста. */
export function NickName({ nick, color, className = '' }: { nick: string; color?: string | null; className?: string }) {
  const c = ok(color);
  return <span className={className} style={c ? { color: c } : undefined}>{nick}</span>;
}

export function RankNick({ nick, rank, className }: { nick: string; rank: Rank; className?: string }) {
  return <NickName nick={nick} color={rank.nickColor} className={className} />;
}

/** Бейдж ранга: название закрашено градиентом из трёх цветов ранга. Ранг «Игрок» (без цветов) — нейтральный. */
export function RankBadge({ rank, className = '' }: { rank: Rank; className?: string }) {
  const a = ok(rank.colorFrom), b = ok(rank.colorVia), c = ok(rank.colorTo);
  if (!a || !b || !c) {
    return <span className={`inline-flex rounded-full bg-card2 px-2.5 py-1 text-xs font-semibold text-mute ${className}`}>{rank.name}</span>;
  }
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${className}`}
      style={{ borderColor: `${b}66`, background: `${b}1A` }}>
      <span style={{ backgroundImage: `linear-gradient(90deg, ${a}, ${b}, ${c})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
        {rank.name}
      </span>
    </span>
  );
}
