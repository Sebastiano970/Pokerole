-- Pokérole v4 · inquadratura delle foto degli NPC (dicembre 2026)
-- Aggiunge all'elenco degli NPC che vedono i giocatori anche l'inquadratura della foto scelta dal Master
-- (posizione, zoom, rotazione). Solo additivo: la 3.0 non usa questa funzione e non cambia nulla.
-- Si può eseguire più volte.
create or replace function public.lobby_npcs(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_member(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', n.id,
      'name', n.data ->> 'name', 'role', n.data -> 'role', 'place', n.data ->> 'place', 'rank', n.data -> 'rank', 'av', n.data -> 'av',
      'portrait', n.portrait, 'pf', n.data -> 'pf',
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
