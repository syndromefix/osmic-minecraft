'use client';
import { ReactNode, useState } from 'react';

/** Картинка бренда: если файл не найден — показывается запасной вариант (fallback), а не «битая» иконка. */
export function BrandImage({ src, alt, className, fallback = null }: { src: string; alt: string; className?: string; fallback?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} onError={() => setFailed(true)} />;
}
