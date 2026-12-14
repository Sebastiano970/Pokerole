// Stato condiviso tra più schermate aperte insieme (es. sul PC: Plancia e Incontri, o Plancia e app NPC).
// Ogni hook aveva la sua copia: se una schermata cambiava qualcosa, l'altra lo vedeva solo ricaricando la pagina.
// Con useShared tutte le schermate che usano la stessa chiave vedono subito lo stesso valore.
import { useCallback, useEffect, useState } from 'react';

interface Box {
  v: unknown;
  subs: Set<(v: unknown) => void>;
}
const boxes = new Map<string, Box>();
const boxOf = (k: string, init: unknown) => {
  let b = boxes.get(k);
  if (!b) boxes.set(k, (b = { v: init, subs: new Set() }));
  return b;
};

export function useShared<T>(key: string | null, init: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => (key ? (boxOf(key, init).v as T) : init));
  useEffect(() => {
    if (!key) {
      setV(init);
      return;
    }
    const b = boxOf(key, init);
    setV(b.v as T);
    const f = (x: unknown) => setV(x as T);
    b.subs.add(f);
    return () => {
      b.subs.delete(f);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(
    (x: T | ((p: T) => T)) => {
      if (!key) return setV(x);
      const b = boxOf(key, init);
      b.v = typeof x === 'function' ? (x as (p: T) => T)(b.v as T) : x;
      b.subs.forEach((f) => f(b.v));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [v, set];
}
