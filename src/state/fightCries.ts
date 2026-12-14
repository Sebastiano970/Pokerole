// Versi dei Pokémon in lotta (bozze I3 e M4): quando inizia una lotta gli avversari si fanno sentire uno dopo l'altro,
// quando un Pokémon entra in campo (cambio) si sente il suo verso; il Master sente anche chi tocca il turno.
// Si guarda solo come cambia la lotta: aprire la schermata a lotta già iniziata non fa partire niente.
import { useEffect, useRef } from 'react';
import { playCry, prefetchCries } from '../audio/sound';
import { P, spByKey } from '../core/db';

interface Mon {
  key: string;
  side: 'p' | 'f';
  sk: string;
}
interface FightLike {
  id: string;
  live: boolean;
  cur: number;
  round: number;
  list: Mon[];
}

export const dexOfSk = (sk: string | null | undefined) => {
  const i = sk ? spByKey[sk] : undefined;
  return i != null ? P[i]?.d : undefined;
};

/** stesso verso chiesto da due schermate insieme (PC: Sessione e Incontri): suona una volta sola */
const recent = new Map<string, number>();
export function cryOnce(tag: string, sk: string | null | undefined) {
  const now = Date.now();
  const last = recent.get(tag);
  if (last && now - last < 1500) return;
  recent.set(tag, now);
  if (recent.size > 60) recent.clear();
  playCry(dexOfSk(sk));
}

export function useFightCries(f: FightLike | null | undefined, gm: boolean) {
  const prev = useRef<{ id: string; cur: number; round: number; sks: Record<string, string> } | null | undefined>(undefined);
  // versi di chi è in lotta salvati in anticipo (la prima volta arrivano dal sito)
  const sksKey = f ? f.list.map((m) => m.sk).join(',') : '';
  useEffect(() => {
    if (sksKey) prefetchCries(sksKey.split(',').map(dexOfSk));
  }, [sksKey]);
  useEffect(() => {
    const p = prev.current;
    const now = f && f.live ? { id: f.id, cur: f.cur, round: f.round, sks: Object.fromEntries(f.list.map((m) => [m.key, m.sk])) } : null;
    prev.current = now;
    // prima lettura: è solo il punto di partenza
    if (p === undefined || !f || !now) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (!p || p.id !== now.id) {
      // lotta appena iniziata: gli avversari, uno ogni 0,9 s
      f.list
        .filter((m) => m.side === 'f')
        .forEach((m, k) => timers.push(setTimeout(() => cryOnce(now.id + ':start:' + m.key, m.sk), k * 900)));
      return () => timers.forEach(clearTimeout);
    }
    // cambi: un Pokémon nuovo al posto di un altro, o appena entrato
    f.list.forEach((m) => {
      if (p.sks[m.key] !== m.sk) cryOnce(now.id + ':in:' + m.key + ':' + m.sk, m.sk);
    });
    // Master: tocca a qualcun altro (anche a inizio round)
    if (gm && (p.cur !== now.cur || p.round !== now.round)) {
      const m = f.list[now.cur];
      if (m) cryOnce(now.id + ':turn:' + now.round + ':' + now.cur, m.sk);
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f?.id, f?.live, f?.cur, f?.round, f?.list.map((m) => m.key + m.sk).join('|')]);
}
