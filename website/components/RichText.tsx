import { ReactNode } from 'react';

/**
 * Безопасный рендер текста форума: HTML не используется вообще (всё выводится как текст React),
 * поддерживается **жирный**, *курсив*, [текст](https://ссылка), ![картинка](https://адрес), > цитата, переносы строк.
 * Ссылки и картинки — только http(s).
 */
const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|!\[[^\]]*\]\(https?:\/\/[^\s)]+\)|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|@[A-Za-z0-9_]{3,16})/g;

function inline(text: string, keyBase: string): ReactNode[] {
  return text.split(INLINE).filter((p) => p !== '').map((part, i) => {
    const key = `${keyBase}-${i}`;
    let m: RegExpMatchArray | null;
    if ((m = part.match(/^\*\*([^*]+)\*\*$/))) return <strong key={key}>{m[1]}</strong>;
    if ((m = part.match(/^\*([^*]+)\*$/))) return <em key={key}>{m[1]}</em>;
    if ((m = part.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/)))
      // eslint-disable-next-line @next/next/no-img-element
      return <img key={key} src={m[2]} alt={m[1]} className="my-2 max-h-96 max-w-full rounded-lg" loading="lazy" referrerPolicy="no-referrer" />;
    if ((m = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)))
      return <a key={key} href={m[2]} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-sky hover:underline">{m[1]}</a>;
    if ((m = part.match(/^@([A-Za-z0-9_]{3,16})$/))) return <a key={key} href={`/player/${m[1]}`} className="font-semibold text-sky hover:underline">@{m[1]}</a>;
    return <span key={key}>{part}</span>;
  });
}

export function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-1 break-words text-sm leading-relaxed">
      {text.split('\n').map((line, i) =>
        line.startsWith('> ')
          ? <blockquote key={i} className="border-l-2 border-accent/60 pl-3 text-mute">{inline(line.slice(2), `q${i}`)}</blockquote>
          : <p key={i} className="min-h-[1em]">{inline(line, `l${i}`)}</p>,
      )}
    </div>
  );
}
