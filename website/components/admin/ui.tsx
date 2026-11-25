'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';

export type Row = Record<string, any>;
export type FieldDef = { key: string; label: string; type?: 'text' | 'number' | 'checkbox' | 'textarea' | 'select' | 'datetime' | 'color'; options?: [string, string][]; placeholder?: string; readOnly?: boolean };

/** Загрузка списка из админ-API с перезагрузкой. */
export function useRes<T = Row[]>(token: string, path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (path === null) return;
    try { setData(await api<T>(path, { token })); setError(''); } catch (e) { setError((e as ApiError).message); }
  }, [token, path]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}

export function useAction(token: string) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>, ok = 'Готово'): Promise<boolean> => {
    if (busy) return false;
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); return true; }
    catch (e) { setMsg({ ok: false, text: (e as ApiError).message }); return false; }
    finally { setBusy(false); }
  }, [busy]);
  const call = useCallback((path: string, method = 'POST', body?: unknown) =>
    api(path, { token, method, ...(body !== undefined ? { body } : method === 'POST' ? { body: {} } : {}) }), [token]);
  return { msg, busy, run, call, setMsg };
}

export function Msg({ msg }: { msg: { ok: boolean; text: string } | null }) {
  return msg ? <p role="status" className={`rounded-xl border px-3.5 py-2.5 text-sm ${msg.ok ? 'border-ok/30 bg-ok/10 text-ok' : 'border-err/30 bg-err/10 text-err'}`}>{msg.text}</p> : null;
}

export function Card({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return <section className="panel space-y-4 p-5"><div className="flex items-center justify-between gap-3"><h3 className="text-base font-extrabold tracking-tight">{title}</h3>{right}</div>{children}</section>;
}

export function Loading({ error, data }: { error: string; data: unknown }) {
  if (error) return <p className="text-sm text-err">{error}</p>;
  if (!data) return <div className="h-20 animate-pulse rounded-xl bg-white/[0.05]" />;
  return null;
}

export const fmt = (v: any): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'да' : 'нет';
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return new Date(v).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  if (Array.isArray(v)) return v.join(', ') || '—';
  return String(v);
};

export function Table({ cols, rows, actions }: { cols: [string, string][]; rows: Row[]; actions?: (r: Row) => ReactNode }) {
  if (rows.length === 0) return <p className="text-sm text-mute">Пусто.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead><tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-mute">{cols.map(([, l]) => <th key={l} className="whitespace-nowrap px-2.5 py-2 font-semibold">{l}</th>)}{actions && <th />}</tr></thead>
        <tbody className="divide-y divide-white/[0.06]">{rows.map((r, i) => (
          <tr key={i} className="align-top transition hover:bg-white/[0.04]">{cols.map(([k]) => <td key={k} className="max-w-[18rem] break-words px-2.5 py-2">{fmt(r[k])}</td>)}{actions && <td className="whitespace-nowrap px-2 py-1.5 text-right">{actions(r)}</td>}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

/** Универсальная форма по описанию полей. Числа отправляются числами, пустые числа — null, datetime — ISO-строкой. */
export function FormBox({ fields, initial, submitLabel, onSubmit, onCancel, busy }: {
  fields: FieldDef[]; initial?: Row; submitLabel: string; onSubmit: (v: Row) => void; onCancel?: () => void; busy?: boolean;
}) {
  const [v, setV] = useState<Row>(initial ?? {});
  useEffect(() => { setV(initial ?? {}); }, [initial]);
  const set = (k: string, val: any) => setV((p) => ({ ...p, [k]: val }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const out: Row = {};
    for (const f of fields) {
      const x = v[f.key];
      if (f.type === 'number') out[f.key] = x === '' || x === undefined || x === null ? null : Number(x);
      else if (f.type === 'checkbox') out[f.key] = !!x;
      else if (f.type === 'datetime') out[f.key] = x ? new Date(x).toISOString() : '';
      else out[f.key] = x ?? '';
    }
    onSubmit(out);
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
      {fields.map((f) => (
        <label key={f.key} className={`block text-xs ${f.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
          {f.type === 'checkbox' ? (
            <span className="flex items-center gap-2 pt-5"><input type="checkbox" className="h-4 w-4 accent-[#8B5CF6]" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} />{f.label}</span>
          ) : (<>
            <span className="mb-1.5 block font-medium text-mute">{f.label}</span>
            {f.type === 'textarea' ? <textarea className="input min-h-[5rem]" value={v[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
              : f.type === 'color' ? (
                <span className="flex items-center gap-2">
                  <input type="color" aria-label={f.label} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-white/10 bg-transparent p-1" value={/^#[0-9a-fA-F]{6}$/.test(v[f.key] ?? '') ? v[f.key] : '#8B5CF6'} onChange={(e) => set(f.key, e.target.value.toUpperCase())} />
                  <input className="input font-mono" maxLength={7} value={v[f.key] ?? ''} placeholder="#RRGGBB" onChange={(e) => set(f.key, e.target.value)} />
                </span>)
              : f.type === 'select' ? <select className="input" value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}><option value="">—</option>{f.options?.map(([val, l]) => <option key={val} value={val}>{l}</option>)}</select>
              : <input className="input" type={f.type === 'number' ? 'number' : f.type === 'datetime' ? 'datetime-local' : 'text'} readOnly={f.readOnly} disabled={f.readOnly}
                  value={v[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />}
          </>)}
        </label>
      ))}
      <div className="flex gap-2 sm:col-span-2"><button className="btn btn-primary !py-2" disabled={busy}>{submitLabel}</button>{onCancel && <button type="button" className="btn btn-ghost !py-2" onClick={onCancel}>Отмена</button>}</div>
    </form>
  );
}
