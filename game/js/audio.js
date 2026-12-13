// Tiny WebAudio synth — no assets, works offline.
let ctx = null, muted = false;
export function setMuted(v) { muted = v; }
export function isMuted() { return muted; }
function tone(freq, dur, type = 'sine', gain = 0.05, slide = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
  } catch (e) { /* audio is optional */ }
}
export const sfx = {
  step: () => tone(180 + Math.random() * 40, 0.05, 'triangle', 0.015),
  ember: () => { tone(880, 0.09, 'sine', 0.04); setTimeout(() => tone(1320, 0.12, 'sine', 0.03), 60); },
  key: () => { tone(660, 0.1, 'square', 0.025); setTimeout(() => tone(990, 0.16, 'square', 0.025), 90); },
  gate: () => tone(140, 0.35, 'sawtooth', 0.04, 120),
  hurt: () => tone(220, 0.25, 'sawtooth', 0.06, -140),
  portal: () => tone(440, 0.3, 'sine', 0.05, 660),
  feat: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.04), i * 80)); },
  clear: () => { [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.05), i * 110)); },
  boss: () => tone(90, 0.5, 'sawtooth', 0.07, 60),
  strike: () => tone(300, 0.12, 'square', 0.05, -180),
  buy: () => { tone(740, 0.08, 'triangle', 0.04); setTimeout(() => tone(1108, 0.14, 'triangle', 0.04), 70); },
};
