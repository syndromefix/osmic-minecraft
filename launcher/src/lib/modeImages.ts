import minigames from '../assets/modes/minigames.png';
import anarchy from '../assets/modes/anarchy.png';
import vanilla from '../assets/modes/vanilla.png';
import bedwars from '../assets/modes/bedwars.png';
import skywars from '../assets/modes/skywars.png';
import murdermystery from '../assets/modes/murdermystery.png';

/** Эмблемы режимов (кнопки/карточки). Заменить картинку — см. docs/LAUNCHER.md, «Как сменить картинку режима». */
export const modeImages: Record<string, string> = { minigames, anarchy, vanilla, bedwars, skywars, murdermystery };

/** Необязательные широкие баннеры: src/assets/banners/{код режима}.(jpg|png|webp). Если файла нет — баннер рисуется автоматически. */
const found = import.meta.glob('../assets/banners/*.{png,jpg,jpeg,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const modeBanners: Record<string, string> = {};
for (const [path, url] of Object.entries(found)) {
  const code = path.split('/').pop()!.replace(/\.[^.]+$/, '').toLowerCase();
  modeBanners[code] = url;
}
