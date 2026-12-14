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
