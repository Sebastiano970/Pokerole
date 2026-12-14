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
