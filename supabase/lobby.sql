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
