'use client';
import { useRef, useState } from 'react';
import { RichText } from '../RichText';

/** Редактор сообщения: кнопки форматирования, предпросмотр. Формат: **жирный**, *курсив*, [текст](https://…), ![alt](https://…), > цитата. */
export function Editor({ value, onChange, rows = 8, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  function wrap(before: string, after: string, sample: string) {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart, end = el.selectionEnd;
    const sel = value.slice(start, end) || sample;
    onChange(value.slice(0, start) + before + sel + after + value.slice(end));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + before.length, start + before.length + sel.length); });
  }

  const Btn = ({ onClick, children, title }: { onClick: () => void; children: React.ReactNode; title: string }) => (
    <button type="button" title={title} onClick={onClick} className="rounded-md border border-line bg-card2 px-2.5 py-1 text-xs hover:bg-line">{children}</button>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        <Btn title="Жирный" onClick={() => wrap('**', '**', 'текст')}><b>Ж</b></Btn>
        <Btn title="Курсив" onClick={() => wrap('*', '*', 'текст')}><i>К</i></Btn>
        <Btn title="Ссылка" onClick={() => wrap('[', '](https://)', 'текст ссылки')}>🔗</Btn>
        <Btn title="Изображение по ссылке" onClick={() => wrap('![', '](https://)', 'описание')}>🖼</Btn>
        <Btn title="Цитата" onClick={() => wrap('> ', '', 'цитата')}>❝</Btn>
        <span className="flex-1" />
        <Btn title="Предпросмотр" onClick={() => setPreview((p) => !p)}>{preview ? '✎ Редактор' : '👁 Предпросмотр'}</Btn>
      </div>
      {preview
        ? <div className="min-h-[8rem] rounded-xl border border-line bg-bg2 p-3">{value.trim() ? <RichText text={value} /> : <p className="text-sm text-mute">Нечего показывать.</p>}</div>
        : <textarea ref={ref} className="input min-h-[8rem] resize-y" rows={rows} maxLength={10000} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />}
      <p className="text-right text-[11px] text-mute">{value.length} / 10000</p>
    </div>
  );
}
