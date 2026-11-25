import { ComponentType } from 'react';
import { SocialLink } from '@/lib/api';
import { TelegramIcon, VkIcon } from './Icons';

export type Network = 'vk' | 'telegram';

/** Поддерживаемые соцсети: полное и короткое название, начало ссылки, логотип. */
export const SOCIALS: Record<Network, { label: string; short: string; prefix: string; placeholder: string; Icon: ComponentType<{ size?: number; className?: string }> }> = {
  vk: { label: 'ВКонтакте', short: 'VK', prefix: 'vk.com/', placeholder: 'durov или id1', Icon: VkIcon },
  telegram: { label: 'Telegram', short: 'TG', prefix: 't.me/', placeholder: 'username', Icon: TelegramIcon },
};

/** Логотип соцсети в цвете акцента сайта. */
export function SocialBadge({ network, size = 28, className = '' }: { network: Network; size?: number; className?: string }) {
  const Icon = SOCIALS[network].Icon;
  return <Icon size={size} className={`shrink-0 text-accent ${className}`} />;
}

/** Кнопки-ссылки на соцсети игрока (публичный профиль): значок и «VK» / «TG». Открываются в новой вкладке. */
export function SocialButtons({ links }: { links: SocialLink[] }) {
  if (links.length === 0) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {links.map((l) => {
        const s = SOCIALS[l.network];
        if (!s) return null;
        return (
          <a key={l.network} href={l.url} target="_blank" rel="noopener noreferrer nofollow" title={s.label} aria-label={s.label}
            className="group inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-2.5 pr-4 text-sm font-extrabold tracking-wide text-ink/90 transition hover:-translate-y-0.5 hover:border-accent/50 hover:bg-accent/10 hover:text-ink">
            <s.Icon size={20} className="text-accent transition group-hover:scale-110" />
            {s.short}
          </a>
        );
      })}
    </div>
  );
}
