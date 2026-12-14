// Incontri salvati dal Master: selvatici generati e NPC da sfidare (con le loro schede), da riprendere in una
// sessione successiva. Stanno nel cloud (tabella lobby_encounters, solo il Master della lobby): si vedono sia dal
// telefono sia dal PC. Serve incontri-salvati.sql nel database.
import { useCallback, useEffect, useState } from 'react';
import { useCloud } from './cloud';
import type { CloudApi } from './cloudTypes';
import * as api from '../core/cloud';
import { CloudError } from '../core/cloud';
import type { Sheet } from '../core/types';
import { useShared } from './shared';

export interface SavedWild {
  id: string;
  s: Sheet;
  sh: boolean;
}
export interface SavedFoe {
  key: string;
  s: Sheet;
  sh: boolean;
  who: string;
  npc?: string;
  bench?: Sheet[];
}
export interface SavedEnc {
  id: string;
  name: string;
  at: string;
  w: SavedWild[];
  f: SavedFoe[];
}

export const NEED_ENC = 'Per salvare gli incontri serve incontri-salvati.sql nel database';
async function guard<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof CloudError && (e.status === 404 || /does not exist|schema cache/i.test(e.message))) throw new Error(NEED_ENC);
    throw e;
  }
}
const D = async (cloud: CloudApi) => api.db(await cloud.token());

function norm(r: Record<string, unknown>): SavedEnc {
  const d = (r.data || {}) as { w?: SavedWild[]; f?: SavedFoe[] };
  return { id: String(r.id), name: String(r.name || 'Incontro'), at: String(r.updated_at || r.created_at || ''), w: Array.isArray(d.w) ? d.w : [], f: Array.isArray(d.f) ? d.f : [] };
}

export function useSavedEncounters(lobby: string | null) {
  const cloud = useCloud();
  const [list, setList] = useShared<SavedEnc[] | null>(lobby ? 'enc:' + lobby : null, null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    if (!lobby || !cloud.user) return;
    try {
      const rows = (await guard(async () => (await D(cloud)).select('lobby_encounters', 'lobby_id=eq.' + lobby + '&select=*&order=updated_at.desc'))) as Record<string, unknown>[];
      setList(rows.map(norm));
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setList((l) => l ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  useEffect(() => {
    load();
  }, [load]);
  /** salva (nuovo, o sovrascrive quello con lo stesso id) */
  const save = useCallback(
    async (name: string, w: SavedWild[], f: SavedFoe[], id?: string) => {
      if (!lobby) return;
      const data = { w, f };
      await guard(async () => {
        const d = await D(cloud);
        if (id) await d.update('lobby_encounters', 'id=eq.' + id, { name: name.slice(0, 60), data });
        else await d.insert('lobby_encounters', [{ lobby_id: lobby, name: name.slice(0, 60), data }]);
      });
      await load();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lobby, cloud.user?.id, load],
  );
  const remove = useCallback(
    async (id: string) => {
      setList((l) => (l ?? []).filter((x) => x.id !== id));
      await guard(async () => (await D(cloud)).remove('lobby_encounters', 'id=eq.' + id));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cloud.user?.id],
  );
  return { list: list ?? [], loaded: list != null, err, load, save, remove };
}
