// Motor fiziği ve oyun kuralları. DOM'dan bağımsız, sabit adımlı.
import { city, type City } from './maps.ts';
import { METER, Terrain } from './terrain.ts';

export const DT = 1 / 240;
export const WHEEL_X = 31, WHEEL_Y = 21, WHEEL_R = 15;
export const BEADS_FOR_SHIELD = 10;
const G = 900, G_AIR = 740, INERTIA = 900, K = 520, C = 26;
const V_IDLE = 270, V_GAS = 640, V_BOOST = 860;

/** Motorun karakteri; garajdaki parçalarla değişir. 1 = fabrika Çakır */
export interface Stats {
  top: number; acc: number; spin: number;
  /** Tek tekerde denge, 0-1 */
  balance: number;
  /** Eğri inişe dayanma payı (radyan) */
  landing: number;
}
export const STOCK: Stats = { top: 1, acc: 1, spin: 1, balance: 0.87, landing: 0 };

export type GameEvent =
  | { t: 'coin'; x: number; y: number }
  | { t: 'flip'; n: number; pts: number }
  | { t: 'wheelie'; pts: number }
  | { t: 'perfect'; pts: number }
  | { t: 'land'; impact: number }
  | { t: 'bead'; x: number; y: number }
  | { t: 'shield' }
  | { t: 'saved' }
  | { t: 'pot'; x: number; y: number; smash: boolean; pts: number }
  | { t: 'crash'; why: 'fall' | 'storm' };

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Sim {
  terrain: Terrain;
  city: City;
  x = 0; y = 0; a = 0; vx = V_IDLE; vy = 0; w = 0;
  rear = false; front = false;
  gas = false;
  time = 0; boost = 0; invuln = 0;
  airTime = 0; airRot = 0;
  wheelieDist = 0; wheelieTime = 0; bestWheelie = 0;
  bonus = 0; flips = 0; pots = 0; beads = 0; shield = false; coins = 0;
  storm = -620;
  dead = false; deadTime = 0;
  /** Kaza anındaki konum: motor kaymaya devam etse de skor değişmez */
  private endX = 0;
  /** Yalnızca açılış ekranında: fırtına yok, kaza yok */
  demo = false;
  events: GameEvent[] = [];
  private beadIdx = 0;
  private potIdx = 0;
  private coinIdx = 0;
  private grace = 0;

  private st: Stats;

  constructor(seed: number, map = 'kapadokya', stats: Stats = STOCK) {
    this.st = stats;
    this.city = city(map);
    this.terrain = new Terrain(seed, this.city.terrain);
    this.y = this.terrain.height(0) - WHEEL_R - WHEEL_Y + 2;
  }

  get meters() { return Math.max(0, Math.floor((this.dead ? this.endX : this.x) / METER)); }
  get score() { return this.meters + this.bonus; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  /** Yere göre eğim: negatif = ön teker yukarıda */
  get pitch() { return wrap(this.a - Math.atan(this.terrain.slope(this.x))); }
  get stormGap() { return (this.x - this.storm) / METER; }
  get wheeliePts() { return Math.floor(this.wheelieDist / METER) * 3; }

  private wheel(side: 1 | -1, f: { x: number; y: number; w: number }) {
    const c = Math.cos(this.a), s = Math.sin(this.a), lx = WHEEL_X * side;
    const rx = lx * c - WHEEL_Y * s, ry = lx * s + WHEEL_Y * c;
    const px = this.x + rx, py = this.y + ry;
    const sl = this.terrain.slope(px), inv = 1 / Math.hypot(1, sl);
    const nx = sl * inv, ny = -inv;
    const pen = WHEEL_R - (this.terrain.height(px) - py) * inv;
    if (pen <= 0) return { hit: false, vn: 0, torque: 0 };
    const vn = (this.vx - this.w * ry) * nx + (this.vy + this.w * rx) * ny;
    const F = Math.max(0, K * pen + (pen > 14 ? (pen - 14) * 2600 : 0) - C * vn);
    f.x += F * nx; f.y += F * ny;
    return { hit: true, vn, torque: rx * F * ny - ry * F * nx };
  }

  step() {
    const dt = DT, st = this.st;
    this.time += dt;
    this.terrain.ensure(this.x + 2600);
    if (this.dead) this.deadTime += dt;
    const gas = this.gas && !this.dead;
    const f = { x: 0, y: G, w: 0 };
    const rw = this.wheel(-1, f), fw = this.wheel(1, f);
    if (!rw.hit && !fw.hit) f.y = G_AIR;
    const wasAir = !this.rear && !this.front;
    this.rear = rw.hit; this.front = fw.hit;
    const air = !rw.hit && !fw.hit;
    let wa = 0;

    if (rw.hit || fw.hit) {
      const sl = Math.atan(this.terrain.slope(this.x));
      const tx = Math.cos(sl), ty = Math.sin(sl);
      const vt = this.vx * tx + this.vy * ty;
      let push = 0;
      if (this.dead) push = -1.6 * vt;
      else if (this.boost > 0) push = 1500 * st.acc * (1 - vt / (V_BOOST * st.top));
      else if (gas) push = 1250 * st.acc * (1 - vt / (V_GAS * st.top));
      else push = vt < V_IDLE ? 1700 * (1 - vt / V_IDLE) : -0.42 * (vt - V_IDLE);
      f.x += push * tx; f.y += push * ty;
    }

    const up = -this.pitch; // ön teker yüksekliği (radyan)
    if (rw.hit && !this.dead && up > -0.15 && (gas || !fw.hit) && up < 2) {
      // Tek teker: arka teker üstünde denge. ~0.65 rad civarı tatlı nokta.
      const sweet = Math.exp(-(((up - 0.65) / 0.28) ** 2));
      const target = gas ? 1.3 * (1 - st.balance * sweet) + Math.max(0, up - 0.85) * 1.6 : -(1.1 + up * 2.2);
      wa = (-target - this.w) * (gas ? 5 : 7);
      if (fw.hit && !gas) wa += fw.torque / INERTIA;
    } else wa = (rw.torque + fw.torque) / INERTIA;

    if (air && !this.dead) {
      if (gas) wa += this.w > -8.6 * st.spin ? -26 * st.spin : 0;
      else {
        // Gazı bırakınca motor kendini iniş yönüne toplar
        const landX = this.x + this.vx * 0.22;
        const aim = Math.atan(this.terrain.slope(landX));
        const d = wrap(aim - this.a);
        const k = st.spin * st.spin * (1 + st.landing);
        wa += -this.w * 5 * k + (Math.abs(d) < 1.5 + st.landing ? d * 26 * k : 0);
      }
    } else if (!air) wa -= this.w * 0.6;

    this.vx += f.x * dt; this.vy += f.y * dt; this.w += wa * dt;
    this.w = Math.max(-12, Math.min(12, this.w));
    this.x += this.vx * dt; this.y += this.vy * dt; this.a += this.w * dt;
    // Sert inişte zemine gömülmeyi önle
    const minY = this.terrain.height(this.x) - 14;
    if (this.y > minY) { this.y = minY; if (this.vy > 0) this.vy *= -0.2; }

    this.boost = Math.max(0, this.boost - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.dead) return;

    if (air) {
      this.airTime += dt; this.airRot += this.w * dt;
    } else if (wasAir) this.land(Math.max(-rw.vn, -fw.vn));

    this.wheelie(rw.hit && !fw.hit, air);
    this.pickups();
    this.checkCrash(rw.hit, fw.hit);
    if (!this.demo) this.moveStorm();
  }

  private land(impact: number) {
    if (this.airTime > 0.18) {
      this.events.push({ t: 'land', impact });
      const n = Math.floor((-this.airRot + 1.3) / (2 * Math.PI));
      const p = Math.abs(this.pitch);
      if (n > 0 && p < 1.05 + this.st.landing) {
        const pts = 100 * n * n;
        this.bonus += pts; this.flips += n;
        this.boost = 0.9 + 0.4 * n;
        this.events.push({ t: 'flip', n, pts });
      }
      if (this.airTime > 0.55 && p < 0.2) {
        this.bonus += 25;
        this.boost = Math.max(this.boost, 0.6);
        this.events.push({ t: 'perfect', pts: 25 });
      }
    }
    this.airTime = 0; this.airRot = 0;
  }

  private wheelie(on: boolean, air: boolean) {
    if (on && -this.pitch > 0.14) {
      this.wheelieDist += this.vx * DT; this.wheelieTime += DT; this.grace = 0.18;
    } else if (this.wheelieDist > 0) {
      this.grace -= DT;
      if (this.grace <= 0 || air) {
        const pts = this.wheeliePts;
        if (pts >= 15) {
          this.bonus += pts;
          this.bestWheelie = Math.max(this.bestWheelie, Math.floor(this.wheelieDist / METER));
          this.events.push({ t: 'wheelie', pts });
        }
        this.wheelieDist = 0; this.wheelieTime = 0;
      }
    }
  }

  private pickups() {
    const b = this.terrain.beads, p = this.terrain.pots;
    while (this.beadIdx < b.length && b[this.beadIdx].x < this.x - 80) this.beadIdx++;
    for (let i = this.beadIdx; i < b.length && b[i].x < this.x + 80; i++) {
      const o = b[i];
      if (!o.taken && Math.hypot(o.x - this.x, o.y - this.y + 12) < 62) {
        o.taken = true;
        this.bonus += 5;
        this.events.push({ t: 'bead', x: o.x, y: o.y });
        if (!this.shield && ++this.beads >= BEADS_FOR_SHIELD) {
          this.beads = 0; this.shield = true;
          this.events.push({ t: 'shield' });
        }
      }
    }
    const c = this.terrain.coins;
    while (this.coinIdx < c.length && c[this.coinIdx].x < this.x - 80) this.coinIdx++;
    for (let i = this.coinIdx; i < c.length && c[i].x < this.x + 80; i++) {
      const o = c[i];
      if (!o.taken && Math.hypot(o.x - this.x, o.y - this.y + 6) < 60) {
        o.taken = true; this.coins++;
        this.events.push({ t: 'coin', x: o.x, y: o.y });
      }
    }
    while (this.potIdx < p.length && p[this.potIdx].x < this.x - 90) this.potIdx++;
    for (let i = this.potIdx; i < p.length && p[i].x < this.x + 70; i++) {
      const o = p[i];
      if (o.broken || Math.abs(o.x - this.x) > 44) continue;
      const lowest = this.y + WHEEL_Y + WHEEL_R;
      if (lowest < o.y - 34 && !this.rear) continue; // üstünden uçtu
      const smash = !this.front && -this.pitch > 0.12;
      o.broken = true;
      const pts = smash ? 40 : 0;
      if (smash) { this.bonus += pts; this.pots++; }
      else if (this.boost <= 0) { this.vx *= 0.62; }
      this.events.push({ t: 'pot', x: o.x, y: o.y, smash, pts });
    }
  }

  private checkCrash(rear: boolean, front: boolean) {
    const p = this.pitch;
    const c = Math.cos(this.a), s = Math.sin(this.a);
    const hx = this.x + 2 * c + 40 * s, hy = this.y + 2 * s - 40 * c;
    const head = hy + 9 > this.terrain.height(hx);
    const over = (rear && p < -1.5 - this.st.landing * 0.4) || (front && !rear && p > 1.15 + this.st.landing);
    if (!head && !over) return;
    if (this.invuln > 0 || this.demo) { this.recover(); return; }
    if (this.shield) { this.useShield(); return; }
    this.kill('fall');
  }

  private useShield() {
    this.shield = false; this.invuln = 1.5;
    this.recover();
    this.storm = Math.min(this.storm, this.x - 520);
    this.boost = 0.8;
    this.events.push({ t: 'saved' });
  }

  private recover() {
    this.a = Math.atan(this.terrain.slope(this.x));
    this.w = 0; this.airRot = 0;
    this.y = Math.min(this.y, this.terrain.height(this.x) - 46);
    this.vy = -210; this.vx = Math.max(this.vx, 330);
  }

  private kill(why: 'fall' | 'storm') {
    this.endX = this.x; this.dead = true; this.wheelieDist = 0;
    this.events.push({ t: 'crash', why });
    if (why === 'fall') { this.vy = -240; this.w = -5; this.vx *= 0.6; }
  }

  private moveStorm() {
    const v = 335 + Math.min(300, this.meters * 0.13) + Math.max(0, this.meters - 2300) * 0.04;
    this.storm += v * Math.min(1, this.time / 3) * DT;
    this.storm = Math.max(this.storm, this.x - 1000);
    if (this.storm > this.x - 24) this.shield ? this.useShield() : this.kill('storm');
  }
}

/** Açılış ekranı ve denge testi için sürücü. skill 0..1 */
export function autopilot(s: Sim, skill = 1) {
  if (!s.rear && !s.front) {
    // İnişe kalan süreyi hesapla, yalnızca tamamlanabilecek taklayı dene
    let left = 0;
    while (left < 2.5) {
      left += 0.04;
      const y = s.y + s.vy * left + 370 * left * left;
      if (y + 30 > s.terrain.height(s.x + s.vx * left)) break;
    }
    const turned = -s.airRot;
    if (turned > 4.9) return false;
    if (turned < 1.2) return skill > 0.5 && left > 0.98 - turned / 8;
    return true;
  }
  const up = -s.pitch;
  return up + -s.w * 0.22 < 0.45 + skill * 0.3;
}
