// Hesap, para, garaj ve skor tablosu: Supabase Auth + veritabanı fonksiyonları.
import { createClient } from '@supabase/supabase-js';
import type { MapId } from './maps.ts';
import type { BikeId, Setup } from './bikes.ts';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
const sb = createClient(URL_, KEY, { auth: { storageKey: 'dr.session', detectSessionInUrl: false } });

export interface Profile {
  username: string; coins: number; bike: BikeId;
  garage: Partial<Record<BikeId, Setup>>; colors: string[];
  best: Partial<Record<MapId, number>>;
}
export interface Row { rank: number; name: string; score: number; bike: BikeId; me: boolean }
export interface Result { earned: number; best: number; rank: number; record: boolean; me: Profile }

/** Hata kodu taşıyan hata; kullanıcı metinleri main.ts içinde */
export class Fail extends Error {}

export const NAME_RE = /^[A-Za-z0-9_ğüşıöçĞÜŞİÖÇ]{3,14}$/;
// supabase/functions/signup ile aynı olmalı
const nameKey = (s: string) => s.normalize('NFC').replace(/[Iİı]/g, 'i').toLowerCase();
const keyEmail = (k: string) =>
  [...new TextEncoder().encode(k)].map((b) => b.toString(16).padStart(2, '0')).join('') + '@oyuncu.invalid';

async function rpc<T>(fn: string, args?: object): Promise<T> {
  const { data, error } = await sb.rpc(fn, args).abortSignal(AbortSignal.timeout(9000));
  if (error) throw new Fail(error.code === 'P0001' ? error.message : /JWT|42501|PGRST30/.test(error.code + error.message) ? 'signed_out' : 'offline');
  return data as T;
}

export async function hasSession() { return !!(await sb.auth.getSession()).data.session; }

export async function login(username: string, password: string) {
  const { error } = await sb.auth.signInWithPassword({ email: keyEmail(nameKey(username.trim())), password });
  if (error) throw new Fail(error.code === 'invalid_credentials' ? 'bad_login' : error.status === 429 ? 'too_many' : 'offline');
}

export async function signup(username: string, password: string) {
  let res: Response;
  try {
    res = await fetch(`${URL_}/functions/v1/signup`, {
      method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), password }), signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Fail('offline'); }
  if (!res.ok) throw new Fail((await res.json().catch(() => null))?.error ?? 'offline');
  await login(username, password);
}

/** Yalnızca bu cihazdaki oturumu kapatır */
export const logout = () => sb.auth.signOut({ scope: 'local' });

export async function me() {
  const p = await rpc<Profile | null>('me');
  if (!p) throw new Fail('signed_out');
  return p;
}
export const startRun = (map: MapId) => rpc<string>('start_run', { p_map: map });
export const finishRun = (run: string, s: { score: number; meters: number; flips: number; coins: number }) =>
  rpc<Result>('finish_run', { p_run: run, p_score: s.score, p_meters: s.meters, p_flips: s.flips, p_coins: s.coins });
export const shop = (action: 'buy' | 'select' | 'part' | 'paint' | 'rim', bike: BikeId, item?: string) =>
  rpc<Profile>('shop', { p_action: action, p_bike: bike, p_item: item ?? null });
export const leaderboard = (map: MapId) => rpc<Row[]>('leaderboard', { p_map: map });
