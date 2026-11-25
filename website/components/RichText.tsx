'use client';
import { ReactNode, useState } from 'react';

/**
 * Безопасный рендер форматированного текста (форум, описание гильдии).
 * HTML не используется вообще: всё превращается в React-элементы, поэтому XSS невозможен.
 *
 * Теги (BBCode): [b] [i] [u] [s] [color=#ff5555] [size=large|12..40] [center] [right] [h1] [h2] [h3]
 *   [quote] [quote=Автор] [spoiler] [spoiler=Заголовок] [code] [list] с пунктами [*] [hr]
 *   [url=https://…]текст[/url] [url]https://…[/url]  [img]https://…[/img] [video]https://…[/video]
 * Дополнительно: **жирный**, *курсив*, [текст](https://…), ![alt](https://…), @Ник, пустая строка = абзац.
 * media=false отключает картинки и видео (они превращаются в ссылки): для описаний гильдий.
 */
type TNode = { t: 'text'; v: string } | { t: 'tag'; n: string; a?: string; c: TNode[] } | { t: 'li' };

const COLORS: Record<string, string> = {
  red: '#FF5555', orange: '#FF9F43', yellow: '#FFD93D', gold: '#F5B83D', green: '#55E08A', cyan: '#4FD6E8', blue: '#62B6FF',
  violet: '#A78BFA', purple: '#B388FF', pink: '#FF7AC6', white: '#FFFFFF', gray: '#A7A1B5',
};
const SIZES: Record<string, number> = { small: 12, normal: 14, large: 18, huge: 24 };
const TAGS = new Set(['b', 'i', 'u', 's', 'color', 'size', 'center', 'right', 'left', 'h1', 'h2', 'h3', 'quote', 'spoiler', 'code', 'list', 'url', 'img', 'video']);
const TOKEN = /\[(\/?)([a-z0-9*]{1,8})(?:=([^\]\n]{0,300}))?\]/gi;

function parse(src: string): TNode[] {
  const root: TNode = { t: 'tag', n: 'root', c: [] };
  const stack: Extract<TNode, { t: 'tag' }>[] = [root as Extract<TNode, { t: 'tag' }>];
  let last = 0, count = 0, m: RegExpExecArray | null;
  const top = () => stack[stack.length - 1];
  const text = (v: string) => { if (v) top().c.push({ t: 'text', v }); };
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(src))) {
    const [raw, close, nameRaw, arg] = m;
    const name = nameRaw.toLowerCase();
    text(src.slice(last, m.index));
    last = m.index + raw.length;
    if (name === '*' && !close) { top().c.push({ t: 'li' }); continue; }
    if (name === 'hr' && !close) { top().c.push({ t: 'tag', n: 'hr', c: [] }); continue; }
    if (!TAGS.has(name) || ++count > 400) { text(raw); continue; }
    if (!close) {
      if (name === 'code') {                                  // внутри [code] ничего не разбираем
        const end = src.toLowerCase().indexOf('[/code]', last);
        const body = end === -1 ? src.slice(last) : src.slice(last, end);
        top().c.push({ t: 'tag', n: 'code', c: [{ t: 'text', v: body }] });
        last = end === -1 ? src.length : end + 7;
        TOKEN.lastIndex = last;
        continue;
      }
      if (stack.length > 12) { text(raw); continue; }          // ограничение вложенности
      const node: Extract<TNode, { t: 'tag' }> = { t: 'tag', n: name, a: arg, c: [] };
      top().c.push(node);
      stack.push(node);
    } else {
      let i = stack.length - 1;
      while (i > 0 && stack[i].n !== name) i--;
      if (i === 0) { text(raw); continue; }                    // закрывающий тег без пары — как текст
      stack.length = i;                                        // неявно закрываем вложенные
    }
  }
  text(src.slice(last));
  return root.c;
}

const safeColor = (c?: string) => { if (!c) return undefined; const v = c.trim().toLowerCase(); return COLORS[v] ?? (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(v) ? v : undefined); };
const safeSize = (s?: string) => { if (!s) return undefined; const v = s.trim().toLowerCase(); if (SIZES[v]) return SIZES[v]; const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(40, Math.max(10, n)) : undefined; };
const linkUrl = (u?: string) => { const v = (u ?? '').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(v) || /^\/(?!\/)[^\s"'<>]*$/.test(v) ? v : null; };
const mediaUrl = (u?: string) => { const v = (u ?? '').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(v) || /^\/api\/v1\/forum\/images\/[0-9a-f-]{36}$/i.test(v) ? v : null; };

/** Видео: YouTube, Rutube (встраивание) и прямые .mp4/.webm; остальное — обычная ссылка. */
function videoEmbed(u: string): { kind: 'iframe' | 'file'; src: string } | null {
  let m: RegExpMatchArray | null;
  if ((m = u.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)([\w-]{11})/i)) || (m = u.match(/^https?:\/\/youtu\.be\/([\w-]{11})/i)))
    return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${m[1]}` };
  if ((m = u.match(/^https?:\/\/(?:www\.)?rutube\.ru\/(?:video|play\/embed)\/([0-9a-f]{32})/i))) return { kind: 'iframe', src: `https://rutube.ru/play/embed/${m[1]}` };
  if (/^https?:\/\/[^\s"'<>]+\.(mp4|webm)(\?[^\s"'<>]*)?$/i.test(u)) return { kind: 'file', src: u };
  return null;
}

function Spoiler({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-2 overflow-hidden rounded-xl border border-line bg-bg2">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold transition hover:bg-white/[0.04]" aria-expanded={open}>
        <span className={`inline-block text-accent transition-transform ${open ? 'rotate-90' : ''}`}>▶</span>{title || 'Спойлер'}
      </button>
      {open && <div className="border-t border-line p-3">{children}</div>}
    </div>
  );
}

const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|!\[[^\]]*\]\(\S+?\)|\[[^\]]+\]\(\S+?\)|@[A-Za-z0-9_]{3,16})/g;

function inline(text: string, key: string, media: boolean): ReactNode[] {
  return text.split(INLINE).filter((p) => p !== '').map((part, i) => {
    const k = `${key}-${i}`;
    let m: RegExpMatchArray | null;
    if ((m = part.match(/^\*\*([^*\n]+)\*\*$/))) return <strong key={k}>{m[1]}</strong>;
    if ((m = part.match(/^\*([^*\n]+)\*$/))) return <em key={k}>{m[1]}</em>;
    if ((m = part.match(/^!\[([^\]]*)\]\((\S+?)\)$/))) {
      const u = mediaUrl(m[2]);
      // eslint-disable-next-line @next/next/no-img-element
      return u && media ? <img key={k} src={u} alt={m[1]} className="my-2 max-h-[28rem] max-w-full rounded-xl" loading="lazy" referrerPolicy="no-referrer" /> : <span key={k}>{part}</span>;
    }
    if ((m = part.match(/^\[([^\]]+)\]\((\S+?)\)$/))) {
      const u = linkUrl(m[2]);
      return u ? <a key={k} href={u} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-sky hover:underline">{m[1]}</a> : <span key={k}>{part}</span>;
    }
    if ((m = part.match(/^@([A-Za-z0-9_]{3,16})$/))) return <a key={k} href={`/player/${m[1]}`} className="font-semibold text-sky hover:underline">@{m[1]}</a>;
    return <span key={k}>{part}</span>;
  });
}

function plain(nodes: TNode[]): string { return nodes.map((n) => (n.t === 'text' ? n.v : n.t === 'tag' ? plain(n.c) : '')).join(''); }

function render(nodes: TNode[], key: string, media: boolean): ReactNode[] {
  return nodes.map((n, i) => {
    const k = `${key}.${i}`;
    if (n.t === 'li') return null;
    if (n.t === 'text') {
      return n.v.split('\n').map((line, j, arr) => <span key={`${k}.${j}`}>{inline(line, `${k}.${j}`, media)}{j < arr.length - 1 && <br />}</span>);
    }
    const kids = () => render(n.c, k, media);
    switch (n.n) {
      case 'b': return <strong key={k}>{kids()}</strong>;
      case 'i': return <em key={k}>{kids()}</em>;
      case 'u': return <u key={k}>{kids()}</u>;
      case 's': return <s key={k}>{kids()}</s>;
      case 'hr': return <hr key={k} className="my-3 border-line" />;
      case 'color': { const c = safeColor(n.a); return <span key={k} style={c ? { color: c } : undefined}>{kids()}</span>; }
      case 'size': { const s = safeSize(n.a); return <span key={k} style={s ? { fontSize: s, lineHeight: 1.35 } : undefined}>{kids()}</span>; }
      case 'center': return <div key={k} className="text-center">{kids()}</div>;
      case 'right': return <div key={k} className="text-right">{kids()}</div>;
      case 'left': return <div key={k} className="text-left">{kids()}</div>;
      case 'h1': return <h3 key={k} className="mb-1 mt-3 text-2xl font-extrabold">{kids()}</h3>;
      case 'h2': return <h4 key={k} className="mb-1 mt-3 text-xl font-bold">{kids()}</h4>;
      case 'h3': return <h5 key={k} className="mb-1 mt-2 text-base font-bold">{kids()}</h5>;
      case 'quote': return (
        <blockquote key={k} className="my-2 rounded-r-xl border-l-4 border-accent/70 bg-bg2 px-4 py-2 text-mute">
          {n.a && <p className="mb-1 text-xs font-bold text-ink">{n.a.slice(0, 40)} писал(а):</p>}{kids()}
        </blockquote>);
      case 'spoiler': return <Spoiler key={k} title={(n.a ?? '').slice(0, 80)}>{kids()}</Spoiler>;
      case 'code': return <pre key={k} className="my-2 overflow-x-auto rounded-xl border border-line bg-bg2 p-3 font-mono text-xs">{plain(n.c)}</pre>;
      case 'list': {
        const items: TNode[][] = [[]];
        n.c.forEach((c) => { if (c.t === 'li') items.push([]); else items[items.length - 1].push(c); });
        const body = items.filter((it, idx) => idx > 0 || plain(it).trim() !== '');
        return <ul key={k} className="my-2 list-disc space-y-1 pl-6">{body.map((it, j) => <li key={j}>{render(it, `${k}.${j}`, media)}</li>)}</ul>;
      }
      case 'url': {
        const u = linkUrl(n.a ?? plain(n.c));
        return u ? <a key={k} href={u} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-sky hover:underline">{n.a ? kids() : plain(n.c)}</a> : <span key={k}>{kids()}</span>;
      }
      case 'img': {
        const u = mediaUrl(plain(n.c));
        const w = n.a ? Math.min(1200, Math.max(40, parseInt(n.a, 10) || 0)) : 0;
        // eslint-disable-next-line @next/next/no-img-element
        if (u && media) return <img key={k} src={u} alt="" style={w ? { width: w } : undefined} className="my-2 max-h-[32rem] max-w-full rounded-xl" loading="lazy" referrerPolicy="no-referrer" />;
        const link = linkUrl(plain(n.c));
        return link ? <a key={k} href={link} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-sky hover:underline">{link}</a> : <span key={k} />;
      }
      case 'video': {
        const u = linkUrl(plain(n.c));
        const v = u && media ? videoEmbed(u) : null;
        if (v?.kind === 'iframe') return (
          <div key={k} className="my-2 aspect-video w-full max-w-2xl overflow-hidden rounded-xl border border-line bg-black">
            <iframe src={v.src} title="Видео" className="h-full w-full" loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />
          </div>);
        if (v?.kind === 'file') return <video key={k} src={v.src} controls preload="metadata" className="my-2 max-h-[28rem] max-w-full rounded-xl border border-line" />;
        return u ? <a key={k} href={u} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-sky hover:underline">{u}</a> : <span key={k} />;
      }
      default: return <span key={k}>{kids()}</span>;
    }
  });
}

export function RichText({ text, media = true, className = '' }: { text: string; media?: boolean; className?: string }) {
  return <div className={`break-words text-[15px] leading-relaxed ${className}`}>{render(parse(text), 'r', media)}</div>;
}
