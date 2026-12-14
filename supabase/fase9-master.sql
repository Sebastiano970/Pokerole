-- =====================================================================
-- Fase 9 · Plancia, Tavolo e NPC del Master (Pokérole 4)
-- Da eseguire UNA volta, DOPO fase7-sistema.sql (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql.
--   set_moment          momento della giornata della sessione (Alba, Giorno, Tramonto, Notte), come meteo e luogo
--   npcs / npc_facts    archivio degli NPC della lobby: li vede e li cambia solo il Master. I giocatori li leggono
--                       solo con lobby_npcs(), che dà gli NPC mostrati, le sole informazioni scoperte da loro e i
--                       soli Pokémon visti: note segrete, squadra vera e NPC segreti non escono mai dal database
--   chat-images (Storage) immagini della chat (~1280 px): le manda solo il Master, a tutti quelli della lobby
--   messages            nuovo tipo di messaggio «img» (solo il Master)
-- Le versioni 3.0 continuano a funzionare: niente viene tolto o cambiato per loro.
-- =====================================================================

-- ---------- momento della giornata ----------
create or replace function public.set_moment(l uuid, m text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  if m is null or m not in ('Alba', 'Giorno', 'Tramonto', 'Notte') then raise exception 'momento non valido'; end if;
  select session into s from lobbies where id = l;
  if m is distinct from s->>'tod' then
    update lobbies set session = coalesce(s, '{}'::jsonb) || jsonb_build_object('tod', m) where id = l;
    perform write_log(l, 'place', 'Momento: ' || lower(m) || '.');
  end if;
end $$;

-- ---------- NPC ----------
create table if not exists public.npcs (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  -- nome, ruolo, luogo, rank, prima cosa che sanno i giocatori, squadra
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 20000),
  -- ritratto ridotto (come le foto dei personaggi)
  portrait text check (portrait is null or octet_length(portrait) < 400000),
  -- note segrete: solo il Master
  notes text not null default '' check (char_length(notes) <= 4000),
  -- segreto: i giocatori non sanno ancora chi è (non lo vedono per niente)
  hidden boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists npcs_lobby_idx on public.npcs (lobby_id);

create table if not exists public.npc_facts (
  id uuid primary key default gen_random_uuid(),
  npc_id uuid not null references public.npcs (id) on delete cascade,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 600),
  -- scoperta da tutti, oppure solo da alcuni giocatori
  to_all boolean not null default false,
  to_users uuid[] not null default '{}',
  pos int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists npc_facts_npc_idx on public.npc_facts (npc_id);

drop trigger if exists npcs_touch on public.npcs;
create trigger npcs_touch before update on public.npcs for each row execute function public.touch();

alter table public.npcs enable row level security;
alter table public.npc_facts enable row level security;
-- solo il Master della lobby: legge, crea, cambia, elimina. I giocatori non hanno regole: non vedono le tabelle
drop policy if exists "npc: il Master" on public.npcs;
create policy "npc: il Master" on public.npcs for all to authenticated
  using (public.is_gm(lobby_id)) with check (public.is_gm(lobby_id));
drop policy if exists "npc: informazioni del Master" on public.npc_facts;
create policy "npc: informazioni del Master" on public.npc_facts for all to authenticated
  using (public.is_gm(lobby_id))
  with check (public.is_gm(lobby_id) and exists (select 1 from public.npcs n where n.id = npc_id and n.lobby_id = npc_facts.lobby_id));
revoke all on public.npcs, public.npc_facts from public, anon, authenticated;
grant select, insert, update, delete on public.npcs, public.npc_facts to authenticated;

-- quello che un giocatore sa degli NPC: solo quelli mostrati, solo le informazioni scoperte da lui, mai le note
create or replace function public.lobby_npcs(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_member(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', n.id,
      'name', n.data ->> 'name', 'role', n.data -> 'role', 'place', n.data ->> 'place', 'rank', n.data -> 'rank', 'av', n.data -> 'av',
      'portrait', n.portrait,
      -- della squadra solo i Pokémon che i giocatori hanno visto (e come li hanno visti l'ultima volta)
      'seen', (select coalesce(jsonb_agg(x -> 'seen'), '[]'::jsonb) from jsonb_array_elements(
                 case when jsonb_typeof(n.data -> 'team') = 'array' then n.data -> 'team' else '[]'::jsonb end) x
               where coalesce(x ->> 'seen', '') <> ''),
      'facts', (select coalesce(jsonb_agg(f.body order by f.pos, f.created_at), '[]'::jsonb)
                from npc_facts f where f.npc_id = n.id and (f.to_all or auth.uid() = any (f.to_users))),
      'at', n.updated_at
    ) order by n.updated_at desc)
    from npcs n where n.lobby_id = l and not n.hidden), '[]'::jsonb) end;
$$;

-- il Master mostra o nasconde un NPC; mostrandolo può avvisare la lobby
create or replace function public.show_npc(n uuid, on_ boolean, notify boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  r npcs;
begin
  select * into r from npcs where id = n;
  if r.id is null or not is_gm(r.lobby_id) then raise exception 'solo il Master'; end if;
  update npcs set hidden = not on_ where id = n;
  if on_ and r.hidden and notify then
    insert into lobby_notices (lobby_id, kind, body, payload)
    values (r.lobby_id, 'ann', 'Nuovo personaggio: ' || coalesce(nullif(r.data ->> 'name', ''), 'qualcuno'), jsonb_build_object('npc', n));
  end if;
end $$;

-- il Master fa scoprire un'informazione (a tutti o ad alcuni); con «avviso» arriva anche una notifica
create or replace function public.reveal_fact(f uuid, all_ boolean, users uuid[], notify boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  r npc_facts;
  nm text;
  hid boolean;
begin
  select * into r from npc_facts where id = f;
  if r.id is null or not is_gm(r.lobby_id) then raise exception 'solo il Master'; end if;
  update npc_facts set to_all = coalesce(all_, false),
    to_users = coalesce((select array_agg(u) from unnest(coalesce(users, '{}')) u where member_of(r.lobby_id, u)), '{}')
  where id = f;
  select data ->> 'name', hidden into nm, hid from npcs where id = r.npc_id;
  if notify and not hid and (coalesce(all_, false) or cardinality(coalesce(users, '{}')) > 0) then
    insert into lobby_notices (lobby_id, kind, body, payload, targets)
    values (r.lobby_id, 'ann', 'Scoperto qualcosa su ' || coalesce(nullif(nm, ''), 'un personaggio'), jsonb_build_object('npc', r.npc_id),
            case when coalesce(all_, false) then null else users end);
  end if;
end $$;

revoke all on function public.set_moment(uuid, text) from public, anon;
revoke all on function public.lobby_npcs(uuid) from public, anon;
revoke all on function public.show_npc(uuid, boolean, boolean) from public, anon;
revoke all on function public.reveal_fact(uuid, boolean, uuid[], boolean) from public, anon;
grant execute on function public.set_moment(uuid, text) to authenticated;
grant execute on function public.lobby_npcs(uuid) to authenticated;
grant execute on function public.show_npc(uuid, boolean, boolean) to authenticated;
grant execute on function public.reveal_fact(uuid, boolean, uuid[], boolean) to authenticated;

-- ---------- immagini della chat (solo il Master): nello Storage, non nel database ----------
-- Bucket privato «chat-images», un file per immagine: <id lobby>/<id immagine>.jpg (~1280 px, max 600 KB).
-- Le vede solo chi è nella lobby, le carica e le toglie solo il Master. Così il database resta leggero.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 600000, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 600000, allowed_mime_types = array['image/jpeg', 'image/png'];

-- prima cartella del percorso = id della lobby (se non è un id valido: nessun permesso)
create or replace function public.img_lobby(path text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(path, '/', 1)::uuid;
exception when others then
  return null;
end $$;

drop policy if exists "chat-images: chi è nella lobby le vede" on storage.objects;
create policy "chat-images: chi è nella lobby le vede" on storage.objects for select to authenticated
  using (bucket_id = 'chat-images' and public.is_member(public.img_lobby(name)));
drop policy if exists "chat-images: solo il Master le carica" on storage.objects;
create policy "chat-images: solo il Master le carica" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images' and public.is_gm(public.img_lobby(name)));
drop policy if exists "chat-images: il Master le toglie" on storage.objects;
create policy "chat-images: il Master le toglie" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-images' and public.is_gm(public.img_lobby(name)));

-- messaggio con immagine: tipo «img», extra {img: percorso nello Storage «<lobby>/<id>.jpg»}
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('rp', 'ooc', 'gm', 'dice', 'mon', 'img'));

create or replace function public.send_message(l uuid, kind text, body text, to_u uuid default null,
                                               extra jsonb default null, trainer text default null, th uuid default null)
returns public.messages
language plpgsql security definer set search_path = public as $$
declare
  r messages;
begin
  if auth.uid() is null then raise exception 'accesso richiesto'; end if;
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  if kind = 'gm' and not is_gm(l) then raise exception 'solo il Master narra'; end if;
  if kind = 'img' then
    if not is_gm(l) then raise exception 'solo il Master manda immagini'; end if;
    if to_u is not null or th is not null then raise exception 'le immagini vanno a tutta la lobby'; end if;
    if public.img_lobby(extra ->> 'img') is distinct from l
       or not exists (select 1 from storage.objects o where o.bucket_id = 'chat-images' and o.name = extra ->> 'img') then
      raise exception 'immagine non trovata';
    end if;
  end if;
  if to_u is not null and th is not null then raise exception 'destinatario non valido'; end if;
  if to_u is not null and (to_u = auth.uid() or not member_of(l, to_u)) then raise exception 'il destinatario non è nella lobby'; end if;
  if th is not null and not (in_thread(th) and exists (select 1 from chat_threads where id = th and lobby_id = l)) then
    raise exception 'non sei in questo gruppo';
  end if;
  if coalesce(trim(body), '') = '' and extra is null then raise exception 'messaggio vuoto'; end if;
  if (select count(*) from messages where from_user = auth.uid() and created_at > now() - interval '30 seconds') >= 20 then
    raise exception 'stai scrivendo troppo in fretta';
  end if;
  insert into messages (lobby_id, from_user, to_user, thread_id, kind, trainer_id, body, extra)
  values (l, auth.uid(), to_u, th, kind, left(trainer, 60), left(coalesce(body, ''), 1000), extra)
  returning * into r;
  return r;
end $$;
revoke all on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) to authenticated;
