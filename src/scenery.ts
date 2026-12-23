// Şehir manzaraları, yol kenarı tezgâhları ve kırılacak eşyalar. Tüm desenler oyun için özgün çizildi.
import { css, mix, rgb, type City, type Pal, type RGB } from './maps.ts';

type G = CanvasRenderingContext2D;
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export interface View { g: G; w: number; h: number; hz: number; cam: number; camY: number; t: number; P: Pal; city: City; low: boolean; lift: number }

function tile(v: View, par: number, W: number, cb: (x: number, i: number) => void, drift = 0) {
  const off = v.cam * par + drift;
  for (let i = Math.floor(off / W) - 1; i * W - off < v.w + W; i++) cb(i * W - off, i);
}
const rect = (g: G, x: number, y: number, w: number, h: number) => g.fillRect(x, y, w, h);
function poly(g: G, ...p: number[]) {
  g.beginPath(); g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath(); g.fill();
}
/** Yumuşak tepe silueti */
function ridge(v: View, c: string, par: number, base: number, amp: number, W: number, seed: number, sharp = false) {
  const g = v.g, off = v.cam * par;
  g.fillStyle = c; g.beginPath(); g.moveTo(-5, v.h);
  const st = sharp ? 14 : 20;
  for (let x = -5; x <= v.w + st; x += st) {
    const u = (x + off) / W;
    let y = Math.sin(u * 2.1 + seed) * 0.5 + Math.sin(u * 0.9 + seed * 2) * 0.5;
    if (sharp) { const k = u * 1.1 + seed, f = Math.abs((k - Math.floor(k)) * 2 - 1); y = y * 0.4 + f * (0.6 + 0.5 * hash(Math.floor(k))); }
    g.lineTo(x, base - amp * y);
  }
  g.lineTo(v.w + 30, v.h); g.fill();
}
const lit = (v: View, n: number, dark: string) => (v.P.night > 0.35 && n > 0.45 ? '#FFD98A' : dark);

/* ---------- Şehirler ---------- */
export function backdrop(v: View) {
  // Alçak şehir dokusu yolun arkasında kalmasın diye ufku yükselt
  if (v.city.id !== 'kapadokya') v = { ...v, hz: v.hz - v.h * 0.125 };
  ({ istanbul, surmene, ankara, paris, kapadokya })[v.city.id](v);
}

function water(v: View, top: number, bot: number, par: number) {
  const g = v.g, { P } = v;
  g.fillStyle = css(P.water); rect(g, 0, top, v.w, bot - top);
  g.fillStyle = css(mix(P.water, P.skyBot, 0.55), 0.7);
  tile(v, par, 90, (x, i) => {
    const k = hash(i * 1.7), y = top + 4 + (bot - top) * k * 0.8;
    rect(g, x + Math.sin(v.t * 0.8 + i) * 8, y, 18 + 36 * hash(i + 8), 1.6 + k * 1.6);
  });
}

function minaret(g: G, x: number, base: number, H: number) {
  const w = H * 0.045;
  rect(g, x - w / 2, base - H * 0.82, w, H * 0.82);
  rect(g, x - w, base - H * 0.66, w * 2, H * 0.025); rect(g, x - w, base - H * 0.46, w * 2, H * 0.025);
  poly(g, x - w * 0.62, base - H * 0.82, x, base - H, x + w * 0.62, base - H * 0.82);
}
function mosque(g: G, x: number, base: number, S: number, four: boolean) {
  const dome = (cx: number, y: number, r: number) => { g.beginPath(); g.ellipse(cx, y, r, r * 0.86, 0, Math.PI, 0); g.fill(); };
  rect(g, x - S * 0.5, base - S * 0.24, S, S * 0.26);
  rect(g, x - S * 0.3, base - S * 0.38, S * 0.6, S * 0.2);
  dome(x, base - S * 0.36, S * 0.25); dome(x - S * 0.32, base - S * 0.23, S * 0.13); dome(x + S * 0.32, base - S * 0.23, S * 0.13);
  dome(x - S * 0.2, base - S * 0.34, S * 0.09); dome(x + S * 0.2, base - S * 0.34, S * 0.09);
  rect(g, x - S * 0.006, base - S * 0.64, S * 0.012, S * 0.08);
  minaret(g, x - S * 0.56, base, S * 0.95); minaret(g, x + S * 0.56, base, S * 0.95);
  if (four) { minaret(g, x - S * 0.36, base, S * 0.8); minaret(g, x + S * 0.36, base, S * 0.8); }
}

function gulls(v: View) {
  const g = v.g; g.strokeStyle = css(mix(v.P.skyBot, [255, 255, 255], 0.75)); g.lineWidth = 2.2; g.lineCap = 'round';
  tile(v, 0.1, 210, (x, i) => {
    const y = v.h * ((v.low ? 0.43 : 0.2) + 0.12 * hash(i + 3)) - v.lift * 0.4 + Math.sin(v.t + i) * 7, f = Math.sin(v.t * 5 + i * 2) * 4, r = 7 + 5 * hash(i);
    g.beginPath(); g.moveTo(x - r, y - 2 - f); g.quadraticCurveTo(x - r * 0.4, y - 4 - f * 0.4, x, y); g.quadraticCurveTo(x + r * 0.4, y - 4 - f * 0.4, x + r, y - 2 - f); g.stroke();
  }, v.t * 16);
}

function istanbul(v: View) {
  const { g, h, hz, P } = v, sea = hz + h * 0.015, shore = hz + h * 0.1;
  // Tarihi yarımada
  ridge(v, css(P.far), 0.045, hz - h * 0.02, h * 0.02, 260, 1);
  g.fillStyle = css(P.far);
  tile(v, 0.045, 250, (x, i) => {
    const k = ((i % 4) + 4) % 4, b = hz;
    if (k === 0) mosque(g, x + 120, b, h * 0.15, true);
    else if (k === 2) mosque(g, x + 100, b, h * 0.11, false);
    else if (k === 1) { // Galata Kulesi
      const X = x + 110, H = h * 0.17, w = H * 0.24;
      rect(g, X - w / 2, b - H * 0.68, w, H * 0.7); rect(g, X - w * 0.6, b - H * 0.72, w * 1.2, H * 0.05);
      rect(g, X - w * 0.42, b - H * 0.8, w * 0.84, H * 0.1); poly(g, X - w * 0.5, b - H * 0.79, X, b - H * 1.08, X + w * 0.5, b - H * 0.79);
    } else for (let j = 0; j < 6; j++) { const H = h * (0.05 + 0.09 * hash(i * 7 + j)); rect(g, x + j * 34, b - H, 22 + 8 * hash(j), H + 4); }
    for (let j = 0; j < 7; j++) rect(g, x + j * 37, b - h * (0.018 + 0.022 * hash(i * 3 + j)), 30, h * 0.05);
  });
  // Boğaz köprüsü
  tile(v, 0.07, 1250, (x) => {
    const x0 = x + 260, x1 = x + 820, top = hz - h * 0.17, deck = hz - h * 0.045, c = css(mix(P.far, P.near, 0.45));
    g.fillStyle = c; g.strokeStyle = c;
    rect(g, x0 - 170, deck, x1 - x0 + 340, 4.5);
    for (const X of [x0, x1]) { rect(g, X - 6, top, 4, sea - top + 6); rect(g, X + 3, top, 4, sea - top + 6); rect(g, X - 6, top + 8, 12, 3); rect(g, X - 6, deck - 18, 12, 3); }
    g.lineWidth = 2; g.beginPath(); g.moveTo(x0 - 170, deck); g.lineTo(x0, top); g.quadraticCurveTo((x0 + x1) / 2, deck * 2 - top - 12, x1, top); g.lineTo(x1 + 170, deck); g.stroke();
    g.lineWidth = 0.8; g.beginPath();
    for (let k = 1; k < 22; k++) { const u = k / 22, q = (1 - u) * (1 - u) * top + 2 * u * (1 - u) * (deck * 2 - top - 12) + u * u * top; g.moveTo(x0 + (x1 - x0) * u, q); g.lineTo(x0 + (x1 - x0) * u, deck); }
    g.stroke();
  });
  water(v, sea, shore + h * 0.2, 0.09);
  // Kız Kulesi ve vapurlar
  tile(v, 0.11, 620, (x, i) => {
    const y = sea + h * 0.045;
    if (i % 2) {
      const X = x + 200, c = css(mix(P.near, [255, 255, 255], 0.55 - P.night * 0.4)); g.fillStyle = css(P.near); g.beginPath(); g.ellipse(X, y, 38, 6, 0, 0, 7); g.fill();
      g.fillStyle = c; rect(g, X - 24, y - 15, 48, 15); rect(g, X - 9, y - 40, 18, 28); rect(g, X - 6, y - 50, 12, 12);
      g.fillStyle = css(P.near); poly(g, X - 26, y - 14, X - 18, y - 21, X + 18, y - 21, X + 26, y - 14); g.beginPath(); g.ellipse(X, y - 50, 7, 7, 0, Math.PI, 0); g.fill(); rect(g, X - 0.8, y - 68, 1.6, 14);
    } else {
      const X = x + 160 + Math.sin(v.t * 0.12 + i) * 60, white = css(mix([250, 248, 240], P.near, 0.2 + P.night * 0.45));
      g.fillStyle = white; poly(g, X - 58, y - 10, X + 60, y - 10, X + 50, y + 3, X - 50, y + 3); rect(g, X - 46, y - 22, 88, 12); rect(g, X - 26, y - 31, 48, 10);
      g.fillStyle = css(mix(P.near, [30, 30, 50], 0.3)); poly(g, X - 54, y - 2, X + 55, y - 2, X + 50, y + 3, X - 50, y + 3);
      for (let k = 0; k < 9; k++) { g.fillStyle = lit(v, 1, css(P.mid)); rect(g, X - 42 + k * 9, y - 18, 5, 4); }
      g.fillStyle = '#F0B429'; rect(g, X - 5, y - 44, 11, 14); g.fillStyle = css(P.ground); rect(g, X - 5, y - 44, 11, 3.5);
    }
  });
  // Yalılar
  ridge(v, css(P.near), 0.28, hz + h * 0.14, h * 0.015, 300, 4);
  const C = ['#D8574A', '#F3E3C3', '#7FB3A6', '#E9A84C', '#C98BA6', '#8AA9D6'].map(rgb);
  tile(v, 0.28, 74, (x, i) => {
    if (hash(i * 2.3) < 0.12) return;
    const H = h * (0.09 + 0.05 * hash(i + 2)), W = 62, b = hz + h * 0.155, y = b - H, c = mix(C[Math.floor(hash(i * 5.1) * 6)], P.near, 0.3 + P.night * 0.45);
    g.fillStyle = css(c); rect(g, x, y, W, H + 30);
    g.fillStyle = css(mix(c, P.ground, 0.18)); rect(g, x + W * 0.28, y + H * 0.12, W * 0.44, H * 0.4); // cumba
    g.fillStyle = css(mix(rgb('#B5483A'), P.near, 0.35 + P.night * 0.4)); poly(g, x - 5, y + 1, x + W * 0.5, y - H * 0.24, x + W + 5, y + 1);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { g.fillStyle = lit(v, hash(i * 9 + r * 3 + k), css(mix(P.ground, c, 0.25))); rect(g, x + 8 + k * 18, y + H * (0.2 + r * 0.4), 9, H * 0.2); }
  });
  gulls(v);
}

function surmene(v: View) {
  const { g, h, hz, P } = v;
  ridge(v, css(P.far), 0.04, hz - h * 0.05, h * 0.15, 240, 3, true);
  fog(v, hz - h * 0.05, 0.05);
  ridge(v, css(mix(P.far, P.mid, 0.55)), 0.07, hz - h * 0.01, h * 0.09, 210, 7, true);
  // Koy ve takalar
  water(v, hz + h * 0.02, hz + h * 0.3, 0.09);
  const B = ['#1F6FB8', '#D8433A', '#F0B429', '#2E9A72'].map(rgb);
  tile(v, 0.11, 330, (x, i) => {
    const X = x + 120 + Math.sin(v.t * 0.15 + i) * 25, y = hz + h * 0.05 + Math.sin(v.t * 1.3 + i) * 1.5, c = mix(B[((i % 4) + 4) % 4], P.mid, 0.12 + P.night * 0.45);
    g.fillStyle = css(c); g.beginPath(); g.moveTo(X - 40, y - 15); g.quadraticCurveTo(X - 10, y - 5, X + 24, y - 8); g.lineTo(X + 34, y - 14); g.quadraticCurveTo(X + 28, y + 8, X + 10, y + 8); g.lineTo(X - 22, y + 8); g.quadraticCurveTo(X - 36, y + 2, X - 40, y - 15); g.fill();
    g.fillStyle = css(mix([250, 248, 240], P.mid, 0.15 + P.night * 0.4)); g.beginPath(); g.moveTo(X - 38, y - 11); g.quadraticCurveTo(X - 8, y, X + 30, y - 6); g.lineTo(X + 29, y - 3); g.quadraticCurveTo(X - 8, y + 4, X - 36, y - 6); g.fill(); rect(g, X + 2, y - 23, 19, 16);
    g.fillStyle = lit(v, 1, css(P.mid)); rect(g, X + 6, y - 19, 10, 6); g.fillStyle = css(P.ground); rect(g, X - 12, y - 40, 2, 34);
  });
  // Çay teraslı yamaç
  const tea = (c: RGB, par: number, base: number, amp: number, W: number, seed: number) => {
    ridge(v, css(c), par, base, amp, W, seed);
    const off = v.cam * par; g.strokeStyle = css(mix(c, P.top, 0.4), 0.75); g.lineWidth = 3; g.setLineDash([11, 4]); g.lineDashOffset = off;
    for (let k = 1; k < 6; k++) {
      g.beginPath();
      for (let x = -40; x <= v.w + 20; x += 20) { const u = (x + off) / W, y = base - amp * (Math.sin(u * 2.1 + seed) * 0.5 + Math.sin(u * 0.9 + seed * 2) * 0.5) * (1 - k * 0.1) + k * 11; x < -20 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
    g.setLineDash([]);
  };
  tea(P.mid, 0.17, hz + h * 0.1, h * 0.045, 230, 2);
  tea(P.near, 0.28, hz + h * 0.17, h * 0.05, 280, 5);
  tile(v, 0.28, 150, (x, i) => {
    const u = (x + 60 + v.cam * 0.28) / 280, b = hz + h * 0.175 - h * 0.05 * (Math.sin(u * 2.1 + 5) * 0.5 + Math.sin(u * 0.9 + 10) * 0.5), k = hash(i * 3.7), X = x + 60;
    if (k < 0.45) { // ladinler
      g.fillStyle = css(mix(P.near, P.ground, 0.45));
      for (let j = 0; j < 4; j++) { const H = h * (0.07 + 0.05 * hash(i * 5 + j)), xx = X - 45 + j * 24; for (let q = 0; q < 3; q++) poly(g, xx - H * (0.24 - q * 0.05), b + 8 - H * q * 0.26, xx, b - H * (0.42 + q * 0.28), xx + H * (0.24 - q * 0.05), b + 8 - H * q * 0.26); }
    } else if (k < 0.8) { // serender: direkler üstünde ahşap ambar
      const wood = mix(rgb('#8A5A36'), P.near, 0.15 + P.night * 0.45), W = 62, H = h * 0.055, y = b - h * 0.045;
      g.fillStyle = css(mix(wood, P.ground, 0.45)); for (const q of [0.08, 0.36, 0.64, 0.92]) rect(g, X - W / 2 + W * q - 2, y, 4, h * 0.06);
      g.fillStyle = css(wood); rect(g, X - W / 2, y - H, W, H); g.fillStyle = css(mix(wood, P.ground, 0.3)); for (let q = 1; q < 5; q++) rect(g, X - W / 2, y - (H * q) / 5, W, 1.5); rect(g, X - W / 2 - 5, y - 2, W + 10, 4);
      g.fillStyle = lit(v, 1, css(P.ground)); rect(g, X - 18, y - H * 0.75, 9, H * 0.4); rect(g, X + 9, y - H * 0.75, 9, H * 0.4);
      g.fillStyle = css(mix(rgb('#A9483A'), P.near, 0.3 + P.night * 0.4)); poly(g, X - W * 0.66, y - H, X - W * 0.34, y - H * 1.65, X + W * 0.34, y - H * 1.65, X + W * 0.66, y - H);
    }
  });
  fog(v, hz + h * 0.09, 0.2);
}
function fog(v: View, y: number, par: number) {
  const g = v.g; g.fillStyle = css(mix(v.P.dust, v.P.skyBot, 0.3), 0.32);
  tile(v, par, 260, (x, i) => { g.beginPath(); g.ellipse(x + 130, y + 14 * hash(i), 190, 10 + 9 * hash(i + 4), 0, 0, 7); g.fill(); }, v.t * 7);
}

function ankara(v: View) {
  const { g, h, hz, P } = v;
  ridge(v, css(mix(P.far, P.skyBot, 0.35)), 0.03, hz - h * 0.05, h * 0.035, 330, 2);
  // Şehir silueti
  tile(v, 0.05, 270, (x, i) => {
    const k = ((i % 3) + 3) % 3, b = hz + 4; g.fillStyle = css(P.far);
    for (let j = 0; j < 8; j++) { const H = h * (0.035 + 0.055 * hash(i * 5 + j)); rect(g, x + j * 34, b - H, 28, H + 10); }
    if (k === 0) { // Atakule
      const X = x + 130, H = h * 0.23; poly(g, X - 7, b, X - 4, b - H * 0.75, X + 4, b - H * 0.75, X + 7, b);
      g.beginPath(); g.ellipse(X, b - H * 0.76, 19, 7, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(X, b - H * 0.8, 15, 11, 0, Math.PI, 0); g.fill(); rect(g, X - 1.2, b - H, 2.4, H * 0.18);
      g.fillStyle = lit(v, 1, css(mix(P.far, P.skyBot, 0.5))); rect(g, X - 15, b - H * 0.775, 30, 2.4);
    }
  });
  // Anıtkabir
  ridge(v, css(mix(P.far, P.mid, 0.5)), 0.08, hz + h * 0.015, h * 0.02, 260, 6);
  tile(v, 0.08, 980, (x) => {
    const X = x + 420, W = Math.min(230, h * 0.27), H = W * 0.3, b = hz + h * 0.012, c = mix(rgb('#E9D9B4'), P.mid, 0.25 + P.night * 0.35);
    g.fillStyle = css(mix(c, P.ground, 0.15)); for (let k = 0; k < 4; k++) rect(g, X - W * (0.6 - k * 0.022), b - k * 3.4, W * (1.2 - k * 0.044), 4);
    const y = b - 13; g.fillStyle = css(mix(c, P.ground, 0.42)); rect(g, X - W * 0.46, y - H, W * 0.92, H);
    g.fillStyle = css(c); rect(g, X - W * 0.5, y - H * 1.2, W, H * 0.24); rect(g, X - W * 0.4, y - H * 1.42, W * 0.8, H * 0.24);
    for (let k = 0; k <= 10; k++) rect(g, X - W * 0.49 + (k * W * 0.94) / 10, y - H, W * 0.042, H);
  });
  // Kale ve eski mahalle
  ridge(v, css(P.mid), 0.15, hz + h * 0.06, h * 0.05, 280, 1);
  tile(v, 0.15, 760, (x) => {
    const X = x + 250, b = hz + h * 0.07, w = 330, c = mix(P.mid, P.ground, 0.22);
    g.fillStyle = css(mix(P.mid, P.ground, 0.1)); poly(g, X - w * 0.75, b + 40, X - w * 0.45, b - h * 0.055, X + w * 0.5, b - h * 0.065, X + w * 0.8, b + 40);
    g.fillStyle = css(c); rect(g, X - w * 0.42, b - h * 0.105, w * 0.88, h * 0.06);
    for (let k = 0; k < 24; k++) rect(g, X - w * 0.42 + k * w * 0.0375, b - h * 0.114, w * 0.02, h * 0.012);
    for (let k = 0; k < 6; k++) { const xx = X - w * 0.44 + k * w * 0.165; rect(g, xx, b - h * 0.13, w * 0.055, h * 0.085); rect(g, xx - 1, b - h * 0.138, w * 0.02, h * 0.01); rect(g, xx + w * 0.037, b - h * 0.138, w * 0.02, h * 0.01); }
    g.fillStyle = '#D8283F'; const fx = X + w * 0.09; g.fillStyle = css(P.ground); rect(g, fx, b - h * 0.2, 2, h * 0.08);
    g.fillStyle = css(mix(rgb('#D3202F'), P.near, P.night * 0.4)); g.beginPath(); g.moveTo(fx + 2, b - h * 0.2); for (let q = 0; q <= 5; q++) g.lineTo(fx + 2 + q * 5, b - h * 0.2 + Math.sin(v.t * 5 + q) * 1.6); for (let q = 5; q >= 0; q--) g.lineTo(fx + 2 + q * 5, b - h * 0.2 + 16 + Math.sin(v.t * 5 + q) * 1.6); g.fill();
  });
  ridge(v, css(P.near), 0.28, hz + h * 0.15, h * 0.028, 300, 3);
  const W = ['#F0E2C8', '#E6B98A', '#D9C6B0', '#C9D3D6'].map(rgb);
  tile(v, 0.28, 62, (x, i) => {
    const k = hash(i * 4.1), b = hz + h * 0.165 + 9 * hash(i + 4);
    if (k < 0.55) {
      const H = h * (0.045 + 0.03 * hash(i + 9)), c = mix(W[Math.floor(hash(i * 7) * 4)], P.near, 0.32 + P.night * 0.4);
      g.fillStyle = css(c); rect(g, x, b - H, 48, H + 30); g.fillStyle = css(mix(rgb('#B8573A'), P.near, 0.3 + P.night * 0.4)); poly(g, x - 5, b - H + 1, x + 9, b - H * 1.42, x + 39, b - H * 1.42, x + 53, b - H + 1);
      for (let q = 0; q < 3; q++) { g.fillStyle = lit(v, hash(i * 9 + q), css(mix(P.ground, c, 0.25))); rect(g, x + 7 + q * 13, b - H * 0.72, 8, H * 0.32); }
    } else if (k < 0.85) { // kavaklar
      g.fillStyle = css(mix(mix(rgb('#7D8B45'), P.near, 0.35), P.ground, 0.2 + P.night * 0.4));
      for (let q = 0; q < 3; q++) { const H = h * (0.09 + 0.04 * hash(i * 3 + q)); g.beginPath(); g.ellipse(x + 12 + q * 17, b - H * 0.5, 6.5, H * 0.55, 0, 0, 7); g.fill(); }
    }
  });
}

function paris(v: View) {
  const { g, h, hz, P } = v;
  ridge(v, css(P.far), 0.04, hz - h * 0.015, h * 0.012, 300, 2);
  tile(v, 0.045, 760, (x) => { // Eyfel
    const X = x + 330, H = h * 0.33, b = hz + 6, c = css(mix(P.far, P.near, 0.5));
    g.fillStyle = c; g.strokeStyle = c;
    const leg = (s: number) => { g.beginPath(); g.moveTo(X + s * H * 0.2, b); g.quadraticCurveTo(X + s * H * 0.07, b - H * 0.32, X + s * H * 0.012, b - H * 0.93); g.lineTo(X, b - H * 0.93); g.lineTo(X, b - H * 0.5); g.quadraticCurveTo(X + s * H * 0.045, b - H * 0.2, X + s * H * 0.12, b); g.fill(); };
    leg(1); leg(-1);
    rect(g, X - H * 0.115, b - H * 0.2, H * 0.23, H * 0.028); rect(g, X - H * 0.066, b - H * 0.4, H * 0.132, H * 0.022); rect(g, X - H * 0.026, b - H * 0.9, H * 0.052, H * 0.022); rect(g, X - 1, b - H, 2, H * 0.12);
    g.lineWidth = H * 0.014; g.beginPath(); g.arc(X, b, H * 0.115, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
    if (P.night > 0.4) { g.fillStyle = '#FFE3A0'; for (let k = 0; k < 26; k++) { const q = hash(k * 3), a = 0.4 + 0.6 * Math.abs(Math.sin(v.t * 3 + k * 2)); g.globalAlpha = a * P.night; rect(g, X + (hash(k) - 0.5) * H * 0.3 * Math.pow(1 - q, 1.6), b - H * q * 0.95, 2, 2); } g.globalAlpha = 1; }
  });
  tile(v, 0.06, 760, (x) => { // tepedeki bazilika
    const X = x + 640, S = h * 0.1, b = hz - h * 0.02; g.fillStyle = css(mix(P.far, [255, 255, 255], 0.25 - P.night * 0.2));
    const d = (cx: number, y: number, r: number) => { g.beginPath(); g.ellipse(cx, y, r, r * 1.5, 0, Math.PI, 0); g.fill(); };
    rect(g, X - S * 0.42, b - S * 0.42, S * 0.84, S * 0.6); d(X, b - S * 0.5, S * 0.2); rect(g, X - S * 0.2, b - S * 0.52, S * 0.4, S * 0.14); d(X - S * 0.32, b - S * 0.4, S * 0.1); d(X + S * 0.32, b - S * 0.4, S * 0.1);
    g.fillStyle = css(P.far); g.beginPath(); g.ellipse(X, b + S * 0.3, S * 1.7, S * 0.42, 0, 0, 7); g.fill();
  });
  // Haussmann cepheleri
  const block = (par: number, b: number, hh: number, c: RGB, roof: RGB, W: number, win: boolean) => tile(v, par, W, (x, i) => {
    const H = hh * (0.86 + 0.22 * hash(i * 2.7)), y = b - H, R = H * 0.26;
    g.fillStyle = css(c); rect(g, x, y, W - 1.5, H + h * 0.2);
    g.fillStyle = css(roof); poly(g, x + 1, y, x + 7, y - R, x + W - 9, y - R, x + W - 2, y);
    rect(g, x + W * 0.2, y - R - 9, 7, 11); rect(g, x + W * 0.68, y - R - 12, 11, 14);
    if (!win) return;
    g.fillStyle = css(mix(c, P.ground, 0.25)); rect(g, x, y, W - 1.5, 2.5); rect(g, x, y + H * 0.33, W - 1.5, 2); rect(g, x, y + H * 0.66, W - 1.5, 2);
    for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) { g.fillStyle = lit(v, hash(i * 13 + r * 4 + q), css(mix(P.ground, c, 0.35))); rect(g, x + W * (0.1 + q * 0.225), y + H * (0.08 + r * 0.33), W * 0.1, H * 0.19); }
    for (let q = 0; q < 3; q++) { g.fillStyle = lit(v, hash(i * 17 + q), css(mix(c, [255, 255, 255], 0.3))); rect(g, x + W * (0.18 + q * 0.27), y - R * 0.72, W * 0.09, R * 0.46); }
  });
  block(0.1, hz + h * 0.02, h * 0.075, mix(P.far, P.mid, 0.7), mix(P.mid, P.near, 0.6), 74, false);
  const stone = mix(rgb('#F1E3CB'), P.near, 0.32 + P.night * 0.4), zinc = mix(rgb('#71809E'), P.near, 0.4 + P.night * 0.3);
  block(0.19, hz + h * 0.12, h * 0.135, stone, zinc, 108, true);
  ridge(v, css(P.near), 0.28, hz + h * 0.16, h * 0.006, 300, 4);
  tile(v, 0.28, 96, (x, i) => {
    const b = hz + h * 0.165;
    if (((i % 9) + 9) % 9 === 4) { // zafer takı
      const S = h * 0.135, X = x + 40, c = mix(rgb('#E8D6B5'), P.near, 0.22 + P.night * 0.4); g.fillStyle = css(c); rect(g, X - S * 0.46, b - S, S * 0.92, S + 10); rect(g, X - S * 0.5, b - S * 0.82, S, S * 0.05); rect(g, X - S * 0.5, b - S * 1.02, S, S * 0.05);
      g.fillStyle = css(mix(P.near, P.ground, 0.4)); g.beginPath(); g.moveTo(X - S * 0.16, b + 10); g.lineTo(X - S * 0.16, b - S * 0.45); g.arc(X, b - S * 0.45, S * 0.16, Math.PI, 0); g.lineTo(X + S * 0.16, b + 10); g.fill(); return;
    }
    g.fillStyle = css(P.ground); rect(g, x + 28, b - h * 0.06, 4, h * 0.09);
    g.fillStyle = css(mix(rgb(hash(i) > 0.5 ? '#7FA36B' : '#94B07A'), P.near, 0.35 + P.night * 0.35)); g.beginPath(); g.roundRect(x + 8, b - h * 0.115, 44, h * 0.066, 12); g.fill();
    if (i % 2) { g.fillStyle = css(P.ground); rect(g, x + 76, b - h * 0.095, 3, h * 0.12); g.fillStyle = P.night > 0.3 ? '#FFE09A' : '#FFF6E0'; g.beginPath(); g.arc(x + 77.5, b - h * 0.1, 5, 0, 7); g.fill(); }
  });
  balloons(v, 640);
}

function kapadokya(v: View) {
  const { g, h, hz, P } = v;
  const off = v.cam * 0.05; g.fillStyle = css(P.far); g.beginPath(); g.moveTo(-10, h);
  for (let i = Math.floor(off / 170) - 1; i * 170 - off < v.w + 170; i++) { const x = i * 170 - off, y = hz - h * 0.03 - h * 0.13 * (0.25 + 0.75 * hash(i + 500)); g.lineTo(x + 20, y); g.lineTo(x + 136, y + h * 0.006 * hash(i)); }
  g.lineTo(v.w + 10, h); g.fill();
  balloons(v, 260);
  chimneys(v, P.mid, mix(P.mid, P.near, 0.45), 0.13, hz + h * 0.03, h * 0.17, 120, 1);
  chimneys(v, P.near, mix(P.near, P.ground, 0.5), 0.28, hz + h * 0.12, h * 0.22, 190, 2);
}
function chimneys(v: View, c: RGB, cap: RGB, par: number, base: number, amp: number, W: number, seed: number) {
  const g = v.g; ridge(v, css(c), par, base, amp * 0.26, W, seed);
  tile(v, par, W, (x0, i) => {
    const n = hash(i * 3.1 + seed * 77); if (n < 0.28) return;
    const x = x0 + W * 0.5 * hash(i + seed), H = amp * (0.45 + 0.55 * n), bw = H * (0.24 + 0.1 * hash(i + 5)), top = base - H, y0 = base + amp * 0.3, tw = bw * 0.36, bulge = hash(i + 21) * bw * 0.3;
    g.fillStyle = css(c); g.beginPath(); g.moveTo(x - bw * 1.25, y0); g.bezierCurveTo(x - bw * 0.75, base - H * 0.25, x - tw - bulge, base - H * 0.55, x - tw, top); g.lineTo(x + tw, top); g.bezierCurveTo(x + tw + bulge, base - H * 0.55, x + bw * 0.75, base - H * 0.25, x + bw * 1.25, y0); g.fill();
    g.fillStyle = css(cap); g.beginPath(); g.moveTo(x - tw * 1.5, top + H * 0.05); g.quadraticCurveTo(x - tw * 0.9, top - H * 0.13, x + tw * 0.15, top - H * 0.19); g.quadraticCurveTo(x + tw * 1.15, top - H * 0.08, x + tw * 1.5, top + H * 0.05); g.closePath(); g.fill();
    if (n > 0.62) { g.beginPath(); g.arc(x - tw * 0.1, base - H * 0.42, bw * 0.13, Math.PI, 0); g.rect(x - tw * 0.1 - bw * 0.13, base - H * 0.42, bw * 0.26, bw * 0.24); g.fill(); }
  });
}
function balloons(v: View, W: number) {
  const { g, h, P } = v;
  tile(v, 0.075, W, (x0, i) => {
    const r = h * (0.024 + 0.022 * hash(i + 900)), x = x0 + W * 0.6 * hash(i + 40), y = h * ((v.low ? 0.44 : 0.2) + (v.low ? 0.08 : 0.2) * hash(i + 70)) - v.lift * 0.4 + Math.sin(v.t * 0.4 + i) * 5;
    g.save(); g.translate(x, y); g.globalAlpha = 1 - P.night * 0.35;
    g.beginPath(); g.moveTo(-r * 0.28, r * 1.35); g.bezierCurveTo(-r * 1.35, r * 0.4, -r * 1.2, -r, 0, -r); g.bezierCurveTo(r * 1.2, -r, r * 1.35, r * 0.4, r * 0.28, r * 1.35); g.closePath();
    g.scale(r / 32, r / 32); g.fillStyle = fabric(g, v.city, ((i % 3) + 3) % 3); g.fill(); g.restore();
    g.fillStyle = css(P.ground); rect(g, x - r * 0.2, y + r * 1.6, r * 0.4, r * 0.3);
  }, v.t * 3);
}

/* ---------- Kumaş desenleri ---------- */
const cache = new Map<string, CanvasPattern>();
/** Her şehrin kendi baskısı: lale, çay yaprağı, güneş kursu, fiyonk, nar */
export function fabric(g: G, c: City, n: number): CanvasPattern {
  const key = c.id + n, hit = cache.get(key); if (hit) return hit;
  const S = 32, k = 3, cv = document.createElement('canvas'); cv.width = cv.height = S * k;
  const q = cv.getContext('2d')!; q.scale(k, k);
  const F = c.fabric, bg = F[n % 4], a = F[(n + 1) % 4], b = F[(n + 2) % 4];
  q.fillStyle = bg; q.fillRect(0, 0, S, S); q.lineCap = 'round';
  const at = (x: number, y: number, s: number, f: () => void) => { q.save(); q.translate(x, y); q.scale(s, s); f(); q.restore(); };
  const two = (f: (alt: boolean) => void) => { at(8, 8, 1, () => f(false)); at(24, 24, 1, () => f(true)); };
  if (c.id === 'istanbul') two((alt) => {
    q.strokeStyle = b; q.lineWidth = 1.4; q.beginPath(); q.moveTo(0, 1); q.lineTo(0, 8); q.moveTo(0, 7); q.quadraticCurveTo(-5, 6, -5, 1); q.moveTo(0, 7); q.quadraticCurveTo(5, 6, 5, 1); q.stroke();
    q.fillStyle = alt ? b : a; q.beginPath(); q.moveTo(0, 2); q.bezierCurveTo(-6, 1, -4, -5, -4, -7); q.lineTo(-1.6, -3.6); q.lineTo(0, -8); q.lineTo(1.6, -3.6); q.lineTo(4, -7); q.bezierCurveTo(4, -5, 6, 1, 0, 2); q.fill();
  });
  else if (c.id === 'surmene') {
    q.fillStyle = a; for (const x of [0, 5, 20, 25]) q.fillRect(x, 0, 3, S); q.fillStyle = b; q.fillRect(16.4, 0, 1.2, S);
    q.fillStyle = F[3]; for (const y of [8, 24]) at(12, y, 1, () => { q.rotate(0.5); q.beginPath(); q.moveTo(0, -6); q.quadraticCurveTo(5, 0, 0, 6); q.quadraticCurveTo(-5, 0, 0, -6); q.fill(); });
  } else if (c.id === 'ankara') two((alt) => {
    const col = alt ? b : a; q.strokeStyle = col; q.fillStyle = col; q.lineWidth = 1.5; q.beginPath(); q.arc(0, 0, 4.6, 0, 7); q.stroke(); q.beginPath(); q.arc(0, 0, 1.8, 0, 7); q.fill();
    for (let i = 0; i < 8; i++) { q.save(); q.rotate((i * Math.PI) / 4); q.beginPath(); q.moveTo(-1.3, -5.6); q.lineTo(0, -8.4); q.lineTo(1.3, -5.6); q.fill(); q.restore(); }
  });
  else if (c.id === 'paris') {
    q.fillStyle = a; q.globalAlpha = 0.28; q.fillRect(0, 0, 4, S); q.fillRect(16, 0, 4, S); q.globalAlpha = 1;
    two((alt) => { q.fillStyle = alt ? b : a; q.beginPath(); q.moveTo(0, 0); q.bezierCurveTo(-8, -7, -8, 5, 0, 0); q.bezierCurveTo(8, -7, 8, 5, 0, 0); q.fill(); q.strokeStyle = q.fillStyle; q.lineWidth = 1.5; q.beginPath(); q.moveTo(0, 0); q.lineTo(-3, 6); q.moveTo(0, 0); q.lineTo(3, 6); q.stroke(); });
  } else two((alt) => {
    q.fillStyle = alt ? b : a; q.beginPath(); q.arc(0, 1, 5.6, 0, 7); q.fill(); q.beginPath(); q.moveTo(-3, -4); q.lineTo(-3.4, -8); q.lineTo(-1.2, -6); q.lineTo(0, -8.4); q.lineTo(1.2, -6); q.lineTo(3.4, -8); q.lineTo(3, -4); q.fill();
    q.fillStyle = bg; for (const [x, y] of [[-2, 0], [2, 0], [0, 3], [0, -2]]) { q.beginPath(); q.arc(x, y, 1, 0, 7); q.fill(); }
  });
  const p = g.createPattern(cv, 'repeat')!; p.setTransform(new DOMMatrix().scale(1 / k)); cache.set(key, p); return p;
}

/* ---------- Yol kenarı ---------- */
/** x noktasında, zeminde duran tezgâh, kumaş ipi, dev şamdan ya da minder kulesi */
export function roadside(g: G, c: City, P: Pal, i: number, t: number) {
  const F = c.fabric, dark = css(mix(P.ground, [20, 12, 30], 0.3)), gold = '#E2B24A';
  const kind = ((i % 4) + 4) % 4;
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 0) {
    g.fillStyle = dark; rect(g, -62, -104, 5, 104); rect(g, 57, -104, 5, 104);
    g.save(); g.translate(-60, -40); g.fillStyle = fabric(g, c, i); g.beginPath(); g.moveTo(0, 0); g.lineTo(120, 0); g.lineTo(120, 36); for (let k = 5; k >= 0; k--) g.quadraticCurveTo(k * 20 + 10, 44, k * 20, 36); g.fill(); g.restore();
    vase(g, -40, -40, F[2], F[0]); candle(g, -8, -40, 0.42, gold, P.night, t); vase(g, 18, -40, F[1], F[3]); cushion(g, 42, -48, 30, 15, fabric(g, c, i + 1), F[3]);
    for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? F[0] : F[1 + (Math.abs(i) >> 2) % 3]; g.beginPath(); g.moveTo(-58 + k * 19.4, -122); g.lineTo(-58 + (k + 1) * 19.4, -122); g.lineTo(-70 + (k + 1) * 23.4, -98); g.arc(-70 + (k + 0.5) * 23.4, -98, 11.7, 0, Math.PI); g.closePath(); g.fill(); }
  } else if (kind === 1) {
    g.fillStyle = dark; rect(g, -82, -104, 5, 104); rect(g, 77, -104, 5, 104); g.fillStyle = gold; for (const x of [-79.5, 79.5]) { g.beginPath(); g.arc(x, -107, 5, 0, 7); g.fill(); }
    g.strokeStyle = dark; g.lineWidth = 2; g.beginPath(); g.moveTo(-79, -98); g.quadraticCurveTo(0, -84, 79, -98); g.stroke();
    for (let k = 0; k < 3; k++) {
      const x = -66 + k * 46, y = -93 + (k === 1 ? 3 : 0), H = 58 + 10 * hash(i + k), w = 38, s = Math.sin(t * 2.2 + k + i) * 5;
      g.save(); g.translate(x, y); g.fillStyle = fabric(g, c, i + k); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.quadraticCurveTo(w + s * 0.3, H * 0.5, w + s, H); g.lineTo(s, H); g.quadraticCurveTo(s * 0.3, H * 0.5, 0, 0); g.fill();
      g.strokeStyle = F[(i * 3 + k + 40) % 4]; g.lineWidth = 1.8; g.beginPath(); for (let q = 0; q <= 8; q++) { g.moveTo(s + 1 + q * 4.5, H); g.lineTo(s * 1.3 + 1 + q * 4.5, H + 7); } g.stroke(); g.restore();
    }
  } else if (kind === 2) candle(g, 0, 0, 1.15, gold, P.night, t);
  else {
    const W = [84, 70, 54]; let y = 0;
    for (let k = 0; k < 3; k++) { cushion(g, (hash(i + k) - 0.5) * 8, y - 13, W[k], 26, fabric(g, c, i + k), F[(k + 1) % 4]); y -= 25; }
    vase(g, 0, y - 1, F[2], F[1]);
  }
}
function cushion(g: G, x: number, y: number, w: number, h: number, f: CanvasPattern | string, edge: string) {
  g.save(); g.translate(x, y); g.fillStyle = f; g.strokeStyle = edge; g.lineWidth = 2;
  const a = w / 2, b = h / 2; g.beginPath(); g.moveTo(-a, -b); g.quadraticCurveTo(0, -b * 1.35, a, -b); g.quadraticCurveTo(a * 0.9, 0, a, b); g.quadraticCurveTo(0, b * 1.25, -a, b); g.quadraticCurveTo(-a * 0.9, 0, -a, -b); g.fill(); g.stroke();
  g.fillStyle = edge; for (const [p, q] of [[-a, -b], [a, -b], [-a, b], [a, b]]) { g.beginPath(); g.arc(p, q, 3, 0, 7); g.fill(); } g.restore();
}
function vase(g: G, x: number, y: number, c: string, d: string) {
  g.save(); g.translate(x, y); g.fillStyle = c; g.beginPath(); g.moveTo(-6, 0); g.bezierCurveTo(-14, -8, -9, -18, -4, -21); g.lineTo(-5, -26); g.lineTo(5, -26); g.lineTo(4, -21); g.bezierCurveTo(9, -18, 14, -8, 6, 0); g.fill();
  g.fillStyle = d; for (let k = -1; k <= 1; k++) { g.beginPath(); g.arc(k * 6, -10, 2.1, 0, 7); g.fill(); } rect(g, -4.4, -22.5, 8.8, 2);
  g.strokeStyle = '#3E8E4B'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-1, -26); g.quadraticCurveTo(-3, -34, -7, -38); g.moveTo(1, -26); g.quadraticCurveTo(2, -36, 6, -41); g.stroke();
  g.fillStyle = d; g.beginPath(); g.arc(-7, -40, 4, 0, 7); g.arc(6, -43, 4.4, 0, 7); g.fill(); g.restore();
}
function candle(g: G, x: number, y: number, s: number, c: string, night: number, t: number) {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-20, 0); g.quadraticCurveTo(0, -10, 20, 0); g.fill();
  g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -78); g.moveTo(-32, -72); g.bezierCurveTo(-32, -44, 0, -50, 0, -36); g.bezierCurveTo(0, -50, 32, -44, 32, -72); g.stroke();
  for (const q of [-18, -34, -56]) { g.beginPath(); g.ellipse(0, q, 7, 4.4, 0, 0, 7); g.fill(); }
  for (const [cx, cy] of [[-32, -72], [0, -80], [32, -72]]) {
    g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, 9, 3.5, 0, 0, 7); g.fill(); g.fillStyle = '#FBF3E4'; rect(g, cx - 3.6, cy - 21, 7.2, 19);
    if (night > 0.2) { g.fillStyle = `rgba(255,205,110,${0.24 * night})`; g.beginPath(); g.arc(cx, cy - 27, 22, 0, 7); g.fill(); }
    const f = Math.sin(t * 9 + cx) * 1.2; g.fillStyle = '#FFB02E'; g.beginPath(); g.moveTo(cx - 3.4, cy - 24); g.quadraticCurveTo(cx - 3 + f, cy - 30, cx + f, cy - 36); g.quadraticCurveTo(cx + 4 + f, cy - 29, cx + 3.4, cy - 24); g.quadraticCurveTo(cx, cy - 20, cx - 3.4, cy - 24); g.fill();
  }
  g.restore();
}

/** Tek tekerle kırılan eşya */
export function smashable(g: G, c: City) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  switch (c.id) {
    case 'istanbul':
      g.fillStyle = '#F4F7FB'; g.beginPath(); g.moveTo(-9, 0); g.bezierCurveTo(-24, -12, -17, -30, -6, -34); g.lineTo(-8, -44); g.lineTo(8, -44); g.lineTo(6, -34); g.bezierCurveTo(17, -30, 24, -12, 9, 0); g.fill();
      g.fillStyle = '#1F5FBF'; rect(g, -8, -45, 16, 3.5); rect(g, -9, -3, 18, 3); g.beginPath(); g.moveTo(0, -8); g.bezierCurveTo(-10, -10, -7, -20, -7, -25); g.lineTo(-2.6, -18); g.lineTo(0, -28); g.lineTo(2.6, -18); g.lineTo(7, -25); g.bezierCurveTo(7, -20, 10, -10, 0, -8); g.fill();
      break;
    case 'surmene':
      g.fillStyle = '#7C97A8'; for (let k = -1; k <= 1; k++) { g.beginPath(); g.ellipse(k * 10, -25, 9, 4, 0.3, 0, 7); g.fill(); } g.fillStyle = '#DCE7EC'; for (let k = -1; k <= 1; k++) { g.beginPath(); g.ellipse(k * 10 + 2, -28, 9, 3.4, -0.25, 0, 7); g.fill(); g.fillStyle = '#26323A'; g.beginPath(); g.arc(k * 10 + 8, -29, 1, 0, 7); g.fill(); g.fillStyle = '#DCE7EC'; }
      g.fillStyle = '#C98B4E'; rect(g, -23, -24, 46, 24); g.fillStyle = '#8E5B2C'; rect(g, -23, -16.5, 46, 2); rect(g, -23, -8.5, 46, 2); rect(g, -21, -24, 4, 24); rect(g, 17, -24, 4, 24);
      break;
    case 'ankara':
      g.fillStyle = '#8A5A33'; rect(g, -2, -50, 4, 50); rect(g, -15, -4, 30, 4);
      g.lineWidth = 6; for (let k = 0; k < 5; k++) { g.strokeStyle = k % 2 ? '#B8692A' : '#C77A2E'; g.beginPath(); g.ellipse(0, -9 - k * 7.4, 15, 4.6, 0, 0, 7); g.stroke(); g.fillStyle = '#F7E2B0'; for (let q = -2; q <= 2; q++) rect(g, q * 6 - 0.8, -6.5 - k * 7.4 - Math.abs(q) * 1.2, 1.8, 1.8); }
      break;
    case 'paris':
      g.strokeStyle = '#DDA04E'; g.lineWidth = 8.5; for (const [a, b] of [[-9, -17], [0, 0], [9, 16]]) { g.beginPath(); g.moveTo(a, -14); g.lineTo(b, -46); g.stroke(); }
      g.strokeStyle = '#F6E3BC'; g.lineWidth = 1.8; g.beginPath(); for (const [a, b] of [[-14, -40], [-12, -32], [0, -42], [0, -34], [14, -40], [12, -32]]) { g.moveTo(a - 3, b + 2); g.lineTo(a + 3, b - 2); } g.stroke();
      g.fillStyle = '#A8693A'; poly(g, -20, -25, 20, -25, 15, 0, -15, 0); g.strokeStyle = '#7A4724'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-18, -17); g.lineTo(18, -17); g.moveTo(-16.5, -9); g.lineTo(16.5, -9); g.moveTo(-7, -25); g.lineTo(-5, 0); g.moveTo(7, -25); g.lineTo(5, 0); g.stroke(); g.fillStyle = '#E46A8B'; rect(g, -20.5, -27, 41, 4);
      break;
    default:
      g.fillStyle = '#D65A3A'; g.beginPath(); g.moveTo(-8, 0); g.bezierCurveTo(-24, -14, -18, -34, -7, -36); g.lineTo(-7, -42); g.lineTo(7, -42); g.lineTo(7, -36); g.bezierCurveTo(18, -34, 24, -14, 8, 0); g.fill();
      g.fillStyle = '#F3E9DA'; rect(g, -10, -45, 20, 5); g.strokeStyle = '#0B8C93'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(-16, -22); for (let k = 1; k <= 6; k++) g.lineTo(-16 + k * 5.33, k % 2 ? -16 : -22); g.stroke();
  }
}
