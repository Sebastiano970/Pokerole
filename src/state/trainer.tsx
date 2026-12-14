// Le schede degli allenatori: più d'una (giocatori, PNG del Master), con quella aperta in questo momento
import { createContext, type ReactNode, useContext, useMemo, useRef, useState } from 'react';
import { newTrainer, repairTrainer, type Trainer, trainerHpMax, trainerWpMax } from '../core/trainer';
import { debouncedWriter, KEYS } from './storage';

export interface TrainersState {
  list: Trainer[];
  cur: string;
}
export interface TrainerApi {
  /** l'allenatore aperto */
  t: Trainer;
  list: Trainer[];
  /** modifica l'allenatore aperto e salva; se cambiano i massimi di PS o Volontà, i valori attuali li seguono */
  upd: (fn: (t: Trainer) => void) => void;
  select: (id: string) => void;
  add: () => void;
  remove: (id: string) => void;
  removeMany: (ids: string[]) => void;
  /** sostituisce tutto l'elenco (dati arrivati dal cloud); resta aperto lo stesso allenatore se c'è ancora */
  replaceList: (list: Trainer[]) => void;
}
const Ctx = createContext<TrainerApi | null>(null);
const save = debouncedWriter(KEYS.trainer);

/** legge il salvataggio: elenco di allenatori, oppure il vecchio formato con un allenatore solo */
export function parseTrainers(raw: string | null | undefined): TrainersState {
  try {
    const d = raw ? JSON.parse(raw) : null;
    if (d && Array.isArray(d.list) && d.list.length) {
      const list = d.list.map(repairTrainer);
      return { list, cur: list.some((t: Trainer) => t.id === d.cur) ? d.cur : list[0].id };
    }
    const t = repairTrainer(d);
    return { list: [t], cur: t.id };
  } catch {
    const t = newTrainer();
    return { list: [t], cur: t.id };
  }
}
export function freshTrainers(): TrainersState {
  const t = newTrainer();
  return { list: [t], cur: t.id };
}

/** persist=false: non salva sul dispositivo (allenatore di un giocatore aperto dal Master); onChange riceve ogni nuovo stato */
export function TrainerProvider({ initial, children, persist = true, onChange }: { initial: TrainersState; children: ReactNode; persist?: boolean; onChange?: (s: TrainersState) => void }) {
  const [st, setSt] = useState<TrainersState>(initial);
  const cb = useRef(onChange);
  cb.current = onChange;
  const ref = useRef(st);
  ref.current = st;
  const api = useMemo<TrainerApi>(() => {
    const commit = (n: TrainersState) => {
      ref.current = n;
      setSt(n);
      if (persist) save(() => JSON.stringify({ v: 2, ...n }));
      cb.current?.(n);
    };
    const cur = st.list.find((x) => x.id === st.cur) || st.list[0];
    return {
      t: cur,
      list: st.list,
      upd: (fn) => {
        const s = ref.current;
        const before = s.list.find((x) => x.id === s.cur) || s.list[0];
        const copy = JSON.parse(JSON.stringify(before)) as Trainer;
        fn(copy);
        // come nelle schede Pokémon: il danno subito resta uguale
        const dh = trainerHpMax(copy) - trainerHpMax(before);
        if (dh && copy.hp === before.hp) copy.hp = Math.max(before.hp > 0 ? 1 : 0, before.hp + dh);
        const dw = trainerWpMax(copy) - trainerWpMax(before);
        if (dw && copy.wp === before.wp) copy.wp = Math.max(0, before.wp + dw);
        copy.hp = Math.min(copy.hp, trainerHpMax(copy));
        copy.wp = Math.min(copy.wp, trainerWpMax(copy));
        commit({ ...s, list: s.list.map((x) => (x.id === before.id ? copy : x)) });
      },
      select: (id) => commit({ ...ref.current, cur: id }),
      add: () => {
        const t = newTrainer();
        commit({ list: [...ref.current.list, t], cur: t.id });
      },
      remove: (id) => {
        const s = ref.current;
        const list = s.list.filter((x) => x.id !== id);
        if (!list.length) list.push(newTrainer());
        commit({ list, cur: s.cur === id ? list[0].id : s.cur });
      },
      removeMany: (ids) => {
        const s = ref.current;
        const del = new Set(ids);
        const list = s.list.filter((x) => !del.has(x.id));
        if (!list.length) list.push(newTrainer());
        commit({ list, cur: del.has(s.cur) ? list[0].id : s.cur });
      },
      replaceList: (raw) => {
        const list = raw.map(repairTrainer);
        if (!list.length) list.push(newTrainer());
        const s = ref.current;
        commit({ list, cur: list.some((x) => x.id === s.cur) ? s.cur : list[0].id });
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useTrainer(): TrainerApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('TrainerProvider mancante');
  return v;
}
