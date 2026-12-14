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
