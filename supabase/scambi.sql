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
