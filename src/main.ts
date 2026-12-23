import '@fontsource/kanit/latin-600.css';
import '@fontsource/kanit/latin-ext-600.css';
import '@fontsource/kanit/latin-800-italic.css';
import '@fontsource/kanit/latin-ext-800-italic.css';
import './style.css';
import { engine, isMuted, sfx, toggleMute, unlock } from './audio.ts';
import { leaderboard, startRun, store, submitScore } from './db.ts';
import { drawBead, Renderer } from './render.ts';
import { autopilot, BEADS_FOR_SHIELD, DT, Sim } from './sim.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type Screen = 'home' | 'play' | 'paused' | 'over' | 'board';
let screen: Screen = 'home';
const show = (s: Screen) => { screen = s; document.body.dataset.screen = s; };

const canvas = $<HTMLCanvasElement>('game');
const R = new Renderer(canvas);
const nf = new Intl.NumberFormat('tr-TR');
const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* desteklenmiyor */ } };

let sim = demoSim();
let runId: Promise<string | null> = Promise.resolve(null);
let best = Number(store.get('best') ?? 0);
let runs = Number(store.get('runs') ?? 0);
let beadStreak = 0;
let boardFrom: Screen = 'home';

function demoSim() {
  const s = new Sim(12); // açılış sahnesi hep aynı yol
  s.demo = true;
  return s;
}

function play() {
  unlock();
  sim = new Sim((Math.random() * 2 ** 31) | 0);
  R.reset(); R.lift = 0; acc = 0; beadStreak = 0;
  hinted.clear();
  runs++; store.set('runs', String(runs));
  runId = startRun().catch(() => null);
  show('play');
}

/* ---------- Girdi: tek dokunuş ---------- */
const press = (on: boolean) => { if (screen === 'play') sim.gas = on && !sim.dead; };
canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); unlock(); press(true); });
for (const ev of ['pointerup', 'pointercancel'] as const) addEventListener(ev, () => press(false));
addEventListener('blur', () => press(false));
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  const go = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowRight';
  if (go && screen === 'play') { e.preventDefault(); if (!e.repeat) press(true); }
  else if (e.code === 'Escape' || e.code === 'KeyP') {
    if (screen === 'play') pause(); else if (screen === 'paused') show('play'); else if (screen === 'board') show(boardFrom);
  }
});
addEventListener('keyup', () => press(false));

function pause() { if (screen === 'play' && !sim.dead) { sim.gas = false; show('paused'); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); engine(false, 0, false, false, 0); } });

$('play').onclick = play;
$('again').onclick = play;
$('pause').onclick = pause;
$('resume').onclick = () => { unlock(); show('play'); };
$('quit').onclick = () => { sim = demoSim(); R.reset(); R.lift = 0; show('home'); };
$('openBoard').onclick = () => openBoard('home');
$('overBoard').onclick = () => openBoard('over');
$('closeBoard').onclick = () => show(boardFrom);

const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
$('pause').innerHTML = icon('M8 5v14M16 5v14');
function paintMute() {
  $('mute').innerHTML = icon('M4 9v6h4l5 4V5L8 9H4z' + (isMuted() ? 'M17 9l5 6M22 9l-5 6' : 'M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11'));
  $('mute').setAttribute('aria-label', isMuted() ? 'Sesi aç' : 'Sesi kapat');
}
$('mute').onclick = () => { unlock(); toggleMute(); paintMute(); $('mute').blur(); };
paintMute();

/* ---------- Olaylar ---------- */
const FLIPS = ['', 'Takla!', 'Çift takla!', 'Üçlü takla!', 'Dörtlü takla!'];
function handle() {
  for (const e of sim.events) {
    if (sim.demo) { if (e.t === 'pot') shards(e.x, e.y); continue; }
    const y = sim.y - 85;
    switch (e.t) {
      case 'flip': R.pop(sim.x + 30, y - 20, `${FLIPS[Math.min(e.n, 4)]} +${e.pts}`, true); sfx.flip(e.n); buzz([20, 30, 40]); R.burst(sim.x, sim.y + 20, 14, '#FFC421', 260); hinted.add('flipped'); break;
      case 'wheelie': R.pop(sim.x, y, `Tek teker +${e.pts}`); sfx.bead(4); break;
      case 'perfect': R.pop(sim.x + 20, y, `Temiz iniş +${e.pts}`); break;
      case 'land': sfx.land(e.impact); if (e.impact > 260) { R.burst(sim.x, sim.y + 34, 9, 'dust', 130, 0, 9); R.kick(Math.min(9, e.impact / 80)); buzz(12); } break;
      case 'bead': sfx.bead(beadStreak++); R.burst(e.x, e.y, 6, '#58B7F2', 150); break;
      case 'shield': R.pop(sim.x, y, 'Nazar seni koruyor', true); sfx.shield(); buzz(40); break;
      case 'saved': R.pop(sim.x, y, 'Nazar çıktı!', true); sfx.pot(); R.burst(sim.x, sim.y, 26, '#1746B8', 380, 1, 9); R.burst(sim.x, sim.y, 12, '#FFFFFF', 300, 1, 7); R.kick(14); buzz([40, 40, 80]); break;
      case 'pot': shards(e.x, e.y); if (e.smash) { sfx.pot(); R.pop(e.x, e.y - 90, `Çömlek +${e.pts}`); buzz(15); } else { sfx.bump(); R.pop(e.x, e.y - 90, 'Ön tekeri kaldır!'); R.kick(8); buzz(50); } break;
      case 'crash': sfx.crash(); buzz([60, 40, 120]); R.kick(18); R.ragdoll(sim); R.burst(sim.x, sim.y + 20, 22, 'dust', 240, 0, 11); crashWhy = e.why; break;
    }
  }
  sim.events.length = 0;
}
function shards(x: number, y: number) { R.burst(x, y - 22, 12, '#D65A3A', 330, 1, 8); R.burst(x, y - 22, 4, '#0B8C93', 300, 1, 6); }
let crashWhy: 'fall' | 'storm' = 'fall';

/* ---------- Gösterge ---------- */
const hinted = new Set<string>();
const ui = { score: '', beads: '', wheelie: '', hint: '', storm: '' };
const set = (k: keyof typeof ui, id: string, v: string) => { if (ui[k] !== v) { ui[k] = v; $(id).textContent = v; } };
const toggle = (id: string, on: boolean) => $(id).classList.toggle('on', on);
const bg = $<HTMLCanvasElement>('beadIcon').getContext('2d')!;

function hint(): string {
  if (runs > 3) return '';
  const up = -sim.pitch, air = !sim.rear && !sim.front;
  if (!hinted.has('gas')) { if (sim.gas) hinted.add('gas'); return 'Basılı tut: gaz ver'; }
  if (!hinted.has('drop')) {
    if (!sim.gas && sim.wheelieTime === 0 && sim.time > 1.5) hinted.add('drop');
    return up > 0.5 && sim.gas ? 'Bırak: ön teker insin' : '';
  }
  if (air && sim.airTime > 0.12 && !hinted.has('flipped')) return 'Havada basılı tut: takla at';
  return '';
}

function hud() {
  set('score', 'score', nf.format(sim.score + sim.wheeliePts));
  const b = sim.shield ? 'Hazır' : `${sim.beads}/${BEADS_FOR_SHIELD}`;
  if (ui.beads !== b) {
    set('beads', 'beadCount', b);
    bg.clearRect(0, 0, 84, 84);
    drawBead(bg, 42, 42, 25);
    bg.lineWidth = 7; bg.strokeStyle = '#24123a66'; bg.beginPath(); bg.arc(42, 42, 37, 0, 7); bg.stroke();
    bg.strokeStyle = '#FFC421'; bg.beginPath(); bg.arc(42, 42, 37, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (sim.shield ? 1 : sim.beads / BEADS_FOR_SHIELD)); bg.stroke();
  }
  const on = sim.wheelieTime > 0.35;
  if (on) set('wheelie', 'wheelie', `Tek teker +${sim.wheeliePts}`);
  toggle('wheelie', on);
  const h = sim.dead ? '' : hint();
  if (h) set('hint', 'hint', h);
  toggle('hint', !!h);
  const near = !sim.dead && sim.stormGap < 11 && sim.time > 3;
  if (near) set('storm', 'stormWarn', `Fırtına ${Math.max(0, Math.round(sim.stormGap))} m`);
  toggle('stormWarn', near);
}

/* ---------- Bitiş ve skor ---------- */
function gameOver() {
  const { score, meters, flips, pots, bestWheelie } = sim;
  const record = score > best;
  if (record) { best = score; store.set('best', String(best)); }
  $('finalScore').textContent = nf.format(score);
  $('why').textContent = record ? 'Yeni rekor!' : crashWhy === 'storm' ? 'Fırtına yuttu' : 'Devrildin';
  $('best').textContent = record ? 'Bu cihazdaki en iyi skorun.' : `En iyi skorun ${nf.format(best)}`;
  $('stats').replaceChildren(...([['Yol', `${nf.format(meters)} m`], ['Takla', flips], ['Uzun teker', `${bestWheelie} m`], ['Çömlek', pots]] as const).map(([k, v]) => {
    const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = String(v); d.append(dt, dd); return d;
  }));
  const name = store.get('name');
  $('save').hidden = !!name;
  $('saveState').textContent = '';
  show('over');
  R.lift = Math.min(innerHeight * 0.33, $('over').offsetHeight * 0.55);
  if (name) void save(name);
}

async function save(name: string) {
  const s = sim, out = $('saveState'), btn = $('save').querySelector('button')!;
  const mine = () => sim === s;
  btn.disabled = true; out.textContent = 'Skor kaydediliyor…';
  try {
    const id = await runId;
    if (!id) throw new Error('offline');
    const r = await submitScore(id, name, s);
    store.set('name', name);
    if (!mine()) return;
    $('save').hidden = true;
    out.textContent = r.best > s.score ? `Skor tablosunda ${r.rank}. sıradasın.` : `Kaydedildi. Skor tablosunda ${r.rank}. sıradasın.`;
  } catch (e) {
    if (!mine()) return;
    const m = (e as Error).message;
    out.textContent = m === 'invalid_name' ? 'Ad 2 ile 14 karakter arasında olmalı.'
      : m === 'invalid_run' || m === 'implausible_score' ? 'Bu tur skor tablosuna kaydedilemedi. Yeni bir tur dene.'
      : 'Skor tablosuna ulaşılamadı. Bağlantını kontrol et; en iyi skorun bu cihazda duruyor.';
  } finally { btn.disabled = false; }
}
$('save').addEventListener('submit', (e) => {
  e.preventDefault();
  const i = $<HTMLInputElement>('name'), name = i.value.trim().replace(/\s+/g, ' ');
  if (name.length < 2) { $('saveState').textContent = 'Ad en az 2 karakter olmalı.'; return; }
  i.blur(); void save(name);
});

async function openBoard(from: Screen) {
  boardFrom = from; show('board');
  const rows = $('rows'), st = $('boardState');
  rows.replaceChildren(); st.textContent = 'Yükleniyor…';
  try {
    const data = await leaderboard();
    st.textContent = data.length ? '' : 'Henüz skor yok. İlk sırayı sen al.';
    rows.replaceChildren(...data.map((r) => {
      const li = document.createElement('li'); if (r.me) li.className = 'me';
      for (const [c, v] of [['n', r.rank], ['who', r.name], ['pts', nf.format(r.score)]] as const) {
        const s = document.createElement('span'); s.className = c; s.textContent = String(v); li.append(s);
      }
      return li;
    }));
  } catch { st.textContent = 'Skor tablosu açılamadı. Bağlantını kontrol edip yeniden dene.'; }
}

/* ---------- Döngü ---------- */
let last = performance.now(), acc = 0, thinkAt = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  if (screen === 'paused') { engine(false, 0, false, false, 0); return; }
  const slow = sim.dead && sim.deadTime < 0.45 ? 0.35 : 1; // kaza anı ağır çekim
  const dt = real * slow;
  if (sim.demo && (thinkAt -= dt) <= 0) { sim.gas = autopilot(sim); thinkAt = 0.05; }
  if (sim.demo && sim.meters > 1600) { sim = demoSim(); R.reset(); }
  acc += dt;
  while (acc >= DT) { sim.step(); acc -= DT; }
  handle();
  R.draw(sim, dt);
  if (screen === 'play') {
    hud();
    engine(!sim.dead, sim.speed, sim.gas, !sim.rear && !sim.front, Math.max(0, 1 - sim.stormGap / 20));
    if (sim.dead && sim.deadTime > 1.15) { engine(false, 0, false, false, 0); gameOver(); }
  } else engine(false, 0, false, false, 0);
}
requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { __tt: { get sim() { return sim; }, autopilot } });
