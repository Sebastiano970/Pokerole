// Lotta guidata in lobby (fase 10.2): il Master salva lo stato (tutto per lui, la vista per i giocatori);
// i telefoni ricevono un segnale in tempo reale e rileggono la vista. Richieste del giocatore e risposte del Master.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCloud } from './cloud';
import { useShared } from './shared';
import type { CloudApi } from './cloudTypes';
import * as api from '../core/cloud';
import { CloudError } from '../core/cloud';
import { backupPoll, listen } from '../core/realtime';
import { type Fight, type PubFight, toPub } from '../core/fight';
import type { Sheet } from '../core/types';

const NEED = 'Per la lotta in lobby serve fase10-lotta.sql nel database';
async function guard<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof CloudError && (e.status === 404 || /does not exist|schema cache/i.test(e.message))) throw new Error(NEED);
    throw e;
  }
}
const D = async (cloud: CloudApi) => api.db(await cloud.token());

/** quello che salva il Master: la lotta e le schede complete degli avversari */
export interface GmFight {
  fight: Fight;
  sheets: Record<string, Sheet>;
  /** Pokémon dei giocatori entrati in lotta (owner|id), per i PA */
  took: string[];
}
/** riepilogo per un giocatore a fine lotta */
export interface MineSummary {
  pa?: { name: string; sk: string; gain: number; who: string; mine: boolean; d: string }[];
  /** il Master ha chiuso la lotta senza punti allenamento */
  none?: boolean;
  dex?: { sk: string; caught: boolean; isNew: boolean; sh: boolean }[];
}

export type ReqKind = 'capture' | 'switch' | 'flee' | 'react' | 'item' | 'move';
export interface FightReq {
  id: number;
  lobby_id: string;
  from_user: string;
  kind: ReqKind;
  body: Record<string, unknown>;
  status: 'wait' | 'ok' | 'no';
  answer: Record<string, unknown> | null;
  created_at: string;
}
const normReq = (r: Record<string, unknown>): FightReq => ({
  id: Number(r.id),
  lobby_id: String(r.lobby_id),
  from_user: String(r.from_user),
  kind: r.kind as ReqKind,
  body: (r.body && typeof r.body === 'object' ? r.body : {}) as Record<string, unknown>,
  status: (r.status as FightReq['status']) || 'wait',
  answer: r.answer && typeof r.answer === 'object' ? (r.answer as Record<string, unknown>) : null,
  created_at: String(r.created_at ?? ''),
});

/** il Tavolo, dopo i PA di fine lotta, li mette nel riepilogo dei giocatori (se la lotta c'è ancora) */
export async function saveFightMine(cloud: CloudApi, lobby: string, mine: Record<string, MineSummary>) {
  // solo se c'è una lotta appena finita: il riepilogo è quello che i giocatori vedono a fine lotta
  const d = await D(cloud);
  const rows = (await d.select('lobby_fights', 'lobby_id=eq.' + lobby + '&select=pub,mine')) as { pub: { end?: unknown; live?: boolean } | null; mine: Record<string, MineSummary> | null }[];
  const row = rows[0];
  if (!row || !row.pub?.end) return false;
  // si unisce a quello che c'era (es. i Pokémon visti nel Pokédex)
  const all: Record<string, MineSummary> = { ...(row.mine ?? {}) };
  for (const [u, m] of Object.entries(mine)) all[u] = { ...(all[u] ?? {}), ...m };
  await d.update('lobby_fights', 'lobby_id=eq.' + lobby, { mine: all });
  return true;
}

/* ---------- Master ---------- */
/** salvataggi della lotta ancora in viaggio, per lobby (finché ci sono, non si rilegge dal cloud) */
const pendingSaves = new Map<string, number>();
export function useGmFight(lobby: string | null) {
  const cloud = useCloud();
  // la lotta è la stessa per tutte le schermate aperte (Plancia, Incontri, Tavolo…): cambia in una, si vede in tutte
  const [gm, setGm] = useShared<GmFight | null>(lobby ? 'gmfight:' + lobby : null, null);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState('');
  const [reqs, setReqs] = useState<FightReq[]>([]);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const load = useCallback(async () => {
    if (!lobby || !cloud.user) return;
    try {
      const rows = (await guard(async () => (await D(cloud)).select('lobby_fights', 'lobby_id=eq.' + lobby + '&select=gm'))) as { gm: GmFight }[];
      // un salvataggio di questo dispositivo è ancora in viaggio: il valore qui è già il più nuovo
      if (pendingSaves.get(lobby)) return;
      const g = rows[0]?.gm;
      setGm(g && g.fight ? g : null);
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  const loadReqs = useCallback(async () => {
    if (!lobby || !cloud.user) return;
    try {
      const rows = (await (await D(cloud)).select('fight_requests', 'lobby_id=eq.' + lobby + '&status=eq.wait&select=*&order=created_at.asc')) as Record<string, unknown>[];
      setReqs(rows.map(normReq));
    } catch {
      /* database senza fase 10: niente richieste */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  useEffect(() => {
    load();
    loadReqs();
    if (!lobby || !cloud.user) return;
    let on = false;
    // richieste dei giocatori, e la lotta stessa quando la cambia un altro dispositivo del Master (telefono e PC)
    let t: ReturnType<typeof setTimeout> | null = null;
    const l = listen(
      'fight-gm-' + lobby,
      [
        { table: 'fight_requests', filter: 'lobby_id=eq.' + lobby },
        { table: 'fight_ticks', filter: 'lobby_id=eq.' + lobby },
      ],
      cloud.access,
      () => {
        loadReqs();
        if (t) clearTimeout(t);
        t = setTimeout(load, 300);
      },
      (x) => {
        on = x;
        if (x) {
          loadReqs();
          load();
        }
      },
    );
    // riserva: ogni 30 s solo se il tempo reale è giù, altrimenti ogni 2 minuti
    const stop = backupPoll(loadReqs, () => on, 30_000, 120_000);
    return () => {
      l.close();
      stop();
      if (t) clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);

  /** salva la lotta: si vede subito qui, poi va nel cloud (in ordine, uno alla volta) */
  const save = useCallback(
    (g: GmFight | null, mine?: Record<string, MineSummary>) => {
      setGm(g);
      if (!lobby) return Promise.resolve();
      pendingSaves.set(lobby, (pendingSaves.get(lobby) ?? 0) + 1);
      const p = saving.current.then(() =>
        guard(async () => {
          const d = await D(cloud);
          if (!g) await d.remove('lobby_fights', 'lobby_id=eq.' + lobby);
          else await d.upsertOn('lobby_fights', [{ lobby_id: lobby, gm: g, pub: toPub(g.fight), ...(mine ? { mine } : {}) }], 'lobby_id');
        }),
      );
      saving.current = p.catch(() => {});
      p.catch(() => {}).finally(() => pendingSaves.set(lobby, Math.max(0, (pendingSaves.get(lobby) ?? 1) - 1)));
      return p;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lobby, cloud.user?.id],
  );
  /** aggiunge il riepilogo di fine lotta per i giocatori (PA ricevuti), senza toccare la lotta */
  const setMine = useCallback(
    async (mine: Record<string, MineSummary>) => {
      if (!lobby) return;
      await guard(async () => {
        await (await D(cloud)).update('lobby_fights', 'lobby_id=eq.' + lobby, { mine });
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lobby, cloud.user?.id],
  );
  const answer = useCallback(
    async (r: FightReq, ok: boolean, ans: Record<string, unknown> | null = null) => {
      setReqs((x) => x.filter((y) => y.id !== r.id));
      await guard(() => cloud.rpc('answer_request', { r: r.id, ok, ans }));
    },
    [cloud],
  );
  const clearReqs = useCallback(async () => {
    if (!lobby) return;
    setReqs([]);
    await cloud.rpc('clear_requests', { l: lobby }).catch(() => {});
  }, [cloud, lobby]);
  return { gm, loaded, err, save, setMine, reqs, answer, clearReqs, reload: load };
}

/* ---------- giocatore ---------- */
export function useFightView(lobby: string | null) {
  const cloud = useCloud();
  const [pub, setPub] = useState<PubFight | null>(null);
  const [mine, setMine] = useState<MineSummary | null>(null);
  const [mineReqs, setMineReqs] = useState<FightReq[]>([]);
  const [ok, setOk] = useState(true);
  const liveRef = useRef(false);
  const load = useCallback(async () => {
    if (!lobby || !cloud.user) return;
    try {
      const r = (await cloud.rpc('fight_view', { l: lobby })) as { pub: PubFight; mine: MineSummary | null } | null;
      setPub(r && r.pub && r.pub.list ? r.pub : null);
      setMine(r?.mine ?? null);
      setOk(true);
    } catch (e) {
      if (e instanceof CloudError && e.status === 404) setOk(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  const loadReqs = useCallback(async () => {
    if (!lobby || !cloud.user) return;
    try {
      const rows = (await (await D(cloud)).select('fight_requests', 'lobby_id=eq.' + lobby + '&from_user=eq.' + cloud.user.id + '&select=*&order=created_at.desc&limit=20')) as Record<string, unknown>[];
      setMineReqs(rows.map(normReq));
    } catch {
      /* niente */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  useEffect(() => {
    setPub(null);
    load();
    loadReqs();
    if (!lobby || !cloud.user) return;
    const l = listen(
      'fight-' + lobby,
      [
        { table: 'fight_ticks', filter: 'lobby_id=eq.' + lobby },
        { table: 'fight_requests', filter: 'from_user=eq.' + cloud.user.id },
      ],
      cloud.access,
      () => {
        load();
        loadReqs();
      },
      (x) => {
        liveRef.current = x;
        if (x) {
          load();
          loadReqs();
        }
      },
    );
    // riserva: ogni 20 s solo se il tempo reale è giù, altrimenti ogni 2 minuti
    const stop = backupPoll(
      () => {
        load();
        loadReqs();
      },
      () => liveRef.current,
      20_000,
      120_000,
    );
    return () => {
      l.close();
      stop();
      liveRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  // con una richiesta in attesa si controlla più spesso (se il tempo reale non arriva, la risposta arriva lo stesso)
  const waiting = mineReqs.some((r) => r.status === 'wait');
  useEffect(() => {
    if (!waiting) return;
    // con il tempo reale la risposta arriva da sola: qui solo una riserva (4 s se è giù, 20 s se funziona)
    return backupPoll(loadReqs, () => liveRef.current, 4000, 20_000);
  }, [waiting, loadReqs]);
  /** chiede qualcosa al Master */
  const ask = useCallback(
    async (kind: ReqKind, body: Record<string, unknown>) => {
      if (!lobby) return null;
      const rows = (await guard(async () => (await D(cloud)).insert('fight_requests', [{ lobby_id: lobby, kind, body }]))) as Record<string, unknown>[];
      const r = rows[0] ? normReq(rows[0]) : null;
      if (r) setMineReqs((x) => [r, ...x]);
      return r;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lobby, cloud.user?.id],
  );
  const cancel = useCallback(
    async (r: FightReq) => {
      setMineReqs((x) => x.filter((y) => y.id !== r.id));
      await (await D(cloud)).remove('fight_requests', 'id=eq.' + r.id).catch(() => {});
    },
    [cloud],
  );
  return { pub, mine, ok, reqs: mineReqs, ask, cancel, reload: load };
}
