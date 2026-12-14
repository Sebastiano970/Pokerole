// Richiesta «apri questa scheda» da chi non ha la navigazione a portata (animazioni degli eventi, scambi):
// la raccoglie la cornice attiva (telefono, PC o tavolo) e apre la scheda nel modo giusto.
type Fn = (id: string) => void;
const subs = new Set<Fn>();

export function onOpenSheet(f: Fn) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

/** apre la scheda con quell'id (se nessuno ascolta non succede niente) */
export function requestOpenSheet(id: string) {
  subs.forEach((f) => f(id));
}

/** c'è qualcuno che sa aprire le schede */
export const canOpenSheet = () => subs.size > 0;
