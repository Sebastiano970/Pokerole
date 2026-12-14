// Ordine dei turni del Master: la lotta e la finestra che resta sopra a tutte le pagine.
// Si salva sul dispositivo, così se l'app si chiude a metà lotta si riparte da dove eri.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EMPTY_TURNS, type TurnState } from '../core/turns';

export interface TurnUi {
  /** finestra visibile */
  open: boolean;
  /** finestra abbassata (solo la barretta col round e chi agisce) */
  min: boolean;
  /** foglio per scegliere chi combatte */
  setup: boolean;
  /** posizione della finestra spostata a mano (angolo in alto a sinistra); null = in basso a destra */
  pos: { x: number; y: number } | null;
}

const KEY = 'pokerole-turni';
const UI0: TurnUi = { open: false, min: false, setup: false, pos: null };

let state: TurnState = EMPTY_TURNS;
let ui: TurnUi = UI0;
const ls = new Set<() => void>();
const emit = () => ls.forEach((x) => x());

let t: ReturnType<typeof setTimeout> | null = null;
const save = () => {
  if (t) clearTimeout(t);
  t = setTimeout(() => {
    // il foglio di scelta non si riapre da solo al prossimo avvio
    AsyncStorage.setItem(KEY, JSON.stringify({ state, ui: { ...ui, setup: false } })).catch(() => {});
  }, 300);
};

let loaded = false;
AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (loaded || !raw) return;
    const v = JSON.parse(raw) as { state?: TurnState; ui?: Partial<TurnUi> };
    if (v.state && Array.isArray(v.state.list)) state = { list: v.state.list, current: v.state.current ?? null, round: Math.max(1, Number(v.state.round) || 1) };
    if (v.ui) ui = { ...UI0, ...v.ui, setup: false };
    emit();
  })
  .catch(() => {})
  .finally(() => {
    loaded = true;
  });

export const setTurns = (f: (s: TurnState) => TurnState) => {
  loaded = true;
  state = f(state);
  emit();
  save();
};
export const setTurnUi = (patch: Partial<TurnUi>) => {
  loaded = true;
  ui = { ...ui, ...patch };
  emit();
  save();
};

/** apre l'ordine dei turni: la finestra se la lotta è già partita, altrimenti la scelta di chi combatte */
export const openTurns = () => (state.current != null ? setTurnUi({ open: true, min: false }) : setTurnUi({ setup: true }));
/** fine della lotta: via i combattenti e la finestra */
export const endFight = () => {
  setTurns(() => EMPTY_TURNS);
  setTurnUi({ open: false, min: false, setup: false });
};

const sub = (f: () => void) => {
  ls.add(f);
  return () => {
    ls.delete(f);
  };
};
export const useTurns = () => useSyncExternalStore(sub, () => state);
export const useTurnUi = () => useSyncExternalStore(sub, () => ui);
