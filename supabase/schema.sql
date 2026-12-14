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
