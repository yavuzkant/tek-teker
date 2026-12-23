// Denge testi: farklı beceride botlar her şehirde ve her motorla tur atar.
import { autopilot, Sim, type Stats, STOCK } from '../src/sim.ts';
import { BIKES, statsOf } from '../src/bikes.ts';
import { CITIES } from '../src/maps.ts';

type Bot = (s: Sim, t: number) => boolean;
const rhythm: Bot = (_, t) => t % 1.3 < 0.9;
const careful: Bot = (s) => (s.rear || s.front) && autopilot(s, 0);
const pro: Bot = (s) => autopilot(s, 1);
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
let maxRate = 0, maxV = 0, maxCoins = 0, maxFlips = 0;

function run(name: string, map: string, st: Stats, bot: Bot, n = 30) {
  const T: number[] = [], M: number[] = [], P: number[] = [], E: number[] = [], F: number[] = [];
  let storm = 0;
  for (let i = 0; i < n; i++) {
    const s = new Sim(i * 977 + 5, map, st);
    let gas = false, k = 0;
    while (!s.dead && s.time < 400) {
      if (k++ % 24 === 0) gas = bot(s, s.time); // 0.1 sn tepki süresi
      s.gas = gas; s.step();
      for (const e of s.events) if (e.t === 'crash' && e.why === 'storm') storm++;
      s.events.length = 0;
      if (![s.x, s.y, s.a, s.vx].every(Number.isFinite)) throw new Error(`NaN ${name} ${i}`);
    }
    T.push(s.time); M.push(s.meters); P.push(s.score); F.push(s.flips); E.push(s.coins * 5 + Math.floor(s.score / 25));
    const secs = s.time + 2;
    maxRate = Math.max(maxRate, (s.score - 500) / secs); maxV = Math.max(maxV, s.meters / secs);
    maxCoins = Math.max(maxCoins, s.coins / secs); maxFlips = Math.max(maxFlips, s.flips / secs);
  }
  console.log(name.padEnd(26), `süre ${med(T).toFixed(0)}s`.padEnd(11), `${med(M)}m`.padEnd(8), `skor ${med(P)}`.padEnd(12), `para ${med(E)}`.padEnd(10), `takla ${med(F)}`.padEnd(10), `kovalayan %${Math.round((storm / n) * 100)}`);
}
for (const c of CITIES) {
  run(`${c.name} ritim`, c.id, STOCK, rhythm); run(`${c.name} dikkatli`, c.id, STOCK, careful); run(`${c.name} usta`, c.id, STOCK, pro);
}
for (const b of BIKES) {
  run(`${b.name} usta`, 'istanbul', statsOf(b.id), pro);
  run(`${b.name} tam modifiye`, 'istanbul', statsOf(b.id, { engine: 5, susp: 5, tire: 5 }), pro);
}
console.log({ maxRate, maxV, maxCoins, maxFlips }, 'sunucu sınırları: 320, 42, 5, 2');
