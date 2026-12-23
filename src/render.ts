// Kapadokya: gün boyu değişen gökyüzü, peribacaları, balonlar, motor ve toz fırtınası.
import { METER, Terrain } from './terrain.ts';
import { Sim, WHEEL_R, WHEEL_X, WHEEL_Y } from './sim.ts';

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const KEYS = ['skyTop', 'skyBot', 'sun', 'far', 'mid', 'near', 'ground', 'strata', 'top', 'dust'] as const;
type Pal = Record<(typeof KEYS)[number], RGB> & { night: number };
const pal = (night: number, ...h: string[]) =>
  Object.assign(Object.fromEntries(KEYS.map((k, i) => [k, hex(h[i])])), { night }) as unknown as Pal;
const DAY: Pal[] = [
  pal(0, '#7FA6E0', '#FFD2B8', '#FFF3D6', '#C9A9C6', '#A97FA8', '#7E5688', '#4B2C5E', '#5D3A70', '#FFB59E', '#F0C4AE'), // şafak
  pal(0, '#2F9FD8', '#C9EEE6', '#FFFFFF', '#BFC9C4', '#D0A48F', '#A86F72', '#6B3D58', '#7E4C66', '#FFD27A', '#F0D3A4'), // öğle
  pal(0.25, '#40307F', '#FF8666', '#FFE08A', '#9C5388', '#74397A', '#4F2766', '#2C1746', '#3B2158', '#FF6F83', '#E88F8A'), // gün batımı
  pal(1, '#0E1A4A', '#4468AE', '#F2F5FF', '#334C90', '#263A78', '#1B295E', '#11173E', '#1B2352', '#6FA0EE', '#8C9CCB'), // gece
];
const SPAN = 550; // her vakit kaç metre sürer

function paletteAt(m: number): Pal {
  const p = m / SPAN, i = Math.floor(p), f = p - i;
  const t = f < 0.65 ? 0 : (f - 0.65) / 0.35, a = DAY[i % 4], b = DAY[(i + 1) % 4];
  const o = { night: a.night + (b.night - a.night) * t } as Pal;
  for (const k of KEYS) o[k] = mix(a[k], b[k], t);
  return o;
}

interface Part { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; c: string; g: number; rot: number; kind: 0 | 1 }
interface Pop { x: number; y: number; text: string; life: number; big: boolean }

export class Renderer {
  private g: CanvasRenderingContext2D;
  private w = 0; private h = 0; private s = 1;
  private camX = 0; private camY = 0; private camReady = false;
  private zoom = 1;
  private shake = 0;
  private parts: Part[] = [];
  private pops: Pop[] = [];
  private spin = 0;
  private lean = 0;
  private body: { x: number; y: number; vx: number; vy: number; a: number; w: number } | null = null;
  private t = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Bitiş ekranı açıkken sahneyi yukarı kaydırır */
  lift = 0;

  constructor(private cv: HTMLCanvasElement) {
    this.g = cv.getContext('2d', { alpha: false })!;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const d = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight;
    this.cv.width = Math.round(this.w * d); this.cv.height = Math.round(this.h * d);
    this.s = Math.max(0.55, Math.min(1.25, this.w / 540, this.h / 480));
    if (this.w < 540) this.s = Math.max(0.6, this.w / 560);
  }

  reset() { this.parts = []; this.pops = []; this.body = null; this.camReady = false; this.shake = 0; this.lean = 0; }
  kick(v: number) { if (!this.calm) this.shake = Math.max(this.shake, v); }

  pop(x: number, y: number, text: string, big = false) {
    while (this.pops.some((p) => p.life > 0.2 && Math.abs(p.y - y) < 40)) y -= 14;
    this.pops.push({ x, y, text, life: 1.25, big });
  }

  burst(x: number, y: number, n: number, c: string, speed: number, kind: 0 | 1 = 0, r = 5) {
    for (let i = 0; i < n && this.parts.length < 260; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7), max = 0.35 + Math.random() * 0.5;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, r: r * (0.5 + Math.random()), life: max, max, c, g: kind ? 900 : -30, rot: Math.random() * 6, kind });
    }
  }

  ragdoll(s: Sim) { this.body = { x: s.x, y: s.y - 24, vx: s.vx * 1.25 + 90, vy: -360, a: s.a, w: 9 }; }

  private update(s: Sim, dt: number) {
    this.t += dt;
    this.spin += (s.vx * dt) / WHEEL_R;
    this.lean += ((s.gas ? 1 : 0) - this.lean) * Math.min(1, dt * 9);
    this.shake *= Math.exp(-dt * 7);
    const vw = this.w / this.s, vh = this.h / this.s;
    const speedy = Math.min(1, Math.max(0, (s.speed - 350) / 500));
    const wantZoom = 1 - speedy * 0.13;
    this.zoom += (wantZoom - this.zoom) * Math.min(1, dt * 1.6);
    const fx = this.body && s.dead ? (s.x + this.body.x) / 2 : s.x;
    const tx = fx + vw * (0.5 - 0.31) / this.zoom;
    const gy = s.terrain.height(s.x + 120);
    const ty = Math.min(s.y + 70, gy * 0.55 + (s.y + 40) * 0.45) - vh * (this.h > this.w ? 0.17 : 0.12);
    if (!this.camReady) { this.camX = tx; this.camY = ty; this.camReady = true; }
    this.camX += (tx - this.camX) * Math.min(1, dt * 9);
    this.camY += (ty - this.camY) * Math.min(1, dt * 5);

    if (s.rear && !s.dead && Math.random() < dt * (s.gas ? 55 : 14)) {
      const c = Math.cos(s.a), n = Math.sin(s.a);
      this.parts.push({ x: s.x - WHEEL_X * c - WHEEL_Y * n, y: s.y - WHEEL_X * n + WHEEL_Y * c + 12, vx: s.vx * 0.25 - Math.random() * 90, vy: -20 - Math.random() * 70, r: 5 + Math.random() * 7, life: 0.55, max: 0.55, c: 'dust', g: -40, rot: 0, kind: 0 });
    }
    for (const p of this.parts) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 8; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const p of this.pops) { p.life -= dt; p.y -= dt * 42; p.x += s.vx * dt * 0.9; }
    this.pops = this.pops.filter((p) => p.life > 0);
    const b = this.body;
    if (b) {
      b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
      const g = s.terrain.height(b.x) - 11;
      if (b.y > g) { b.y = g; b.vy *= -0.35; b.vx *= 0.72; b.w = b.vx * 0.03; if (Math.abs(b.vx) > 60) this.burst(b.x, g + 8, 3, 'dust', 70); }
    }
  }

  draw(s: Sim, dt: number) {
    this.update(s, dt);
    const g = this.g, d = this.cv.width / this.w, P = paletteAt(s.meters);
    g.setTransform(d, 0, 0, d, 0, 0);
    this.sky(P, s);

    const S = this.s * this.zoom;
    const jx = (Math.random() - 0.5) * this.shake, jy = (Math.random() - 0.5) * this.shake;
    g.save();
    g.translate(this.w / 2 + jx, this.h / 2 + jy - this.lift);
    g.scale(S, S);
    g.translate(-this.camX, -this.camY);
    const L = this.camX - this.w / 2 / S - 30, R = this.camX + this.w / 2 / S + 30;
    const B = this.camY + (this.h / 2 + this.lift) / S + 40;
    this.ground(s.terrain, P, L, R, B);
    this.items(s, L, R);
    this.particles(P, true);
    if (s.invuln <= 0 || Math.floor(this.t * 14) % 2) this.bike(s);
    if (this.body) this.fallen();
    this.particles(P, false);
    if (!s.demo) this.stormCloud(s, P, L, B);
    this.popups(P);
    g.restore();
  }

  private sky(P: Pal, s: Sim) {
    const g = this.g, { w, h } = this, horizon = h * (h > w ? 0.67 : 0.62) - this.lift;
    const gr = g.createLinearGradient(0, 0, 0, Math.max(1, horizon));
    gr.addColorStop(0, css(P.skyTop)); gr.addColorStop(1, css(P.skyBot));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (P.night > 0.05) {
      g.fillStyle = '#fff';
      for (let i = 0; i < 70; i++) {
        g.globalAlpha = P.night * (0.25 + 0.6 * hash(i + 3));
        const r = hash(i + 9) < 0.15 ? 2 : 1.1;
        g.fillRect(hash(i) * w, hash(i + 50) * horizon * 0.85, r, r);
      }
      g.globalAlpha = 1;
    }
    // Güneş / ay
    const k = (s.meters % SPAN) / SPAN, R = Math.min(w, h) * 0.085;
    const sx = w * (0.8 - 0.12 * k), sy = h * (0.17 + 0.08 * Math.sin(k * 3));
    g.fillStyle = css(P.sun, 0.16);
    g.beginPath(); g.arc(sx, sy, R * 1.9, 0, 7); g.fill();
    g.fillStyle = css(P.sun); g.beginPath(); g.arc(sx, sy, R, 0, 7); g.fill();
    if (P.night > 0.5) {
      g.fillStyle = css(mix(P.skyTop, P.skyBot, 0.25), (P.night - 0.5) * 2);
      g.beginPath(); g.arc(sx - R * 0.42, sy - R * 0.12, R * 0.84, 0, 7); g.fill();
    }
    this.mesa(P.far, 0.05, horizon - h * 0.03, h * 0.13);
    this.balloons(P, s.demo);
    this.chimneys(P.mid, mix(P.mid, P.near, 0.45), 0.13, horizon + h * 0.03, h * 0.17, 120, 1);
    this.chimneys(P.near, mix(P.near, P.ground, 0.5), 0.28, horizon + h * 0.12, h * 0.22, 190, 2);
  }

  /** Uzaktaki düz tepeli platolar */
  private mesa(c: RGB, par: number, base: number, amp: number) {
    const g = this.g, off = this.camX * par * this.s, W = 170;
    g.fillStyle = css(c); g.beginPath(); g.moveTo(-10, this.h);
    const i0 = Math.floor(off / W) - 1;
    for (let i = i0; i * W - off < this.w + W; i++) {
      const x = i * W - off, y = base - amp * (0.25 + 0.75 * hash(i + 500));
      g.lineTo(x + W * 0.12, y); g.lineTo(x + W * 0.8, y + amp * 0.05 * hash(i));
    }
    g.lineTo(this.w + 10, this.h); g.fill();
  }

  private chimneys(c: RGB, cap: RGB, par: number, base: number, amp: number, W: number, seed: number) {
    const g = this.g, off = this.camX * par * this.s, i0 = Math.floor(off / W) - 1;
    const yo = Math.max(-40, Math.min(40, -this.camY * par * 0.12));
    base += yo;
    g.fillStyle = css(c); g.beginPath(); g.moveTo(-5, this.h);
    for (let x = -5; x <= this.w + 24; x += 24) {
      const u = (x + off) / W;
      g.lineTo(x, base - amp * 0.13 * (Math.sin(u * 2.1 + seed) + Math.sin(u * 0.9)));
    }
    g.lineTo(this.w + 30, this.h); g.fill();
    for (let i = i0; i * W - off < this.w + W; i++) {
      const n = hash(i * 3.1 + seed * 77);
      if (n < 0.28) continue;
      const x = i * W - off + W * 0.5 * hash(i + seed), H = amp * (0.45 + 0.55 * n), bw = H * (0.24 + 0.1 * hash(i + 5));
      const top = base - H, y0 = base + amp * 0.3;
      const tw = bw * 0.36, bulge = hash(i + 21) * bw * 0.3;
      g.fillStyle = css(c);
      g.beginPath(); g.moveTo(x - bw * 1.25, y0);
      g.bezierCurveTo(x - bw * 0.75, base - H * 0.25, x - tw - bulge, base - H * 0.55, x - tw, top);
      g.lineTo(x + tw, top);
      g.bezierCurveTo(x + tw + bulge, base - H * 0.55, x + bw * 0.75, base - H * 0.25, x + bw * 1.25, y0);
      g.fill();
      // Bazalt şapka
      g.fillStyle = css(cap);
      g.beginPath(); g.moveTo(x - tw * 1.5, top + H * 0.05);
      g.quadraticCurveTo(x - tw * 0.9, top - H * 0.13, x + tw * 0.15, top - H * 0.19);
      g.quadraticCurveTo(x + tw * 1.15, top - H * 0.08, x + tw * 1.5, top + H * 0.05);
      g.closePath(); g.fill();
      if (n > 0.62) { // oyma pencere
        g.beginPath(); g.arc(x - tw * 0.1, base - H * 0.42, bw * 0.13, Math.PI, 0);
        g.rect(x - tw * 0.1 - bw * 0.13, base - H * 0.42, bw * 0.26, bw * 0.24); g.fill();
      }
    }
  }

  private balloons(P: Pal, low: boolean) {
    const g = this.g, W = 260, off = this.camX * 0.075 * this.s + this.t * 3, i0 = Math.floor(off / W) - 1;
    const C = [['#E8434F', '#FFD24A'], ['#00A7A0', '#F6F1E4'], ['#FFB400', '#D8365A'], ['#3E5BD0', '#FFC9D6']];
    for (let i = i0; i * W - off < this.w + W; i++) {
      const n = hash(i + 900), r = this.h * 0.02 + this.h * 0.022 * n;
      const x = i * W - off + W * 0.6 * hash(i + 40);
      const y = this.h * ((low ? 0.44 : 0.2) + (low ? 0.08 : 0.2) * hash(i + 70)) - this.lift * 0.4 + Math.sin(this.t * 0.4 + i) * 5;
      const [a, b] = C[((i % 4) + 4) % 4];
      g.save(); g.translate(x, y); g.globalAlpha = 1 - P.night * 0.35;
      const env = () => { g.beginPath(); g.moveTo(-r * 0.28, r * 1.35); g.bezierCurveTo(-r * 1.35, r * 0.4, -r * 1.2, -r, 0, -r); g.bezierCurveTo(r * 1.2, -r, r * 1.35, r * 0.4, r * 0.28, r * 1.35); g.closePath(); };
      g.fillStyle = a; env(); g.fill(); g.clip();
      g.fillStyle = b;
      g.beginPath(); g.ellipse(0, 0.1 * r, r * 0.68, r * 1.5, 0, 0, 7); g.fill();
      g.fillStyle = a; g.beginPath(); g.ellipse(0, 0.1 * r, r * 0.28, r * 1.5, 0, 0, 7); g.fill();
      g.restore();
      g.fillStyle = css(P.ground);
      g.fillRect(x - r * 0.2, y + r * 1.6, r * 0.4, r * 0.3);
    }
  }

  private ground(T: Terrain, P: Pal, L: number, R: number, B: number) {
    const g = this.g;
    const line = (o: number) => { for (let x = L; x <= R + 8; x += 8) g.lineTo(x, T.height(x) + o); };
    g.fillStyle = css(P.ground);
    g.beginPath(); g.moveTo(L, B); line(0); g.lineTo(R + 8, B); g.fill();
    // Tüf katmanları
    g.strokeStyle = css(P.strata); g.lineJoin = 'round';
    for (const [o, lw] of [[46, 9], [92, 5], [150, 14], [225, 6]]) {
      g.lineWidth = lw; g.beginPath(); line(o); g.stroke();
    }
    g.strokeStyle = css(P.top); g.lineWidth = 9;
    g.beginPath(); line(4); g.stroke();
    // Kısa otlar
    g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath();
    for (let i = Math.floor(L / 46); i * 46 < R; i++) {
      if (hash(i) < 0.5) continue;
      const x = i * 46 + hash(i + 1) * 30, y = T.height(x);
      g.moveTo(x, y); g.lineTo(x - 4, y - 8); g.moveTo(x, y); g.lineTo(x + 3, y - 10);
    }
    g.stroke();
    // Her 100 metrede tabela
    const step = 100 * METER;
    for (let i = Math.max(1, Math.floor(L / step)); i * step < R; i++) {
      const x = i * step, y = T.height(x);
      g.fillStyle = '#F6F3FA'; g.fillRect(x - 2.5, y - 62, 5, 62);
      g.fillStyle = '#1C5FC4'; g.beginPath(); g.roundRect(x - 30, y - 84, 60, 28, 5); g.fill();
      g.strokeStyle = '#F6F3FA'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#fff'; g.font = '600 17px Kanit'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`${i * 100}`, x, y - 69);
    }
  }

  private items(s: Sim, L: number, R: number) {
    const g = this.g;
    for (const b of s.terrain.beads) {
      if (b.x < L || b.taken) continue;
      if (b.x > R) break;
      const y = b.y + Math.sin(this.t * 3 + b.x) * 3;
      drawBead(g, b.x, y, 13);
    }
    for (const p of s.terrain.pots) {
      if (p.x < L || p.broken) continue;
      if (p.x > R) break;
      g.save(); g.translate(p.x, p.y); g.scale(p.size, p.size);
      g.fillStyle = '#D65A3A';
      g.beginPath(); g.moveTo(-8, 0); g.bezierCurveTo(-24, -14, -18, -34, -7, -36); g.lineTo(-7, -42); g.lineTo(7, -42); g.lineTo(7, -36);
      g.bezierCurveTo(18, -34, 24, -14, 8, 0); g.fill();
      g.fillStyle = '#F3E9DA'; g.fillRect(-10, -45, 20, 5);
      g.strokeStyle = '#0B8C93'; g.lineWidth = 3.5; g.beginPath();
      g.moveTo(-16, -22); g.lineTo(-10.6, -16); g.lineTo(-5.3, -22); g.lineTo(0, -16); g.lineTo(5.3, -22); g.lineTo(10.6, -16); g.lineTo(16, -22); g.stroke();
      g.restore();
    }
  }

  private particles(P: Pal, dust: boolean) {
    const g = this.g;
    for (const p of this.parts) {
      if ((p.c === 'dust') !== dust) continue;
      const k = p.life / p.max;
      g.globalAlpha = p.kind ? Math.min(1, k * 2) : k * 0.75;
      g.fillStyle = p.c === 'dust' ? css(P.dust) : p.c;
      if (p.kind) {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        g.beginPath(); g.moveTo(-p.r, p.r * 0.6); g.lineTo(p.r, p.r * 0.4); g.lineTo(0, -p.r); g.fill(); g.restore();
      } else { g.beginPath(); g.arc(p.x, p.y, p.r * (dust ? 1.7 - k * 0.7 : k), 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
  }

  private bike(s: Sim) {
    const g = this.g, T = s.terrain;
    g.save(); g.translate(s.x, s.y); g.rotate(s.a);
    // Süspansiyon: teker yerdeyse yukarı itilir
    const comp = (side: number) => {
      const c = Math.cos(s.a), n = Math.sin(s.a);
      const px = s.x + WHEEL_X * side * c - WHEEL_Y * n, py = s.y + WHEEL_X * side * n + WHEEL_Y * c;
      return Math.max(0, Math.min(13, py + WHEEL_R - T.height(px)));
    };
    const ry = WHEEL_Y - comp(-1), fy = WHEEL_Y - comp(1);
    const INK = '#1D1030', TEAL = '#00B3A6', TEAL_D = '#00857F';

    if (s.boost > 0) {
      const f = 14 + Math.random() * 16;
      g.fillStyle = '#FFB400'; g.beginPath(); g.moveTo(-36, 3); g.lineTo(-40 - f, 7); g.lineTo(-36, 11); g.fill();
      g.fillStyle = '#FFF2B8'; g.beginPath(); g.moveTo(-36, 5); g.lineTo(-38 - f * 0.5, 7); g.lineTo(-36, 9.5); g.fill();
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#5A4C70'; g.lineWidth = 5; line(g, [-6, 10, -WHEEL_X, ry]); // salıncak
    this.wheel(-WHEEL_X, ry, INK); this.wheel(WHEEL_X, fy, INK);
    g.strokeStyle = '#D9D4E4'; g.lineWidth = 4.5; line(g, [17, -20, WHEEL_X, fy]); // ön çatal
    g.fillStyle = '#3A2B52'; g.beginPath(); g.roundRect(-11, 0, 25, 17, 5); g.fill(); // motor bloğu
    g.fillStyle = '#8B7FA3'; g.fillRect(-7, 4, 16, 2.5); g.fillRect(-7, 9, 16, 2.5);
    g.strokeStyle = '#B9B2C9'; g.lineWidth = 5; line(g, [4, 15, -14, 12, -35, 6]); // egzoz
    // Gövde
    g.fillStyle = TEAL;
    g.beginPath(); g.moveTo(-42, -17); g.lineTo(-14, -9); g.lineTo(2, -17); g.quadraticCurveTo(13, -23, 20, -16); g.lineTo(27, -4); g.lineTo(10, 4); g.lineTo(-13, 1); g.closePath(); g.fill();
    g.fillStyle = TEAL_D; g.beginPath(); g.moveTo(27, -4); g.lineTo(10, 4); g.lineTo(-13, 1); g.lineTo(6, -7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 5; line(g, [-29, -14, -13, -11, 0, -15]); // sele
    g.strokeStyle = TEAL; g.lineWidth = 5; line(g, [21, fy - 19, 34, fy - 19, 43, fy - 14]); // ön çamurluk
    // Numara plakası
    g.fillStyle = '#fff'; g.save(); g.translate(22, -18); g.rotate(0.35); g.beginPath(); g.roundRect(-3, -7, 8, 14, 2); g.fill(); g.restore();
    g.strokeStyle = INK; g.lineWidth = 3.5; line(g, [17, -22, 13, -29]); // gidon
    if (!this.body) this.rider(s, 13, -29);
    if (s.shield) {
      const k = 0.5 + 0.2 * Math.sin(this.t * 5);
      g.strokeStyle = `rgba(66,150,255,${k + 0.2})`; g.lineWidth = 4; g.beginPath(); g.arc(0, -14, 58, 0, 7); g.stroke();
      g.fillStyle = `rgba(66,150,255,${k * 0.18})`; g.fill();
    }
    g.restore();
  }

  private wheel(x: number, y: number, ink: string) {
    const g = this.g;
    g.save(); g.translate(x, y);
    g.strokeStyle = ink; g.lineWidth = 6.5; g.beginPath(); g.arc(0, 0, WHEEL_R - 3, 0, 7); g.stroke();
    g.rotate(this.spin);
    g.lineWidth = 2; g.setLineDash([2.5, 4]); g.beginPath(); g.arc(0, 0, WHEEL_R + 0.5, 0, 7); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#EDE9F5'; g.lineWidth = 1.4; g.beginPath();
    for (let i = 0; i < 4; i++) { const c = Math.cos((i * Math.PI) / 4) * 9, n = Math.sin((i * Math.PI) / 4) * 9; g.moveTo(-c, -n); g.lineTo(c, n); }
    g.stroke();
    g.fillStyle = '#FFB400'; g.beginPath(); g.arc(0, 0, 3.4, 0, 7); g.fill();
    g.restore();
  }

  private rider(s: Sim, hx: number, hy: number) {
    const g = this.g, k = this.lean, air = !s.rear && !s.front;
    const hipX = -14 - 5 * k, hipY = -21 - (air ? 6 : 0);
    const shX = 0 - 9 * k, shY = -45 + 2 * k - (air ? 3 : 0);
    const SUIT = '#F4EEFA', SUIT2 = '#D9365E', INK = '#1D1030';
    g.lineCap = 'round'; g.lineJoin = 'round';
    // Atkı
    const f = Math.min(1, s.speed / 600);
    const wv = (i: number) => Math.sin(this.t * 17 + i * 1.7) * 4.5 * (0.4 + f);
    g.strokeStyle = '#00B3A6'; g.lineWidth = 3.2;
    for (const o of [0, 1]) {
      g.beginPath(); g.moveTo(shX - 1, shY - 1);
      g.bezierCurveTo(shX - 9, shY - 6 + wv(1 + o), shX - 15 - 6 * f, shY + 4 + o * 4 + wv(2.4 + o), shX - 20 - 14 * f, shY - 1 + o * 6 + wv(3.8 + o)); g.stroke();
    }
    g.strokeStyle = SUIT2; g.lineWidth = 8.5; line(g, [hipX, hipY, 3 - 2 * k, -10, -4, 7]); // bacak
    g.strokeStyle = INK; g.lineWidth = 7; line(g, [-5, 8, 3, 9]); // bot
    g.strokeStyle = SUIT; g.lineWidth = 13; line(g, [hipX, hipY - 2, shX, shY + 4]); // gövde
    g.strokeStyle = SUIT2; g.lineWidth = 6.5; line(g, [shX, shY + 4, shX + 10, shY + 14 - 4 * k, hx, hy]); // kol
    g.fillStyle = INK; g.beginPath(); g.arc(hx, hy, 4, 0, 7); g.fill();
    helmet(g, shX + 5, shY - 11, -0.12 * k - s.a * 0.25);
  }

  private fallen() {
    const g = this.g, b = this.body!;
    g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#D9365E'; g.lineWidth = 8; line(g, [-10, 0, -20, 8, -30, 2]); line(g, [-10, 0, -22, -6, -29, -13]);
    g.strokeStyle = '#F4EEFA'; g.lineWidth = 13; line(g, [-9, 0, 9, 0]);
    g.strokeStyle = '#D9365E'; g.lineWidth = 6.5; line(g, [8, 0, 14, 12, 24, 14]);
    helmet(g, 21, -3, 1.2);
    g.restore();
  }

  private stormCloud(s: Sim, P: Pal, L: number, B: number) {
    const g = this.g, x = s.storm;
    if (x < L - 170) return;
    const top = this.camY - this.h / this.s, H = B - top, c = mix(P.dust, P.near, 0.35), c2 = mix(P.dust, P.near, 0.12);
    const layer = (col: string, dx: number, r: number, sp: number) => {
      g.fillStyle = col; g.beginPath(); g.rect(L - 60, top, Math.max(0, x + dx - L + 60), H);
      for (let i = 0; i <= H / (r * 0.8); i++) {
        const y = top + i * r * 0.8;
        const rr = r * (0.75 + 0.35 * Math.sin(this.t * sp + i * 2.3));
        g.moveTo(x + dx + rr, y); g.arc(x + dx, y, rr, 0, 7);
      }
      g.fill();
    };
    layer(css(c2, 0.4), 34, 74, 2.1);
    layer(css(c, 0.65), 4, 62, 2.7);
    layer(css(c, 1), -46, 56, 1.8);
    if (Math.random() < 0.5) this.parts.push({ x: x + 20 + Math.random() * 60, y: s.y + (Math.random() - 0.6) * 300, vx: 420 + Math.random() * 260, vy: -30, r: 3 + Math.random() * 5, life: 0.4, max: 0.4, c: 'dust', g: 0, rot: 0, kind: 0 });
  }

  private popups(P: Pal) {
    const g = this.g;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const p of this.pops) {
      const age = 1.25 - p.life, k = age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : age < 0.2 ? 1.1 - ((age - 0.12) / 0.08) * 0.1 : 1;
      g.globalAlpha = Math.min(1, p.life * 3);
      g.font = `italic 800 ${(p.big ? 38 : 25) * k}px Kanit`;
      g.strokeStyle = css(P.ground); g.lineWidth = p.big ? 9 : 7; g.strokeText(p.text, p.x, p.y);
      g.fillStyle = p.big ? '#FFC421' : '#fff'; g.fillText(p.text, p.x, p.y);
    }
    g.globalAlpha = 1;
  }
}

function line(g: CanvasRenderingContext2D, p: number[]) {
  g.beginPath(); g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
}

function helmet(g: CanvasRenderingContext2D, x: number, y: number, a: number) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = '#FFB400'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill();
  g.beginPath(); g.moveTo(2, 10); g.lineTo(14, 9); g.lineTo(14, 3); g.lineTo(4, 2); g.fill(); // çenelik
  g.fillStyle = '#1D1030'; g.beginPath(); g.roundRect(3, -5, 9, 8, 2.5); g.fill();
  g.fillStyle = '#D9365E'; g.beginPath(); g.moveTo(-1, -11); g.lineTo(19, -11); g.lineTo(16, -6.5); g.lineTo(3, -6.5); g.fill(); // siperlik
  g.restore();
}

export function drawBead(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  for (const [k, c] of [[1.12, '#FFFFFF'], [1, '#1746B8'], [0.64, '#FFFFFF'], [0.44, '#58B7F2'], [0.22, '#0B1238']] as const) {
    g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill();
  }
}
