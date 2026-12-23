// Tüm sesler WebAudio ile üretilir; ses dosyası yok.
import { store } from './store.ts';

let ctx: AudioContext | null = null;
let master: GainNode, engGain: GainNode, engLp: BiquadFilterNode, windGain: GainNode;
let osc: OscillatorNode, osc2: OscillatorNode, noise: AudioBuffer;
let muted = store.get('muted') === '1';

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  store.set('muted', muted ? '1' : '0');
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.03);
}

/** Tarayıcılar sesi ancak bir dokunuştan sonra açar. */
export function unlock() {
  if (ctx) { if (ctx.state !== 'running') void ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  engGain = ctx.createGain(); engGain.gain.value = 0;
  engLp = ctx.createBiquadFilter(); engLp.type = 'lowpass'; engLp.frequency.value = 500; engLp.Q.value = 3;
  osc = ctx.createOscillator(); osc.type = 'sawtooth';
  osc2 = ctx.createOscillator(); osc2.type = 'square';
  const g2 = ctx.createGain(); g2.gain.value = 0.45;
  osc.connect(engLp); osc2.connect(g2).connect(engLp);
  engLp.connect(engGain).connect(master);
  osc.start(); osc2.start();

  const wind = ctx.createBufferSource(); wind.buffer = noise; wind.loop = true;
  const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  wind.connect(wf).connect(windGain).connect(master); wind.start();
}

export function engine(on: boolean, speed: number, gas: boolean, air: boolean, storm: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const f = 38 + speed * 0.13 + (gas ? 22 : 0) + (air && gas ? 40 : 0);
  osc.frequency.setTargetAtTime(f, t, 0.06);
  osc2.frequency.setTargetAtTime(f * 0.502, t, 0.06);
  engLp.frequency.setTargetAtTime(gas ? 1150 : 420, t, 0.05);
  engGain.gain.setTargetAtTime(on ? (gas ? 0.12 : 0.06) : 0, t, 0.06);
  windGain.gain.setTargetAtTime(on ? storm * 0.5 : 0, t, 0.15);
}

function tone(f0: number, f1: number, len: number, vol: number, type: OscillatorType = 'triangle', at = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(master); o.start(t); o.stop(t + len);
}
function hiss(freq: number, len: number, vol: number, type: BiquadFilterType = 'bandpass') {
  if (!ctx) return;
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + len);
}

export const sfx = {
  bead: (i: number) => { const f = 620 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12); tone(f, f, 0.16, 0.22); tone(f * 2, f * 2, 0.1, 0.08); },
  coin: (i: number) => { const f = 880 * 2 ** ((i % 6) / 12); tone(f, f, 0.07, 0.13, 'square'); tone(f * 1.5, f * 1.5, 0.16, 0.13, 'square', 0.06); },
  buy: () => [0, 7, 12, 16].forEach((n, i) => tone(440 * 2 ** (n / 12), 440 * 2 ** (n / 12), 0.2, 0.2, 'triangle', i * 0.06)),
  shield: () => [0, 4, 7, 12].forEach((n, i) => tone(520 * 2 ** (n / 12), 520 * 2 ** (n / 12), 0.25, 0.2, 'triangle', i * 0.07)),
  pot: () => { hiss(2600, 0.22, 0.5, 'highpass'); tone(900, 240, 0.12, 0.2, 'square'); },
  bump: () => { hiss(300, 0.2, 0.7, 'lowpass'); tone(150, 60, 0.18, 0.4); },
  land: (v: number) => hiss(220, 0.16, Math.min(0.7, v / 700), 'lowpass'),
  flip: (n: number) => { for (let i = 0; i <= n + 1; i++) tone(440 * 2 ** ((i * 4) / 12), 440 * 2 ** ((i * 4) / 12), 0.2, 0.2, 'triangle', i * 0.06); },
  crash: () => { hiss(500, 0.7, 0.9, 'lowpass'); tone(220, 40, 0.6, 0.4, 'sawtooth'); },
  tap: () => tone(420, 520, 0.07, 0.15),
};
