'use client';
export function Pagination({ page, total, size, onChange }: { page: number; total: number; size: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return (
    <div className="flex justify-center gap-2 py-2">
      <button className="btn btn-ghost !py-1.5" disabled={page === 0} onClick={() => onChange(page - 1)}>Назад</button>
      <span className="self-center text-sm text-mute">{page + 1} / {pages}</span>
      <button className="btn btn-ghost !py-1.5" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>Далее</button>
    </div>
  );
}
