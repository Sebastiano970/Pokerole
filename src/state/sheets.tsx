// Le schede salvate: elenco + azioni. Le azioni sono stabili (non cambiano mai), così chi le usa non si ridisegna
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Sheet } from '../core/types';
import { bindBackup } from '../core/backup';
import { keepDamage } from '../core/rules';
import { debouncedWriter, KEYS } from './storage';

export interface SheetActions {
  getSheet: (id: string) => Sheet | undefined;
  /** modifica una copia della scheda e la salva */
  updateSheet: (id: string, fn: (s: Sheet) => void) => void;
  /** passa le schede a un altro tuo allenatore: finiscono in fondo al suo Box */
  moveSheets: (ids: string[], owner: string) => void;
  addSheets: (list: Sheet[]) => void;
  insertSheetAfter: (afterId: string, s: Sheet) => void;
  deleteSheet: (id: string) => void;
  /** cancella più schede insieme */
  deleteMany: (ids: string[]) => void;
  /** cancella tutte le schede di uno o più allenatori */
  deleteOwned: (owner: string | string[]) => void;
  /** nuovo ordine: ids nell'ordine voluto e chi sta in squadra */
  reorder: (ids: string[], teamIds: Set<string>) => void;
  replaceAll: (list: Sheet[]) => void;
}

const ListCtx = createContext<Sheet[] | null>(null);
const ActCtx = createContext<SheetActions | null>(null);

const save = debouncedWriter(KEYS.sheets);

/**
 * persist=false: non salva sul dispositivo e non si collega a importa/esporta (schede di un giocatore aperte dal Master);
 * onChange riceve ogni nuovo elenco.
 */
export function SheetsProvider({ initial, owner, owners, children, persist = true, onChange }: { initial: Sheet[]; owner: string; owners: string; children: ReactNode; persist?: boolean; onChange?: (list: Sheet[]) => void }) {
  const cb = useRef(onChange);
  cb.current = onChange;
  const [sheets, setSheets] = useState<Sheet[]>(initial);
  const ref = useRef<Sheet[]>(initial);
  const own = useRef({ cur: owner, ids: new Set(owners.split(',')) });
  own.current = { cur: owner, ids: new Set(owners.split(',')) };
  /** chi arriva senza allenatore (schede vecchie, importate, nuove) va a quello in gioco */
  const adopt = (s: Sheet): Sheet => (s.owner && own.current.ids.has(s.owner) ? s : { ...s, owner: own.current.cur });

  const actions = useMemo<SheetActions>(() => {
    const commit = (list: Sheet[]) => {
      ref.current = list;
      setSheets(list);
      if (persist) save(() => JSON.stringify(list));
      cb.current?.(list);
    };
    return {
      getSheet: (id) => ref.current.find((s) => s.id === id),
      updateSheet: (id, fn) =>
        commit(
          ref.current.map((s) => {
            if (s.id !== id) return s;
            const copy = JSON.parse(JSON.stringify(s)) as Sheet;
            fn(copy);
            keepDamage(s, copy);
            return copy;
          }),
        ),
      moveSheets: (ids, owner) => {
        const mv = new Set(ids);
        const stay = ref.current.filter((s) => !mv.has(s.id));
        const go = ref.current.filter((s) => mv.has(s.id)).map((s) => ({ ...s, owner, team: false }));
        commit([...stay, ...go]);
      },
      addSheets: (add) => commit([...ref.current, ...add.map((x) => ({ ...x, owner: own.current.cur }))]),
      insertSheetAfter: (afterId, s) => {
        const list = ref.current.slice();
        const i = list.findIndex((x) => x.id === afterId);
        list.splice(i < 0 ? list.length : i + 1, 0, { ...s, owner: list[i]?.owner || own.current.cur });
        commit(list);
      },
      deleteSheet: (id) => commit(ref.current.filter((s) => s.id !== id)),
      deleteMany: (ids) => {
        const del = new Set(ids);
        commit(ref.current.filter((s) => !del.has(s.id)));
      },
      deleteOwned: (o) => {
        const del = new Set(Array.isArray(o) ? o : [o]);
        commit(ref.current.filter((s) => !s.owner || !del.has(s.owner)));
      },
      reorder: (ids, teamIds) => {
        const by: Record<string, Sheet> = {};
        ref.current.forEach((s) => (by[s.id] = s));
        const seen: Record<string, boolean> = {};
        const out: Sheet[] = [];
        ids.forEach((id) => {
          const s = by[id];
          if (s && !seen[id]) {
            seen[id] = true;
            out.push(s.team === teamIds.has(id) ? s : { ...s, team: teamIds.has(id) });
          }
        });
        ref.current.forEach((s) => {
          if (!seen[s.id]) out.push(s);
        });
        commit(out);
      },
      replaceAll: (list) => commit(list),
    };
  }, []);

  useEffect(() => {
    if (!persist) return;
    bindBackup((add) => actions.addSheets(add), () => ref.current.filter((s) => s.owner === own.current.cur && !s.wild));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions]);

  // schede senza allenatore (salvataggi vecchi o allenatore sparito): vanno a quello in gioco
  useEffect(() => {
    if (ref.current.some((s) => !s.owner || !own.current.ids.has(s.owner))) actions.replaceAll(ref.current.map(adopt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, owners, actions]);

  return (
    <ActCtx.Provider value={actions}>
      <OwnerCtx.Provider value={owner}>
        <ListCtx.Provider value={sheets}>{children}</ListCtx.Provider>
      </OwnerCtx.Provider>
    </ActCtx.Provider>
  );
}

/** tutte le schede (si ridisegna quando cambiano) */
export function useSheets(): Sheet[] {
  const s = useContext(ListCtx);
  if (!s) throw new Error('SheetsProvider mancante');
  return s;
}
/** solo le azioni (non si ridisegna mai per colpa delle schede) */
export function useSheetActions(): SheetActions {
  const a = useContext(ActCtx);
  if (!a) throw new Error('SheetsProvider mancante');
  return a;
}
const OwnerCtx = createContext('');
/** le schede (squadra e PC) dell'allenatore in gioco, senza gli incontri */
export function useMySheets(): Sheet[] {
  const all = useSheets();
  const o = useContext(OwnerCtx);
  return useMemo(() => all.filter((s) => s.owner === o && !s.wild), [all, o]);
}
/** gli incontri casuali (generati, non ancora catturati) dell'allenatore in gioco */
export function useEncounters(): Sheet[] {
  const all = useSheets();
  const o = useContext(OwnerCtx);
  return useMemo(() => all.filter((s) => s.owner === o && s.wild), [all, o]);
}
/** le schede dello stesso gruppo di questa (stesso allenatore; incontri con incontri, squadra e PC insieme) */
export function useGroupOf(id: string): Sheet[] {
  const all = useSheets();
  const me = all.find((s) => s.id === id);
  const o = me?.owner, w = !!me?.wild;
  return useMemo(() => (me ? all.filter((s) => s.owner === o && !!s.wild === w) : []), [all, o, w, me]);
}
/** una sola scheda */
export function useSheet(id: string): Sheet | undefined {
  return useSheets().find((s) => s.id === id);
}
