-- =====================================================================
-- Fase 4.3–4.5 · Sessione, registro e poteri del Master (Pokérole 4)
-- Da eseguire UNA volta sul database attuale, DOPO fase4a-ingressi.sql (SQL Editor → New query → Run).
-- Si può rieseguire senza danni. Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   lobbies.session   : sessione in corso {no, active, paused, started_at, elapsed, wx, place}
--                       e il riepilogo dell'ultima chiusa {last: {no, dur, rolls, captures, moments, ended_at}}
--   session_log       : registro della sessione, lo scrive e lo legge solo il Master (telefono o PC)
--   lobby_notices     : avvisi del Master (annuncio, ricompensa, tiro pubblico, inizio/fine sessione)
--   notice_receipts   : chi ha letto, chi ha ritirato la ricompensa
--   start_session / pause_session / set_scene / end_session / log_session
--   send_notice / mark_notice / lobby_feed / session_log_of
--   my_lobbies        : in più la sessione
-- =====================================================================

alter table public.lobbies add column if not exists session jsonb not null default '{}'::jsonb;

create table if not exists public.session_log (
  id bigint generated always as identity primary key,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  session_no int not null default 1,
  kind text not null default 'note',
  body text not null default '' check (char_length(body) <= 500),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'session_log_kind_check') then
    alter table public.session_log drop constraint session_log_kind_check;
  end if;
  alter table public.session_log add constraint session_log_kind_check
    check (kind in ('note', 'weather', 'place', 'reward', 'capture', 'battle', 'roll', 'start', 'pause', 'end'));
end $$;
create index if not exists session_log_lobby_idx on public.session_log (lobby_id, created_at desc);
alter table public.session_log enable row level security;
-- il registro è del Master: «vedi solo tu»
drop policy if exists "registro: lo vede chi è nella lobby" on public.session_log;
drop policy if exists "registro: lo vede il Master" on public.session_log;
create policy "registro: lo vede il Master" on public.session_log for select to authenticated
  using (public.is_gm(lobby_id));
revoke all on public.session_log from public, anon;
grant select on public.session_log to authenticated;

create table if not exists public.lobby_notices (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  kind text not null check (kind in ('ann', 'reward', 'roll', 'session')),
  body text not null default '' check (char_length(body) <= 500),
  -- ricompensa: {money, items:[[id,n]], medals} · tiro pubblico: {dice:[..], successes} · sessione: {no, end}
  payload jsonb not null default '{}'::jsonb check (octet_length(payload::text) <= 4000),
  targets uuid[], -- null = tutti i giocatori della lobby
  open boolean not null default true,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists lobby_notices_idx on public.lobby_notices (lobby_id, created_at desc);
alter table public.lobby_notices enable row level security;
drop policy if exists "avvisi: li vede il destinatario o il Narratore" on public.lobby_notices;
drop policy if exists "avvisi: li vede il destinatario o il Master" on public.lobby_notices;
create policy "avvisi: li vede il destinatario o il Master" on public.lobby_notices for select to authenticated
  using (public.is_gm(lobby_id) or (public.is_member(lobby_id) and (targets is null or auth.uid() = any (targets))));
revoke all on public.lobby_notices from public, anon;
grant select on public.lobby_notices to authenticated;

create table if not exists public.notice_receipts (
  notice_id uuid not null references public.lobby_notices (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  read_at timestamptz,
  claimed_at timestamptz,
  roll jsonb check (roll is null or octet_length(roll::text) <= 1000),
  primary key (notice_id, user_id)
);
alter table public.notice_receipts enable row level security;
drop policy if exists "ricevute: le mie o della mia lobby" on public.notice_receipts;
create policy "ricevute: le mie o della mia lobby" on public.notice_receipts for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from lobby_notices n where n.id = notice_id and public.is_gm(n.lobby_id)));
revoke all on public.notice_receipts from public, anon;
grant select on public.notice_receipts to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lobby_notices') then
    alter publication supabase_realtime add table public.lobby_notices;
  end if;
end $$;

-- numero della sessione in corso (o dell'ultima)
create or replace function public.session_no(l uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((session->>'no')::int, 0) from lobbies where id = l;
$$;

-- una riga nel registro (interna: la usano le funzioni qui sotto)
create or replace function public.write_log(l uuid, k text, b text) returns void
language sql security definer set search_path = public as $$
  insert into session_log (lobby_id, session_no, kind, body) values (l, greatest(session_no(l), 1), k, left(coalesce(b, ''), 500));
$$;

-- il Master scrive nel registro (appunto, cattura, lotta, tiro)
create or replace function public.log_session(l uuid, k text, b text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  if k not in ('note', 'capture', 'battle', 'roll') then raise exception 'voce non valida'; end if;
  if coalesce(trim(b), '') = '' then raise exception 'scrivi qualcosa'; end if;
  perform write_log(l, k, b);
end $$;

-- avviso a tutta la lobby o ad alcuni giocatori; finisce anche nel registro
create or replace function public.send_notice(l uuid, k text, b text, p jsonb, t uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  nid uuid;
  m bigint;
  items jsonb;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  if k not in ('ann', 'reward', 'roll') then raise exception 'avviso non valido'; end if;
  if t is not null and (cardinality(t) = 0 or exists (select 1 from unnest(t) u where not member_of(l, u))) then
    raise exception 'destinatari non validi';
  end if;
  p := coalesce(p, '{}'::jsonb);
  if k = 'reward' then
    m := coalesce((p->>'money')::bigint, 0);
    items := coalesce(p->'items', '[]'::jsonb);
    if m < 0 or m > 1000000 then raise exception 'ricompensa non valida'; end if;
    if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 20 then raise exception 'ricompensa non valida'; end if;
    if coalesce((p->>'medals')::int, 0) not between 0 and 8 then raise exception 'ricompensa non valida'; end if;
    if m = 0 and jsonb_array_length(items) = 0 and coalesce((p->>'medals')::int, 0) = 0 then raise exception 'ricompensa vuota'; end if;
  elsif k = 'ann' and coalesce(trim(b), '') = '' and p->'dice' is null then
    raise exception 'scrivi qualcosa';
  end if;
  -- niente raffiche: al massimo 30 avvisi al minuto per lobby
  if (select count(*) from lobby_notices where lobby_id = l and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'troppi avvisi: aspetta un momento';
  end if;
  insert into lobby_notices (lobby_id, kind, body, payload, targets) values (l, k, coalesce(b, ''), p, t) returning id into nid;
  perform write_log(l, case k when 'reward' then 'reward' when 'roll' then 'roll' else (case when p->'dice' is not null then 'roll' else 'note' end) end,
    case k when 'reward' then 'Ricompensa: ' || coalesce(nullif(b, ''), 'soldi e oggetti') else coalesce(nullif(b, ''), 'Tiro pubblico') end);
  return nid;
end $$;

-- il giocatore segna un avviso: letto, oppure ricompensa ritirata (una volta sola)
create or replace function public.mark_notice(n uuid, what text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  x lobby_notices;
  done int;
begin
  select * into x from lobby_notices where id = n;
  if x.id is null or not is_member(x.lobby_id) or not (x.targets is null or auth.uid() = any (x.targets)) then
    raise exception 'avviso non tuo';
  end if;
  insert into notice_receipts (notice_id, user_id) values (n, auth.uid()) on conflict do nothing;
  if what = 'read' then
    update notice_receipts set read_at = coalesce(read_at, now()) where notice_id = n and user_id = auth.uid();
    return true;
  elsif what = 'claim' and x.kind = 'reward' then
    -- true solo la prima volta: il telefono aggiunge soldi e oggetti solo se ha ritirato davvero
    update notice_receipts set claimed_at = now(), read_at = coalesce(read_at, now())
    where notice_id = n and user_id = auth.uid() and claimed_at is null;
    get diagnostics done = row_count;
    return done = 1;
  end if;
  raise exception 'azione non valida';
end $$;

-- avvisi della lobby (gli ultimi 40) con la mia ricevuta; per il Master quanti hanno letto e ritirato
create or replace function public.lobby_feed(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'at') desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', n.id, 'kind', n.kind, 'body', n.body, 'payload', n.payload, 'at', n.created_at,
      'all', n.targets is null, 'targets', coalesce(to_jsonb(n.targets), '[]'::jsonb),
      'read', r.read_at is not null, 'claimed', r.claimed_at is not null,
      'reads', case when is_gm(l) then (select count(*) from notice_receipts z where z.notice_id = n.id and z.read_at is not null) else null end,
      'claims', case when is_gm(l) then (select count(*) from notice_receipts z where z.notice_id = n.id and z.claimed_at is not null) else null end
    ) x
    from lobby_notices n
    left join notice_receipts r on r.notice_id = n.id and r.user_id = auth.uid()
    where n.lobby_id = l and (is_gm(l) or (is_member(l) and (n.targets is null or auth.uid() = any (n.targets))))
    order by n.created_at desc
    limit 40
  ) q;
$$;

-- registro della sessione in corso (o dell'ultima), solo per il Master
create or replace function public.session_log_of(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_gm(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('kind', kind, 'body', body, 'at', created_at) order by created_at desc)
    from (select * from session_log where lobby_id = l and session_no = greatest(session_no(l), 1) order by created_at desc limit 60) s
  ), '[]'::jsonb) end;
$$;

-- apre la sessione successiva (con meteo e luogo)
create or replace function public.start_session(l uuid, wx text, place text) returns int
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
  n int;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  select session into s from lobbies where id = l;
  if coalesce((s->>'active')::boolean, false) then raise exception 'la sessione è già aperta'; end if;
  n := coalesce((s->>'no')::int, 0) + 1;
  update lobbies set session = jsonb_build_object(
    'no', n, 'active', true, 'paused', false, 'started_at', now(), 'elapsed', 0,
    'wx', left(coalesce(wx, ''), 30), 'place', left(coalesce(place, ''), 40), 'last', s->'last')
  where id = l;
  perform write_log(l, 'start', 'Sessione ' || n || ' iniziata.');
  insert into lobby_notices (lobby_id, kind, body, payload) values (l, 'session', 'Sessione ' || n || ' iniziata', jsonb_build_object('no', n));
  return n;
end $$;

-- pausa o ripresa: il tempo in pausa non conta
create or replace function public.pause_session(l uuid, on_pause boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  select session into s from lobbies where id = l;
  if not coalesce((s->>'active')::boolean, false) then raise exception 'nessuna sessione aperta'; end if;
  if coalesce((s->>'paused')::boolean, false) = on_pause then return; end if;
  if on_pause then
    s := s || jsonb_build_object('paused', true, 'elapsed', coalesce((s->>'elapsed')::numeric, 0) + extract(epoch from now() - (s->>'started_at')::timestamptz));
  else
    s := s || jsonb_build_object('paused', false, 'started_at', now());
  end if;
  update lobbies set session = s where id = l;
  perform write_log(l, 'pause', case when on_pause then 'Sessione in pausa.' else 'Sessione ripresa.' end);
end $$;

-- meteo e luogo (valgono per tutti)
create or replace function public.set_scene(l uuid, wx text, place text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  select session into s from lobbies where id = l;
  if wx is not null and wx is distinct from s->>'wx' then
    s := s || jsonb_build_object('wx', left(wx, 30));
    perform write_log(l, 'weather', 'Meteo: ' || left(wx, 30) || '.');
  end if;
  if place is not null and place is distinct from s->>'place' then
    s := s || jsonb_build_object('place', left(place, 40));
    perform write_log(l, 'place', 'Luogo: ' || left(place, 40) || '.');
  end if;
  update lobbies set session = s where id = l;
end $$;

-- chiude la sessione: riepilogo (durata, tiri, catture, momenti) dal registro, uguale per tutti
create or replace function public.end_session(l uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
  n int;
  dur numeric;
  sm jsonb;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  select session into s from lobbies where id = l;
  if not coalesce((s->>'active')::boolean, false) then raise exception 'nessuna sessione aperta'; end if;
  n := (s->>'no')::int;
  dur := coalesce((s->>'elapsed')::numeric, 0)
    + case when coalesce((s->>'paused')::boolean, false) then 0 else extract(epoch from now() - (s->>'started_at')::timestamptz) end;
  sm := jsonb_build_object(
    'no', n,
    'dur', round(dur),
    'ended_at', now(),
    'rolls', (select count(*) from session_log where lobby_id = l and session_no = n and kind = 'roll'),
    'captures', (select count(*) from session_log where lobby_id = l and session_no = n and kind = 'capture'),
    'rewards', (select count(*) from session_log where lobby_id = l and session_no = n and kind = 'reward'),
    'moments', coalesce((
      select jsonb_agg(body order by created_at) from (
        select body, created_at from session_log
        where lobby_id = l and session_no = n and kind in ('note', 'capture', 'battle', 'reward')
        order by created_at desc limit 6) m), '[]'::jsonb));
  perform write_log(l, 'end', 'Sessione ' || n || ' conclusa.');
  update lobbies set session = jsonb_build_object('no', n, 'active', false, 'wx', s->'wx', 'place', s->'place', 'last', sm) where id = l;
  insert into lobby_notices (lobby_id, kind, body, payload) values (l, 'session', 'Sessione ' || n || ' conclusa', jsonb_build_object('no', n, 'end', true));
  return sm;
end $$;

-- le lobby di cui faccio parte: membri, regole d'ingresso, richieste (Master) e sessione
create or replace function public.my_lobbies() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'name', l.name, 'code', l.code, 'role', m.role, 'owner', l.owner,
    'locked', l.locked, 'max_players', l.max_players, 'require_approval', l.require_approval,
    'session', l.session,
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object('id', mm.user_id, 'role', mm.role, 'name', coalesce(p.nickname, p.display_name, '')) order by mm.joined_at), '[]'::jsonb)
      from lobby_members mm left join profiles p on p.id = mm.user_id
      where mm.lobby_id = l.id),
    'requests', case when m.role = 'gm' then (
      select coalesce(jsonb_agg(jsonb_build_object('id', j.user_id, 'name', coalesce(p.nickname, p.display_name, ''), 'at', j.created_at) order by j.created_at), '[]'::jsonb)
      from join_requests j left join profiles p on p.id = j.user_id
      where j.lobby_id = l.id and j.status = 'pending') else '[]'::jsonb end
  ) order by l.created_at), '[]'::jsonb)
  from lobby_members m join lobbies l on l.id = m.lobby_id
  where m.user_id = auth.uid();
$$;

revoke all on function public.session_no(uuid) from public, anon, authenticated;
revoke all on function public.write_log(uuid, text, text) from public, anon, authenticated;
revoke all on function public.log_session(uuid, text, text) from public, anon;
revoke all on function public.send_notice(uuid, text, text, jsonb, uuid[]) from public, anon;
revoke all on function public.mark_notice(uuid, text) from public, anon;
revoke all on function public.lobby_feed(uuid) from public, anon;
revoke all on function public.session_log_of(uuid) from public, anon;
revoke all on function public.start_session(uuid, text, text) from public, anon;
revoke all on function public.pause_session(uuid, boolean) from public, anon;
revoke all on function public.set_scene(uuid, text, text) from public, anon;
revoke all on function public.end_session(uuid) from public, anon;
revoke all on function public.my_lobbies() from public, anon;
grant execute on function public.log_session(uuid, text, text) to authenticated;
grant execute on function public.send_notice(uuid, text, text, jsonb, uuid[]) to authenticated;
grant execute on function public.mark_notice(uuid, text) to authenticated;
grant execute on function public.lobby_feed(uuid) to authenticated;
grant execute on function public.session_log_of(uuid) to authenticated;
grant execute on function public.start_session(uuid, text, text) to authenticated;
grant execute on function public.pause_session(uuid, boolean) to authenticated;
grant execute on function public.set_scene(uuid, text, text) to authenticated;
grant execute on function public.end_session(uuid) to authenticated;
grant execute on function public.my_lobbies() to authenticated;
