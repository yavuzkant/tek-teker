-- Tek Teker skor tablosu.
-- Tablolara dışarıdan doğrudan erişim yok; oyun yalnızca aşağıdaki üç fonksiyonu çağırır.

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  player uuid not null,
  started_at timestamptz not null default now(),
  used boolean not null default false
);
create index runs_started_at_idx on public.runs (started_at);

create table public.scores (
  player uuid primary key,
  name text not null check (char_length(name) between 2 and 14),
  score integer not null check (score >= 0),
  meters integer not null check (meters >= 0),
  flips integer not null default 0 check (flips >= 0),
  updated_at timestamptz not null default now()
);
create index scores_rank_idx on public.scores (score desc, updated_at);

alter table public.runs enable row level security;
alter table public.scores enable row level security;
revoke all on public.runs, public.scores from anon, authenticated;

-- Tur başlangıcını sunucu saatiyle kaydeder.
create function public.start_run(p_player uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  delete from public.runs where started_at < now() - interval '6 hours';
  insert into public.runs (player) values (p_player) returning id into v_id;
  return v_id;
end $$;

-- Skoru tur süresiyle karşılaştırıp kaydeder; oyuncunun yalnızca en iyi skoru tutulur.
create function public.submit_score(
  p_run uuid, p_player uuid, p_name text, p_score integer, p_meters integer, p_flips integer
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_started timestamptz;
  v_secs numeric;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:][:space:]]+', ' ', 'g'));
  v_best integer;
  v_rank bigint;
begin
  if char_length(v_name) not between 2 and 14 then
    raise exception 'invalid_name';
  end if;

  update public.runs set used = true
   where id = p_run and player = p_player and not used
   returning started_at into v_started;
  if v_started is null then
    raise exception 'invalid_run';
  end if;

  v_secs := extract(epoch from now() - v_started) + 2;
  if p_score is null or p_meters is null or p_flips is null
     or p_meters < 0 or p_flips < 0 or p_score < p_meters
     or p_meters > v_secs * 28
     or p_flips > v_secs * 1.2
     or p_score > v_secs * 220 + 500 then
    raise exception 'implausible_score';
  end if;

  insert into public.scores as s (player, name, score, meters, flips)
  values (p_player, v_name, p_score, p_meters, p_flips)
  on conflict (player) do update set
    name = excluded.name,
    meters = case when excluded.score > s.score then excluded.meters else s.meters end,
    flips = case when excluded.score > s.score then excluded.flips else s.flips end,
    updated_at = case when excluded.score > s.score then now() else s.updated_at end,
    score = greatest(s.score, excluded.score)
  returning s.score into v_best;

  select count(*) + 1 into v_rank from public.scores where score > v_best;
  return json_build_object('best', v_best, 'rank', v_rank);
end $$;

-- İlk 20 + oyuncunun kendi satırı. Oyuncu kimlikleri asla dönmez.
create function public.leaderboard(p_player uuid default null)
returns table (rank bigint, name text, score integer, meters integer, flips integer, me boolean)
language sql stable security definer set search_path = '' as $$
  select * from (
    select row_number() over (order by s.score desc, s.updated_at) as rank,
           s.name, s.score, s.meters, s.flips,
           coalesce(s.player = p_player, false) as me
    from public.scores s
  ) t
  where t.rank <= 20 or t.me
  order by t.rank
$$;

revoke execute on function public.start_run(uuid) from public;
revoke execute on function public.submit_score(uuid, uuid, text, integer, integer, integer) from public;
revoke execute on function public.leaderboard(uuid) from public;
grant execute on function public.start_run(uuid) to anon, authenticated;
grant execute on function public.submit_score(uuid, uuid, text, integer, integer, integer) to anon, authenticated;
grant execute on function public.leaderboard(uuid) to anon, authenticated;
