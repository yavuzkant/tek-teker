// Denge testi: sürücü botları farklı becerilerle yüzlerce tur koşar.
import { autopilot, Sim } from '../src/sim.ts';

type Bot = (s: Sim, t: number) => boolean;
const bots: Record<string, Bot> = {
  'hiç basmayan': () => false,
  'hep basan': () => true,
  'ritimle basan': (_, t) => t % 1.3 < 0.9,
  'takla atmayan': (s) => (s.rear || s.front) && autopilot(s, 0),
  'usta': (s) => autopilot(s, 1),
};
const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [name, bot] of Object.entries(bots)) {
  const T: number[] = [], M: number[] = [], P: number[] = [], F: number[] = []; let storm = 0, air = 0, land = 0;
  for (let i = 0; i < 80; i++) {
    const s = new Sim(i * 977 + 5);
    let gas = false, n = 0;
    while (!s.dead && s.time < 240) {
      if (n++ % 24 === 0) gas = bot(s, s.time); // 0.1 sn tepki süresi
      s.gas = gas; 
      const before = s.airTime; s.step();
      for (const e of s.events) { if (e.t === 'land') { land++; air += before; } if (e.t === 'crash' && e.why === 'storm') storm++; }
      s.events.length = 0;
      if (![s.x, s.y, s.a, s.vx].every(Number.isFinite)) throw new Error('NaN ' + name + i);
    }
    T.push(s.time); M.push(s.meters); P.push(s.score); F.push(s.flips);
  }
  console.log(name.padEnd(15), `süre ${med(T).toFixed(1)}s  mesafe ${med(M)}m  skor ${med(P)}  takla ${med(F)}  fırtına %${Math.round(storm / 0.8)}  uçuş ${(air / land).toFixed(2)}s  maks ${Math.max(...P)}  puan/s ${(Math.max(...P.map((p, i) => p / T[i]))).toFixed(0)}`);
}
