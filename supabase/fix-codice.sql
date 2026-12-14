-- Pokérole: correzione per «function gen_random_bytes(integer) does not exist».
-- Da incollare in SQL Editor -> New query -> Run (una volta).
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

