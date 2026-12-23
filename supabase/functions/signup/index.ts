// Kullanıcı adı ve parolayla hesap açar. E-posta istenmez; parola Supabase Auth'ta şifrelenmiş durur.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// src/net.ts içindeki nameKey ve keyEmail ile aynı olmalı
const nameKey = (s: string) => s.normalize('NFC').replace(/[Iİı]/g, 'i').toLowerCase();
const keyEmail = (k: string) =>
  [...new TextEncoder().encode(k)].map((b) => b.toString(16).padStart(2, '0')).join('') + '@oyuncu.invalid';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const body = await req.json().catch(() => null);
  const username = typeof body?.username === 'string' ? body.username.normalize('NFC').trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^[A-Za-z0-9_ğüşıöçĞÜŞİÖÇ]{3,14}$/.test(username)) return reply(400, { error: 'invalid_username' });
  if (password.length < 6 || new TextEncoder().encode(password).length > 72) return reply(400, { error: 'invalid_password' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Aynı ağdan saatte en fazla 10 yeni hesap
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('demir-rider:' + ip)))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  await db.from('signup_attempts').delete().lt('at', hourAgo);
  const { count, error: limitError } = await db.from('signup_attempts').select('*', { count: 'exact', head: true }).eq('ip_hash', hash);
  if (limitError) return reply(500, { error: 'server' });
  if ((count ?? 0) >= 10) return reply(429, { error: 'too_many' });

  const key = nameKey(username);
  const { data: taken } = await db.from('profiles').select('id').eq('username_key', key).maybeSingle();
  if (taken) return reply(409, { error: 'username_taken' });

  const { data, error } = await db.auth.admin.createUser({ email: keyEmail(key), password, email_confirm: true });
  if (error || !data.user) {
    if (error?.code === 'email_exists') return reply(409, { error: 'username_taken' });
    if (error?.code === 'weak_password') return reply(400, { error: 'weak_password' });
    console.error('createUser', error?.code, error?.message);
    return reply(500, { error: 'server' });
  }
  const { error: profileError } = await db.from('profiles').insert({ id: data.user.id, username, username_key: key });
  if (profileError) {
    await db.auth.admin.deleteUser(data.user.id);
    return reply(profileError.code === '23505' ? 409 : 500, { error: profileError.code === '23505' ? 'username_taken' : 'server' });
  }
  await db.from('signup_attempts').insert({ ip_hash: hash });
  return reply(200, { ok: true });
});
