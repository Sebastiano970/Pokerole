// Ordine dei turni in lotta (per il Master): calcoli puri.
// Manuale, p. 56: Iniziativa = Destrezza + Allerta + 1d6; agisce prima chi ha il totale più alto.
// A parità si guarda il valore di base (senza dado), poi l'ordine d'inserimento.
export interface Fighter {
  /** id della scheda, oppure «m…» per chi è stato aggiunto a mano */
  id: string;
  name: string;
  /** Iniziativa di base (Destrezza + Allerta, +3 dal Rank Master); 0 per chi è aggiunto a mano col totale */
  base: number;
  /** dado tirato (1–6); 0 se il totale è stato scritto a mano */
  die: number;
  /** totale usato per l'ordine */
  total: number;
  /** aggiunto a mano (Pokémon dei giocatori): non è legato a una scheda */
  manual?: boolean;
}

export interface TurnState {
  /** combattenti nell'ordine d'inserimento */
  list: Fighter[];
  /** id di chi sta agendo */
  current: string | null;
  round: number;
}

export const EMPTY_TURNS: TurnState = { list: [], current: null, round: 1 };

/** ordine d'azione: totale più alto prima, poi base più alta, poi chi è stato inserito prima */
export function turnOrder(list: Fighter[]): Fighter[] {
  return list
    .map((f, i) => ({ f, i }))
    .sort((a, b) => b.f.total - a.f.total || b.f.base - a.f.base || a.i - b.i)
    .map((x) => x.f);
}

/** tira l'iniziativa per tutti quelli legati a una scheda (i totali scritti a mano restano) e riparte dal primo */
export function rollAll(st: TurnState, d6: () => number): TurnState {
  const list = st.list.map((f) => {
    if (f.manual) return f;
    const die = d6();
    return { ...f, die, total: f.base + die };
  });
  return { list, round: 1, current: turnOrder(list)[0]?.id ?? null };
}

/**
 * passa al prossimo che può agire (skip = id di chi è svenuto o fuori gioco);
 * finito il giro si torna al primo e il round sale di 1
 */
export function nextTurn(st: TurnState, skip: (id: string) => boolean = () => false): TurnState {
  const order = turnOrder(st.list).filter((f) => !skip(f.id) || f.id === st.current);
  if (!order.length) return { ...st, current: null };
  const able = order.filter((f) => !skip(f.id));
  if (!able.length) return { ...st, current: null };
  const i = order.findIndex((f) => f.id === st.current);
  for (let k = i + 1; k < order.length; k++) if (!skip(order[k].id)) return { ...st, current: order[k].id };
  return { ...st, current: able[0].id, round: st.round + (i >= 0 ? 1 : 0) };
}

/** toglie un combattente; se era il suo turno passa al successivo */
export function removeFighter(st: TurnState, id: string): TurnState {
  if (st.current !== id) return { ...st, list: st.list.filter((f) => f.id !== id) };
  const moved = nextTurn(st);
  const list = st.list.filter((f) => f.id !== id);
  return { ...moved, list, current: list.some((f) => f.id === moved.current) ? moved.current : null };
}

/** il Master corregge un totale a mano (dado ritirato al tavolo, bonus, errore): l'ordine si rifà */
export function setTotal(st: TurnState, id: string, total: number): TurnState {
  const v = Math.max(0, Math.min(99, Math.round(total) || 0));
  return { ...st, list: st.list.map((f) => (f.id === id ? { ...f, total: v, die: f.manual ? 0 : Math.max(0, v - f.base) } : f)) };
}

/** cambia il round a mano (minimo 1) */
export function setRound(st: TurnState, round: number): TurnState {
  return { ...st, round: Math.max(1, Math.min(999, Math.round(round) || 1)) };
}
