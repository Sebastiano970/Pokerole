-- =====================================================================
-- Pokérole: foto dei personaggi. Da incollare UNA volta in: SQL Editor -> New query -> Run.
-- Si può rieseguire.
--
--   photos         le foto (ridotte e compresse dall'app, ~100 KB l'una), salvate una volta sola
--   lobby_roster   per ogni lobby: chi c'è, con il nome e la foto dell'allenatore che porta
-- Una foto la vedono il suo proprietario e chi è in una lobby con lui.
-- =====================================================================

create table if not exists public.photos (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data text not null,
  created_at timestamptz not null default now(),
  primary key (owner, id),
  constraint photos_size check (octet_length(data) < 600000)
);
create index if not exists photos_id_idx on public.photos (id);

-- "siamo in una lobby insieme?"
create or replace function public.shares_lobby(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select u = auth.uid() or exists (
    select 1 from lobby_members a join lobby_members b on a.lobby_id = b.lobby_id
    where a.user_id = auth.uid() and b.user_id = u);
$$;

alter table public.photos enable row level security;
drop policy if exists "foto: le mie" on public.photos;
create policy "foto: le mie" on public.photos for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "foto: di chi gioca con me" on public.photos;
create policy "foto: di chi gioca con me" on public.photos for select to authenticated
  using (public.shares_lobby(owner));

-- chi c'è nella lobby, con l'allenatore che porta (nome e foto), per tutti i membri
create or replace function public.lobby_roster(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_member(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'user', m.user_id, 'role', m.role, 'nick', coalesce(p.nickname, p.display_name, ''),
      'trainers', (
        select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.data ->> 'name', 'photo', t.data -> 'photo')), '[]'::jsonb)
        from trainers t where t.owner = m.user_id and t.lobby_id = l and not t.deleted)
    ) order by m.joined_at)
    from lobby_members m left join profiles p on p.id = m.user_id
    where m.lobby_id = l), '[]'::jsonb) end;
$$;

grant select, insert, update, delete on public.photos to authenticated;
revoke all on function public.shares_lobby(uuid) from public, anon;
revoke all on function public.lobby_roster(uuid) from public, anon;
grant execute on function public.shares_lobby(uuid) to authenticated;
grant execute on function public.lobby_roster(uuid) to authenticated;
