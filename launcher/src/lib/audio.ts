/**
 * Общий звуковой движок (WebAudio): один AudioContext, мягкая «пещерная» реверберация для всех звуков.
 * Звуки и музыка синтезируются в коде — никаких аудиофайлов (свой трек можно добавить, см. music.ts).
 */
let ctx: AudioContext | null = null;
let master: GainNode;
let reverbIn: GainNode;
let sfxIn: GainNode;
let musicIn: GainNode;

function impulse(c: AudioContext, seconds: number, decay: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

export function audio(): AudioContext {
  if (ctx) return ctx;
  const c = new AudioContext();
  master = c.createGain(); master.gain.value = 0.9;
  const comp = c.createDynamicsCompressor(); // мягко прижимает пики, чтобы ничего не «стреляло»
  comp.threshold.value = -18; comp.ratio.value = 3;
  master.connect(comp).connect(c.destination);
  const conv = c.createConvolver(); conv.buffer = impulse(c, 3.6, 2.4);
  reverbIn = c.createGain();
  const rOut = c.createGain(); rOut.gain.value = 0.9;
  reverbIn.connect(conv).connect(rOut).connect(master);
  // шины: сухой сигнал + отправка в реверберацию
  const mk = (wet: number) => { const g = c.createGain(); const s = c.createGain(); s.gain.value = wet; g.connect(master); g.connect(s).connect(reverbIn); return g; };
  sfxIn = mk(0.55); musicIn = mk(0.7);
  ctx = c;
  return c;
}

export const sfxBus = () => { audio(); return sfxIn; };
export const musicBus = () => { audio(); return musicIn; };

/** MIDI-нота → Гц */
export const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Колокольчик: основной тон + тихие обертоны, быстрая атака и длинное затухание. */
export function bell(dest: AudioNode, freq: number, t: number, dur: number, vol: number, bright = 0.28) {
  const c = audio();
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(dest);
  const partials: [number, number, OscillatorType][] = [[1, 1, 'sine'], [2.01, bright, 'sine'], [3.99, bright * 0.35, 'sine'], [0.5, 0.22, 'triangle']];
  for (const [mul, a, type] of partials) {
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq * mul;
    const pg = c.createGain(); pg.gain.value = a;
    o.connect(pg).connect(g);
    o.start(t); o.stop(t + dur + 0.05);
  }
}
