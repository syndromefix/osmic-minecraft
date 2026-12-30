import orbitIcon from '../assets/orbit.png';

/** Сумма + значок валюты ORBIT (тот же логотип, что на сайте). */
export function Orbit({ amount, size = 16, className = '' }: { amount: number | string; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap font-semibold text-orbit ${className}`}>
      <span className="tabular-nums">{typeof amount === 'number' ? amount.toLocaleString('ru-RU') : amount}</span>
      <img src={orbitIcon} alt="ORBIT" style={{ height: size, width: 'auto' }} draggable={false} />
    </span>
  );
}
