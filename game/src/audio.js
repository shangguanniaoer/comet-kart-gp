// Tiny WebAudio synth: engine hum, item jingles and race stingers.
// No audio files — every sound is oscillators and filtered noise.

let ctx = null;
let engine = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  osc.type = 'sawtooth'; osc2.type = 'square';
  filter.type = 'lowpass'; filter.frequency.value = 700;
  gain.gain.value = 0;
  osc.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
  osc.start(); osc2.start();
  engine = { osc, osc2, gain, filter };
}

export function setMuted(m) { muted = m; if (engine && m) engine.gain.gain.value = 0; }
export function isMuted() { return muted; }

// Engine pitch follows speed; boost adds a bright overtone.
export function engineSound(speedRatio, boosting, racing) {
  if (!ctx || !engine || muted) return;
  const t = ctx.currentTime;
  const base = 55 + speedRatio * 165 + (boosting ? 40 : 0);
  engine.osc.frequency.setTargetAtTime(base, t, 0.06);
  engine.osc2.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.06);
  engine.filter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.1);
  engine.gain.gain.setTargetAtTime(racing ? 0.028 + speedRatio * 0.03 : 0, t, 0.12);
}

function tone(freq, dur, type = 'sine', vol = 0.12, when = 0, slide = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

export const sfx = {
  count: (go) => tone(go ? 880 : 440, go ? 0.5 : 0.18, 'square', 0.10),
  coin: () => { tone(1318, 0.09, 'sine', 0.10); tone(1760, 0.16, 'sine', 0.10, 0.07); },
  box: () => { tone(660, 0.10, 'triangle', 0.12); tone(990, 0.14, 'triangle', 0.12, 0.08); },
  roulette: () => tone(520 + Math.random() * 500, 0.05, 'square', 0.035),
  boost: () => tone(300, 0.45, 'sawtooth', 0.10, 0, 900),
  drift: () => tone(900, 0.3, 'sawtooth', 0.06, 0, 700),
  bubble: () => tone(500, 0.35, 'sine', 0.10, 0, 650),
  peel: () => tone(700, 0.2, 'sine', 0.09, 0, -450),
  shield: () => { tone(784, 0.18, 'triangle', 0.11); tone(1175, 0.24, 'triangle', 0.11, 0.1); },
  comet: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.11, i * 0.09)),
  spin: () => tone(800, 0.5, 'square', 0.09, 0, -650),
  bump: () => tone(140, 0.16, 'sine', 0.16, 0, -60),
  lap: () => { tone(784, 0.16, 'square', 0.09); tone(1046, 0.3, 'square', 0.09, 0.14); },
  finish: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, i * 0.14)),
  click: () => tone(700, 0.06, 'triangle', 0.08),
};
