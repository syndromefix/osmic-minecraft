'use client';
export function Pagination({ page, total, size, onChange }: { page: number; total: number; size: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 py-3">
      <button className="btn btn-ghost !rounded-full !px-4 !py-2" disabled={page === 0} onClick={() => onChange(page - 1)}>Назад</button>
      <span className="min-w-[4rem] text-center text-sm tabular-nums text-mute">{page + 1} / {pages}</span>
      <button className="btn btn-ghost !rounded-full !px-4 !py-2" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>Далее</button>
    </div>
  );
}
