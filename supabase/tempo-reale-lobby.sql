-- =====================================================================
-- Pokérole 4 · Lobby in tempo reale — SOLO AGGIUNTE, si può rieseguire
-- Pausa, meteo, luogo e momento della sessione (e i giocatori che entrano) arrivano subito ai telefoni:
-- senza, si vedevano solo al ritorno sull'app o dopo qualche minuto.
-- Le regole di accesso restano quelle di sempre: ognuno riceve solo le lobby di cui fa parte.
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lobbies') then
      alter publication supabase_realtime add table public.lobbies;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lobby_members') then
      alter publication supabase_realtime add table public.lobby_members;
    end if;
    -- NPC del Master: cambiati sul PC si aggiornano anche sul telefono (li vede solo il Master, come sempre)
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'npcs') then
      alter publication supabase_realtime add table public.npcs;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'npc_facts') then
      alter publication supabase_realtime add table public.npc_facts;
    end if;
  end if;
end $$;
