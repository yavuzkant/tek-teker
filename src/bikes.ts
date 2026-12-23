// Motor kataloğu, modifiye parçaları ve motor çizimi. Fiyatlar supabase/migrations/0002 ile aynı olmalı.
import { WHEEL_R, WHEEL_X, type Stats } from './sim.ts';

export type BikeId = 'cakir' | 'vizviz' | 'pera' | 'agirabi' | 'simsek' | 'demir';
export type PartId = 'engine' | 'susp' | 'tire';
export interface Setup { engine?: number; susp?: number; tire?: number; paint?: string; rim?: string }

export interface Bike { id: BikeId; name: string; kind: string; price: number; paint: string; rim: string; base: Stats }
export const BIKES: Bike[] = [
  { id: 'cakir', name: 'Çakır', kind: 'Kros. İlk göz ağrın, her işe gelir.', price: 0, paint: '#00B3A6', rim: '#FFB400', base: { top: 1, acc: 1, spin: 1, balance: 0.87, landing: 0 } },
  { id: 'vizviz', name: 'Vızvız', kind: 'Scooter. Küçük ama takla makinesi.', price: 400, paint: '#F0567B', rim: '#F6F1E8', base: { top: 1.02, acc: 1.12, spin: 1.2, balance: 0.88, landing: 0.05 } },
  { id: 'pera', name: 'Pera', kind: 'Cafe racer. Dengeli ve zarif.', price: 1200, paint: '#2F5D50', rim: '#D9B36A', base: { top: 1.08, acc: 1.12, spin: 1.05, balance: 0.9, landing: 0.08 } },
  { id: 'agirabi', name: 'Ağır Abi', kind: 'Chopper. Ön tekeri kaldır, öylece kalsın.', price: 2500, paint: '#8E1F2F', rim: '#D7D9E0', base: { top: 1.12, acc: 1.06, spin: 0.96, balance: 0.94, landing: 0.22 } },
  { id: 'simsek', name: 'Şimşek', kind: 'Yarış motoru. Fırtınayı arkada bırakır.', price: 5000, paint: '#F5C400', rim: '#1D1030', base: { top: 1.22, acc: 1.25, spin: 1.1, balance: 0.89, landing: 0.08 } },
  { id: 'demir', name: 'Demir', kind: 'El yapımı zırhlı. Oyunun en iyisi.', price: 10000, paint: '#59667A', rim: '#FF7A1A', base: { top: 1.3, acc: 1.35, spin: 1.16, balance: 0.93, landing: 0.25 } },
];
export const bikeOf = (id: string) => BIKES.find((b) => b.id === id) ?? BIKES[0];

export const PARTS: { id: PartId; name: string; info: string }[] = [
  { id: 'engine', name: 'Motor ve egzoz', info: 'Hız ve kalkış' },
  { id: 'susp', name: 'Amortisör', info: 'Takla ve sert iniş' },
  { id: 'tire', name: 'Lastik', info: 'Tek teker dengesi' },
];
export const PART_PRICES = [150, 300, 600, 1000, 1600];
export const COLOR_PRICE = 150;
export const PAINTS: Record<string, [string, string]> = {
  fabrika: ['Fabrika rengi', ''], nar: ['Nar', '#C9243F'], cini: ['Çini mavisi', '#1F5FBF'], safran: ['Safran', '#FFB400'],
  orman: ['Orman', '#2E7D4F'], mor: ['Mor', '#7A3FB0'], gece: ['Gece', '#2A2342'], sut: ['Süt beyazı', '#F3EFE8'],
};
export const RIMS: Record<string, [string, string]> = {
  fabrika: ['Fabrika jantı', ''], altin: ['Altın', '#FFC421'], nar: ['Nar', '#E0344F'], cini: ['Çini mavisi', '#3B82E8'], sut: ['Süt beyazı', '#FFFFFF'], gece: ['Gece', '#3A3155'],
};

export function statsOf(id: string, s: Setup = {}): Stats {
  const b = bikeOf(id).base, e = s.engine ?? 0, u = s.susp ?? 0, t = s.tire ?? 0;
  return {
    top: b.top * (1 + e * 0.02), acc: b.acc * (1 + e * 0.045), spin: b.spin * (1 + u * 0.025),
    balance: Math.min(0.97, b.balance + t * 0.013), landing: b.landing + u * 0.05,
  };
}

type G = CanvasRenderingContext2D;
export function line(g: G, p: number[]) {
  g.beginPath(); g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
}
function poly(g: G, c: string, p: number[]) {
  g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath(); g.fill();
}
const INK = '#1D1030', STEEL = '#C9C5D6';
const shade = (h: string, k: number) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');

/** Sürücünün tutunduğu noktalar */
export const POSE: Record<BikeId, { hx: number; hy: number; hipX: number; hipY: number; lean: number }> = {
  cakir: { hx: 13, hy: -29, hipX: -14, hipY: -21, lean: 0 },
  vizviz: { hx: 15, hy: -31, hipX: -15, hipY: -19, lean: -4 },
  pera: { hx: 15, hy: -21, hipX: -17, hipY: -20, lean: 5 },
  agirabi: { hx: 6, hy: -34, hipX: -17, hipY: -13, lean: -9 },
  simsek: { hx: 15, hy: -19, hipX: -17, hipY: -22, lean: 7 },
  demir: { hx: 13, hy: -25, hipX: -16, hipY: -20, lean: 2 },
};

function wheel(g: G, x: number, y: number, spin: number, rim: string, fat: number, solid: boolean) {
  g.save(); g.translate(x, y);
  g.strokeStyle = INK; g.lineWidth = 6.5 + fat; g.beginPath(); g.arc(0, 0, WHEEL_R - 3 - fat * 0.3, 0, 7); g.stroke();
  g.rotate(spin);
  g.lineWidth = 2; g.setLineDash([2.5, 4]); g.beginPath(); g.arc(0, 0, WHEEL_R + 0.5, 0, 7); g.stroke(); g.setLineDash([]);
  g.strokeStyle = rim; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 8.6 - fat * 0.5, 0, 7); g.stroke();
  if (solid) { g.fillStyle = shade(rim, 0.75); g.fill(); }
  g.lineWidth = solid ? 2.4 : 1.4; g.beginPath();
  for (let i = 0; i < (solid ? 3 : 4); i++) { const a = (i * Math.PI) / (solid ? 3 : 4), c = Math.cos(a) * 8.6, n = Math.sin(a) * 8.6; g.moveTo(-c, -n); g.lineTo(c, n); }
  g.stroke();
  g.fillStyle = rim; g.beginPath(); g.arc(0, 0, 3.4, 0, 7); g.fill();
  g.restore();
}

/** Motoru kendi ekseninde çizer. ry/fy: arka ve ön tekerin yüksekliği */
export function drawBike(g: G, id: string, s: Setup, o: { ry: number; fy: number; spin: number; boost: boolean; t: number }) {
  const b = bikeOf(id), { ry, fy, spin } = o;
  const P = (s.paint && PAINTS[s.paint]?.[1]) || b.paint, D = shade(P, 0.72), L = shade(P, 1.22);
  const rim = (s.rim && RIMS[s.rim]?.[1]) || b.rim;
  const e = s.engine ?? 0, u = s.susp ?? 0, t = s.tire ?? 0;
  const spring = u >= 3 ? '#FFB400' : u > 0 ? '#E0344F' : '#5A4C70', fork = u >= 3 ? '#FFCF4A' : '#D9D4E4';
  const pipe = e >= 4 ? '#FF9A3D' : e >= 2 ? '#E8E4F0' : '#B9B2C9', pw = 5 + e * 0.5;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (o.boost) {
    const f = 14 + Math.random() * 16 + e * 3;
    const y = id === 'agirabi' ? 13 : 7;
    poly(g, '#FFB400', [-36, y - 4, -40 - f, y, -36, y + 4]); poly(g, '#FFF2B8', [-36, y - 2, -38 - f * 0.5, y, -36, y + 2.5]);
  }
  const wheels = (solid = false, fat = 0) => { wheel(g, -WHEEL_X, ry, spin, rim, fat + t * 0.4, solid); wheel(g, WHEEL_X, fy, spin, rim, fat * 0.5 + t * 0.3, solid); };
  const shock = (x0: number, y0: number, x1: number, y1: number) => { g.strokeStyle = spring; g.lineWidth = 4; line(g, [x0, y0, x1, y1]); };
  const motor = (x: number, y: number, w: number, h: number) => {
    g.fillStyle = e >= 3 ? '#4B3A66' : '#3A2B52'; g.beginPath(); g.roundRect(x, y, w, h, 4); g.fill();
    g.fillStyle = e >= 3 ? '#FFB400' : '#8B7FA3'; for (let i = 3; i < h - 2; i += 5) g.fillRect(x + 4, y + i, w - 8, 2.4);
  };
  const exhaust = (...p: number[]) => { g.strokeStyle = pipe; g.lineWidth = pw; line(g, p); };

  switch (b.id) {
    case 'vizviz':
      wheels();
      g.strokeStyle = fork; g.lineWidth = 5; line(g, [18, -24, WHEEL_X, fy]);
      exhaust(-8, 14, -34, 12);
      g.fillStyle = P; g.beginPath(); g.moveTo(-46, -3); g.quadraticCurveTo(-46, -19, -28, -18); g.lineTo(-7, -17); g.quadraticCurveTo(-4, -4, -3, 8); g.lineTo(12, 8); g.quadraticCurveTo(15, -10, 13, -26); g.lineTo(20, -27); g.quadraticCurveTo(27, -8, 25, 4); g.lineTo(15, 15); g.lineTo(-20, 15); g.quadraticCurveTo(-22, 1, -34, 1); g.closePath(); g.fill();
      poly(g, L, [15, -25, 20, -26, 25, -4, 19, -6]);
      g.fillStyle = D; g.beginPath(); g.ellipse(-27, -7, 9, 5, 0, 0, 7); g.fill();
      g.strokeStyle = INK; g.lineWidth = 6; line(g, [-29, -20, -10, -19]);
      g.fillStyle = P; g.beginPath(); g.arc(WHEEL_X, fy - 3, 15, Math.PI * 1.02, Math.PI * 1.85); g.fill();
      g.fillStyle = '#FFF3C4'; g.beginPath(); g.arc(21, -27, 4.5, 0, 7); g.fill();
      break;
    case 'pera':
      g.strokeStyle = STEEL; g.lineWidth = 5; line(g, [-6, 8, -WHEEL_X, ry]);
      wheels();
      shock(-24, -12, -WHEEL_X + 2, ry - 3);
      g.strokeStyle = fork; g.lineWidth = 4.5; line(g, [18, -18, WHEEL_X, fy]);
      motor(-10, -4, 24, 19); exhaust(8, 12, -10, 14, -38, 11);
      g.fillStyle = P; g.beginPath(); g.moveTo(-8, -10); g.quadraticCurveTo(-6, -23, 10, -23); g.quadraticCurveTo(21, -22, 20, -12); g.quadraticCurveTo(8, -5, -8, -10); g.fill();
      g.strokeStyle = '#F2E2B8'; g.lineWidth = 2; line(g, [-5, -14, 17, -16]);
      g.fillStyle = '#8A5A33'; g.beginPath(); g.moveTo(-40, -21); g.quadraticCurveTo(-39, -13, -30, -12); g.lineTo(-8, -11); g.lineTo(-8, -15); g.lineTo(-28, -16); g.quadraticCurveTo(-33, -17, -34, -23); g.fill();
      g.fillStyle = '#FFF3C4'; g.beginPath(); g.arc(25, -14, 5.5, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
      g.lineWidth = 3.5; line(g, [18, -18, 14, -21]);
      break;
    case 'agirabi':
      g.strokeStyle = STEEL; g.lineWidth = 5; line(g, [-8, 10, -WHEEL_X, ry]);
      wheels(false, 2.5);
      g.strokeStyle = fork; g.lineWidth = 4.5; line(g, [9, -26, WHEEL_X, fy]);
      motor(-12, -3, 25, 20); exhaust(6, 15, -12, 18, -38, 16); g.lineWidth = pw - 1; line(g, [4, 9, -10, 13, -34, 11]);
      g.fillStyle = P; g.beginPath(); g.arc(-WHEEL_X, ry - 1, 19, Math.PI * 1.08, Math.PI * 1.8); g.lineTo(-22, -4); g.fill();
      g.beginPath(); g.moveTo(-9, -6); g.quadraticCurveTo(-4, -19, 8, -20); g.quadraticCurveTo(15, -18, 12, -10); g.closePath(); g.fill();
      poly(g, '#FFB400', [-2, -9, 3, -15, 11, -16, 6, -10]);
      g.strokeStyle = INK; g.lineWidth = 6.5; line(g, [-31, -13, -23, -9, -10, -8]); line(g, [-33, -14, -36, -24]);
      g.lineWidth = 3.5; line(g, [10, -26, 11, -38, 5, -35]);
      g.fillStyle = '#FFF3C4'; g.beginPath(); g.arc(17, -19, 5, 0, 7); g.fill();
      break;
    case 'simsek':
      g.strokeStyle = '#5A4C70'; g.lineWidth = 6; line(g, [-6, 9, -WHEEL_X, ry]);
      wheels(true);
      shock(-16, -8, -21, 9);
      g.strokeStyle = fork; g.lineWidth = 5; line(g, [20, -14, WHEEL_X, fy]);
      motor(-10, 0, 24, 15); exhaust(4, 14, -16, 13, -37, 1);
      g.fillStyle = P; g.beginPath(); g.moveTo(-46, -27); g.lineTo(-18, -14); g.lineTo(-6, -20); g.quadraticCurveTo(8, -27, 17, -20); g.lineTo(33, -10); g.lineTo(30, -3); g.lineTo(16, 13); g.lineTo(0, 15); g.lineTo(6, 1); g.lineTo(-12, -4); g.closePath(); g.fill();
      poly(g, D, [16, 13, 0, 15, 6, 1, 24, -6]); poly(g, INK, [-2, -4, 20, -13, 9, -4, 15, -3, -5, 8, 2, -2]);
      poly(g, '#BFE6F2', [15, -21, 21, -26, 31, -12, 26, -14]);
      g.strokeStyle = INK; g.lineWidth = 4.5; line(g, [-32, -21, -18, -15]);
      poly(g, '#FFF3C4', [27, -11, 33, -9, 30, -5]);
      break;
    case 'demir':
      g.strokeStyle = '#38445A'; g.lineWidth = 8; line(g, [-6, 9, -WHEEL_X, ry]);
      wheels(true, 2);
      shock(-14, -8, -22, 10);
      g.strokeStyle = fork; g.lineWidth = 6.5; line(g, [17, -18, WHEEL_X, fy]);
      motor(-12, -2, 28, 18); exhaust(4, 15, -14, 16, -38, 6);
      poly(g, P, [-45, -20, -20, -11, -4, -20, 14, -22, 30, -8, 24, 4, 10, 7, 4, -4, -14, 0, -30, -9]);
      poly(g, L, [-4, -20, 14, -22, 20, -17, 0, -13]); poly(g, D, [30, -8, 24, 4, 10, 7, 14, -5]);
      g.fillStyle = '#E8ECF2'; for (const [x, y] of [[-30, -13], [-10, -9], [8, -10], [20, -8], [17, 2]]) { g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fill(); }
      g.fillStyle = '#FF7A1A'; g.globalAlpha = 0.75 + 0.25 * Math.sin(o.t * 6); poly(g, '#FF7A1A', [24, -11, 33, -7, 28, -3]); g.fillRect(-8, 15, 20, 2.4); g.globalAlpha = 1;
      g.strokeStyle = INK; g.lineWidth = 5; line(g, [-32, -15, -18, -12, -6, -16]); g.lineWidth = 3.5; line(g, [15, -20, 12, -25]);
      break;
    default:
      g.strokeStyle = '#5A4C70'; g.lineWidth = 5; line(g, [-6, 10, -WHEEL_X, ry]);
      wheels();
      shock(-15, -8, -20, 11);
      g.strokeStyle = fork; g.lineWidth = 4.5; line(g, [17, -20, WHEEL_X, fy]);
      motor(-11, 0, 25, 17); exhaust(4, 15, -14, 12, -35, 6);
      g.fillStyle = P; g.beginPath(); g.moveTo(-42, -17); g.lineTo(-14, -9); g.lineTo(2, -17); g.quadraticCurveTo(13, -23, 20, -16); g.lineTo(27, -4); g.lineTo(10, 4); g.lineTo(-13, 1); g.closePath(); g.fill();
      poly(g, D, [27, -4, 10, 4, -13, 1, 6, -7]);
      g.strokeStyle = INK; g.lineWidth = 5; line(g, [-29, -14, -13, -11, 0, -15]);
      g.strokeStyle = P; line(g, [21, fy - 19, 34, fy - 19, 43, fy - 14]);
      g.fillStyle = '#fff'; g.save(); g.translate(22, -18); g.rotate(0.35); g.beginPath(); g.roundRect(-3, -7, 8, 14, 2); g.fill(); g.restore();
      g.strokeStyle = INK; g.lineWidth = 3.5; line(g, [17, -22, 13, -29]);
  }
}
