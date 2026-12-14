-- =====================================================================
-- Fase 10 · Incontri e lotta guidata (Pokérole 4)
-- Da eseguire UNA volta, DOPO fase9-master.sql (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   lobby_fights    stato della lotta della lobby. Due parti: «gm» (tutto: PS e schede degli avversari) la legge
--                   solo il Master; «pub» (quello che possono sapere i giocatori) la danno fight_view() e
--                   fight_mine(). Così nessun dato nascosto arriva al telefono di un giocatore.
--   fight_ticks     un numero che cresce a ogni cambio della lotta: i telefoni lo ricevono in tempo reale
--                   e rileggono la vista (la tabella della lotta non passa dal tempo reale).
--   fight_requests  richieste del giocatore al Master (cattura, cambio, fuga, reazioni, oggetti, colpi):
--                   la risposta la vede solo chi ha chiesto (e il Master).
-- Le versioni 3.0 continuano a funzionare: niente viene tolto o cambiato per loro.
-- =====================================================================

create table if not exists public.lobby_fights (
  lobby_id uuid primary key references public.lobbies (id) on delete cascade,
  gm jsonb not null default '{}'::jsonb check (octet_length(gm::text) <= 400000),
  pub jsonb not null default '{}'::jsonb check (octet_length(pub::text) <= 100000),
  -- riepilogo per ogni giocatore (PA ricevuti, Pokédex): chiave = id dell'utente
  mine jsonb not null default '{}'::jsonb check (octet_length(mine::text) <= 100000),
  n bigint not null default 0,
  updated_at timestamptz not null default now()
);
drop trigger if exists lobby_fights_touch on public.lobby_fights;
create trigger lobby_fights_touch before update on public.lobby_fights for each row execute function public.touch();
alter table public.lobby_fights enable row level security;
drop policy if exists "lotta: il Master" on public.lobby_fights;
create policy "lotta: il Master" on public.lobby_fights for all to authenticated
  using (public.is_gm(lobby_id)) with check (public.is_gm(lobby_id));
revoke all on public.lobby_fights from public, anon, authenticated;
grant select, insert, update, delete on public.lobby_fights to authenticated;

create table if not exists public.fight_ticks (
  lobby_id uuid primary key references public.lobbies (id) on delete cascade,
  n bigint not null default 0,
  at timestamptz not null default now()
);
alter table public.fight_ticks enable row level security;
drop policy if exists "lotta: chi è nella lobby vede quando cambia" on public.fight_ticks;
create policy "lotta: chi è nella lobby vede quando cambia" on public.fight_ticks for select to authenticated
  using (public.is_member(lobby_id));
revoke all on public.fight_ticks from public, anon, authenticated;
grant select on public.fight_ticks to authenticated;

-- a ogni salvataggio del Master: numero di versione e segnale per i telefoni
create or replace function public.fight_bump() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into fight_ticks (lobby_id, n, at) values (old.lobby_id, old.n + 1, now())
    on conflict (lobby_id) do update set n = fight_ticks.n + 1, at = now();
    return old;
  end if;
  if tg_op = 'UPDATE' then new.n := old.n + 1; end if;
  insert into fight_ticks (lobby_id, n, at) values (new.lobby_id, new.n, now())
  on conflict (lobby_id) do update set n = excluded.n, at = now();
  return new;
end $$;
drop trigger if exists lobby_fights_bump on public.lobby_fights;
create trigger lobby_fights_bump before insert or update on public.lobby_fights for each row execute function public.fight_bump();
drop trigger if exists lobby_fights_bump_del on public.lobby_fights;
create trigger lobby_fights_bump_del after delete on public.lobby_fights for each row execute function public.fight_bump();

-- quello che un giocatore può sapere della lotta (null se non c'è o non sei nella lobby)
create or replace function public.fight_view(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when is_member(l) then
    (select jsonb_build_object('pub', f.pub, 'mine', coalesce(f.mine -> auth.uid()::text, 'null'::jsonb), 'n', f.n, 'at', f.updated_at)
     from lobby_fights f where f.lobby_id = l)
  else null end;
$$;
revoke all on function public.fight_view(uuid) from public, anon;
grant execute on function public.fight_view(uuid) to authenticated;

-- c'è una lotta in corso nella lobby (serve alle regole: i giocatori non leggono la tabella)
create or replace function public.fight_live(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lobby_fights f where f.lobby_id = l and coalesce((f.pub ->> 'live')::boolean, false));
$$;
revoke all on function public.fight_live(uuid) from public, anon;
grant execute on function public.fight_live(uuid) to authenticated;

-- ---------- richieste al Master ----------
create table if not exists public.fight_requests (
  id bigserial primary key,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('capture', 'switch', 'flee', 'react', 'item', 'move')),
  body jsonb not null default '{}'::jsonb check (octet_length(body::text) <= 4000),
  status text not null default 'wait' check (status in ('wait', 'ok', 'no')),
  answer jsonb check (answer is null or octet_length(answer::text) <= 4000),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists fight_requests_lobby_idx on public.fight_requests (lobby_id, created_at desc);
alter table public.fight_requests enable row level security;
drop policy if exists "richieste: chi chiede e il Master" on public.fight_requests;
create policy "richieste: chi chiede e il Master" on public.fight_requests for select to authenticated
  using (from_user = auth.uid() or public.is_gm(lobby_id));
drop policy if exists "richieste: chi è nella lobby chiede" on public.fight_requests;
create policy "richieste: chi è nella lobby chiede" on public.fight_requests for insert to authenticated
  with check (from_user = auth.uid() and public.is_member(lobby_id) and not public.is_gm(lobby_id)
              and public.fight_live(lobby_id)
              and (select count(*) from public.fight_requests r where r.from_user = auth.uid() and r.created_at > now() - interval '1 minute') < 30);
drop policy if exists "richieste: chi ha chiesto la ritira" on public.fight_requests;
create policy "richieste: chi ha chiesto la ritira" on public.fight_requests for delete to authenticated
  using ((from_user = auth.uid() and status = 'wait') or public.is_gm(lobby_id));
revoke all on public.fight_requests from public, anon, authenticated;
grant select, insert, delete on public.fight_requests to authenticated;
grant usage on sequence public.fight_requests_id_seq to authenticated;

-- il Master risponde (sì/no con i dettagli: esito della cattura, iniziativa, danno…)
create or replace function public.answer_request(r bigint, ok boolean, ans jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  x fight_requests;
begin
  select * into x from fight_requests where id = r;
  if x.id is null or not is_gm(x.lobby_id) then raise exception 'solo il Master'; end if;
  if x.status <> 'wait' then raise exception 'già risposta'; end if;
  if ans is not null and octet_length(ans::text) > 4000 then raise exception 'risposta troppo lunga'; end if;
  update fight_requests set status = case when ok then 'ok' else 'no' end, answer = ans, answered_at = now() where id = r;
end $$;
revoke all on function public.answer_request(bigint, boolean, jsonb) from public, anon;
grant execute on function public.answer_request(bigint, boolean, jsonb) to authenticated;

-- pulizia: a fine lotta il Master toglie le richieste della lobby
create or replace function public.clear_requests(l uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  delete from fight_requests where lobby_id = l;
end $$;
revoke all on function public.clear_requests(uuid) from public, anon;
grant execute on function public.clear_requests(uuid) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'fight_ticks') then
    alter publication supabase_realtime add table public.fight_ticks;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'fight_requests') then
    alter publication supabase_realtime add table public.fight_requests;
  end if;
end $$;
