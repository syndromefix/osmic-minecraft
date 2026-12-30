import { audio, bell, hz, musicBus } from './audio';

/**
 * Фоновая музыка лаунчера.
 * 1) Если в src/assets/music/ лежит свой трек (ambient.mp3 / .ogg / .wav / .m4a) — играет он, по кругу.
 * 2) Иначе — генеративная «мистическая» музыка: медленные пэды в ре-миноре (Dm9 → Bbmaj7 → Fmaj7 → Cadd9)
 *    и редкие колокольчики пентатоники в большой реверберации. Каждый раз звучит чуть по-новому.
 */
const files = import.meta.glob('../assets/music/*.{mp3,ogg,wav,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const trackUrl = Object.values(files)[0] as string | undefined;

const CHORDS: number[][] = [
  [38, 53, 57, 60, 64], // Dm9-ish: D2 F3 A3 C4 E4
  [34, 50, 53, 57, 62], // Bbmaj7: Bb1 D3 F3 A3 D4
  [41, 53, 57, 60, 64], // Fmaj7: F2 F3 A3 C4 E4
  [36, 52, 55, 62, 67], // Cadd9: C2 E3 G3 D4 G4
];
const BELLS = [74, 77, 79, 81, 84, 86, 89, 91]; // D-минорная пентатоника
const CHORD_SEC = 9;

let volume = 0.3;
let playing = false;
let audioEl: HTMLAudioElement | null = null;
let timers: number[] = [];
let master: GainNode | null = null;
let chordIdx = 0;
let gestureBound = false;

function pad(dest: AudioNode, midi: number, t: number, dur: number, vol: number) {
  const c = audio();
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 3.2);
  g.gain.setValueAtTime(vol, t + dur - 3.5);
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 3);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + Math.random() * 400; lp.Q.value = 0.4;
  const lfo = c.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.08;
  const lg = c.createGain(); lg.gain.value = 260; lfo.connect(lg).connect(lp.frequency);
  lp.connect(g).connect(dest);
  for (const [type, det] of [['triangle', -7], ['sine', 6], ['sine', 0]] as [OscillatorType, number][]) {
    const o = c.createOscillator(); o.type = type; o.frequency.value = hz(midi); o.detune.value = det;
    o.connect(lp); o.start(t); o.stop(t + dur + 3.2);
  }
  lfo.start(t); lfo.stop(t + dur + 3.2);
}

function scheduleChord() {
  if (!playing || !master) return;
  const c = audio();
  const t = c.currentTime + 0.05;
  const chord = CHORDS[chordIdx++ % CHORDS.length];
  chord.forEach((m, i) => pad(master!, m, t, CHORD_SEC, i === 0 ? 0.11 : 0.06));
  // колокольчики: 3–6 нот на аккорд в случайные моменты, иногда пара подряд
  const n = 3 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const at = t + 0.8 + Math.random() * (CHORD_SEC - 1.5);
    const base = BELLS[Math.floor(Math.random() * BELLS.length)];
    bell(master, hz(base), at, 3.2, 0.03 + Math.random() * 0.025, 0.22);
    if (Math.random() < 0.3) bell(master, hz(BELLS[Math.floor(Math.random() * BELLS.length)]), at + 0.22, 3, 0.022, 0.2);
  }
  timers.push(window.setTimeout(scheduleChord, (CHORD_SEC - 1) * 1000));
}

function bindGesture() {
  if (gestureBound) return;
  gestureBound = true;
  // Браузерная политика автозапуска: звук стартует с первого клика/нажатия, если окно открылось без жеста
  const go = () => {
    window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go); gestureBound = false;
    if (!playing) return;
    if (audioEl) void audioEl.play().catch(() => {});
    else if (audio().state === 'suspended') void audio().resume();
  };
  window.addEventListener('pointerdown', go); window.addEventListener('keydown', go);
}

export const music = {
  setVolume(v: number) {
    volume = Math.max(0, Math.min(1, v));
    if (audioEl) audioEl.volume = volume;
    if (master) master.gain.setTargetAtTime(volume, audio().currentTime, 0.3);
  },
  start() {
    if (playing) return;
    playing = true;
    try {
      if (trackUrl) {
        audioEl ??= Object.assign(new Audio(trackUrl), { loop: true });
        audioEl.volume = volume;
        void audioEl.play().catch(bindGesture);
        return;
      }
      const c = audio();
      master = c.createGain(); master.gain.value = 0.0001;
      master.connect(musicBus());
      master.gain.setTargetAtTime(volume, c.currentTime, 1.5); // плавное появление
      if (c.state === 'suspended') { void c.resume().catch(() => {}); bindGesture(); }
      scheduleChord();
    } catch { /* звук недоступен */ }
  },
  /** плавное затухание и остановка */
  stop() {
    if (!playing) return;
    playing = false;
    timers.forEach(clearTimeout); timers = [];
    if (audioEl) { const a = audioEl; let v = a.volume; const id = window.setInterval(() => { v -= 0.05; if (v <= 0) { a.pause(); clearInterval(id); } else a.volume = v; }, 60); }
    if (master) {
      const m = master; master = null;
      try { m.gain.setTargetAtTime(0.0001, audio().currentTime, 0.5); } catch { /* ignore */ }
      window.setTimeout(() => { try { m.disconnect(); } catch { /* ignore */ } }, 6000); // дать доиграть хвосту реверберации
    }
  },
};
