// NPC della lobby (fase 9.4): il Master li legge e li cambia sulle tabelle (solo lui ha il permesso);
// i giocatori li leggono con lobby_npcs(), che dà solo quello che hanno scoperto.
import { useCallback, useEffect, useState } from 'react';
import { useCloud } from './cloud';
import type { CloudApi } from './cloudTypes';
import * as api from '../core/cloud';
import { CloudError } from '../core/cloud';
import { type Npc, type NpcData, normNpc, normSeen, NPC_ROLES, type NpcSeen } from '../core/npc';
import { useShared } from './shared';
import { useLobbyFeed } from './lobbyFeed';
import { listen } from '../core/realtime';

const NEED = 'Per gli NPC serve fase9-master.sql nel database';
/** traduce «tabella o funzione mancante» nel file SQL da eseguire */
async function guard<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof CloudError && (e.status === 404 || /does not exist|schema cache/i.test(e.message))) throw new Error(NEED);
    throw e;
  }
}
const D = async (cloud: CloudApi) => api.db(await cloud.token());

/** le prime carte del mazzo (per l'ingresso dell'app NPC): nome, o ??? se segreto, e colore del ruolo */
const decks = new Map<string, { n: string; c: string }[]>();
export const npcDeck = (lobby: string) => decks.get(lobby);

export function npcActions(cloud: CloudApi, lobby: string) {
  return {
    list: () =>
      guard(async () => {
        const d = await D(cloud);
        const [rows, facts] = await Promise.all([
          d.select('npcs', 'lobby_id=eq.' + lobby + '&select=*&order=updated_at.desc'),
          d.select('npc_facts', 'lobby_id=eq.' + lobby + '&select=*&order=pos.asc'),
        ]);
        return (rows as Record<string, unknown>[]).map((r) => normNpc(r, facts as Record<string, unknown>[]));
      }),
    create: (data: NpcData, o: { portrait: string | null; notes: string; hidden: boolean; first: string }) =>
      guard(async () => {
        const d = await D(cloud);
        const [row] = (await d.insert('npcs', [{ lobby_id: lobby, data, portrait: o.portrait, notes: o.notes, hidden: o.hidden }])) as { id: string }[];
        // la prima cosa che sanno i giocatori: già scoperta da tutti
        if (o.first.trim()) await d.insert('npc_facts', [{ npc_id: row.id, lobby_id: lobby, body: o.first.trim().slice(0, 600), to_all: true, pos: 0 }]);
        return row.id;
      }),
    update: (id: string, v: { data?: NpcData; portrait?: string | null; notes?: string; hidden?: boolean }) =>
      guard(async () => {
        await (await D(cloud)).update('npcs', 'id=eq.' + id, v);
      }),
    remove: (id: string) =>
      guard(async () => {
        await (await D(cloud)).remove('npcs', 'id=eq.' + id);
      }),
    addFact: (npc: string, body: string, pos: number) =>
      guard(async () => {
        await (await D(cloud)).insert('npc_facts', [{ npc_id: npc, lobby_id: lobby, body: body.trim().slice(0, 600), pos }]);
      }),
    reveal: (fact: string, all: boolean, users: string[], notify: boolean) => guard(() => cloud.rpc('reveal_fact', { f: fact, all_: all, users, notify })),
    removeFact: (fact: string) =>
      guard(async () => {
        await (await D(cloud)).remove('npc_facts', 'id=eq.' + fact);
      }),
    show: (npc: string, on: boolean, notify: boolean) => guard(() => cloud.rpc('show_npc', { n: npc, on_: on, notify })),
  };
}

/** prepara il mazzo per l'ingresso dell'app NPC (dalla Plancia, prima che l'app si apra) */
export function prefetchDeck(cloud: CloudApi, lobby: string) {
  if (decks.has(lobby)) return;
  npcActions(cloud, lobby)
    .list()
    .then((l) => decks.set(lobby, l.slice(0, 4).map((n) => ({ n: n.hidden ? '???' : n.data.name || '???', c: NPC_ROLES[n.data.role][1] }))))
    .catch(() => {});
}

/** NPC del Master (con le note segrete) */
export function useNpcs(lobby: string | null) {
  const cloud = useCloud();
  // stesso elenco per tutte le schermate aperte (app NPC, Plancia, Incontri): cambia in una, si vede in tutte
  const [list, setList] = useShared<Npc[] | null>(lobby ? 'npcs:' + lobby : null, null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    if (!lobby) return;
    try {
      const l = await npcActions(cloud, lobby).list();
      setList(l);
      decks.set(lobby, l.slice(0, 4).map((n) => ({ n: n.hidden ? '???' : n.data.name || '???', c: NPC_ROLES[n.data.role][1] })));
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setList((l) => l ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  useEffect(() => {
    load();
    if (!lobby || !cloud.user) return;
    // cambiati da un altro dispositivo del Master (telefono ↔ PC): si ricaricano da soli
    let t: ReturnType<typeof setTimeout> | null = null;
    const l = listen(
      'npc-' + lobby,
      [
        { table: 'npcs', filter: 'lobby_id=eq.' + lobby },
        { table: 'npc_facts', filter: 'lobby_id=eq.' + lobby },
      ],
      cloud.access,
      () => {
        if (t) clearTimeout(t);
        t = setTimeout(load, 400);
      },
    );
    return () => {
      l.close();
      if (t) clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  return { list, setList, err, load };
}

/** NPC che un giocatore conosce in una lobby (si aggiorna con gli avvisi della lobby) */
export function useSeenNpcs(lobby: string | null, tick = 0) {
  const cloud = useCloud();
  const [list, setList] = useState<NpcSeen[] | null>(null);
  // si rilegge quando il Master mostra un NPC o scopre una nota (arriva un avviso), ovunque sia aperta la schermata
  const { feed } = useLobbyFeed(lobby ?? undefined);
  const feedKey = feed.length + ':' + (feed[0]?.id ?? '');
  useEffect(() => {
    if (!lobby || !cloud.user) return;
    let dead = false;
    cloud
      .rpc('lobby_npcs', { l: lobby })
      .then((r) => !dead && setList(Array.isArray(r) ? (r as Record<string, unknown>[]).map(normSeen) : []))
      .catch(() => !dead && setList((l) => l ?? []));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id, tick, feedKey]);
  return list;
}
