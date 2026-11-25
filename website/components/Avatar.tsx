// Временный аватар (первая буква). 3D-голова по скину появится вместе с хранилищем скинов (Фаза 3-4).
export function Avatar({ nickname, size = 36 }: { nickname: string; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.45 }}
      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] font-bold text-accent"
    >
      {nickname.charAt(0).toUpperCase()}
    </span>
  );
}
