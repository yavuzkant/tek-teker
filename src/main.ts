import '@fontsource/kanit/latin-600.css';
import '@fontsource/kanit/latin-ext-600.css';
import '@fontsource/kanit/latin-800-italic.css';
import '@fontsource/kanit/latin-ext-800-italic.css';
import './style.css';
import { engine, isMuted, sfx, toggleMute, unlock } from './audio.ts';
import { store } from './store.ts';
import { Fail, finishRun, hasSession, leaderboard, login, logout, me, NAME_RE, shop, signup, startRun, type Profile } from './net.ts';
import { CITIES, city, type MapId } from './maps.ts';
import { BIKES, bikeOf, COLOR_PRICE, drawBike, PAINTS, PART_PRICES, PARTS, RIMS, statsOf, type BikeId } from './bikes.ts';
import { fabric } from './scenery.ts';
import { drawBead, drawCoin, Renderer } from './render.ts';
import { autopilot, BEADS_FOR_SHIELD, DT, Sim } from './sim.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type Screen = 'boot' | 'auth' | 'home' | 'account' | 'garage' | 'play' | 'paused' | 'over' | 'board';
let screen: Screen = 'boot';
const show = (s: Screen) => { screen = s; document.body.dataset.screen = s; };

const canvas = $<HTMLCanvasElement>('game');
const R = new Renderer(canvas);
const nf = new Intl.NumberFormat('tr-TR');
const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* desteklenmiyor */ } };

let map: MapId = city(store.get('map') ?? 'istanbul').id;
let profile: Profile | null = null;
/** Hesapsız sürüş: para ve tablo yok, rekorlar yalnızca bu telefonda */
let guest = false;
let sim = demoSim();
let runId: Promise<string> = Promise.reject(new Fail('offline'));
runId.catch(() => {});
let runs = Number(store.get('runs') ?? 0);
let beadStreak = 0, coinStreak = 0;
let boardFrom: Screen = 'home', garageFrom: Screen = 'home';

function demoSim() {
  const s = new Sim(12, map); // açılış sahnesi hep aynı yol
  s.demo = true;
  return s;
}
function wearBike() {
  const id = profile?.bike ?? 'cakir';
  R.bikeId = id; R.setup = profile?.garage[id] ?? {};
}
function goHome() { sim = demoSim(); R.reset(); R.lift = 0; acc = 0; wearBike(); paintHome(); show('home'); }

function play() {
  if (!profile) return;
  unlock(); wearBike();
  sim = new Sim((Math.random() * 2 ** 31) | 0, map, statsOf(profile.bike, profile.garage[profile.bike]));
  R.reset(); R.lift = 0; acc = 0; beadStreak = 0;
  hinted.clear();
  runs++; store.set('runs', String(runs));
  runId = guest ? Promise.reject(new Fail('guest')) : startRun(map);
  runId.catch(() => {});
  show('play');
}

/* ---------- Hesap ---------- */
const ERR: Record<string, string> = {
  bad_login: 'Kullanıcı adı ya da parola yanlış.',
  username_taken: 'Bu kullanıcı adı alınmış. Başka bir ad dene.',
  invalid_username: 'Kullanıcı adı 3-14 karakter olmalı: harf, rakam ve alt çizgi.',
  invalid_password: 'Parola en az 6 karakter olmalı.',
  weak_password: 'Bu parola çok kolay. Daha uzun bir parola seç.',
  too_many: 'Çok fazla deneme yapıldı. Biraz bekleyip yeniden dene.',
  not_enough_coins: 'Paran yetmiyor. Bir tur daha at.',
  offline: 'Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.',
};
const errText = (e: unknown) => ERR[(e as Error).message] ?? 'Bir şeyler ters gitti. Yeniden dene.';

function setProfile(p: Profile) {
  profile = p;
  if (!guest) store.set('profile', JSON.stringify(p));
  document.querySelectorAll('[data-coins]').forEach((n) => { n.textContent = nf.format(p.coins); });
  $('account').textContent = p.username;
  wearBike();
}

function playAsGuest() {
  guest = true; store.set('guest', '1');
  let best: Profile['best'] = {};
  try { best = JSON.parse(store.get('guestBest') ?? '{}'); } catch { /* bozuk kayıt */ }
  setProfile({ username: 'Misafir', coins: 0, bike: 'cakir', garage: { cakir: {} }, colors: [], best });
  goHome();
}
/** Misafiri hesap açma ekranına götürür */
function join(why = '') {
  sim = demoSim(); R.reset(); R.lift = 0; acc = 0;
  setTab(true); show('auth'); $('authState').textContent = why;
}
$('guestGo').onclick = () => { unlock(); playAsGuest(); };
$('joinNow').onclick = () => join();

let signing = false;
function setTab(up: boolean) {
  signing = up;
  $('tabLogin').setAttribute('aria-selected', String(!up)); $('tabSignup').setAttribute('aria-selected', String(up));
  $('pass').setAttribute('autocomplete', up ? 'new-password' : 'current-password');
  $('authGo').textContent = up ? 'Hesap aç ve sür' : 'Giriş yap';
  $('authNote').textContent = up ? 'Parolanı bir yere yaz: e-posta istemediğimiz için unutulan parolayı yenileyemeyiz.' : '';
  $('authState').textContent = '';
}
$('tabLogin').onclick = () => setTab(false);
$('tabSignup').onclick = () => setTab(true);
$('peek').onclick = () => {
  const i = $<HTMLInputElement>('pass'), on = i.type === 'password';
  i.type = on ? 'text' : 'password'; $('peek').textContent = on ? 'Gizle' : 'Göster';
};
$('authForm').addEventListener('submit', async (e) => {
  e.preventDefault(); unlock();
  const u = $<HTMLInputElement>('user').value.trim(), i = $<HTMLInputElement>('pass'), p = i.value, out = $('authState');
  if (!NAME_RE.test(u)) { out.textContent = ERR.invalid_username; return; }
  if (p.length < 6) { out.textContent = ERR.invalid_password; return; }
  const btn = $<HTMLButtonElement>('authGo');
  btn.disabled = true; out.textContent = '';
  try {
    await (signing ? signup(u, p) : login(u, p));
    const mine = await me();
    guest = false; store.del('guest');
    setProfile(mine);
    i.value = ''; (document.activeElement as HTMLElement | null)?.blur();
    goHome();
  } catch (err) { out.textContent = errText(err); } finally { btn.disabled = false; }
});
async function signOut() {
  await logout().catch(() => {});
  profile = null; store.del('profile'); wearBike(); setTab(false); show('auth');
}
$('account').onclick = () => { if (guest) { join(); return; } $('accountName').textContent = profile?.username ?? ''; show('account'); };
$('closeAccount').onclick = () => show('home');
$('logout').onclick = signOut;

async function boot() {
  setTab(false);
  if (!(await hasSession().catch(() => false))) { if (store.get('guest')) playAsGuest(); else show('auth'); return; }
  try { setProfile(await me()); } catch (e) {
    const cached = store.get('profile');
    if ((e as Error).message === 'signed_out' || !cached) { await signOut(); return; }
    setProfile(JSON.parse(cached) as Profile); // çevrimdışı: son bilinen garajla oyna
  }
  goHome();
}

/* ---------- Şehir seçimi ---------- */
const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
for (const id of ['prevCity', 'prevBike']) $(id).innerHTML = icon('M15 4l-8 8 8 8');
for (const id of ['nextCity', 'nextBike']) $(id).innerHTML = icon('M9 4l8 8-8 8');
document.querySelectorAll<HTMLCanvasElement>('canvas.coin').forEach((c) => drawCoin(c.getContext('2d')!, 23, 24, 21));
function paintHome() {
  const c = city(map), b = profile?.best[map];
  $('cityName').textContent = c.name; $('citySub').textContent = c.sub;
  $('cityBest').textContent = b ? `En iyi skorun ${nf.format(b)}` : 'Bu şehirde henüz sürmedin';
}
function turnCity(d: number) {
  const i = CITIES.findIndex((c) => c.id === map);
  map = CITIES[(i + d + CITIES.length) % CITIES.length].id;
  store.set('map', map); sfx.tap();
  sim = demoSim(); R.reset(); paintHome();
}
$('prevCity').onclick = () => turnCity(-1);
$('nextCity').onclick = () => turnCity(1);

/* ---------- Garaj ---------- */
let look: BikeId = 'cakir', busy = false;
const coinSpan = (n: number) => { const f = document.createDocumentFragment(), c = document.createElement('canvas'); c.width = c.height = 48; c.className = 'coin'; drawCoin(c.getContext('2d')!, 23, 24, 21); f.append(c, ` ${nf.format(n)}`); return f; };
function openGarage(from: Screen) {
  if (guest) { join('Garaj için hesap aç: kazandığın para ve motorların kaydedilsin.'); return; }
  garageFrom = from; look = profile?.bike ?? 'cakir'; $('shopState').textContent = ''; paintGarage(); show('garage'); document.querySelector('.scroll')!.scrollTop = 0; }
function paintGarage() {
  if (!profile) return;
  const p = profile, b = bikeOf(look), own = p.garage[look], s = statsOf(look, own);
  $('bikeName').textContent = b.name; $('bikeKind').textContent = b.kind;
  $('bars').replaceChildren(...([['Hız', (s.top - 0.9) / 0.55], ['Kalkış', (s.acc - 0.85) / 0.85], ['Takla', (s.spin - 0.85) / 0.5], ['Denge', (s.balance - 0.82) / 0.15], ['İniş', (s.landing + 0.08) / 0.6]] as const).flatMap(([n, v]) => {
    const l = document.createElement('span'), t = document.createElement('div'), f = document.createElement('i');
    l.textContent = n; t.className = 'bar'; f.style.width = `${Math.max(6, Math.min(100, v * 100))}%`; t.append(f); return [l, t];
  }));
  const go = $<HTMLButtonElement>('bikeGo');
  go.replaceChildren(...(own ? [p.bike === look ? 'Seçili motor' : 'Bu motoru seç'] : ['Satın al ', coinSpan(b.price)]));
  go.disabled = busy || (own ? p.bike === look : p.coins < b.price);
  if (!own && p.coins < b.price) $('shopState').textContent = `Bu motor için ${nf.format(b.price - p.coins)} para daha biriktir.`;
  $('mods').hidden = !own;
  if (!own) return;
  $('parts').replaceChildren(...PARTS.map((part) => {
    const lv = own[part.id] ?? 0, d = document.createElement('div'), n = document.createElement('b'), i = document.createElement('small'), q = document.createElement('div'), btn = document.createElement('button');
    d.className = 'part'; n.textContent = part.name; i.textContent = part.info; q.className = 'pips'; q.setAttribute('aria-label', `Seviye ${lv} / 5`);
    for (let k = 0; k < 5; k++) { const e = document.createElement('i'); if (k < lv) e.className = 'on'; q.append(e); }
    btn.type = 'button';
    if (lv >= 5) { btn.textContent = 'Tamam'; btn.disabled = true; } else { btn.append(coinSpan(PART_PRICES[lv])); btn.setAttribute('aria-label', `${part.name} yükselt, ${PART_PRICES[lv]} para`); btn.disabled = busy || p.coins < PART_PRICES[lv]; }
    btn.onclick = () => deal('part', part.id, `${part.name} seviye ${lv + 1} oldu.`);
    d.append(n, i, q, btn); return d;
  }));
  const sw = (kind: 'paint' | 'rim', list: typeof PAINTS, stock: string) => Object.entries(list).map(([id, [name, col]]) => {
    const btn = document.createElement('button'), c = document.createElement('i'), t = document.createElement('span'), owned = id === 'fabrika' || p.colors.includes(`${kind}:${id}`), small = document.createElement('small');
    btn.type = 'button'; c.style.background = col || stock; t.textContent = name; small.textContent = owned ? '' : `${COLOR_PRICE} para`;
    btn.setAttribute('aria-pressed', String((own[kind] ?? 'fabrika') === id)); btn.disabled = busy;
    btn.onclick = () => { if ((own[kind] ?? 'fabrika') !== id) void deal(kind, id, `${name} takıldı.`); };
    btn.append(c, t, small); return btn;
  });
  $('paints').replaceChildren(...sw('paint', PAINTS, b.paint)); $('rims').replaceChildren(...sw('rim', RIMS, b.rim));
}
async function deal(action: 'buy' | 'select' | 'part' | 'paint' | 'rim', item: string | undefined, done: string) {
  if (busy) return;
  busy = true; $('shopState').textContent = ''; paintGarage();
  try { setProfile(await shop(action, look, item)); sfx.buy(); buzz(25); $('shopState').textContent = done; } catch (e) {
    if ((e as Error).message === 'signed_out') { busy = false; await signOut(); return; }
    $('shopState').textContent = errText(e);
  }
  busy = false; paintGarage();
}
function turnBike(d: number) { const i = BIKES.findIndex((b) => b.id === look); look = BIKES[(i + d + BIKES.length) % BIKES.length].id; $('shopState').textContent = ''; sfx.tap(); paintGarage(); }
$('prevBike').onclick = () => turnBike(-1);
$('nextBike').onclick = () => turnBike(1);
$('bikeGo').onclick = () => { const b = bikeOf(look); void (profile?.garage[look] ? deal('select', undefined, `${b.name} seçildi.`) : deal('buy', undefined, `${b.name} artık senin.`)); };
$('openGarage').onclick = $('wallet').onclick = () => openGarage('home');
$('overGarage').onclick = () => openGarage('over');
$('closeGarage').onclick = () => { if (garageFrom === 'over') show('over'); else { paintHome(); show('home'); } };

const stage = $<HTMLCanvasElement>('bikeStage');
function drawStage(t: number) {
  const d = Math.min(2, devicePixelRatio || 1), w = stage.clientWidth, h = stage.clientHeight, g = stage.getContext('2d')!;
  if (stage.width !== Math.round(w * d)) { stage.width = Math.round(w * d); stage.height = Math.round(h * d); }
  const c = city(map), S = Math.min((h - 68) / 76, w / 150);
  g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#efe8f8'; g.fillRect(0, 0, w, h);
  g.save(); g.translate(0, h - 58); g.scale(1.5, 1.5); g.fillStyle = fabric(g, c, 0); g.fillRect(0, 0, w, 60); g.restore(); // kumaş zemin
  g.fillStyle = '#24123a'; g.fillRect(0, h - 60, w, 4);
  g.save(); g.translate(w / 2, h - 60 - 36 * S); g.scale(S, S);
  if (!profile?.garage[look]) g.globalAlpha = 0.92;
  drawBike(g, look, profile?.garage[look] ?? {}, { ry: 21, fy: 21, spin: 0.4, boost: false, t }); g.restore();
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
    if (screen === 'play') pause(); else if (screen === 'paused') show('play'); else if (screen === 'board') show(boardFrom); else if (screen === 'garage') $('closeGarage').click(); else if (screen === 'account') show('home');
  }
});
addEventListener('keyup', () => press(false));

function pause() { if (screen === 'play' && !sim.dead) { sim.gas = false; show('paused'); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); engine(false, 0, false, false, 0); } });

$('play').onclick = play;
$('again').onclick = play;
$('pause').onclick = pause;
$('resume').onclick = () => { unlock(); show('play'); };
$('quit').onclick = goHome;
$('overHome').onclick = goHome;
$('openBoard').onclick = () => openBoard('home');
$('closeBoard').onclick = () => show(boardFrom);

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
      case 'coin': sfx.coin(coinStreak++); R.burst(e.x, e.y, 5, '#FFE894', 140); break;
      case 'bead': sfx.bead(beadStreak++); R.burst(e.x, e.y, 6, '#58B7F2', 150); break;
      case 'shield': R.pop(sim.x, y, 'Nazar seni koruyor', true); sfx.shield(); buzz(40); break;
      case 'saved': R.pop(sim.x, y, 'Nazar çıktı!', true); sfx.pot(); R.burst(sim.x, sim.y, 26, '#1746B8', 380, 1, 9); R.burst(sim.x, sim.y, 12, '#FFFFFF', 300, 1, 7); R.kick(14); buzz([40, 40, 80]); break;
      case 'pot': shards(e.x, e.y); if (e.smash) { sfx.pot(); R.pop(e.x, e.y - 90, `${sim.city.smash} +${e.pts}`); buzz(15); } else { sfx.bump(); R.pop(e.x, e.y - 90, 'Ön tekeri kaldır!'); R.kick(8); buzz(50); } break;
      case 'crash': sfx.crash(); buzz([60, 40, 120]); R.kick(18); R.ragdoll(sim); R.burst(sim.x, sim.y + 20, 22, 'dust', 240, 0, 11); crashWhy = e.why; break;
    }
  }
  sim.events.length = 0;
}
function shards(x: number, y: number) { const [a, b] = sim.city.shards; R.burst(x, y - 22, 11, a, 330, 1, 8); R.burst(x, y - 22, 5, b, 300, 1, 6); }
let crashWhy: 'fall' | 'storm' = 'fall';

/* ---------- Gösterge ---------- */
const hinted = new Set<string>();
const ui = { coins: '', score: '', beads: '', wheelie: '', hint: '', storm: '' };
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
  set('coins', 'coinCount', String(sim.coins));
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
  if (near) set('storm', 'stormWarn', `${sim.city.chaser} ${Math.max(0, Math.round(sim.stormGap))} m`);
  toggle('stormWarn', near);
}

/* ---------- Bitiş ve skor ---------- */
function gameOver() {
  const { score, meters, flips, pots, bestWheelie } = sim, best = profile?.best[map] ?? 0, record = score > best;
  $('finalScore').textContent = nf.format(score);
  $('why').textContent = record && best ? 'Yeni rekor!' : crashWhy === 'storm' ? sim.city.caught : 'Devrildin';
  $('best').textContent = record ? `${sim.city.name} için en iyi skorun.` : `${sim.city.name} rekorun ${nf.format(best)}`;
  $('stats').replaceChildren(...([['Yol', `${nf.format(meters)} m`], ['Takla', flips], ['Tek teker', `${bestWheelie} m`], [sim.city.smash.split(' ').pop()!.replace(/^./, (c) => c.toLocaleUpperCase('tr')), pots]] as const).map(([k, v]) => {
    const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = String(v); d.append(dt, dd); return d;
  }));
  show('over');
  R.lift = Math.min(innerHeight * 0.33, $('over').offsetHeight * 0.55);
  void bank();
}

async function bank() {
  const s = sim, out = $('saveState'), mine = () => sim === s && screen !== 'home';
  $('retrySave').hidden = true; $('joinNow').hidden = !guest;
  if (guest && profile) {
    if (s.score > (profile.best[map] ?? 0)) { profile.best[map] = s.score; store.set('guestBest', JSON.stringify(profile.best)); }
    out.textContent = 'Misafirsin. Hesap açarsan para kazanır, tabloya girersin.';
    return;
  }
  out.textContent = 'Skor ve para kaydediliyor…';
  try {
    const r = await finishRun(await runId, s);
    setProfile(r.me);
    if (mine()) out.textContent = `${nf.format(r.earned)} para kazandın. ${s.city.name} tablosunda ${r.rank}. sıradasın.`;
    if (screen === 'home') paintHome();
    if (screen === 'garage') paintGarage();
  } catch (e) {
    const m = (e as Error).message;
    if (m === 'signed_out') { await signOut(); return; }
    if (!mine()) return;
    const lost = m === 'invalid_run' || m === 'implausible_score';
    const started = await runId.then(() => true, () => false);
    out.textContent = lost ? 'Bu tur kaydedilemedi. Yeni bir tur dene.' : started ? 'Skor ve para kaydedilemedi. Bağlantını kontrol et.' : 'Bu tur internetsiz başladığı için kaydedilemedi.';
    $('retrySave').hidden = lost || !started;
  }
}
$('retrySave').onclick = () => void bank();

let boardMap: MapId = map;
function openBoard(from: Screen) {
  if (guest) { join('Skor tablosu için hesap aç.'); return; }
  boardFrom = from; boardMap = map; show('board'); void loadBoard(); }
async function loadBoard() {
  const rows = $('rows'), st = $('boardState'), m = boardMap;
  $('boardTabs').replaceChildren(...CITIES.map((c) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = c.name; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(c.id === m));
    b.onclick = () => { boardMap = c.id; void loadBoard(); }; return b;
  }));
  rows.replaceChildren(); st.textContent = 'Yükleniyor…';
  try {
    const data = await leaderboard(m);
    if (m !== boardMap) return;
    st.textContent = data.length ? '' : `${city(m).name} tablosu boş. İlk sırayı sen al.`;
    rows.replaceChildren(...data.map((r) => {
      const li = document.createElement('li'); if (r.me) li.className = 'me';
      for (const [c, v] of [['n', r.rank], ['who', r.name], ['bk', bikeOf(r.bike).name], ['pts', nf.format(r.score)]] as const) {
        const s = document.createElement('span'); s.className = c; s.textContent = String(v); li.append(s);
      }
      return li;
    }));
  } catch (e) { if (m === boardMap) st.textContent = errText(e); }
}

/* ---------- Döngü ---------- */
let last = performance.now(), acc = 0, thinkAt = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  if (screen === 'garage') { drawStage(now / 1000); engine(false, 0, false, false, 0); return; }
  if (screen === 'board' || screen === 'paused') { engine(false, 0, false, false, 0); return; }
  const slow = sim.dead && sim.deadTime < 0.45 ? 0.35 : 1; // kaza anı ağır çekim
  const dt = real * slow;
  if (sim.demo && (thinkAt -= dt) <= 0) { sim.gas = autopilot(sim); thinkAt = 0.05; }
  if (sim.demo && sim.meters > 2200) { sim = demoSim(); R.reset(); }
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
void boot();
if (import.meta.env.DEV) Object.assign(window, { __tt: { get sim() { return sim; }, autopilot } });
