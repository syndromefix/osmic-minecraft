import { readUpdaterJson } from '@/lib/launcher';

export const dynamic = 'force-dynamic';

/** Адрес автообновления лаунчера (формат Tauri updater). 204 = обновлений нет. */
export async function GET() {
  const body = await readUpdaterJson();
  if (!body) return new Response(null, { status: 204 });
  return new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' } });
}
