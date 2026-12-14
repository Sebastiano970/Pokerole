-- =====================================================================
-- Pokérole: TUTTO il database in un solo file.
-- Per un progetto Supabase NUOVO: SQL Editor -> New query -> incolla tutto -> Run.
-- Si può rieseguire senza problemi (crea solo quello che manca, aggiorna le funzioni).
--
-- Contiene, in ordine: tabelle e regole di accesso, lobby (entra, esci, togli, chiudi),
-- consegna di Pokémon e allenatori, nickname, foto dei personaggi, scambi tra giocatori.
-- I file separati (schema.sql, lobby.sql, …) restano solo come storico.
-- =====================================================================


-- ---------------------------------------------------------------------
-- da schema.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Pokérole: database del cloud (Supabase)
-- Da incollare UNA volta in: SQL Editor -> New query -> Run.
-- Si può rieseguire: crea solo quello che manca.
--
-- Cosa crea:
--   profiles       nome visibile di ogni utente
--   lobbies        le campagne (lobby) con il loro codice d'invito
--   lobby_members  chi è in quale lobby e con che ruolo (gm = Narratore, player = giocatore)
--   trainers       le schede degli allenatori (i dati restano in JSON come nell'app)
--   sheets         le schede dei Pokémon
-- Regole di accesso (RLS):
--   ognuno legge e modifica solo le proprie schede;
--   il Narratore di una lobby vede e può modificare le schede di quella lobby, e di nessun'altra.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- tabelle ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.lobbies (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Nuova campagna',
  code text not null unique,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.lobby_members (
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'player' check (role in ('gm', 'player')),
  joined_at timestamptz not null default now(),
  primary key (lobby_id, user_id)
);

create table if not exists public.trainers (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  lobby_id uuid references public.lobbies (id) on delete set null,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

create table if not exists public.sheets (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  trainer_id text,
  lobby_id uuid references public.lobbies (id) on delete set null,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

create index if not exists sheets_lobby_idx on public.sheets (lobby_id);
create index if not exists trainers_lobby_idx on public.trainers (lobby_id);
create index if not exists members_user_idx on public.lobby_members (user_id);

-- ---------- funzioni di supporto (girano con i permessi del database, così le regole non si richiamano a vicenda) ----------
create or replace function public.is_member(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lobby_members where lobby_id = l and user_id = auth.uid());
$$;

create or replace function public.is_gm(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lobby_members where lobby_id = l and user_id = auth.uid() and role = 'gm');
$$;

-- aggiorna da solo la data di modifica
create or replace function public.touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trainers_touch on public.trainers;
create trigger trainers_touch before update on public.trainers for each row execute function public.touch();
drop trigger if exists sheets_touch on public.sheets;
create trigger sheets_touch before update on public.sheets for each row execute function public.touch();

-- profilo creato in automatico alla registrazione
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- crea una lobby con un codice tipo KTO-7F3Q; chi la crea ne è il Narratore
create or replace function public.create_lobby(lobby_name text) returns public.lobbies
language plpgsql security definer set search_path = public as $$
declare
  c text;
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  loop
    c := upper(substr(regexp_replace(coalesce(nullif(lobby_name, ''), 'POK'), '[^A-Za-z]', '', 'g') || 'POK', 1, 3))
         || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
    exit when not exists (select 1 from lobbies where code = c);
  end loop;
  insert into lobbies (name, code, owner) values (coalesce(nullif(lobby_name, ''), 'Nuova campagna'), c, auth.uid()) returning * into r;
  insert into lobby_members (lobby_id, user_id, role) values (r.id, auth.uid(), 'gm');
  return r;
end $$;

-- entra in una lobby con il codice (come giocatore)
create or replace function public.join_lobby(lobby_code text) returns public.lobbies
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  select * into r from lobbies where code = upper(trim(lobby_code));
  if r.id is null then raise exception 'codice non valido'; end if;
  insert into lobby_members (lobby_id, user_id, role) values (r.id, auth.uid(), 'player') on conflict do nothing;
  return r;
end $$;

-- il Narratore rigenera il codice (se è finito in mano sbagliata)
create or replace function public.new_lobby_code(l uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  c text;
begin
  if not is_gm(l) then raise exception 'solo il Narratore'; end if;
  loop
    c := (select upper(substr(code, 1, 3)) from lobbies where id = l) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
    exit when not exists (select 1 from lobbies where code = c);
  end loop;
  update lobbies set code = c where id = l;
  return c;
end $$;

-- per il "ping" che tiene sveglio il progetto gratuito
create or replace function public.ping() returns timestamptz
language sql stable as $$ select now() $$;

-- ---------- regole di accesso ----------
alter table public.profiles enable row level security;
alter table public.lobbies enable row level security;
alter table public.lobby_members enable row level security;
alter table public.trainers enable row level security;
alter table public.sheets enable row level security;

drop policy if exists "profili: io e chi è nelle mie lobby" on public.profiles;
create policy "profili: io e chi è nelle mie lobby" on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from lobby_members a join lobby_members b on a.lobby_id = b.lobby_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
drop policy if exists "profili: modifico il mio" on public.profiles;
create policy "profili: modifico il mio" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "lobby: le vedo se ne faccio parte" on public.lobbies;
create policy "lobby: le vedo se ne faccio parte" on public.lobbies for select to authenticated
  using (public.is_member(id));
drop policy if exists "lobby: il Narratore la modifica" on public.lobbies;
create policy "lobby: il Narratore la modifica" on public.lobbies for update to authenticated
  using (public.is_gm(id)) with check (public.is_gm(id));
drop policy if exists "lobby: il proprietario la cancella" on public.lobbies;
create policy "lobby: il proprietario la cancella" on public.lobbies for delete to authenticated
  using (owner = auth.uid());

drop policy if exists "membri: vedo quelli delle mie lobby" on public.lobby_members;
create policy "membri: vedo quelli delle mie lobby" on public.lobby_members for select to authenticated
  using (public.is_member(lobby_id));
drop policy if exists "membri: esco io o mi toglie il Narratore" on public.lobby_members;
create policy "membri: esco io o mi toglie il Narratore" on public.lobby_members for delete to authenticated
  using (user_id = auth.uid() or public.is_gm(lobby_id));
drop policy if exists "membri: il Narratore cambia i ruoli" on public.lobby_members;
create policy "membri: il Narratore cambia i ruoli" on public.lobby_members for update to authenticated
  using (public.is_gm(lobby_id)) with check (public.is_gm(lobby_id));

drop policy if exists "allenatori: i miei" on public.trainers;
create policy "allenatori: i miei" on public.trainers for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and (lobby_id is null or public.is_member(lobby_id)));
drop policy if exists "allenatori: il Narratore vede la sua lobby" on public.trainers;
create policy "allenatori: il Narratore vede la sua lobby" on public.trainers for select to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id));
drop policy if exists "allenatori: il Narratore modifica la sua lobby" on public.trainers;
create policy "allenatori: il Narratore modifica la sua lobby" on public.trainers for update to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id)) with check (lobby_id is not null and public.is_gm(lobby_id));

drop policy if exists "schede: le mie" on public.sheets;
create policy "schede: le mie" on public.sheets for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and (lobby_id is null or public.is_member(lobby_id)));
drop policy if exists "schede: il Narratore vede la sua lobby" on public.sheets;
create policy "schede: il Narratore vede la sua lobby" on public.sheets for select to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id));
drop policy if exists "schede: il Narratore modifica la sua lobby" on public.sheets;
create policy "schede: il Narratore modifica la sua lobby" on public.sheets for update to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id)) with check (lobby_id is not null and public.is_gm(lobby_id));

-- ---------- chi può usare cosa (le tabelle non sono esposte in automatico) ----------
grant usage on schema public to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, update, delete on public.lobbies to authenticated;
grant select, update, delete on public.lobby_members to authenticated;
grant select, insert, update, delete on public.trainers to authenticated;
grant select, insert, update, delete on public.sheets to authenticated;
revoke all on function public.create_lobby(text) from public, anon;
revoke all on function public.join_lobby(text) from public, anon;
revoke all on function public.new_lobby_code(uuid) from public, anon;
grant execute on function public.create_lobby(text) to authenticated;
grant execute on function public.join_lobby(text) to authenticated;
grant execute on function public.new_lobby_code(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_gm(uuid) to authenticated;
grant execute on function public.ping() to anon, authenticated;

-- aggiornamenti in tempo reale (per il pannello del Narratore)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'sheets') then
    alter publication supabase_realtime add table public.sheets;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'trainers') then
    alter publication supabase_realtime add table public.trainers;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- da lobby.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Pokérole: lobby (seconda parte). Da incollare UNA volta in: SQL Editor -> New query -> Run.
-- Si può rieseguire senza problemi.
--
-- Aggiunge:
--   my_lobbies()        le lobby di cui fai parte, con ruolo, codice e membri (nomi)
--   leave_lobby(l)      il giocatore esce: i suoi allenatori e Pokémon tornano privati
--   kick_member(l, u)   il Narratore toglie un giocatore (stesso effetto)
--   close_lobby(l)      il Narratore chiude la lobby: tutti tornano privati
-- E rende più severe le regole: il Narratore vede le schede di un giocatore
-- solo finché quel giocatore fa ancora parte della lobby.
-- =====================================================================

create or replace function public.member_of(l uuid, u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lobby_members where lobby_id = l and user_id = u);
$$;

-- le lobby di cui faccio parte, con i membri
create or replace function public.my_lobbies() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'name', l.name, 'code', l.code, 'role', m.role, 'owner', l.owner,
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object('id', mm.user_id, 'role', mm.role, 'name', coalesce(p.display_name, '')) order by mm.joined_at), '[]'::jsonb)
      from lobby_members mm left join profiles p on p.id = mm.user_id
      where mm.lobby_id = l.id)
  ) order by l.created_at), '[]'::jsonb)
  from lobby_members m join lobbies l on l.id = m.lobby_id
  where m.user_id = auth.uid();
$$;

-- il giocatore esce dalla lobby
create or replace function public.leave_lobby(l uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if exists (select 1 from lobbies where id = l and owner = auth.uid()) then
    raise exception 'il Narratore non esce: chiude la lobby';
  end if;
  update trainers set lobby_id = null where owner = auth.uid() and lobby_id = l;
  update sheets set lobby_id = null where owner = auth.uid() and lobby_id = l;
  delete from lobby_members where lobby_id = l and user_id = auth.uid();
end $$;

-- il Narratore toglie un giocatore
create or replace function public.kick_member(l uuid, u uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_gm(l) then raise exception 'solo il Narratore'; end if;
  if exists (select 1 from lobbies where id = l and owner = u) then raise exception 'il Narratore non si può togliere'; end if;
  update trainers set lobby_id = null where owner = u and lobby_id = l;
  update sheets set lobby_id = null where owner = u and lobby_id = l;
  delete from lobby_members where lobby_id = l and user_id = u;
end $$;

-- il Narratore chiude la lobby
create or replace function public.close_lobby(l uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from lobbies where id = l and owner = auth.uid()) then raise exception 'solo chi ha creato la lobby può chiuderla'; end if;
  update trainers set lobby_id = null where lobby_id = l;
  update sheets set lobby_id = null where lobby_id = l;
  delete from lobbies where id = l;
end $$;

-- regole più severe: il Narratore vede (e modifica) solo le schede di chi è ancora nella lobby
drop policy if exists "allenatori: il Narratore vede la sua lobby" on public.trainers;
create policy "allenatori: il Narratore vede la sua lobby" on public.trainers for select to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id) and public.member_of(lobby_id, owner));
drop policy if exists "allenatori: il Narratore modifica la sua lobby" on public.trainers;
create policy "allenatori: il Narratore modifica la sua lobby" on public.trainers for update to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id) and public.member_of(lobby_id, owner))
  with check (lobby_id is not null and public.is_gm(lobby_id) and public.member_of(lobby_id, owner));
drop policy if exists "schede: il Narratore vede la sua lobby" on public.sheets;
create policy "schede: il Narratore vede la sua lobby" on public.sheets for select to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id) and public.member_of(lobby_id, owner));
drop policy if exists "schede: il Narratore modifica la sua lobby" on public.sheets;
create policy "schede: il Narratore modifica la sua lobby" on public.sheets for update to authenticated
  using (lobby_id is not null and public.is_gm(lobby_id) and public.member_of(lobby_id, owner))
  with check (lobby_id is not null and public.is_gm(lobby_id) and public.member_of(lobby_id, owner));

-- permessi
revoke all on function public.member_of(uuid, uuid) from public, anon;
revoke all on function public.my_lobbies() from public, anon;
revoke all on function public.leave_lobby(uuid) from public, anon;
revoke all on function public.kick_member(uuid, uuid) from public, anon;
revoke all on function public.close_lobby(uuid) from public, anon;
grant execute on function public.member_of(uuid, uuid) to authenticated;
grant execute on function public.my_lobbies() to authenticated;
grant execute on function public.leave_lobby(uuid) to authenticated;
grant execute on function public.kick_member(uuid, uuid) to authenticated;
grant execute on function public.close_lobby(uuid) to authenticated;


-- ---------------------------------------------------------------------
-- da consegna.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Pokérole: consegna di Pokémon e allenatori dal Narratore ai giocatori.
-- Da incollare UNA volta in: SQL Editor -> New query -> Run. Si può rieseguire.
--
--   give_sheet(l, to_user, to_trainer, sheet)   il Narratore dà un Pokémon a un allenatore di un giocatore
--   give_trainer(l, to_user, trainer)           il Narratore dà un allenatore a un giocatore (entra già nella lobby)
-- Il database controlla che chi consegna sia il Narratore della lobby e che il giocatore ne faccia parte.
-- =====================================================================

create or replace function public.give_sheet(l uuid, to_user uuid, to_trainer text, sheet jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  nid text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
begin
  if not is_gm(l) then raise exception 'solo il Narratore'; end if;
  if not member_of(l, to_user) then raise exception 'il giocatore non è nella lobby'; end if;
  if octet_length(sheet::text) > 300000 then raise exception 'scheda troppo grande'; end if;
  if not exists (select 1 from trainers where owner = to_user and id = to_trainer and lobby_id = l and not deleted) then
    raise exception 'questo allenatore non è più nella lobby';
  end if;
  insert into sheets (owner, id, trainer_id, lobby_id, data)
  values (to_user, nid, to_trainer, l,
          (sheet - '_lobby' - '_pos') || jsonb_build_object('id', nid, 'owner', to_trainer, 'team', false, 'wild', false, '_pos', 1000000000, '_lobby', l::text));
  return nid;
end $$;

create or replace function public.give_trainer(l uuid, to_user uuid, trainer jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  nid text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
begin
  if not is_gm(l) then raise exception 'solo il Narratore'; end if;
  if not member_of(l, to_user) then raise exception 'il giocatore non è nella lobby'; end if;
  if octet_length(trainer::text) > 300000 then raise exception 'allenatore troppo grande'; end if;
  insert into trainers (owner, id, lobby_id, data)
  values (to_user, nid, l, (trainer - '_pos') || jsonb_build_object('id', nid, 'lobby', l::text, '_pos', 1000000000));
  return nid;
end $$;

revoke all on function public.give_sheet(uuid, uuid, text, jsonb) from public, anon;
revoke all on function public.give_trainer(uuid, uuid, jsonb) from public, anon;
grant execute on function public.give_sheet(uuid, uuid, text, jsonb) to authenticated;
grant execute on function public.give_trainer(uuid, uuid, jsonb) to authenticated;


-- ---------------------------------------------------------------------
-- da nickname.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Pokérole: nickname degli utenti. Da incollare UNA volta in: SQL Editor -> New query -> Run.
-- Si può rieseguire.
--
-- Ogni utente ha un nickname unico (maiuscole e minuscole contano come uguali),
-- da 3 a 20 caratteri: lettere, numeri, _ . -
-- Chi ha già un account lo sceglie al prossimo accesso; si può cambiare quando si vuole.
-- Nelle lobby si vede il nickname.
-- =====================================================================

alter table public.profiles add column if not exists nickname text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_nickname_format') then
    alter table public.profiles add constraint profiles_nickname_format check (nickname is null or nickname ~ '^[A-Za-z0-9_.-]{3,20}$');
  end if;
end $$;

create unique index if not exists profiles_nickname_unique on public.profiles (lower(nickname));

-- il mio profilo (nickname e nome)
create or replace function public.my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('nickname', nickname, 'name', display_name) from profiles where id = auth.uid()), '{}'::jsonb);
$$;

-- sceglie o cambia il nickname
create or replace function public.set_nickname(nick text) returns text
language plpgsql security definer set search_path = public as $$
declare
  n text := trim(nick);
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if n !~ '^[A-Za-z0-9_.-]{3,20}$' then
    raise exception 'nickname non valido: da 3 a 20 caratteri, solo lettere, numeri, _ . -';
  end if;
  if exists (select 1 from profiles where lower(nickname) = lower(n) and id <> auth.uid()) then
    raise exception 'nickname già in uso';
  end if;
  insert into profiles (id, display_name, nickname) values (auth.uid(), n, n)
  on conflict (id) do update set nickname = excluded.nickname;
  return n;
exception when unique_violation then
  raise exception 'nickname già in uso';
end $$;

-- nelle lobby si vede il nickname (o il nome, per chi non l'ha ancora scelto)
create or replace function public.my_lobbies() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'name', l.name, 'code', l.code, 'role', m.role, 'owner', l.owner,
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object('id', mm.user_id, 'role', mm.role, 'name', coalesce(p.nickname, p.display_name, '')) order by mm.joined_at), '[]'::jsonb)
      from lobby_members mm left join profiles p on p.id = mm.user_id
      where mm.lobby_id = l.id)
  ) order by l.created_at), '[]'::jsonb)
  from lobby_members m join lobbies l on l.id = m.lobby_id
  where m.user_id = auth.uid();
$$;

revoke all on function public.my_profile() from public, anon;
revoke all on function public.set_nickname(text) from public, anon;
grant execute on function public.my_profile() to authenticated;
grant execute on function public.set_nickname(text) to authenticated;


-- ---------------------------------------------------------------------
-- da foto.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Pokérole: foto dei personaggi. Da incollare UNA volta in: SQL Editor -> New query -> Run.
-- Si può rieseguire.
--
--   photos         le foto (ridotte e compresse dall'app, ~100 KB l'una), salvate una volta sola
--   lobby_roster   per ogni lobby: chi c'è, con il nome e la foto dell'allenatore che porta
-- Una foto la vedono il suo proprietario e chi è in una lobby con lui.
-- =====================================================================

create table if not exists public.photos (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data text not null,
  created_at timestamptz not null default now(),
  primary key (owner, id),
  constraint photos_size check (octet_length(data) < 600000)
);
create index if not exists photos_id_idx on public.photos (id);

-- "siamo in una lobby insieme?"
create or replace function public.shares_lobby(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select u = auth.uid() or exists (
    select 1 from lobby_members a join lobby_members b on a.lobby_id = b.lobby_id
    where a.user_id = auth.uid() and b.user_id = u);
$$;

alter table public.photos enable row level security;
drop policy if exists "foto: le mie" on public.photos;
create policy "foto: le mie" on public.photos for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "foto: di chi gioca con me" on public.photos;
create policy "foto: di chi gioca con me" on public.photos for select to authenticated
  using (public.shares_lobby(owner));

-- chi c'è nella lobby, con l'allenatore che porta (nome e foto), per tutti i membri
create or replace function public.lobby_roster(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_member(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'user', m.user_id, 'role', m.role, 'nick', coalesce(p.nickname, p.display_name, ''),
      'trainers', (
        select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.data ->> 'name', 'photo', t.data -> 'photo')), '[]'::jsonb)
        from trainers t where t.owner = m.user_id and t.lobby_id = l and not t.deleted)
    ) order by m.joined_at)
    from lobby_members m left join profiles p on p.id = m.user_id
    where m.lobby_id = l), '[]'::jsonb) end;
$$;

grant select, insert, update, delete on public.photos to authenticated;
revoke all on function public.shares_lobby(uuid) from public, anon;
revoke all on function public.lobby_roster(uuid) from public, anon;
grant execute on function public.shares_lobby(uuid) to authenticated;
grant execute on function public.lobby_roster(uuid) to authenticated;



-- ---------------------------------------------------------------------
-- da scambi.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Pokérole: scambi di Pokémon tra giocatori della stessa lobby.
-- Da incollare UNA volta in: SQL Editor -> New query -> Run. Si può rieseguire.
--
--   propose_trade(l, to_u, sheet)   offro un mio Pokémon (dell'allenatore che porto nella lobby) a un altro giocatore
--   counter_trade(t, sheet)         chi riceve la proposta sceglie cosa dare in cambio
--   accept_trade(t)                 chi ha proposto conferma: i due Pokémon cambiano proprietario, insieme
--   end_trade(t)                    rifiuta (chi riceve) o annulla (chi propone) uno scambio non ancora fatto
-- Le schede scambiate passano nel Box dell'altro allenatore. Il database controlla che entrambi siano
-- nella lobby e che i Pokémon siano ancora lì; lo scambio avviene tutto insieme o per niente.
-- =====================================================================

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  from_sheet text not null,
  to_sheet text,
  from_snap jsonb not null,
  to_snap jsonb,
  status text not null default 'proposed' check (status in ('proposed', 'countered', 'done', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trades_from_idx on public.trades (from_user);
create index if not exists trades_to_idx on public.trades (to_user);

drop trigger if exists trades_touch on public.trades;
create trigger trades_touch before update on public.trades for each row execute function public.touch();

alter table public.trades enable row level security;
drop policy if exists "scambi: i miei" on public.trades;
create policy "scambi: i miei" on public.trades for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());
-- si scrivono solo con le funzioni qui sotto
grant select on public.trades to authenticated;

-- una scheda scambiata resta cancellata: se un telefono non ancora aggiornato la rimanda, il database
-- non la fa tornare (e cambia la data, così quel telefono la toglie alla prossima sincronizzazione)
create or replace function public.keep_traded() returns trigger
language plpgsql as $$
begin
  if old.deleted and old.data ? '_traded' and not new.deleted then
    new.deleted := true;
    new.data := old.data;
    new.trainer_id := old.trainer_id;
    new.lobby_id := null;
  end if;
  return new;
end $$;
drop trigger if exists sheets_keep_traded on public.sheets;
create trigger sheets_keep_traded before update on public.sheets for each row execute function public.keep_traded();

-- riassunto di una scheda per chi la guarda nello scambio (nome, specie, tipi, rango)
create or replace function public.trade_snap(d jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object('name', d -> 'name', 'species', d -> 'species', 'sk', d -> 'sk', 'types', d -> 'types', 'rank', d -> 'rank', 'gender', d -> 'gender');
$$;

create or replace function public.propose_trade(l uuid, to_u uuid, sheet text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  d jsonb;
  tid uuid;
begin
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  if to_u = auth.uid() or not member_of(l, to_u) then raise exception 'il giocatore non è nella lobby'; end if;
  select data into d from sheets where owner = auth.uid() and id = sheet and lobby_id = l and not deleted and not coalesce((data ->> 'wild')::boolean, false);
  if d is null then raise exception 'pokemon non nel cloud'; end if;
  if exists (select 1 from trades where status in ('proposed', 'countered') and ((from_user = auth.uid() and from_sheet = sheet) or (to_user = auth.uid() and to_sheet = sheet))) then
    raise exception 'pokemon già in uno scambio';
  end if;
  if (select count(*) from trades where from_user = auth.uid() and status in ('proposed', 'countered')) >= 5 then
    raise exception 'troppi scambi aperti';
  end if;
  insert into trades (lobby_id, from_user, to_user, from_sheet, from_snap)
  values (l, auth.uid(), to_u, sheet, trade_snap(d)) returning id into tid;
  return tid;
end $$;

create or replace function public.counter_trade(t uuid, sheet text) returns void
language plpgsql security definer set search_path = public as $$
declare
  r trades;
  d jsonb;
begin
  select * into r from trades where id = t for update;
  if r.id is null or r.to_user <> auth.uid() then raise exception 'scambio non trovato'; end if;
  if r.status <> 'proposed' then raise exception 'scambio non più aperto'; end if;
  select data into d from sheets where owner = auth.uid() and id = sheet and lobby_id = r.lobby_id and not deleted and not coalesce((data ->> 'wild')::boolean, false);
  if d is null then raise exception 'pokemon non nel cloud'; end if;
  if exists (select 1 from trades where id <> t and status in ('proposed', 'countered') and ((from_user = auth.uid() and from_sheet = sheet) or (to_user = auth.uid() and to_sheet = sheet))) then
    raise exception 'pokemon già in uno scambio';
  end if;
  update trades set to_sheet = sheet, to_snap = trade_snap(d), status = 'countered' where id = t;
end $$;

create or replace function public.accept_trade(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r trades;
  a sheets;
  b sheets;
  na text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
  nb text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
  ta text;
  tb text;
begin
  select * into r from trades where id = t for update;
  if r.id is null or r.from_user <> auth.uid() then raise exception 'scambio non trovato'; end if;
  if r.status <> 'countered' then raise exception 'scambio non più aperto'; end if;
  if not member_of(r.lobby_id, r.from_user) or not member_of(r.lobby_id, r.to_user) then
    update trades set status = 'cancelled' where id = t;
    raise exception 'il giocatore non è più nella lobby';
  end if;
  select * into a from sheets where owner = r.from_user and id = r.from_sheet and lobby_id = r.lobby_id and not deleted for update;
  select * into b from sheets where owner = r.to_user and id = r.to_sheet and lobby_id = r.lobby_id and not deleted for update;
  if a.id is null or b.id is null then
    update trades set status = 'cancelled' where id = t;
    raise exception 'pokemon non più disponibile';
  end if;
  -- ognuno riceve il Pokémon nell'allenatore che ha messo in gioco nello scambio
  ta := coalesce(a.trainer_id, a.data ->> 'owner');
  tb := coalesce(b.trainer_id, b.data ->> 'owner');
  insert into sheets (owner, id, trainer_id, lobby_id, data)
  values (r.to_user, na, tb, r.lobby_id,
          (a.data - '_lobby' - '_pos') || jsonb_build_object('id', na, 'owner', tb, 'team', false, 'wild', false, '_pos', 1000000000, '_lobby', r.lobby_id::text));
  insert into sheets (owner, id, trainer_id, lobby_id, data)
  values (r.from_user, nb, ta, r.lobby_id,
          (b.data - '_lobby' - '_pos') || jsonb_build_object('id', nb, 'owner', ta, 'team', false, 'wild', false, '_pos', 1000000000, '_lobby', r.lobby_id::text));
  update sheets set deleted = true, lobby_id = null, data = jsonb_build_object('_traded', t::text)
  where (owner = r.from_user and id = r.from_sheet) or (owner = r.to_user and id = r.to_sheet);
  update trades set status = 'done' where id = t;
  -- gli altri scambi aperti con questi due Pokémon non hanno più senso
  update trades set status = 'cancelled'
  where id <> t and status in ('proposed', 'countered')
    and ((from_user = r.from_user and from_sheet = r.from_sheet) or (to_user = r.from_user and to_sheet = r.from_sheet)
      or (from_user = r.to_user and from_sheet = r.to_sheet) or (to_user = r.to_user and to_sheet = r.to_sheet));
end $$;

create or replace function public.end_trade(t uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update trades set status = case when from_user = auth.uid() then 'cancelled' else 'declined' end
  where id = t and status in ('proposed', 'countered') and (from_user = auth.uid() or to_user = auth.uid());
end $$;

revoke all on function public.propose_trade(uuid, uuid, text) from public, anon;
revoke all on function public.counter_trade(uuid, text) from public, anon;
revoke all on function public.accept_trade(uuid) from public, anon;
revoke all on function public.end_trade(uuid) from public, anon;
grant execute on function public.propose_trade(uuid, uuid, text) to authenticated;
grant execute on function public.counter_trade(uuid, text) to authenticated;
grant execute on function public.accept_trade(uuid) to authenticated;
grant execute on function public.end_trade(uuid) to authenticated;

-- avvisi in tempo reale: la proposta arriva subito, e l'animazione parte insieme sui due telefoni
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'trades') then
    alter publication supabase_realtime add table public.trades;
  end if;
end $$;

-- =====================================================================
-- Pokérole: appunti privati di ogni giocatore (e del Narratore) dentro una lobby.
-- Da incollare UNA volta in: SQL Editor -> New query -> Run. Si può rieseguire.
--
-- Ognuno vede e scrive SOLO i propri appunti: nemmeno il Narratore legge quelli dei giocatori
-- (lo garantisce la regola «solo i miei» sulla tabella, controllata dal database).
-- Così gli appunti seguono l'account su telefono e sito.
--   my_note(l)          i miei appunti di quella lobby (testo e data), null se non ce ne sono
--   save_note(l, txt)   salva i miei appunti (massimo 20.000 caratteri)
-- Se la lobby viene chiusa, i suoi appunti nel cloud si cancellano (sul dispositivo resta la copia).
-- =====================================================================

create table if not exists public.notes (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 20000),
  updated_at timestamptz not null default now(),
  primary key (owner, lobby_id)
);

alter table public.notes enable row level security;
drop policy if exists "appunti: solo i miei" on public.notes;
create policy "appunti: solo i miei" on public.notes for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
revoke all on public.notes from anon;
grant select, insert, update, delete on public.notes to authenticated;

create or replace function public.my_note(l uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object('body', n.body, 'at', n.updated_at) from notes n where n.owner = auth.uid() and n.lobby_id = l;
$$;

create or replace function public.save_note(l uuid, txt text) returns timestamptz
language plpgsql security invoker set search_path = public as $$
declare
  t timestamptz;
begin
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  insert into notes (owner, lobby_id, body) values (auth.uid(), l, coalesce(txt, ''))
  on conflict (owner, lobby_id) do update set body = excluded.body, updated_at = now()
  returning updated_at into t;
  return t;
end $$;

revoke all on function public.my_note(uuid) from public, anon;
revoke all on function public.save_note(uuid, text) from public, anon;
grant execute on function public.my_note(uuid) to authenticated;
grant execute on function public.save_note(uuid, text) to authenticated;


-- ===== Fase 1 · Primo profilo (vedi fase1-profilo.sql) =====
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'onboarded') then
    alter table public.profiles add column onboarded boolean not null default false;
    -- chi usa già l'app (ha scelto un nickname) non rifà il primo profilo
    update public.profiles set onboarded = true where nickname is not null;
  end if;
end $$;

alter table public.profiles add column if not exists avatar text;

-- il mio profilo: nickname, nome, avatar disegnato e primo profilo completato
create or replace function public.my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('nickname', nickname, 'name', display_name, 'avatar', avatar, 'onboarded', onboarded) from profiles where id = auth.uid()),
    jsonb_build_object('onboarded', false)
  );
$$;

-- fine del primo profilo: salva l'avatar disegnato (o nessuno) e segna il profilo come completato
create or replace function public.finish_profile(av text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if av is not null and av !~ '^[0-5]$' then raise exception 'avatar non valido'; end if;
  insert into profiles (id, display_name, avatar, onboarded) values (auth.uid(), '', av, true)
  on conflict (id) do update set avatar = excluded.avatar, onboarded = true;
end $$;

revoke all on function public.finish_profile(text) from public, anon;
grant execute on function public.finish_profile(text) to authenticated;


-- ===== Fase 4.1–4.2 · Ingressi nella lobby (vedi fase4a-ingressi.sql) =====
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


-- ===== Fase 4.3–4.5 · Sessione, registro e poteri del Master (vedi fase4b-sessione.sql) =====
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


-- ===== Fase 4.6–4.9 · Chat della lobby (vedi fase4c-chat.sql) =====
-- =====================================================================
-- Fase 4.6–4.9 · Chat della lobby (Pokérole 4)
-- Da eseguire UNA volta, DOPO fase4b-sessione.sql (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql. Sostituisce chat.sql.
--   messages                  i messaggi: gruppo (to_user e thread_id vuoti), privati a due (to_user),
--                             gruppi segreti (thread_id)
--   chat_threads + membri     gruppi segreti: li leggono solo i loro membri, nemmeno via API gli altri
--   lobbies.gm_reads_private  il Master può leggere le chat private tra giocatori (di base no; i giocatori lo vedono)
--   send_message / chat_since / delete_message / set_gm_reads_private / create_thread / my_threads
-- I messaggi restano per tutta la campagna: si cancellano solo con la lobby (niente pulizia a 30 giorni).
-- =====================================================================

alter table public.lobbies add column if not exists gm_reads_private boolean not null default false;

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 40),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.chat_thread_members (
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (thread_id, user_id)
);
create index if not exists chat_thread_members_user_idx on public.chat_thread_members (user_id);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in ('rp', 'ooc', 'gm', 'dice', 'mon')),
  trainer_id text,
  body text not null default '' check (char_length(body) <= 1000),
  extra jsonb check (extra is null or octet_length(extra::text) <= 4000),
  created_at timestamptz not null default now(),
  constraint messages_not_self check (to_user is null or to_user <> from_user)
);
alter table public.messages add column if not exists thread_id uuid references public.chat_threads (id) on delete cascade;
create index if not exists messages_lobby_time_idx on public.messages (lobby_id, created_at desc);
create index if not exists messages_to_idx on public.messages (to_user, created_at desc);
create index if not exists messages_thread_idx on public.messages (thread_id, created_at desc);

-- sono in questo gruppo segreto?
create or replace function public.in_thread(th uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_thread_members where thread_id = th and user_id = auth.uid());
$$;

-- il Master legge le chat private tra giocatori solo se la lobby lo permette (e i giocatori lo vedono)
create or replace function public.gm_reads(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_gm(l) and coalesce((select gm_reads_private from lobbies where id = l), false);
$$;

-- chi può leggere un messaggio: gruppo = tutti i membri; privato = chi scrive e chi riceve;
-- gruppo segreto = i suoi membri; il Master anche i privati se gm_reads_private. Chi esce non legge più niente.
create or replace function public.can_read_msg(l uuid, f uuid, t uuid, th uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member(l) and (
    (t is null and th is null)
    or (th is null and auth.uid() in (f, t))
    or (th is not null and in_thread(th))
    or gm_reads(l)
  );
$$;

alter table public.messages enable row level security;
drop policy if exists "messaggi: leggo quelli che mi spettano" on public.messages;
create policy "messaggi: leggo quelli che mi spettano" on public.messages for select to authenticated
  using (public.can_read_msg(lobby_id, from_user, to_user, thread_id));
revoke all on public.messages from public, anon;
grant select on public.messages to authenticated;

alter table public.chat_threads enable row level security;
alter table public.chat_thread_members enable row level security;
drop policy if exists "gruppi: li vedono i membri" on public.chat_threads;
create policy "gruppi: li vedono i membri" on public.chat_threads for select to authenticated
  using (public.is_member(lobby_id) and (public.in_thread(id) or public.gm_reads(lobby_id)));
drop policy if exists "membri dei gruppi: li vedono i membri" on public.chat_thread_members;
create policy "membri dei gruppi: li vedono i membri" on public.chat_thread_members for select to authenticated
  using (public.in_thread(thread_id));
revoke all on public.chat_threads from public, anon;
revoke all on public.chat_thread_members from public, anon;
grant select on public.chat_threads to authenticated;
grant select on public.chat_thread_members to authenticated;

-- crea un gruppo segreto con alcune persone della lobby (chi lo crea ne fa parte)
create or replace function public.create_thread(l uuid, title text, members uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  th uuid;
  u uuid;
begin
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  if members is null or cardinality(members) < 1 or cardinality(members) > 12 then raise exception 'scegli da 1 a 12 persone'; end if;
  if exists (select 1 from unnest(members) x where not member_of(l, x)) then raise exception 'qualcuno non è nella lobby'; end if;
  if (select count(*) from chat_threads where lobby_id = l and created_by = auth.uid()) >= 20 then raise exception 'troppi gruppi'; end if;
  insert into chat_threads (lobby_id, title) values (l, left(coalesce(trim(title), ''), 40)) returning id into th;
  insert into chat_thread_members (thread_id, user_id) values (th, auth.uid()) on conflict do nothing;
  foreach u in array members loop
    insert into chat_thread_members (thread_id, user_id) values (th, u) on conflict do nothing;
  end loop;
  return th;
end $$;

-- i gruppi segreti che vedo, con i membri
create or replace function public.my_threads(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'title', t.title, 'by', t.created_by, 'at', t.created_at, 'mine', in_thread(t.id),
    'members', (select coalesce(jsonb_agg(m.user_id), '[]'::jsonb) from chat_thread_members m where m.thread_id = t.id)
  ) order by t.created_at), '[]'::jsonb)
  from chat_threads t
  where t.lobby_id = l and is_member(l) and (in_thread(t.id) or gm_reads(l));
$$;

-- manda un messaggio nel gruppo, a una persona (to_u) o in un gruppo segreto (th)
create or replace function public.send_message(l uuid, kind text, body text, to_u uuid default null,
                                               extra jsonb default null, trainer text default null, th uuid default null)
returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  r messages;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  if kind = 'gm' and not is_gm(l) then raise exception 'solo il Master narra'; end if;
  if to_u is not null and th is not null then raise exception 'destinatario non valido'; end if;
  if to_u is not null and (to_u = auth.uid() or not member_of(l, to_u)) then raise exception 'il destinatario non è nella lobby'; end if;
  if th is not null and not (in_thread(th) and exists (select 1 from chat_threads where id = th and lobby_id = l)) then
    raise exception 'non sei in questo gruppo';
  end if;
  if coalesce(trim(body), '') = '' and extra is null then raise exception 'messaggio vuoto'; end if;
  if (select count(*) from messages where from_user = auth.uid() and created_at > now() - interval '30 seconds') >= 20 then
    raise exception 'stai scrivendo troppo in fretta';
  end if;
  insert into messages (lobby_id, from_user, to_user, thread_id, kind, trainer_id, body, extra)
  values (l, auth.uid(), to_u, th, kind, left(trainer, 60), left(coalesce(body, ''), 1000), extra)
  returning * into r;
  return r;
end $$;
drop function if exists public.send_message(uuid, text, text, uuid, jsonb, text);

-- messaggi più nuovi di «after» che posso leggere (per la copia sul telefono)
create or replace function public.chat_since(l uuid, after timestamptz default '-infinity', n int default 200)
returns setof public.messages
language sql stable security invoker set search_path = public as $$
  select * from messages
  where lobby_id = l and created_at > after
  order by created_at asc
  limit least(greatest(n, 1), 500);
$$;

-- cancella un mio messaggio (il Master anche quelli degli altri nel gruppo)
create or replace function public.delete_message(m bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from messages
  where id = m and (from_user = auth.uid() or (to_user is null and thread_id is null and is_gm(lobby_id)));
end $$;

-- il Master sceglie se leggere le chat private (i giocatori vedono l'avviso)
create or replace function public.set_gm_reads_private(l uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  update lobbies set gm_reads_private = on_ where id = l;
end $$;

-- my_lobbies: in più se il Master legge le chat private
create or replace function public.my_lobbies() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'name', l.name, 'code', l.code, 'role', m.role, 'owner', l.owner,
    'locked', l.locked, 'max_players', l.max_players, 'require_approval', l.require_approval,
    'session', l.session, 'gm_reads_private', l.gm_reads_private,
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

-- chat.sql vecchio: funzione di lettura e pulizia a 30 giorni non servono più
drop policy if exists "messaggi: leggo quelli che mi spettano" on public.messages;
create policy "messaggi: leggo quelli che mi spettano" on public.messages for select to authenticated
  using (public.can_read_msg(lobby_id, from_user, to_user, thread_id));
drop function if exists public.can_read_message(uuid, uuid, uuid);
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'pokerole-pulizia-chat';
  end if;
end $$;

revoke all on function public.in_thread(uuid) from public, anon;
revoke all on function public.gm_reads(uuid) from public, anon;
revoke all on function public.can_read_msg(uuid, uuid, uuid, uuid) from public, anon;
revoke all on function public.create_thread(uuid, text, uuid[]) from public, anon;
revoke all on function public.my_threads(uuid) from public, anon;
revoke all on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) from public, anon;
revoke all on function public.chat_since(uuid, timestamptz, int) from public, anon;
revoke all on function public.delete_message(bigint) from public, anon;
revoke all on function public.set_gm_reads_private(uuid, boolean) from public, anon;
revoke all on function public.my_lobbies() from public, anon;
-- in_thread, gm_reads e can_read_msg servono alle regole di lettura (che girano come l'utente)
grant execute on function public.in_thread(uuid) to authenticated;
grant execute on function public.gm_reads(uuid) to authenticated;
grant execute on function public.can_read_msg(uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.create_thread(uuid, text, uuid[]) to authenticated;
grant execute on function public.my_threads(uuid) to authenticated;
grant execute on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) to authenticated;
grant execute on function public.chat_since(uuid, timestamptz, int) to authenticated;
grant execute on function public.delete_message(bigint) to authenticated;
grant execute on function public.set_gm_reads_private(uuid, boolean) to authenticated;
grant execute on function public.my_lobbies() to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;


-- ===== Fase 7 · Stato dell'app, segnalazioni e codici delle lobby (vedi fase7-sistema.sql) =====
-- =====================================================================
-- Fase 7 · Stato dell'app, segnalazioni e codici delle lobby (Pokérole 4)
-- Da eseguire UNA volta, DOPO fase4c-chat.sql (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   app_status      manutenzione (fino a quando) e versione minima dell'app; lo legge chiunque, lo cambi solo tu
--                   dal pannello di Supabase (Table Editor → app_status)
--   bug_reports     segnalazioni dall'app (codice, ora, versione, dettagli); le scrive chi ha l'account,
--                   le leggi solo tu dal pannello
--   code_attempts   tentativi di codice sbagliati: dopo 5 in un minuto si aspetta un minuto
--   enter_lobby     entra con il codice senza «errori» (così il tentativo sbagliato resta registrato);
--                   join_lobby resta per la versione 3.0
--   peek_lobby / request_join   stesso freno, stesso messaggio per codice inesistente o sbagliato
--   codici nuovi    senza lettere che si confondono (niente 0/O, 1/I): es. NOT-7F3C
-- =====================================================================

-- ---------- stato dell'app ----------
create table if not exists public.app_status (
  id int primary key default 1 check (id = 1),
  maintenance_until timestamptz,
  min_version text not null default '3.0.0',
  message text not null default ''
);
insert into public.app_status (id) values (1) on conflict (id) do nothing;
alter table public.app_status enable row level security;
drop policy if exists "stato: tutti lo leggono" on public.app_status;
create policy "stato: tutti lo leggono" on public.app_status for select to anon, authenticated using (true);
revoke all on public.app_status from public, anon, authenticated;
grant select on public.app_status to anon, authenticated;

-- ---------- segnalazioni ----------
create table if not exists public.bug_reports (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  code text not null default '' check (char_length(code) <= 60),
  details jsonb check (details is null or octet_length(details::text) <= 8000),
  created_at timestamptz not null default now()
);
alter table public.bug_reports enable row level security;
-- nessuna lettura dall'app: si scrive solo con report_bug (che frena le raffiche)
drop policy if exists "segnalazioni: le scrivo io" on public.bug_reports;
revoke all on public.bug_reports from public, anon, authenticated;

create or replace function public.report_bug(code text, details jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if (select count(*) from bug_reports where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'troppe segnalazioni: riprova più tardi';
  end if;
  insert into bug_reports (user_id, code, details) values (auth.uid(), left(coalesce(code, ''), 60), details);
end $$;

-- ---------- codici delle lobby ----------
create table if not exists public.code_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists code_attempts_user_idx on public.code_attempts (user_id, at desc);
alter table public.code_attempts enable row level security;
revoke all on public.code_attempts from public, anon, authenticated;

-- cerca la lobby di un codice; dopo 5 codici sbagliati in un minuto si aspetta. Un codice sbagliato si
-- registra e la funzione risponde «niente» (senza errore), così il tentativo resta contato.
create or replace function public.code_lookup(c text) returns public.lobbies
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if (select count(*) from code_attempts where user_id = auth.uid() and at > now() - interval '1 minute') >= 5 then
    raise exception 'troppi tentativi: aspetta un minuto';
  end if;
  select * into r from lobbies where code = upper(trim(c));
  if r.id is null then
    delete from code_attempts where user_id = auth.uid() and at < now() - interval '1 hour';
    insert into code_attempts (user_id) values (auth.uid());
  end if;
  return r;
end $$;

-- nuovo codice: tre lettere dal nome (senza I e O) e quattro tra 2–9 e A–F (senza 0 e 1)
create or replace function public.make_lobby_code(base text) returns text
language plpgsql volatile set search_path = public as $$
declare
  pre text := upper(regexp_replace(coalesce(base, ''), '[^A-HJ-NP-Za-hj-np-z]', '', 'g'));
  digits constant text := '23456789ABCDEF';
  c text;
begin
  pre := substr(pre || 'PKM', 1, 3);
  loop
    c := pre || '-';
    for i in 1..4 loop
      c := c || substr(digits, 1 + floor(random() * 14)::int, 1);
    end loop;
    exit when not exists (select 1 from lobbies where code = c);
  end loop;
  return c;
end $$;

create or replace function public.create_lobby(lobby_name text) returns public.lobbies
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  insert into lobbies (name, code, owner)
  values (coalesce(nullif(lobby_name, ''), 'Nuova campagna'), make_lobby_code(lobby_name), auth.uid()) returning * into r;
  insert into lobby_members (lobby_id, user_id, role) values (r.id, auth.uid(), 'gm');
  return r;
end $$;

create or replace function public.new_lobby_code(l uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  c text;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  c := make_lobby_code((select name from lobbies where id = l));
  update lobbies set code = c where id = l;
  return c;
end $$;

-- entra con il codice: {ok, id, name} oppure {error: 'codice non valido' | 'lobby chiusa' | ...}
create or replace function public.enter_lobby(lobby_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  r := code_lookup(lobby_code);
  if r.id is null then return jsonb_build_object('error', 'codice non valido'); end if;
  if exists (select 1 from lobby_members where lobby_id = r.id and user_id = auth.uid()) then
    return jsonb_build_object('ok', true, 'id', r.id, 'name', r.name);
  end if;
  if not exists (select 1 from join_requests where lobby_id = r.id and user_id = auth.uid() and status = 'accepted') then
    if r.locked then return jsonb_build_object('error', 'lobby chiusa'); end if;
    if r.require_approval then return jsonb_build_object('error', 'serve l''approvazione'); end if;
  end if;
  if lobby_players(r.id) >= r.max_players then return jsonb_build_object('error', 'lobby piena'); end if;
  insert into lobby_members (lobby_id, user_id, role) values (r.id, auth.uid(), 'player') on conflict do nothing;
  delete from join_requests where lobby_id = r.id and user_id = auth.uid();
  return jsonb_build_object('ok', true, 'id', r.id, 'name', r.name);
end $$;

-- anteprima dal codice, con il freno: un codice sbagliato risponde {error} senza dire altro
create or replace function public.peek_lobby(lobby_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  r := code_lookup(lobby_code);
  if r.id is null then return jsonb_build_object('error', 'codice non valido'); end if;
  return jsonb_build_object(
    'id', r.id, 'name', r.name, 'master', lobby_master_nick(r.id),
    'players', lobby_players(r.id), 'max_players', r.max_players,
    'locked', r.locked, 'require_approval', r.require_approval,
    'member', exists (select 1 from lobby_members where lobby_id = r.id and user_id = auth.uid()),
    'request', (select status from join_requests where lobby_id = r.id and user_id = auth.uid()));
end $$;

create or replace function public.request_join(lobby_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  r := code_lookup(lobby_code);
  if r.id is null then return jsonb_build_object('error', 'codice non valido'); end if;
  if exists (select 1 from lobby_members where lobby_id = r.id and user_id = auth.uid()) then
    return jsonb_build_object('status', 'gia_dentro', 'lobby', r.id, 'name', r.name);
  end if;
  if (select count(*) from join_requests where user_id = auth.uid() and status = 'pending' and lobby_id <> r.id) >= 5 then
    raise exception 'troppe richieste in attesa';
  end if;
  insert into join_requests (lobby_id, user_id) values (r.id, auth.uid())
    on conflict (lobby_id, user_id) do update set status = 'pending', created_at = now(), answered_at = null
    where join_requests.status <> 'pending';
  return jsonb_build_object('status', 'inviata', 'lobby', r.id, 'name', r.name, 'master', lobby_master_nick(r.id));
end $$;

-- join_lobby (versione 3.0): stesso freno sui tentativi già registrati dalle altre funzioni
create or replace function public.join_lobby(lobby_code text) returns public.lobbies
language plpgsql security definer set search_path = public as $$
declare
  r lobbies;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if (select count(*) from code_attempts where user_id = auth.uid() and at > now() - interval '1 minute') >= 5 then
    raise exception 'troppi tentativi: aspetta un minuto';
  end if;
  select * into r from lobbies where code = upper(trim(lobby_code));
  if r.id is null then raise exception 'codice non valido'; end if;
  if exists (select 1 from lobby_members where lobby_id = r.id and user_id = auth.uid()) then return r; end if;
  if not exists (select 1 from join_requests where lobby_id = r.id and user_id = auth.uid() and status = 'accepted') then
    if r.locked then raise exception 'lobby chiusa'; end if;
    if r.require_approval then raise exception 'serve l''approvazione'; end if;
  end if;
  if lobby_players(r.id) >= r.max_players then raise exception 'lobby piena'; end if;
  insert into lobby_members (lobby_id, user_id, role) values (r.id, auth.uid(), 'player') on conflict do nothing;
  delete from join_requests where lobby_id = r.id and user_id = auth.uid();
  return r;
end $$;

revoke all on function public.code_lookup(text) from public, anon, authenticated;
revoke all on function public.make_lobby_code(text) from public, anon, authenticated;
revoke all on function public.report_bug(text, jsonb) from public, anon;
revoke all on function public.enter_lobby(text) from public, anon;
revoke all on function public.peek_lobby(text) from public, anon;
revoke all on function public.request_join(text) from public, anon;
revoke all on function public.join_lobby(text) from public, anon;
revoke all on function public.create_lobby(text) from public, anon;
revoke all on function public.new_lobby_code(uuid) from public, anon;
grant execute on function public.report_bug(text, jsonb) to authenticated;
grant execute on function public.enter_lobby(text) to authenticated;
grant execute on function public.peek_lobby(text) to authenticated;
grant execute on function public.request_join(text) to authenticated;
grant execute on function public.join_lobby(text) to authenticated;
grant execute on function public.create_lobby(text) to authenticated;
grant execute on function public.new_lobby_code(uuid) to authenticated;


-- ---------------------------------------------------------------------
-- da fase9-master.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Fase 9 · Plancia, Tavolo e NPC del Master (Pokérole 4)
-- Da eseguire UNA volta, DOPO fase7-sistema.sql (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   set_moment          momento della giornata della sessione (Alba, Giorno, Tramonto, Notte), come meteo e luogo
--   npcs / npc_facts    archivio degli NPC della lobby: li vede e li cambia solo il Master. I giocatori li leggono
--                       solo con lobby_npcs(), che dà gli NPC mostrati, le sole informazioni scoperte da loro e i
--                       soli Pokémon visti: note segrete, squadra vera e NPC segreti non escono mai dal database
--   chat-images (Storage) immagini della chat (~1280 px): le manda solo il Master, a tutti quelli della lobby
--   messages            nuovo tipo di messaggio «img» (solo il Master)
-- Le versioni 3.0 continuano a funzionare: niente viene tolto o cambiato per loro.
-- =====================================================================

-- ---------- momento della giornata ----------
create or replace function public.set_moment(l uuid, m text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  if m is null or m not in ('Alba', 'Giorno', 'Tramonto', 'Notte') then raise exception 'momento non valido'; end if;
  select session into s from lobbies where id = l;
  if m is distinct from s->>'tod' then
    update lobbies set session = coalesce(s, '{}'::jsonb) || jsonb_build_object('tod', m) where id = l;
    perform write_log(l, 'place', 'Momento: ' || lower(m) || '.');
  end if;
end $$;

-- ---------- NPC ----------
create table if not exists public.npcs (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  -- nome, ruolo, luogo, rank, prima cosa che sanno i giocatori, squadra
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 20000),
  -- ritratto ridotto (come le foto dei personaggi)
  portrait text check (portrait is null or octet_length(portrait) < 400000),
  -- note segrete: solo il Master
  notes text not null default '' check (char_length(notes) <= 4000),
  -- segreto: i giocatori non sanno ancora chi è (non lo vedono per niente)
  hidden boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists npcs_lobby_idx on public.npcs (lobby_id);

create table if not exists public.npc_facts (
  id uuid primary key default gen_random_uuid(),
  npc_id uuid not null references public.npcs (id) on delete cascade,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 600),
  -- scoperta da tutti, oppure solo da alcuni giocatori
  to_all boolean not null default false,
  to_users uuid[] not null default '{}',
  pos int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists npc_facts_npc_idx on public.npc_facts (npc_id);

drop trigger if exists npcs_touch on public.npcs;
create trigger npcs_touch before update on public.npcs for each row execute function public.touch();

alter table public.npcs enable row level security;
alter table public.npc_facts enable row level security;
-- solo il Master della lobby: legge, crea, cambia, elimina. I giocatori non hanno regole: non vedono le tabelle
drop policy if exists "npc: il Master" on public.npcs;
create policy "npc: il Master" on public.npcs for all to authenticated
  using (public.is_gm(lobby_id)) with check (public.is_gm(lobby_id));
drop policy if exists "npc: informazioni del Master" on public.npc_facts;
create policy "npc: informazioni del Master" on public.npc_facts for all to authenticated
  using (public.is_gm(lobby_id))
  with check (public.is_gm(lobby_id) and exists (select 1 from public.npcs n where n.id = npc_id and n.lobby_id = npc_facts.lobby_id));
revoke all on public.npcs, public.npc_facts from public, anon, authenticated;
grant select, insert, update, delete on public.npcs, public.npc_facts to authenticated;

-- quello che un giocatore sa degli NPC: solo quelli mostrati, solo le informazioni scoperte da lui, mai le note
create or replace function public.lobby_npcs(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_member(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', n.id,
      'name', n.data ->> 'name', 'role', n.data -> 'role', 'place', n.data ->> 'place', 'rank', n.data -> 'rank', 'av', n.data -> 'av',
      'portrait', n.portrait, 'pf', n.data -> 'pf',
      -- della squadra solo i Pokémon che i giocatori hanno visto (e come li hanno visti l'ultima volta)
      'seen', (select coalesce(jsonb_agg(x -> 'seen'), '[]'::jsonb) from jsonb_array_elements(
                 case when jsonb_typeof(n.data -> 'team') = 'array' then n.data -> 'team' else '[]'::jsonb end) x
               where coalesce(x ->> 'seen', '') <> ''),
      'facts', (select coalesce(jsonb_agg(f.body order by f.pos, f.created_at), '[]'::jsonb)
                from npc_facts f where f.npc_id = n.id and (f.to_all or auth.uid() = any (f.to_users))),
      'at', n.updated_at
    ) order by n.updated_at desc)
    from npcs n where n.lobby_id = l and not n.hidden), '[]'::jsonb) end;
$$;

-- il Master mostra o nasconde un NPC; mostrandolo può avvisare la lobby
create or replace function public.show_npc(n uuid, on_ boolean, notify boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  r npcs;
begin
  select * into r from npcs where id = n;
  if r.id is null or not is_gm(r.lobby_id) then raise exception 'solo il Master'; end if;
  update npcs set hidden = not on_ where id = n;
  if on_ and r.hidden and notify then
    insert into lobby_notices (lobby_id, kind, body, payload)
    values (r.lobby_id, 'ann', 'Nuovo personaggio: ' || coalesce(nullif(r.data ->> 'name', ''), 'qualcuno'), jsonb_build_object('npc', n));
  end if;
end $$;

-- il Master fa scoprire un'informazione (a tutti o ad alcuni); con «avviso» arriva anche una notifica
create or replace function public.reveal_fact(f uuid, all_ boolean, users uuid[], notify boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  r npc_facts;
  nm text;
  hid boolean;
begin
  select * into r from npc_facts where id = f;
  if r.id is null or not is_gm(r.lobby_id) then raise exception 'solo il Master'; end if;
  update npc_facts set to_all = coalesce(all_, false),
    to_users = coalesce((select array_agg(u) from unnest(coalesce(users, '{}')) u where member_of(r.lobby_id, u)), '{}')
  where id = f;
  select data ->> 'name', hidden into nm, hid from npcs where id = r.npc_id;
  if notify and not hid and (coalesce(all_, false) or cardinality(coalesce(users, '{}')) > 0) then
    insert into lobby_notices (lobby_id, kind, body, payload, targets)
    values (r.lobby_id, 'ann', 'Scoperto qualcosa su ' || coalesce(nullif(nm, ''), 'un personaggio'), jsonb_build_object('npc', r.npc_id),
            case when coalesce(all_, false) then null else users end);
  end if;
end $$;

revoke all on function public.set_moment(uuid, text) from public, anon;
revoke all on function public.lobby_npcs(uuid) from public, anon;
revoke all on function public.show_npc(uuid, boolean, boolean) from public, anon;
revoke all on function public.reveal_fact(uuid, boolean, uuid[], boolean) from public, anon;
grant execute on function public.set_moment(uuid, text) to authenticated;
grant execute on function public.lobby_npcs(uuid) to authenticated;
grant execute on function public.show_npc(uuid, boolean, boolean) to authenticated;
grant execute on function public.reveal_fact(uuid, boolean, uuid[], boolean) to authenticated;

-- ---------- immagini della chat (solo il Master): nello Storage, non nel database ----------
-- Bucket privato «chat-images», un file per immagine: <id lobby>/<id immagine>.jpg (~1280 px, max 600 KB).
-- Le vede solo chi è nella lobby, le carica e le toglie solo il Master. Così il database resta leggero.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 600000, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 600000, allowed_mime_types = array['image/jpeg', 'image/png'];

-- prima cartella del percorso = id della lobby (se non è un id valido: nessun permesso)
create or replace function public.img_lobby(path text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(path, '/', 1)::uuid;
exception when others then
  return null;
end $$;

drop policy if exists "chat-images: chi è nella lobby le vede" on storage.objects;
create policy "chat-images: chi è nella lobby le vede" on storage.objects for select to authenticated
  using (bucket_id = 'chat-images' and public.is_member(public.img_lobby(name)));
drop policy if exists "chat-images: solo il Master le carica" on storage.objects;
create policy "chat-images: solo il Master le carica" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images' and public.is_gm(public.img_lobby(name)));
drop policy if exists "chat-images: il Master le toglie" on storage.objects;
create policy "chat-images: il Master le toglie" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-images' and public.is_gm(public.img_lobby(name)));

-- messaggio con immagine: tipo «img», extra {img: percorso nello Storage «<lobby>/<id>.jpg»}
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('rp', 'ooc', 'gm', 'dice', 'mon', 'img'));

create or replace function public.send_message(l uuid, kind text, body text, to_u uuid default null,
                                               extra jsonb default null, trainer text default null, th uuid default null)
returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  r messages;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  if kind = 'gm' and not is_gm(l) then raise exception 'solo il Master narra'; end if;
  if kind = 'img' then
    if not is_gm(l) then raise exception 'solo il Master manda immagini'; end if;
    if to_u is not null or th is not null then raise exception 'le immagini vanno a tutta la lobby'; end if;
    if public.img_lobby(extra ->> 'img') is distinct from l
       or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-images' and o.name = extra ->> 'img') then
      raise exception 'immagine non trovata';
    end if;
  end if;
  if to_u is not null and th is not null then raise exception 'destinatario non valido'; end if;
  if to_u is not null and (to_u = auth.uid() or not member_of(l, to_u)) then raise exception 'il destinatario non è nella lobby'; end if;
  if th is not null and not (in_thread(th) and exists (select 1 from chat_threads where id = th and lobby_id = l)) then
    raise exception 'non sei in questo gruppo';
  end if;
  if coalesce(trim(body), '') = '' and extra is null then raise exception 'messaggio vuoto'; end if;
  if (select count(*) from messages where from_user = auth.uid() and created_at > now() - interval '30 seconds') >= 20 then
    raise exception 'stai scrivendo troppo in fretta';
  end if;
  insert into messages (lobby_id, from_user, to_user, thread_id, kind, trainer_id, body, extra)
  values (l, auth.uid(), to_u, th, kind, left(trainer, 60), left(coalesce(body, ''), 1000), extra)
  returning * into r;
  return r;
end $$;
revoke all on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) to authenticated;


-- ---------------------------------------------------------------------
-- da fase10-lotta.sql
-- ---------------------------------------------------------------------
-- =====================================================================
-- Fase 10 · Incontri e lotta guidata (Pokérole 4)
-- Da eseguire UNA volta, DOPO fase9-master.sql (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   lobby_fights    stato della lotta della lobby. Due parti: «gm» (tutto: PS e schede degli avversari) la legge
--                   solo il Master; «pub» (quello che possono sapere i giocatori) la danno fight_view() e
--                   fight_mine(). Così nessun dato nascosto arriva al telefono di un giocatore.
--   fight_ticks     un numero che cresce a ogni cambio della lotta: i telefoni lo ricevono in tempo reale
--                   e rileggono la vista (la tabella della lotta non passa dal tempo reale).
--   fight_requests  richieste del giocatore al Master (cattura, cambio, fuga, reazioni, oggetti, colpi):
--                   la risposta la vede solo chi ha chiesto (e il Master).
-- Le versioni 3.0 continuano a funzionare: niente viene tolto o cambiato per loro.
-- =====================================================================

create table if not exists public.lobby_fights (
  lobby_id uuid primary key references public.lobbies (id) on delete cascade,
  gm jsonb not null default '{}'::jsonb check (octet_length(gm::text) <= 400000),
  pub jsonb not null default '{}'::jsonb check (octet_length(pub::text) <= 100000),
  -- riepilogo per ogni giocatore (PA ricevuti, Pokédex): chiave = id dell'utente
  mine jsonb not null default '{}'::jsonb check (octet_length(mine::text) <= 100000),
  n bigint not null default 0,
  updated_at timestamptz not null default now()
);
drop trigger if exists lobby_fights_touch on public.lobby_fights;
create trigger lobby_fights_touch before update on public.lobby_fights for each row execute function public.touch();
alter table public.lobby_fights enable row level security;
drop policy if exists "lotta: il Master" on public.lobby_fights;
create policy "lotta: il Master" on public.lobby_fights for all to authenticated
  using (public.is_gm(lobby_id)) with check (public.is_gm(lobby_id));
revoke all on public.lobby_fights from public, anon, authenticated;
grant select, insert, update, delete on public.lobby_fights to authenticated;

create table if not exists public.fight_ticks (
  lobby_id uuid primary key references public.lobbies (id) on delete cascade,
  n bigint not null default 0,
  at timestamptz not null default now()
);
alter table public.fight_ticks enable row level security;
drop policy if exists "lotta: chi è nella lobby vede quando cambia" on public.fight_ticks;
create policy "lotta: chi è nella lobby vede quando cambia" on public.fight_ticks for select to authenticated
  using (public.is_member(lobby_id));
revoke all on public.fight_ticks from public, anon, authenticated;
grant select on public.fight_ticks to authenticated;

-- a ogni salvataggio del Master: numero di versione e segnale per i telefoni
create or replace function public.fight_bump() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into fight_ticks (lobby_id, n, at) values (old.lobby_id, old.n + 1, now())
    on conflict (lobby_id) do update set n = fight_ticks.n + 1, at = now();
    return old;
  end if;
  if tg_op = 'UPDATE' then new.n := old.n + 1; end if;
  insert into fight_ticks (lobby_id, n, at) values (new.lobby_id, new.n, now())
  on conflict (lobby_id) do update set n = excluded.n, at = now();
  return new;
end $$;
drop trigger if exists lobby_fights_bump on public.lobby_fights;
create trigger lobby_fights_bump before insert or update on public.lobby_fights for each row execute function public.fight_bump();
drop trigger if exists lobby_fights_bump_del on public.lobby_fights;
create trigger lobby_fights_bump_del after delete on public.lobby_fights for each row execute function public.fight_bump();

-- quello che un giocatore può sapere della lotta (null se non c'è o non sei nella lobby)
create or replace function public.fight_view(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when is_member(l) then
    (select jsonb_build_object('pub', f.pub, 'mine', coalesce(f.mine -> auth.uid()::text, 'null'::jsonb), 'n', f.n, 'at', f.updated_at)
     from lobby_fights f where f.lobby_id = l)
  else null end;
$$;
revoke all on function public.fight_view(uuid) from public, anon;
grant execute on function public.fight_view(uuid) to authenticated;

-- c'è una lotta in corso nella lobby (serve alle regole: i giocatori non leggono la tabella)
create or replace function public.fight_live(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lobby_fights f where f.lobby_id = l and coalesce((f.pub ->> 'live')::boolean, false));
$$;
revoke all on function public.fight_live(uuid) from public, anon;
grant execute on function public.fight_live(uuid) to authenticated;

-- ---------- richieste al Master ----------
create table if not exists public.fight_requests (
  id bigserial primary key,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('capture', 'switch', 'flee', 'react', 'item', 'move')),
  body jsonb not null default '{}'::jsonb check (octet_length(body::text) <= 4000),
  status text not null default 'wait' check (status in ('wait', 'ok', 'no')),
  answer jsonb check (answer is null or octet_length(answer::text) <= 4000),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists fight_requests_lobby_idx on public.fight_requests (lobby_id, created_at desc);
alter table public.fight_requests enable row level security;
drop policy if exists "richieste: chi chiede e il Master" on public.fight_requests;
create policy "richieste: chi chiede e il Master" on public.fight_requests for select to authenticated
  using (from_user = auth.uid() or public.is_gm(lobby_id));
drop policy if exists "richieste: chi è nella lobby chiede" on public.fight_requests;
create policy "richieste: chi è nella lobby chiede" on public.fight_requests for insert to authenticated
  with check (from_user = auth.uid() and public.is_member(lobby_id) and not public.is_gm(lobby_id)
              and public.fight_live(lobby_id)
              and (select count(*) from public.fight_requests r where r.from_user = auth.uid() and r.created_at > now() - interval '1 minute') < 30);
drop policy if exists "richieste: chi ha chiesto la ritira" on public.fight_requests;
create policy "richieste: chi ha chiesto la ritira" on public.fight_requests for delete to authenticated
  using ((from_user = auth.uid() and status = 'wait') or public.is_gm(lobby_id));
revoke all on public.fight_requests from public, anon, authenticated;
grant select, insert, delete on public.fight_requests to authenticated;
grant usage on sequence public.fight_requests_id_seq to authenticated;

-- il Master risponde (sì/no con i dettagli: esito della cattura, iniziativa, danno…)
create or replace function public.answer_request(r bigint, ok boolean, ans jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  x fight_requests;
begin
  select * into x from fight_requests where id = r;
  if x.id is null or not is_gm(x.lobby_id) then raise exception 'solo il Master'; end if;
  if x.status <> 'wait' then raise exception 'già risposta'; end if;
  if ans is not null and octet_length(ans::text) > 4000 then raise exception 'risposta troppo lunga'; end if;
  update fight_requests set status = case when ok then 'ok' else 'no' end, answer = ans, answered_at = now() where id = r;
end $$;
revoke all on function public.answer_request(bigint, boolean, jsonb) from public, anon;
grant execute on function public.answer_request(bigint, boolean, jsonb) to authenticated;

-- pulizia: a fine lotta il Master toglie le richieste della lobby
create or replace function public.clear_requests(l uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  delete from fight_requests where lobby_id = l;
end $$;
revoke all on function public.clear_requests(uuid) from public, anon;
grant execute on function public.clear_requests(uuid) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'fight_ticks') then
    alter publication supabase_realtime add table public.fight_ticks;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'fight_requests') then
    alter publication supabase_realtime add table public.fight_requests;
  end if;
end $$;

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

-- ===== Pokérole 4 · cromatici negli scambi =====
-- L'anteprima dello scambio porta anche «sh» (cromatico ✦): la 3.0 la ignora.
create or replace function public.trade_snap(d jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object('name', d -> 'name', 'species', d -> 'species', 'sk', d -> 'sk', 'types', d -> 'types', 'rank', d -> 'rank', 'gender', d -> 'gender', 'sh', d -> 'sh');
$$;

-- ===== Pokérole 4 · pulizia automatica: chat fuori gioco più vecchie di 6 mesi =====
-- Toglie solo i messaggi «fuori gioco» (ooc) con più di 6 mesi; il resto della chat resta per tutta la campagna.
-- Parte da sola una volta al mese SOLO se in Supabase è attiva l'estensione pg_cron
-- (Database → Extensions → pg_cron → Enable, poi riesegui questo file). Senza pg_cron non succede niente.
create or replace function public.prune_old_ooc() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  delete from messages where kind = 'ooc' and created_at < now() - interval '6 months';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.prune_old_ooc() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'pokerole-fuori-gioco';
    perform cron.schedule('pokerole-fuori-gioco', '30 4 1 * *', 'select public.prune_old_ooc()');
  end if;
end $$;

-- =====================================================================
-- Pokérole 4 · Accesso con il nickname (oltre che con l'email) — SOLO AGGIUNTE
-- Lo usa la Edge Function «login-nickname»: dal nickname trova l'account e fa l'accesso con la password.
-- L'email non esce mai dal server. Contro chi prova password a caso: al massimo 10 tentativi
-- ogni 15 minuti per nickname e 30 per indirizzo di rete. Si può rieseguire.
-- =====================================================================
create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  nick text not null,
  ip text not null default '',
  at timestamptz not null default now()
);
create index if not exists login_attempts_nick_idx on public.login_attempts (nick, at desc);
create index if not exists login_attempts_ip_idx on public.login_attempts (ip, at desc);
alter table public.login_attempts enable row level security;
-- nessuna regola: dall'app nessuno la legge o la scrive, solo la funzione (con la chiave di servizio)
revoke all on public.login_attempts from public, anon, authenticated;

-- di chi è questo nickname (maiuscole e minuscole uguali); solo per la funzione, non per l'app
create or replace function public.nick_owner(n text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from profiles where lower(nickname) = lower(trim(n)) limit 1;
$$;
revoke all on function public.nick_owner(text) from public, anon, authenticated;
grant execute on function public.nick_owner(text) to service_role;
-- la funzione (chiave di servizio) legge, scrive e pulisce i tentativi: sui progetti nuovi non è automatico
grant select, insert, delete on public.login_attempts to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =====================================================================
-- Pokérole 4 · Lobby in tempo reale — SOLO AGGIUNTE, si può rieseguire
-- Pausa, meteo, luogo e momento della sessione (e i giocatori che entrano) arrivano subito ai telefoni:
-- senza, si vedevano solo al ritorno sull'app o dopo qualche minuto.
-- Le regole di accesso restano quelle di sempre: ognuno riceve solo le lobby di cui fa parte.
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lobbies') then
      alter publication supabase_realtime add table public.lobbies;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lobby_members') then
      alter publication supabase_realtime add table public.lobby_members;
    end if;
    -- NPC del Master: cambiati sul PC si aggiornano anche sul telefono (li vede solo il Master, come sempre)
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'npcs') then
      alter publication supabase_realtime add table public.npcs;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'npc_facts') then
      alter publication supabase_realtime add table public.npc_facts;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- da tessere-lobby.sql
-- Pokérole v4 · le tessere degli allenatori nella lobby (dicembre 2026)
-- «Chi c'è» nella pagina della lobby mostra la tessera completa di ogni giocatore (come nella bozza L2):
-- per ogni membro, gli allenatori che porta in QUESTA lobby con i soli dati della tessera (nome, rank, soldi,
-- medaglie, foto, aspetto) e i Pokémon che compaiono sulla tessera. Niente zaino, note, obiettivi o statistiche.
-- Solo un'aggiunta: lobby_roster (usata dalla 3.0) non cambia. Si può eseguire più volte.
create or replace function public.lobby_cards(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_member(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'user', m.user_id, 'role', m.role, 'nick', coalesce(p.nickname, p.display_name, ''),
      'trainers', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', t.id, 'name', t.data ->> 'name', 'photo', t.data -> 'photo',
          'card', jsonb_strip_nulls(jsonb_build_object(
            'id', t.id, 'name', t.data -> 'name', 'player', t.data -> 'player', 'age', t.data -> 'age', 'rank', t.data -> 'rank',
            'money', t.data -> 'money', 'badges', t.data -> 'badges', 'photo', t.data -> 'photo', 'avatar', t.data -> 'avatar',
            'card', t.data -> 'card', 'look', t.data -> 'look')),
          -- i Pokémon della tessera: quelli scelti nello Studio, poi la squadra (al massimo 6)
          'comps', (select coalesce(jsonb_agg(x.c), '[]'::jsonb) from (
              select jsonb_build_object('id', s.id, 'sk', s.data -> 'sk', 'sh', s.data -> 'sh', 'name', s.data -> 'name', 'owner', t.id) as c
              from sheets s
              where s.owner = m.user_id and not s.deleted and coalesce(s.trainer_id, s.data ->> 'owner') = t.id
              order by (s.id in (coalesce(t.data -> 'look' ->> 'comp', ''), coalesce(t.data -> 'look' ->> 'peekComp', ''))) desc,
                       (s.data -> 'team' = 'true'::jsonb) desc, s.updated_at desc
              limit 6) x)
        )), '[]'::jsonb)
        from trainers t where t.owner = m.user_id and t.lobby_id = l and not t.deleted)
    ) order by m.joined_at)
    from lobby_members m left join profiles p on p.id = m.user_id
    where m.lobby_id = l), '[]'::jsonb) end;
$$;
revoke all on function public.lobby_cards(uuid) from public, anon;
grant execute on function public.lobby_cards(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- da nome-profilo.sql
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function public.set_nickname(nick text) returns text
language plpgsql security definer set search_path = public as $$
declare
  n text := trim(nick);
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if n !~ '^[A-Za-z0-9_.-]{3,20}$' then
    raise exception 'nickname non valido: da 3 a 20 caratteri, solo lettere, numeri, _ . -';
  end if;
  if exists (select 1 from profiles where lower(nickname) = lower(n) and id <> auth.uid()) then
    raise exception 'nickname già in uso';
  end if;
  insert into profiles (id, display_name, nickname) values (auth.uid(), n, n)
  on conflict (id) do update set nickname = excluded.nickname,
    display_name = case when coalesce(trim(profiles.display_name), '') = '' then excluded.nickname else profiles.display_name end;
  return n;
exception when unique_violation then
  raise exception 'nickname già in uso';
end $$;

update public.profiles set display_name = nickname
where coalesce(trim(display_name), '') = '' and coalesce(trim(nickname), '') <> '';
