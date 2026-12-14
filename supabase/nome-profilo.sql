-- Pokérole v4 · nome del profilo (dicembre 2026)
-- Con la registrazione della v4 il nome visualizzato (display_name) restava vuoto: il nickname c'era, ma la 3.0 e
-- il pannello di Supabase mostravano il nome vuoto. Ora:
--   * un account nuovo senza nome prende la parte dell'email prima della @ (come nella 3.0);
--   * scegliendo il nickname, se il nome è vuoto diventa uguale al nickname;
--   * i profili già creati con il nome vuoto prendono il loro nickname.
-- Solo correzioni: la 3.0 continua a funzionare. Si può eseguire più volte.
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
