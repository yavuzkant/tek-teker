// Supabase bağlantısı. Bağlantı yoksa oyun çevrimdışı çalışmaya devam eder.
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export interface Row { rank: number; name: string; score: number; meters: number; flips: number; me: boolean }

export const store = {
  get(k: string) { try { return localStorage.getItem('tt.' + k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem('tt.' + k, v); } catch { /* gizli mod */ } },
};

function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const player = store.get('player') ?? uuid();
store.set('player', player);

async function rpc<T>(fn: string, body: object): Promise<T> {
  if (!URL_ || !KEY) throw new Error('offline');
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message ?? `http_${res.status}`);
  return data as T;
}

export const startRun = () => rpc<string>('start_run', { p_player: player });
export const leaderboard = () => rpc<Row[]>('leaderboard', { p_player: player });
export const submitScore = (run: string, name: string, s: { score: number; meters: number; flips: number }) =>
  rpc<{ best: number; rank: number }>('submit_score', {
    p_run: run, p_player: player, p_name: name, p_score: s.score, p_meters: s.meters, p_flips: s.flips,
  });
