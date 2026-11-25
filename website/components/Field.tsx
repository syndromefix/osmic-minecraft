export function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink/90">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-err">{error}</span>}
    </label>
  );
}
