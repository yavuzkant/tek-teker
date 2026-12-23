// Yol üretimi: tepeler, rampalar, boncuklar ve çömlekler. Aynı tohum aynı yolu verir.
import type { TerrainStyle } from './maps.ts';

export const STEP = 10;
export const METER = 32;

export interface Bead { x: number; y: number; taken: boolean }
export interface Coin { x: number; y: number; taken: boolean }
export interface Pot { x: number; y: number; broken: boolean; size: number }

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const START = -2400;

export class Terrain {
  h: number[] = [];
  beads: Bead[] = [];
  pots: Pot[] = [];
  coins: Coin[] = [];
  private rand: () => number;
  private y = 0;
  private sinceKicker = 0;

  private style: TerrainStyle;

  constructor(seed: number, style: TerrainStyle) {
    this.style = style;
    this.rand = rng(seed);
    this.flat(3500);
    this.hill(320, 50);
    this.hill(320, -50);
    this.ensure(4000);
  }

  private get endX() { return START + this.h.length * STEP; }
  private r(a: number, b: number) { return a + (b - a) * this.rand(); }

  private flat(len: number) {
    for (let i = 0; i < len / STEP; i++) this.h.push(this.y);
  }

  /** Yumuşak geçiş; dy pozitifse aşağı iner (ekran koordinatı). */
  private hill(len: number, dy: number) {
    const n = Math.round(len / STEP), y0 = this.y;
    for (let i = 1; i <= n; i++) this.h.push(y0 + dy * (0.5 - 0.5 * Math.cos((Math.PI * i) / n)));
    this.y = y0 + dy;
  }

  private kicker(height: number, drop: number) {
    const len = height * 2.5, n = Math.round(len / STEP), y0 = this.y, lipX = this.endX + len;
    for (let i = 1; i <= n; i++) this.h.push(y0 - height * Math.pow(i / n, 1.75));
    this.y = y0 - height;
    const lip = this.y;
    this.hill(150, height * 0.8 + drop * 0.4);
    this.hill(420, drop * 0.6 + height * 0.2);
    // Uçuş yolunu gösteren boncuk yayı
    const coins = this.rand() < 0.62, count = coins ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.6) / count, dx = t * 430;
      const o = { x: lipX + dx, y: lip - 70 - 330 * t * (0.95 - t), taken: false };
      (coins ? this.coins : this.beads).push(o);
    }
  }

  private coinRow(x: number, n: number) {
    for (let i = 0; i < n; i++) this.coins.push({ x: x + i * 46, y: this.height(x + i * 46) - 34, taken: false });
  }

  ensure(x: number) {
    while (this.endX < x) {
      const m = this.endX / METER;
      const hard = Math.min(1, Math.max(0, m / 1500));
      const pick = this.rand(), S = this.style;
      this.sinceKicker++;
      if (pick < S.kick || this.sinceKicker > 3) {
        this.sinceKicker = 0;
        this.kicker(this.r(S.kickH[0], S.kickH[1] + hard * 45), this.r(50, 130 + hard * 130));
        this.hill(this.r(200, 300), this.r(-20, 20));
      } else if (pick < S.kick + S.flat) {
        // Düzlük: tek teker sahnesi. Çömlek ya da boncuk.
        const x0 = this.endX, len = this.r(620, 900);
        this.flat(len);
        if (m > 90 && this.rand() < S.pots) {
          const n = 1 + Math.floor(this.rand() * (2 + hard * 2));
          for (let i = 0; i < n; i++)
            this.pots.push({ x: x0 + len * 0.5 + i * 52, y: this.y, broken: false, size: this.r(0.85, 1.2) });
          this.coinRow(x0 + len * 0.12, 3);
        } else if (this.rand() < 0.5) this.coinRow(x0 + len * 0.3, 6);
        else {
          for (let i = 0; i < 3; i++) this.beads.push({ x: x0 + len * 0.4 + i * 60, y: this.y - 62, taken: false });
        }
      } else {
        const a = this.r(S.hill[0], S.hill[1] + hard * 50), l = this.r(...S.hillLen), x0 = this.endX;
        this.hill(l, -a);
        this.hill(l * this.r(0.9, 1.2), a * this.r(0.9, 1.5));
        if (this.rand() < 0.55) this.coinRow(x0 + l * 0.35, 5);
      }
    }
  }

  height(x: number) {
    const f = (x - START) / STEP - 1, i = Math.floor(f);
    if (i < 0) return this.h[0];
    if (i + 1 >= this.h.length) return this.h[this.h.length - 1];
    return this.h[i] + (this.h[i + 1] - this.h[i]) * (f - i);
  }

  slope(x: number) { return (this.height(x + 9) - this.height(x - 9)) / 18; }
}
