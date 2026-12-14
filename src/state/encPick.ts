// Specie scelta fuori da Incontri (Pokédex del Master: «Usa negli Incontri»): il generatore la prende appena si apre
import { useEffect } from 'react';

let pick: number | null = null;
const subs = new Set<(v: number) => void>();

export function setEncPick(i: number) {
  pick = i;
  subs.forEach((f) => f(i));
}

/** chiama `on` con la specie scelta (subito se è già in attesa) e la consuma */
export function useEncPick(on: (i: number) => void) {
  useEffect(() => {
    const f = (i: number) => {
      pick = null;
      on(i);
    };
    if (pick != null) f(pick);
    subs.add(f);
    return () => {
      subs.delete(f);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
