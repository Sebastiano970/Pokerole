-- =====================================================================
-- Fase 4.1–4.2 · Ingressi nella lobby (Pokérole 4)
-- Da eseguire UNA volta sul database attuale (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   lobbies.locked            : lobby chiusa, il codice non fa entrare (si può solo chiedere)
--   lobbies.max_players       : quanti giocatori al massimo (Master escluso), da 1 a 12
--   lobbies.require_approval  : ogni ingresso col codice va approvato dal Master
--   join_requests             : richieste d'ingresso (in attesa, accettate, rifiutate)
--   join_lobby                : ora rispetta chiusura, posti e approvazione
--   peek_lobby / request_join / answer_join / drop_request / my_requests / set_lobby_rules
--   my_lobbies                : in più le regole d'ingresso e, per il Master, le richieste in attesa
-- =====================================================================

alter table public.lobbies add column if not exists locked boolean not null default false;
alter table public.lobbies add column if not exists max_players int not null default 6;
alter table public.lobbies add column if not exists require_approval boolean not null default false;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lobbies_max_players_check') then
    alter table public.lobbies add constraint lobbies_max_players_check check (max_players between 1 and 12);
  end if;
end $$;

create table if not exists public.join_requests (
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  primary key (lobby_id, user_id)
);
create index if not exists join_requests_user_idx on public.join_requests (user_id);
alter table public.join_requests enable row level security;
-- si leggono le proprie richieste e quelle delle lobby di cui sei Master; si scrive solo con le funzioni qui sotto
drop policy if exists "richieste: le mie o della mia lobby" on public.join_requests;
create policy "richieste: le mie o della mia lobby" on public.join_requests for select to authenticated
  using (user_id = auth.uid() or public.is_gm(lobby_id));
revoke all on public.join_requests from public, anon;
grant select on public.join_requests to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'join_requests') then
    alter publication supabase_realtime add table public.join_requests;
  end if;
end $$;

-- quanti giocatori (Master escluso)
create or replace function public.lobby_players(l uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from lobby_members where lobby_id = l and role <> 'gm';
$$;

-- nickname del Master di una lobby (per «Richiesta inviata a …»)
create or replace function public.lobby_master_nick(l uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(p.nickname, p.display_name, '') from lobbies x left join profiles p on p.id = x.owner where x.id = l;
$$;

-- entra con il codice: rispetta chiusura, approvazione e posti.
-- Gli errori hanno un testo fisso che l'app riconosce: «lobby chiusa», «serve l'approvazione», «lobby piena».
create or replace function public.join_lobby(lobby_code text) returns public.lobbies
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  select * into r from lobbies where code = upper(trim(lobby_code));
  if r.id is null then raise exception 'codice non valido'; end if;
  -- chi è già dentro rientra sempre
  if exists (select 1 from lobby_members where lobby_id = r.id and user_id = auth.uid()) then return r; end if;
  -- richiesta già accettata: si entra
  if not exists (select 1 from join_requests where lobby_id = r.id and user_id = auth.uid() and status = 'accepted') then
    if r.locked then raise exception 'lobby chiusa'; end if;
    if r.require_approval then raise exception 'serve l''approvazione'; end if;
  end if;
  if lobby_players(r.id) >= r.max_players then raise exception 'lobby piena'; end if;
  insert into lobby_members (lobby_id, user_id, role) values (r.id, auth.uid(), 'player') on conflict do nothing;
  delete from join_requests where lobby_id = r.id and user_id = auth.uid();
  return r;
end $$;

-- chiede di entrare in una lobby chiusa o con approvazione
create or replace function public.request_join(lobby_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  select * into r from lobbies where code = upper(trim(lobby_code));
  if r.id is null then raise exception 'codice non valido'; end if;
  if exists (select 1 from lobby_members where lobby_id = r.id and user_id = auth.uid()) then
    return jsonb_build_object('status', 'gia_dentro', 'lobby', r.id, 'name', r.name);
  end if;
  -- niente richieste a pioggia: al massimo 5 in attesa per persona
  if (select count(*) from join_requests where user_id = auth.uid() and status = 'pending' and lobby_id <> r.id) >= 5 then
    raise exception 'troppe richieste in attesa';
  end if;
  insert into join_requests (lobby_id, user_id) values (r.id, auth.uid())
    on conflict (lobby_id, user_id) do update set status = 'pending', created_at = now(), answered_at = null
    where join_requests.status <> 'pending';
  return jsonb_build_object('status', 'inviata', 'lobby', r.id, 'name', r.name, 'master', lobby_master_nick(r.id));
end $$;

-- il Master accetta o rifiuta
create or replace function public.answer_join(l uuid, u uuid, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  mx int;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  if not exists (select 1 from join_requests where lobby_id = l and user_id = u and status = 'pending') then
    raise exception 'richiesta non più valida';
  end if;
  if ok then
    select max_players into mx from lobbies where id = l;
    if lobby_players(l) >= mx then raise exception 'lobby piena'; end if;
    insert into lobby_members (lobby_id, user_id, role) values (l, u, 'player') on conflict do nothing;
  end if;
  update join_requests set status = case when ok then 'accepted' else 'declined' end, answered_at = now()
  where lobby_id = l and user_id = u;
end $$;

-- il giocatore annulla una richiesta o toglie la risposta già vista
create or replace function public.drop_request(l uuid) returns void
language sql security definer set search_path = public as $$
  delete from join_requests where lobby_id = l and user_id = auth.uid();
$$;

-- le mie richieste, con nome della lobby e del Master (la lobby non la vedo finché non entro)
create or replace function public.my_requests() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'lobby', j.lobby_id, 'name', l.name, 'code', l.code, 'status', j.status,
    'master', lobby_master_nick(l.id), 'at', coalesce(j.answered_at, j.created_at)
  ) order by j.created_at), '[]'::jsonb)
  from join_requests j join lobbies l on l.id = j.lobby_id
  where j.user_id = auth.uid();
$$;

-- anteprima dal codice (prima di entrare): nome, Master, posti, se è chiusa o serve l'approvazione
create or replace function public.peek_lobby(lobby_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  select * into r from lobbies where code = upper(trim(lobby_code));
  if r.id is null then raise exception 'codice non valido'; end if;
  return jsonb_build_object(
    'id', r.id, 'name', r.name, 'master', lobby_master_nick(r.id),
    'players', lobby_players(r.id), 'max_players', r.max_players,
    'locked', r.locked, 'require_approval', r.require_approval,
    'member', exists (select 1 from lobby_members where lobby_id = r.id and user_id = auth.uid()),
    'request', (select status from join_requests where lobby_id = r.id and user_id = auth.uid()));
end $$;

-- regole d'ingresso, solo il Master
create or replace function public.set_lobby_rules(l uuid, is_locked boolean, maxp int, approval boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  if maxp is null or maxp < 1 or maxp > 12 then raise exception 'posti da 1 a 12'; end if;
  update lobbies set locked = is_locked, max_players = maxp, require_approval = approval where id = l;
end $$;

-- le lobby di cui faccio parte: membri, regole d'ingresso e (per il Master) richieste in attesa
create or replace function public.my_lobbies() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'name', l.name, 'code', l.code, 'role', m.role, 'owner', l.owner,
    'locked', l.locked, 'max_players', l.max_players, 'require_approval', l.require_approval,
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

revoke all on function public.lobby_players(uuid) from public, anon, authenticated;
revoke all on function public.lobby_master_nick(uuid) from public, anon, authenticated;
revoke all on function public.join_lobby(text) from public, anon;
revoke all on function public.request_join(text) from public, anon;
revoke all on function public.peek_lobby(text) from public, anon;
revoke all on function public.answer_join(uuid, uuid, boolean) from public, anon;
revoke all on function public.drop_request(uuid) from public, anon;
revoke all on function public.my_requests() from public, anon;
revoke all on function public.set_lobby_rules(uuid, boolean, int, boolean) from public, anon;
revoke all on function public.my_lobbies() from public, anon;
grant execute on function public.join_lobby(text) to authenticated;
grant execute on function public.request_join(text) to authenticated;
grant execute on function public.peek_lobby(text) to authenticated;
grant execute on function public.answer_join(uuid, uuid, boolean) to authenticated;
grant execute on function public.drop_request(uuid) to authenticated;
grant execute on function public.my_requests() to authenticated;
grant execute on function public.set_lobby_rules(uuid, boolean, int, boolean) to authenticated;
grant execute on function public.my_lobbies() to authenticated;
