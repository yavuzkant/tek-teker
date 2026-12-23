-- Demir Rider: hesaplar, para, garaj ve şehir bazında skorlar.
-- Para ve satın almalar yalnızca buradaki fonksiyonlarla değişir; tablolara dışarıdan erişim yoktur.

drop function public.start_run(uuid);
drop function public.submit_score(uuid, uuid, text, integer, integer, integer);
drop function public.leaderboard(uuid);
drop table public.runs;
alter table public.scores rename to guest_scores; -- üyeliksiz ilk sürümün skorları

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (char_length(username) between 3 and 14),
  username_key text not null unique,
  coins integer not null default 0 check (coins >= 0),
  bike text not null default 'cakir',
  -- { "<motor>": { "engine": 0-5, "susp": 0-5, "tire": 0-5, "paint": "...", "rim": "..." } }
  garage jsonb not null default '{"cakir": {}}',
  colors text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  map text not null,
  started_at timestamptz not null default now(),
  used boolean not null default false
);
create index runs_user_idx on public.runs (user_id);
create index runs_started_at_idx on public.runs (started_at);

create table public.scores (
  user_id uuid not null references public.profiles (id) on delete cascade,
  map text not null,
  score integer not null check (score >= 0),
  meters integer not null check (meters >= 0),
  flips integer not null check (flips >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, map)
);
create index scores_map_rank_idx on public.scores (map, score desc, updated_at);

create table public.signup_attempts (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index signup_attempts_idx on public.signup_attempts (ip_hash, at);

alter table public.profiles enable row level security;
alter table public.runs enable row level security;
alter table public.scores enable row level security;
alter table public.signup_attempts enable row level security;
revoke all on public.profiles, public.runs, public.scores, public.signup_attempts, public.guest_scores
  from anon, authenticated;
grant all on public.profiles, public.signup_attempts to service_role;

create function public.me() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'username', p.username, 'coins', p.coins, 'bike', p.bike, 'garage', p.garage, 'colors', p.colors,
    'best', coalesce((select json_object_agg(s.map, s.score) from public.scores s where s.user_id = p.id), '{}'::json)
  )
  from public.profiles p where p.id = (select auth.uid())
$$;

create function public.start_run(p_map text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_user uuid := auth.uid();
begin
  if p_map is null or p_map not in ('kapadokya', 'istanbul', 'surmene', 'ankara', 'paris') then
    raise exception 'invalid_map';
  end if;
  if not exists (select 1 from public.profiles where id = v_user) then
    raise exception 'no_profile';
  end if;
  delete from public.runs where user_id = v_user and started_at < now() - interval '6 hours';
  insert into public.runs (user_id, map) values (v_user, p_map) returning id into v_id;
  return v_id;
end $$;

-- Turu kapatır: skoru süreyle karşılaştırır, parayı ve en iyi skoru yazar.
create function public.finish_run(p_run uuid, p_score integer, p_meters integer, p_flips integer, p_coins integer)
returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_started timestamptz;
  v_map text;
  v_secs numeric;
  v_earned integer;
  v_old integer;
  v_best integer;
  v_rank bigint;
begin
  update public.runs set used = true
   where id = p_run and user_id = v_user and not used
   returning started_at, map into v_started, v_map;
  if v_started is null then raise exception 'invalid_run'; end if;

  v_secs := extract(epoch from now() - v_started) + 2;
  if p_score is null or p_meters is null or p_flips is null or p_coins is null
     or p_meters < 0 or p_flips < 0 or p_coins < 0 or p_score < p_meters
     or p_meters > v_secs * 42
     or p_flips > v_secs * 2
     or p_coins > v_secs * 5
     or p_score > v_secs * 320 + 500 then
    raise exception 'implausible_score';
  end if;

  v_earned := p_coins * 5 + p_score / 25;
  update public.profiles set coins = coins + v_earned where id = v_user;

  select score into v_old from public.scores where user_id = v_user and map = v_map;
  insert into public.scores as s (user_id, map, score, meters, flips)
  values (v_user, v_map, p_score, p_meters, p_flips)
  on conflict (user_id, map) do update set
    score = excluded.score, meters = excluded.meters, flips = excluded.flips, updated_at = now()
    where excluded.score > s.score;
  v_best := greatest(coalesce(v_old, 0), p_score);
  select count(*) + 1 into v_rank from public.scores where map = v_map and score > v_best;
  return json_build_object('earned', v_earned, 'best', v_best, 'rank', v_rank,
                           'record', p_score > coalesce(v_old, 0), 'me', public.me());
end $$;

-- Garaj. Fiyatlar src/bikes.ts ile aynı olmalı; geçerli olan buradakidir.
create function public.shop(p_action text, p_bike text, p_item text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  p public.profiles;
  v_prices constant jsonb := '{"cakir":0,"vizviz":400,"pera":1200,"agirabi":2500,"simsek":5000,"demir":10000}';
  v_parts constant integer[] := array[150, 300, 600, 1000, 1600];
  v_color_price constant integer := 150;
  v_cost integer := 0;
  v_level integer;
  v_key text;
begin
  select * into p from public.profiles where id = v_user for update;
  if p.id is null then raise exception 'no_profile'; end if;
  if p_bike is null or not v_prices ? p_bike then raise exception 'invalid_item'; end if;

  if p_action = 'buy' then
    if p.garage ? p_bike then raise exception 'already_owned'; end if;
    v_cost := (v_prices ->> p_bike)::integer;
    p.garage := jsonb_set(p.garage, array[p_bike], '{}');
    p.bike := p_bike;
  else
    if not p.garage ? p_bike then raise exception 'not_owned'; end if;
    if p_action = 'select' then
      p.bike := p_bike;
    elsif p_action = 'part' and p_item in ('engine', 'susp', 'tire') then
      v_level := coalesce((p.garage -> p_bike ->> p_item)::integer, 0);
      if v_level >= 5 then raise exception 'max_level'; end if;
      v_cost := v_parts[v_level + 1];
      p.garage := jsonb_set(p.garage, array[p_bike, p_item], to_jsonb(v_level + 1));
    elsif (p_action = 'paint' and p_item in ('fabrika', 'nar', 'cini', 'safran', 'orman', 'mor', 'gece', 'sut'))
       or (p_action = 'rim' and p_item in ('fabrika', 'altin', 'nar', 'cini', 'sut', 'gece')) then
      v_key := p_action || ':' || p_item;
      if p_item <> 'fabrika' and not v_key = any (p.colors) then
        v_cost := v_color_price;
        p.colors := p.colors || v_key;
      end if;
      p.garage := jsonb_set(p.garage, array[p_bike, p_action], to_jsonb(p_item));
    else
      raise exception 'invalid_item';
    end if;
  end if;

  if p.coins < v_cost then raise exception 'not_enough_coins'; end if;
  update public.profiles
     set coins = p.coins - v_cost, bike = p.bike, garage = p.garage, colors = p.colors
   where id = v_user;
  return public.me();
end $$;

create function public.leaderboard(p_map text)
returns table (rank bigint, name text, score integer, bike text, me boolean)
language sql stable security definer set search_path = '' as $$
  select t.rank, t.username, t.score, t.bike, t.me from (
    select row_number() over (order by s.score desc, s.updated_at) as rank,
           p.username, s.score, p.bike, s.user_id = (select auth.uid()) as me
    from public.scores s join public.profiles p on p.id = s.user_id
    where s.map = p_map
  ) t
  where t.rank <= 20 or t.me
  order by t.rank
$$;

revoke execute on function public.me(), public.start_run(text), public.leaderboard(text),
  public.finish_run(uuid, integer, integer, integer, integer), public.shop(text, text, text) from public, anon;
grant execute on function public.me(), public.start_run(text), public.leaderboard(text),
  public.finish_run(uuid, integer, integer, integer, integer), public.shop(text, text, text) to authenticated;
