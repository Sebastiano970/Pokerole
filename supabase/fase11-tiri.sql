-- =====================================================================
-- Pokérole 4 · Registro tiri (bozza Y2) — SOLO AGGIUNTE, la 3.0 continua a funzionare
--   roll_log  : i tiri della sessione in corso (di tutti; i segreti li vedono solo chi tira e il Master)
--   roll_asks : i tiri che il Master chiede ai giocatori («Richieste»)
--   log_roll / set_roll_result / ask_roll / close_ask / roll_log_of
-- Si può eseguire più volte.
-- =====================================================================

create table if not exists public.roll_log (
  id bigint generated always as identity primary key,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  session_no int not null default 1,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  who text not null default '' check (char_length(who) <= 40),
  label text not null default '' check (char_length(label) <= 80),
  kind text not null default 'libero' check (kind in ('prova', 'lotta', 'danno', 'cattura', 'libero', 'richiesta')),
  mode text not null default 'app' check (mode in ('app', 'live')),
  dice smallint[] check (dice is null or (cardinality(dice) <= 12 and 1 <= all (dice) and 6 >= all (dice))),
  pool smallint not null default 0 check (pool between 0 and 20),
  successes smallint not null default 0 check (successes between 0 and 20),
  secret boolean not null default false,
  result text check (result is null or result in ('ok', 'ko')),
  ask_id bigint,
  -- tirato senza rete: arriva dopo, con l'ora vera del tiro
  offline boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.roll_log add column if not exists offline boolean not null default false;
create index if not exists roll_log_lobby_idx on public.roll_log (lobby_id, session_no, created_at desc);
alter table public.roll_log enable row level security;
drop policy if exists "tiri: li vede la lobby, i segreti solo chi tira e il Master" on public.roll_log;
create policy "tiri: li vede la lobby, i segreti solo chi tira e il Master" on public.roll_log for select to authenticated
  using (public.is_gm(lobby_id) or user_id = auth.uid() or (public.is_member(lobby_id) and not secret));
revoke all on public.roll_log from public, anon;
grant select on public.roll_log to authenticated;

create table if not exists public.roll_asks (
  id bigint generated always as identity primary key,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  session_no int not null default 1,
  label text not null check (char_length(label) between 1 and 80),
  targets uuid[], -- null = tutti i giocatori
  secret boolean not null default false,
  open boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists roll_asks_lobby_idx on public.roll_asks (lobby_id, created_at desc);
alter table public.roll_asks enable row level security;
drop policy if exists "richieste di tiro: le vede il destinatario o il Master" on public.roll_asks;
create policy "richieste di tiro: le vede il destinatario o il Master" on public.roll_asks for select to authenticated
  using (public.is_gm(lobby_id) or (public.is_member(lobby_id) and (targets is null or auth.uid() = any (targets))));
revoke all on public.roll_asks from public, anon;
grant select on public.roll_asks to authenticated;

-- un tiro nel registro (chi è nella lobby, per sé); «at» = ora vera di un tiro fatto senza rete (al massimo 3 giorni fa)
drop function if exists public.log_roll(uuid, text, text, text, text, int[], int, boolean, bigint);
create or replace function public.log_roll(l uuid, k text, lab text, who text, md text, d int[], pool int, secret boolean, ask bigint, at timestamptz default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  a roll_asks;
  rid bigint;
  n int;
  sec boolean := coalesce(secret, false);
  t timestamptz := now();
  late boolean := false;
begin
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  if k not in ('prova', 'lotta', 'danno', 'cattura', 'libero', 'richiesta') then raise exception 'tiro non valido'; end if;
  if md not in ('app', 'live') then raise exception 'tiro non valido'; end if;
  if d is not null and (cardinality(d) > 12 or exists (select 1 from unnest(d) x where x not between 1 and 6)) then raise exception 'dadi non validi'; end if;
  if coalesce(pool, 0) not between 0 and 20 then raise exception 'dadi non validi'; end if;
  if ask is not null then
    select * into a from roll_asks where id = ask and lobby_id = l;
    if a.id is null or not a.open or (a.targets is not null and not auth.uid() = any (a.targets)) then raise exception 'richiesta non valida'; end if;
    if exists (select 1 from roll_log where ask_id = ask and user_id = auth.uid()) then raise exception 'hai già risposto'; end if;
    k := 'richiesta';
    sec := sec or a.secret;
  end if;
  -- niente raffiche: al massimo 60 tiri al minuto a testa
  if (select count(*) from roll_log where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'troppi tiri: aspetta un momento';
  end if;
  n := coalesce((select count(*) from unnest(d) x where x >= 4), 0);
  if at is not null and at < now() - interval '1 minute' then
    t := greatest(at, now() - interval '3 days');
    late := true;
  end if;
  insert into roll_log (lobby_id, session_no, who, label, kind, mode, dice, pool, successes, secret, ask_id, offline, created_at)
  values (l, greatest(session_no(l), 1), left(coalesce(who, ''), 40), left(coalesce(lab, ''), 80), k, md, d::smallint[],
          coalesce(nullif(pool, 0), coalesce(cardinality(d), 0)), n, sec, ask, late, t)
  returning id into rid;
  perform write_log(l, 'roll', left(coalesce(nullif(who, ''), 'Tiro') || ': ' || coalesce(nullif(lab, ''), 'dadi') ||
    case when d is null then ' (al tavolo)' else ' · ' || n || case when n = 1 then ' successo' else ' successi' end end ||
    case when sec then ' · segreto' else '' end, 500));
  return rid;
end $$;

-- il Master dice com'è andata (riuscito / fallito / di nuovo in attesa)
create or replace function public.set_roll_result(r bigint, res text) returns void
language plpgsql security definer set search_path = public as $$
declare
  l uuid;
begin
  select lobby_id into l from roll_log where id = r;
  if l is null or not is_gm(l) then raise exception 'solo il Master'; end if;
  if res is not null and res not in ('ok', 'ko') then raise exception 'esito non valido'; end if;
  update roll_log set result = res where id = r;
end $$;

-- il Master chiede un tiro a tutti o ad alcuni giocatori
create or replace function public.ask_roll(l uuid, lab text, t uuid[], secret boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  rid bigint;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  if coalesce(trim(lab), '') = '' then raise exception 'scrivi cosa tirare'; end if;
  if t is not null and (cardinality(t) = 0 or exists (select 1 from unnest(t) u where not member_of(l, u))) then
    raise exception 'destinatari non validi';
  end if;
  if (select count(*) from roll_asks where lobby_id = l and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'troppe richieste: aspetta un momento';
  end if;
  insert into roll_asks (lobby_id, session_no, label, targets, secret)
  values (l, greatest(session_no(l), 1), left(trim(lab), 80), t, coalesce(secret, false)) returning id into rid;
  return rid;
end $$;

create or replace function public.close_ask(a bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  l uuid;
begin
  select lobby_id into l from roll_asks where id = a;
  if l is null or not is_gm(l) then raise exception 'solo il Master'; end if;
  update roll_asks set open = false where id = a;
end $$;

-- il registro della sessione in corso: il Master vede tutto, il giocatore i tiri non segreti e i suoi
create or replace function public.roll_log_of(l uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  gm boolean := is_gm(l);
  n int := greatest(session_no(l), 1);
begin
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  return jsonb_build_object(
    'no', n,
    'rolls', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (
      select id, user_id, who, label, kind, mode, dice, pool, successes, secret, result, ask_id, offline, created_at
      from roll_log where lobby_id = l and session_no = n and (gm or user_id = auth.uid() or not secret)
      order by created_at desc limit 200) r), '[]'::jsonb),
    'asks', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (
      select id, label, targets, secret, open, created_at
      from roll_asks where lobby_id = l and session_no = n and (gm or targets is null or auth.uid() = any (targets))
      order by created_at desc limit 50) a), '[]'::jsonb)
  );
end $$;

revoke all on function public.log_roll(uuid, text, text, text, text, int[], int, boolean, bigint, timestamptz) from public, anon;
revoke all on function public.set_roll_result(bigint, text) from public, anon;
revoke all on function public.ask_roll(uuid, text, uuid[], boolean) from public, anon;
revoke all on function public.close_ask(bigint) from public, anon;
revoke all on function public.roll_log_of(uuid) from public, anon;
grant execute on function public.log_roll(uuid, text, text, text, text, int[], int, boolean, bigint, timestamptz) to authenticated;
grant execute on function public.set_roll_result(bigint, text) to authenticated;
grant execute on function public.ask_roll(uuid, text, uuid[], boolean) to authenticated;
grant execute on function public.close_ask(bigint) to authenticated;
grant execute on function public.roll_log_of(uuid) to authenticated;

-- tempo reale: il registro si aggiorna da solo
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.roll_log;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.roll_asks;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
