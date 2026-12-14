-- Tallgrass (Pokérole v4) · incontri salvati dal Master (dicembre 2026)
-- Il Master salva gli incontri preparati (selvatici generati e NPC da sfidare, con le loro schede) per usarli in
-- una sessione successiva. Li legge e li scrive solo il Master della lobby: i giocatori non li vedono.
-- Solo additivo: una tabella nuova, la 3.0 non la usa. Si può eseguire più volte.
create table if not exists public.lobby_encounters (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null references public.lobbies (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lobby_encounters_lobby on public.lobby_encounters (lobby_id, updated_at desc);
drop trigger if exists lobby_encounters_touch on public.lobby_encounters;
create trigger lobby_encounters_touch before update on public.lobby_encounters for each row execute function public.touch();
alter table public.lobby_encounters enable row level security;
drop policy if exists "incontri salvati: il Master" on public.lobby_encounters;
create policy "incontri salvati: il Master" on public.lobby_encounters for all to authenticated
  using (public.is_gm(lobby_id)) with check (public.is_gm(lobby_id));
revoke all on public.lobby_encounters from public, anon, authenticated;
grant select, insert, update, delete on public.lobby_encounters to authenticated;
-- al massimo 60 incontri salvati per lobby (i più vecchi si cancellano da sé)
create or replace function public.lobby_encounters_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from lobby_encounters where id in (
    select id from lobby_encounters where lobby_id = new.lobby_id order by updated_at desc offset 60);
  return new;
end $$;
drop trigger if exists lobby_encounters_cap on public.lobby_encounters;
create trigger lobby_encounters_cap after insert on public.lobby_encounters for each row execute function public.lobby_encounters_cap();
