// Sahne çizimi: gökyüzü, yol, sürücü, parçacıklar ve kovalayan fırtına.
import { METER, Terrain } from './terrain.ts';
import { Sim, WHEEL_R, WHEEL_X, WHEEL_Y } from './sim.ts';
import { css, dayPart, mix, paletteAt, type City, type Pal } from './maps.ts';
import { backdrop, hash, roadside, smashable } from './scenery.ts';
import { drawBike, line, POSE, type BikeId, type Setup } from './bikes.ts';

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
  /** Sürülen motor ve modifiyesi */
  bikeId: BikeId = 'cakir';
  setup: Setup = {};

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
    const g = this.g, d = this.cv.width / this.w, P = paletteAt(s.city, s.meters);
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
    this.ground(s.terrain, P, L, R, B, s.city);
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
    const k = dayPart(s.meters), R = Math.min(w, h) * 0.085;
    const sx = w * (0.8 - 0.12 * k), sy = h * (0.17 + 0.08 * Math.sin(k * 3));
    g.fillStyle = css(P.sun, 0.16);
    g.beginPath(); g.arc(sx, sy, R * 1.9, 0, 7); g.fill();
    g.fillStyle = css(P.sun); g.beginPath(); g.arc(sx, sy, R, 0, 7); g.fill();
    if (P.night > 0.5) {
      g.fillStyle = css(mix(P.skyTop, P.skyBot, 0.25), (P.night - 0.5) * 2);
      g.beginPath(); g.arc(sx - R * 0.42, sy - R * 0.12, R * 0.84, 0, 7); g.fill();
    }
    backdrop({ g, w, h, hz: horizon, cam: this.camX * this.s, camY: this.camY, t: this.t, P, city: s.city, low: s.demo, lift: this.lift });
  }

  private ground(T: Terrain, P: Pal, L: number, R: number, B: number, c: City) {
    const g = this.g;
    // Yol kenarındaki tezgâhlar, kumaşlar, şamdanlar
    for (let i = Math.floor((L - 120) / 780); i * 780 < R + 120; i++) {
      const x = i * 780 + 200 * hash(i + 60) + 330;
      if (Math.abs(T.slope(x - 40)) > 0.22 || Math.abs(T.slope(x + 40)) > 0.22) continue;
      g.save(); g.translate(x, T.height(x) + 5); roadside(g, c, P, i, this.t); g.restore();
    }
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
    for (const c of s.terrain.coins) {
      if (c.x < L || c.taken) continue;
      if (c.x > R) break;
      drawCoin(g, c.x, c.y, 11, this.t * 3.4 + c.x * 0.01);
    }
    for (const p of s.terrain.pots) {
      if (p.x < L || p.broken) continue;
      if (p.x > R) break;
      g.save(); g.translate(p.x, p.y); g.scale(p.size, p.size);
      smashable(g, s.city);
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
    drawBike(g, this.bikeId, this.setup, { ry, fy, spin: this.spin, boost: s.boost > 0, t: this.t });
    if (!this.body) this.rider(s);
    if (s.shield) {
      const k = 0.5 + 0.2 * Math.sin(this.t * 5);
      g.strokeStyle = `rgba(66,150,255,${k + 0.2})`; g.lineWidth = 4; g.beginPath(); g.arc(0, -14, 58, 0, 7); g.stroke();
      g.fillStyle = `rgba(66,150,255,${k * 0.18})`; g.fill();
    }
    g.restore();
  }

  private rider(s: Sim) {
    const g = this.g, k = this.lean, air = !s.rear && !s.front, { hx, hy, ...pose } = POSE[this.bikeId];
    const hipX = pose.hipX - 5 * k, hipY = pose.hipY - (air ? 6 : 0);
    const shX = pose.lean - 9 * k, shY = -45 + 2 * k - (air ? 3 : 0);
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
    const top = this.camY - this.h / this.s, H = B - top;
    const base = s.city.id === 'istanbul' ? mix(P.water, [255, 255, 255], 0.45 - P.night * 0.2) : P.dust;
    const c = mix(base, P.near, 0.35), c2 = mix(base, P.near, 0.1);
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
    if (s.city.id === 'paris' || s.city.id === 'ankara') { // yağmur ya da kar
      const snow = s.city.id === 'ankara', n = 60, W = 330;
      g.fillStyle = '#fff'; g.strokeStyle = 'rgba(225,235,255,0.75)'; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i < n; i++) {
        const v = snow ? 190 : 900, px = x - 90 + ((hash(i) * W + this.t * (snow ? 90 : 160)) % W), py = top + ((hash(i + 80) * H + this.t * v * (0.7 + 0.5 * hash(i + 9))) % H);
        if (snow) { g.moveTo(px, py); g.arc(px, py, 1.6 + 2 * hash(i + 4), 0, 7); } else { g.moveTo(px, py); g.lineTo(px + 5, py + 24); }
      }
      snow ? g.fill() : g.stroke();
    }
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

export function drawCoin(g: CanvasRenderingContext2D, x: number, y: number, r: number, a = 0) {
  const k = 0.35 + 0.65 * Math.abs(Math.cos(a));
  g.fillStyle = '#B97900'; g.beginPath(); g.ellipse(x + 1.5, y, r * k, r, 0, 0, 7); g.fill();
  g.fillStyle = '#FFC421'; g.beginPath(); g.ellipse(x, y, r * k, r, 0, 0, 7); g.fill();
  g.strokeStyle = '#FFE894'; g.lineWidth = r * 0.17; g.beginPath(); g.ellipse(x, y, r * k * 0.68, r * 0.68, 0, 0, 7); g.stroke();
  g.fillStyle = '#B97900'; g.fillRect(x - r * 0.1 * k, y - r * 0.38, r * 0.2 * k, r * 0.76);
}
