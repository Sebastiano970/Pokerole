-- Pokérole v4 · le tessere degli allenatori nella lobby (dicembre 2026)
-- «Chi c'è» nella pagina della lobby mostra la tessera completa di ogni giocatore (come nella bozza L2):
-- per ogni membro, gli allenatori che porta in QUESTA lobby con i soli dati della tessera (nome, rank, soldi,
-- medaglie, foto, aspetto) e i Pokémon che compaiono sulla tessera. Niente zaino, note, obiettivi o statistiche.
-- Solo un'aggiunta: lobby_roster (usata dalla 3.0) non cambia. Si può eseguire più volte.
create or replace function public.lobby_cards(l uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not is_member(l) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'user', m.user_id, 'role', m.role, 'nick', coalesce(p.nickname, p.display_name, ''),
      'trainers', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', t.id, 'name', t.data ->> 'name', 'photo', t.data -> 'photo',
          'card', jsonb_strip_nulls(jsonb_build_object(
            'id', t.id, 'name', t.data -> 'name', 'player', t.data -> 'player', 'age', t.data -> 'age', 'rank', t.data -> 'rank',
            'money', t.data -> 'money', 'badges', t.data -> 'badges', 'photo', t.data -> 'photo', 'avatar', t.data -> 'avatar',
            'card', t.data -> 'card', 'look', t.data -> 'look')),
          -- i Pokémon della tessera: quelli scelti nello Studio, poi la squadra (al massimo 6)
          'comps', (select coalesce(jsonb_agg(x.c), '[]'::jsonb) from (
              select jsonb_build_object('id', s.id, 'sk', s.data -> 'sk', 'sh', s.data -> 'sh', 'name', s.data -> 'name', 'owner', t.id) as c
              from sheets s
              where s.owner = m.user_id and not s.deleted and coalesce(s.trainer_id, s.data ->> 'owner') = t.id
              order by (s.id in (coalesce(t.data -> 'look' ->> 'comp', ''), coalesce(t.data -> 'look' ->> 'peekComp', ''))) desc,
                       (s.data -> 'team' = 'true'::jsonb) desc, s.updated_at desc
              limit 6) x)
        )), '[]'::jsonb)
        from trainers t where t.owner = m.user_id and t.lobby_id = l and not t.deleted)
    ) order by m.joined_at)
    from lobby_members m left join profiles p on p.id = m.user_id
    where m.lobby_id = l), '[]'::jsonb) end;
$$;
revoke all on function public.lobby_cards(uuid) from public, anon;
grant execute on function public.lobby_cards(uuid) to authenticated;
