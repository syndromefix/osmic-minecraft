'use client';
import { useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAccounts } from '@/lib/accounts';
import { RichText } from '../RichText';

const PALETTE = ['#FF5555', '#FF9F43', '#FFD93D', '#55E08A', '#4FD6E8', '#62B6FF', '#A78BFA', '#FF7AC6', '#FFFFFF', '#A7A1B5'];
const EMOJI = ['😀', '😂', '😍', '🤔', '😎', '😭', '😡', '👍', '👎', '❤️', '🔥', '🎉', '⭐', '💎', '⚔️', '🛡️', '🏆', '🎮', '✅', '❌', '❓', '❗', '👀', '🙏'];
const SIZES: [string, string][] = [['small', 'Мелкий'], ['large', 'Крупный'], ['huge', 'Огромный']];

/**
 * Редактор с форматированием: жирный/курсив/подчёркнутый/зачёркнутый, цвет и размер текста, выравнивание, цитата, спойлер,
 * код, список, ссылка, картинка (по ссылке или загрузкой с компьютера/вставкой из буфера), видео, смайлы, предпросмотр.
 * media=false отключает картинки и видео (для описаний гильдий).
 */
export function Editor({ value, onChange, rows = 8, placeholder, media = true, max = 10000 }: {
  value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; media?: boolean; max?: number;
}) {
  const { active } = useAccounts();
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(false);
  const [pop, setPop] = useState<'color' | 'emoji' | null>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');

  function insert(before: string, after: string, sample: string) {
    const el = ref.current;
    if (!el) { onChange(value + before + sample + after); return; }
    const s = el.selectionStart, e = el.selectionEnd;
    const sel = value.slice(s, e) || sample;
    onChange(value.slice(0, s) + before + sel + after + value.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + before.length, s + before.length + sel.length); });
  }

  async function uploadImage(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErr('Это не картинка'); return; }
    if (file.size > 2 * 1024 * 1024) { setErr('Картинка больше 2 МБ'); return; }
    setUploading(true); setErr('');
    try {
      const form = new FormData(); form.append('file', file);
      const r = await api<{ url: string }>('/forum/images', { token: active?.token, form });
      insert('[img]', '[/img]', r.url);
    } catch (e) { setErr((e as ApiError).message); } finally { setUploading(false); }
  }

  const Btn = ({ onClick, title, children, on }: { onClick: () => void; title: string; children: React.ReactNode; on?: boolean }) => (
    <button type="button" title={title} aria-label={title} onClick={onClick}
      className={`h-8 min-w-[2rem] rounded-lg border px-2 text-sm transition ${on ? 'border-accent bg-accent/20' : 'border-white/10 bg-white/[0.04] hover:border-accent/50 hover:bg-white/[0.09]'}`}>{children}</button>
  );
  const Sep = () => <span className="mx-0.5 hidden h-6 w-px bg-white/10 sm:block" />;

  return (
    <div className="panel overflow-hidden">
      <div className="relative flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] bg-black/20 p-2">
        <Btn title="Жирный" onClick={() => insert('[b]', '[/b]', 'текст')}><b>Ж</b></Btn>
        <Btn title="Курсив" onClick={() => insert('[i]', '[/i]', 'текст')}><i>К</i></Btn>
        <Btn title="Подчёркнутый" onClick={() => insert('[u]', '[/u]', 'текст')}><u>Ч</u></Btn>
        <Btn title="Зачёркнутый" onClick={() => insert('[s]', '[/s]', 'текст')}><s>З</s></Btn>
        <Sep />
        <Btn title="Цвет текста" on={pop === 'color'} onClick={() => setPop(pop === 'color' ? null : 'color')}><span className="font-bold" style={{ borderBottom: '3px solid #A78BFA' }}>A</span></Btn>
        <select aria-label="Размер текста" className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-1.5 text-xs" value="" onChange={(e) => { if (e.target.value) insert(`[size=${e.target.value}]`, '[/size]', 'текст'); e.target.value = ''; }}>
          <option value="">Размер</option>{SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Btn title="По центру" onClick={() => insert('[center]', '[/center]', 'текст')}>⇔</Btn>
        <Btn title="Заголовок" onClick={() => insert('[h2]', '[/h2]', 'Заголовок')}>H</Btn>
        <Sep />
        <Btn title="Цитата" onClick={() => insert('[quote]', '[/quote]', 'цитата')}>❝</Btn>
        <Btn title="Спойлер (скрытый текст, картинки, ссылки, видео)" onClick={() => insert('[spoiler=Заголовок]', '[/spoiler]', 'скрытое содержимое')}>👁‍🗨 Спойлер</Btn>
        <Btn title="Код" onClick={() => insert('[code]', '[/code]', 'код')}>{'</>'}</Btn>
        <Btn title="Список" onClick={() => insert('[list]\n[*] ', '\n[*] \n[/list]', 'пункт')}>≣</Btn>
        <Sep />
        <Btn title="Ссылка" onClick={() => { const u = window.prompt('Адрес ссылки (https://…)', 'https://'); if (u) insert(`[url=${u}]`, '[/url]', 'текст ссылки'); }}>🔗</Btn>
        {media && <>
          <Btn title="Картинка по ссылке" onClick={() => { const u = window.prompt('Адрес картинки (https://…)', 'https://'); if (u) insert('[img]', '[/img]', u); }}>🖼</Btn>
          <Btn title="Загрузить картинку с компьютера" onClick={() => fileRef.current?.click()}>{uploading ? '⏳' : '📤'}</Btn>
          <Btn title="Видео: YouTube, Rutube или файл .mp4/.webm" onClick={() => { const u = window.prompt('Ссылка на видео (YouTube, Rutube, .mp4, .webm)', 'https://'); if (u) insert('[video]', '[/video]', u); }}>🎬</Btn>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => { uploadImage(e.target.files?.[0]); e.target.value = ''; }} />
        </>}
        <Btn title="Смайлы" on={pop === 'emoji'} onClick={() => setPop(pop === 'emoji' ? null : 'emoji')}>😊</Btn>
        <span className="flex-1" />
        <Btn title="Предпросмотр" on={preview} onClick={() => setPreview(!preview)}>{preview ? '✎ Редактор' : '👁 Предпросмотр'}</Btn>

        {pop === 'color' && (
          <div className="rise absolute left-2 top-full z-20 mt-1 flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-card p-2 shadow-xl shadow-black/40">
            {PALETTE.map((c) => <button key={c} type="button" aria-label={`Цвет ${c}`} onClick={() => { insert(`[color=${c}]`, '[/color]', 'текст'); setPop(null); }} className="h-6 w-6 rounded-full border border-white/20 transition hover:scale-110" style={{ background: c }} />)}
            <label className="ml-1 flex cursor-pointer items-center gap-1 text-xs text-mute">свой<input type="color" className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent" onChange={(e) => { insert(`[color=${e.target.value}]`, '[/color]', 'текст'); setPop(null); }} /></label>
          </div>
        )}
        {pop === 'emoji' && (
          <div className="rise absolute left-2 top-full z-20 mt-1 grid max-w-xs grid-cols-8 gap-1 rounded-xl border border-line bg-card p-2 shadow-xl shadow-black/40">
            {EMOJI.map((e) => <button key={e} type="button" onClick={() => { insert(e, '', ''); setPop(null); }} className="rounded-lg p-1 text-xl transition hover:bg-white/[0.04]">{e}</button>)}
          </div>
        )}
      </div>

      {preview
        ? <div className="min-h-[10rem] p-4">{value.trim() ? <RichText text={value} media={media} /> : <p className="text-sm text-mute">Нечего показывать.</p>}</div>
        : <textarea ref={ref} className="block min-h-[10rem] w-full resize-y bg-transparent p-4 text-[15px] outline-none placeholder:text-mute" rows={rows} maxLength={max} value={value}
            onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
            onPaste={(e) => { if (!media) return; const f = Array.from(e.clipboardData.files as FileList).find((x: File) => x.type.startsWith('image/')); if (f) { e.preventDefault(); uploadImage(f); } }}
            onDrop={(e) => { if (!media) return; const f = Array.from(e.dataTransfer.files as FileList).find((x: File) => x.type.startsWith('image/')); if (f) { e.preventDefault(); uploadImage(f); } }} />}
      <div className="flex items-center justify-between border-t border-white/[0.06] px-3 py-2 text-[11px] text-mute">
        <span className={err ? 'text-err' : ''}>{err || (media ? 'Картинку можно вставить из буфера обмена или перетащить в поле' : 'Поддерживаются цвета, размеры, списки, ссылки и цитаты')}</span>
        <span>{value.length} / {max}</span>
      </div>
    </div>
  );
}
