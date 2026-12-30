import { audio, bell, hz, sfxBus } from './audio';

/**
 * Интерфейсные звуки — тихие «волшебные» колокольчики в ре-минорной пентатонике с реверберацией:
 * любая последовательность нот звучит созвучно. Отключаются в настройках.
 */
let enabled = true;
export const setSoundsEnabled = (v: boolean) => { enabled = v; };

const PENTA = [74, 77, 79, 81, 84, 86, 89]; // D5 F5 G5 A5 C6 D6 F6
const note = (i: number) => hz(PENTA[Math.max(0, Math.min(PENTA.length - 1, i))]);

function play(fn: (t: number, out: AudioNode) => void) {
  if (!enabled) return;
  try {
    const c = audio();
    if (c.state === 'suspended') void c.resume();
    fn(c.currentTime + 0.01, sfxBus());
  } catch { /* звук недоступен */ }
}

let last = 0;
export const sfx = {
  /** лёгкий «стеклянный» звон, каждый раз немного другая нота */
  click: () => play((t, o) => { const i = 3 + ((last = (last + 2 + Math.floor(Math.random() * 3)) % 4)); bell(o, note(i), t, 0.9, 0.045); }),
  /** восходящий мерцающий аккорд */
  success: () => play((t, o) => { [2, 3, 4, 5, 6].forEach((n, i) => bell(o, note(n), t + i * 0.075, 1.4, 0.05)); }),
  /** мягкое нисходящее «увядание» — не резкое */
  error: () => play((t, o) => { bell(o, hz(69), t, 1.3, 0.05, 0.12); bell(o, hz(65), t + 0.16, 1.6, 0.05, 0.12); }),
  /** запуск игры: пробегающие искры и тёплый низкий звон */
  launch: () => play((t, o) => { [0, 2, 3, 4, 5, 6].forEach((n, i) => bell(o, note(n), t + i * 0.09, 1.6, 0.05)); bell(o, hz(50), t, 3, 0.07, 0.1); }),
};
