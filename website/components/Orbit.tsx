'use client';
import { BrandImage } from './BrandImage';
import { BRAND } from '@/lib/brand';

/** Значок валюты. Если файла public/brand/orbit.png нет — показывается текст «ORBIT». */
export function OrbitIcon({ size = 16 }: { size?: number }) {
  return (
    <BrandImage src={BRAND.orbit} alt="ORBIT" className="inline-block shrink-0 object-contain align-[-0.2em]"
      fallback={<span className="text-[0.8em] font-bold tracking-wide">ORBIT</span>} />
  );
}

/** Сумма + значок валюты. size — высота значка в пикселях. */
export function Orbit({ amount, size = 16, className = '' }: { amount: number | string; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap font-semibold text-orbit ${className}`}>
      <span className="tabular-nums">{amount}</span>
      <span style={{ height: size, display: 'inline-flex', alignItems: 'center' }} className="[&_img]:h-full [&_img]:w-auto">
        <OrbitIcon size={size} />
      </span>
    </span>
  );
}
