-- Fase 1 · Primo profilo (Pokérole 4)
-- Da eseguire UNA volta sul database attuale (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   profiles.avatar    : avatar disegnato scelto nel primo profilo ('0'..'5'), null = foto o nessuno
--   profiles.onboarded : true quando il giocatore ha finito i 4 passi (nome, foto, tessera, codice)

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
