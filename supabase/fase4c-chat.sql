-- =====================================================================
-- Fase 4.6–4.9 · Chat della lobby (Pokérole 4)
-- Da eseguire UNA volta, DOPO fase4b-sessione.sql (SQL Editor → New query → Run). Si può rieseguire senza danni.
-- Prima provalo su una copia del progetto. È già incluso in fondo a database.sql. Sostituisce chat.sql.
--   messages                  i messaggi: gruppo (to_user e thread_id vuoti), privati a due (to_user),
--                             gruppi segreti (thread_id)
--   chat_threads + membri     gruppi segreti: li leggono solo i loro membri, nemmeno via API gli altri
--   lobbies.gm_reads_private  il Master può leggere le chat private tra giocatori (di base no; i giocatori lo vedono)
--   send_message / chat_since / delete_message / set_gm_reads_private / create_thread / my_threads
-- I messaggi restano per tutta la campagna: si cancellano solo con la lobby (niente pulizia a 30 giorni).
-- =====================================================================

alter table public.lobbies add column if not exists gm_reads_private boolean not null default false;

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 40),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.chat_thread_members (
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (thread_id, user_id)
);
create index if not exists chat_thread_members_user_idx on public.chat_thread_members (user_id);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in ('rp', 'ooc', 'gm', 'dice', 'mon')),
  trainer_id text,
  body text not null default '' check (char_length(body) <= 1000),
  extra jsonb check (extra is null or octet_length(extra::text) <= 4000),
  created_at timestamptz not null default now(),
  constraint messages_not_self check (to_user is null or to_user <> from_user)
);
alter table public.messages add column if not exists thread_id uuid references public.chat_threads (id) on delete cascade;
create index if not exists messages_lobby_time_idx on public.messages (lobby_id, created_at desc);
create index if not exists messages_to_idx on public.messages (to_user, created_at desc);
create index if not exists messages_thread_idx on public.messages (thread_id, created_at desc);

-- sono in questo gruppo segreto?
create or replace function public.in_thread(th uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_thread_members where thread_id = th and user_id = auth.uid());
$$;

-- il Master legge le chat private tra giocatori solo se la lobby lo permette (e i giocatori lo vedono)
create or replace function public.gm_reads(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_gm(l) and coalesce((select gm_reads_private from lobbies where id = l), false);
$$;

-- chi può leggere un messaggio: gruppo = tutti i membri; privato = chi scrive e chi riceve;
-- gruppo segreto = i suoi membri; il Master anche i privati se gm_reads_private. Chi esce non legge più niente.
create or replace function public.can_read_msg(l uuid, f uuid, t uuid, th uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member(l) and (
    (t is null and th is null)
    or (th is null and auth.uid() in (f, t))
    or (th is not null and in_thread(th))
    or gm_reads(l)
  );
$$;

alter table public.messages enable row level security;
drop policy if exists "messaggi: leggo quelli che mi spettano" on public.messages;
create policy "messaggi: leggo quelli che mi spettano" on public.messages for select to authenticated
  using (public.can_read_msg(lobby_id, from_user, to_user, thread_id));
revoke all on public.messages from public, anon;
grant select on public.messages to authenticated;

alter table public.chat_threads enable row level security;
alter table public.chat_thread_members enable row level security;
drop policy if exists "gruppi: li vedono i membri" on public.chat_threads;
create policy "gruppi: li vedono i membri" on public.chat_threads for select to authenticated
  using (public.is_member(lobby_id) and (public.in_thread(id) or public.gm_reads(lobby_id)));
drop policy if exists "membri dei gruppi: li vedono i membri" on public.chat_thread_members;
create policy "membri dei gruppi: li vedono i membri" on public.chat_thread_members for select to authenticated
  using (public.in_thread(thread_id));
revoke all on public.chat_threads from public, anon;
revoke all on public.chat_thread_members from public, anon;
grant select on public.chat_threads to authenticated;
grant select on public.chat_thread_members to authenticated;

-- crea un gruppo segreto con alcune persone della lobby (chi lo crea ne fa parte)
create or replace function public.create_thread(l uuid, title text, members uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  th uuid;
  u uuid;
begin
  if not is_member(l) then raise exception 'non sei nella lobby'; end if;
  if members is null or cardinality(members) < 1 or cardinality(members) > 12 then raise exception 'scegli da 1 a 12 persone'; end if;
  if exists (select 1 from unnest(members) x where not member_of(l, x)) then raise exception 'qualcuno non è nella lobby'; end if;
  if (select count(*) from chat_threads where lobby_id = l and created_by = auth.uid()) >= 20 then raise exception 'troppi gruppi'; end if;
  insert into chat_threads (lobby_id, title) values (l, left(coalesce(trim(title), ''), 40)) returning id into th;
  insert into chat_thread_members (thread_id, user_id) values (th, auth.uid()) on conflict do nothing;
  foreach u in array members loop
    insert into chat_thread_members (thread_id, user_id) values (th, u) on conflict do nothing;
  end loop;
  return th;
end $$;

-- i gruppi segreti che vedo, con i membri
create or replace function public.my_threads(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'title', t.title, 'by', t.created_by, 'at', t.created_at, 'mine', in_thread(t.id),
    'members', (select coalesce(jsonb_agg(m.user_id), '[]'::jsonb) from chat_thread_members m where m.thread_id = t.id)
  ) order by t.created_at), '[]'::jsonb)
  from chat_threads t
  where t.lobby_id = l and is_member(l) and (in_thread(t.id) or gm_reads(l));
$$;

-- manda un messaggio nel gruppo, a una persona (to_u) o in un gruppo segreto (th)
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
drop function if exists public.send_message(uuid, text, text, uuid, jsonb, text);

-- messaggi più nuovi di «after» che posso leggere (per la copia sul telefono)
create or replace function public.chat_since(l uuid, after timestamptz default '-infinity', n int default 200)
returns setof public.messages
language sql stable security invoker set search_path = public as $$
  select * from messages
  where lobby_id = l and created_at > after
  order by created_at asc
  limit least(greatest(n, 1), 500);
$$;

-- cancella un mio messaggio (il Master anche quelli degli altri nel gruppo)
create or replace function public.delete_message(m bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from messages
  where id = m and (from_user = auth.uid() or (to_user is null and thread_id is null and is_gm(lobby_id)));
end $$;

-- il Master sceglie se leggere le chat private (i giocatori vedono l'avviso)
create or replace function public.set_gm_reads_private(l uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_gm(l) then raise exception 'solo il Master'; end if;
  update lobbies set gm_reads_private = on_ where id = l;
end $$;

-- my_lobbies: in più se il Master legge le chat private
create or replace function public.my_lobbies() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'name', l.name, 'code', l.code, 'role', m.role, 'owner', l.owner,
    'locked', l.locked, 'max_players', l.max_players, 'require_approval', l.require_approval,
    'session', l.session, 'gm_reads_private', l.gm_reads_private,
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object('id', mm.user_id, 'role', mm.role, 'name', coalesce(p.nickname, p.display_name, '')) order by mm.joined_at), '[]'::jsonb)
      from lobby_members mm left join profiles p on p.id = mm.user_id
      where mm.lobby_id = l.id),
    'requests', case when m.role = 'gm' then (
      select coalesce(jsonb_agg(jsonb_build_object('id', j.user_id, 'name', coalesce(p.nickname, p.display_name, ''), 'at', j.created_at) order by j.created_at), '[]'::jsonb)
      from join_requests j left join profiles p on p.id = j.user_id
      where j.lobby_id = l.id and j.status = 'pending') else '[]'::jsonb end
  ) order by l.created_at), '[]'::jsonb)
  from lobby_members m join lobbies l on l.id = m.lobby_id
  where m.user_id = auth.uid();
$$;

-- chat.sql vecchio: funzione di lettura e pulizia a 30 giorni non servono più
drop policy if exists "messaggi: leggo quelli che mi spettano" on public.messages;
create policy "messaggi: leggo quelli che mi spettano" on public.messages for select to authenticated
  using (public.can_read_msg(lobby_id, from_user, to_user, thread_id));
drop function if exists public.can_read_message(uuid, uuid, uuid);
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'pokerole-pulizia-chat';
  end if;
end $$;

revoke all on function public.in_thread(uuid) from public, anon;
revoke all on function public.gm_reads(uuid) from public, anon;
revoke all on function public.can_read_msg(uuid, uuid, uuid, uuid) from public, anon;
revoke all on function public.create_thread(uuid, text, uuid[]) from public, anon;
revoke all on function public.my_threads(uuid) from public, anon;
revoke all on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) from public, anon;
revoke all on function public.chat_since(uuid, timestamptz, int) from public, anon;
revoke all on function public.delete_message(bigint) from public, anon;
revoke all on function public.set_gm_reads_private(uuid, boolean) from public, anon;
revoke all on function public.my_lobbies() from public, anon;
-- in_thread, gm_reads e can_read_msg servono alle regole di lettura (che girano come l'utente)
grant execute on function public.in_thread(uuid) to authenticated;
grant execute on function public.gm_reads(uuid) to authenticated;
grant execute on function public.can_read_msg(uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.create_thread(uuid, text, uuid[]) to authenticated;
grant execute on function public.my_threads(uuid) to authenticated;
grant execute on function public.send_message(uuid, text, text, uuid, jsonb, text, uuid) to authenticated;
grant execute on function public.chat_since(uuid, timestamptz, int) to authenticated;
grant execute on function public.delete_message(bigint) to authenticated;
grant execute on function public.set_gm_reads_private(uuid, boolean) to authenticated;
grant execute on function public.my_lobbies() to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
