import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { getRelease, releaseFilePath } from '@/lib/launcher';

export const dynamic = 'force-dynamic';

/** Скачивание установщика. Отдаются только файлы из latest.json (белый список), путь собирается из basename. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name);
  const rel = await getRelease();
  if (!rel || !Object.values(rel.files).some((f) => f?.name === name)) return new Response('Файл не найден', { status: 404 });
  const p = releaseFilePath(name);
  let size: number;
  try { size = (await stat(p)).size; } catch { return new Response('Файл не найден', { status: 404 }); }
  return new Response(Readable.toWeb(createReadStream(p)) as ReadableStream, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(size),
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
