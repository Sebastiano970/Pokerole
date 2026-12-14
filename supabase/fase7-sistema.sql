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
