// Box separato dalla Squadra (fase 3.2–3.3): 6 posti in squadra, 30 per Box.
// Ogni scheda fuori squadra ha un posto (box, slot) salvato nella scheda; i nomi dei Box stanno nell'allenatore.
// Se due schede chiedono lo stesso posto, o il posto manca, si sistemano nel primo libero: nessuna scheda si perde,
// e se non c'è più spazio si aggiungono Box.
import type { Sheet } from './types';

export const BOX_SIZE = 30;
export const TEAM_MAX = 6;

export interface Place {
  box: number;
  slot: number;
}

export interface BoxLayout {
  /** per ogni Box, i 30 posti: id della scheda o null */
  boxes: (string | null)[][];
  /** dove sta ogni scheda del Box */
  at: Record<string, Place>;
}

export const boxName = (names: string[] | undefined, i: number) => (names?.[i] || '').trim() || 'Box ' + (i + 1);

/** disposizione dei Box: rispetta i posti salvati, sistema gli altri nell'ordine della lista */
export function boxLayout(sheets: Sheet[], boxCount: number): BoxLayout {
  const boxed = sheets.filter((s) => !s.team && !s.wild);
  const need = Math.max(1, boxCount, Math.ceil(boxed.length / BOX_SIZE));
  const boxes: (string | null)[][] = Array.from({ length: need }, () => Array(BOX_SIZE).fill(null));
  const at: Record<string, Place> = {};
  const later: Sheet[] = [];
  for (const s of boxed) {
    const b = s.box;
    const k = s.slot;
    if (typeof b === 'number' && typeof k === 'number' && b >= 0 && k >= 0 && k < BOX_SIZE && b < boxes.length && !boxes[b][k]) {
      boxes[b][k] = s.id;
      at[s.id] = { box: b, slot: k };
    } else later.push(s);
  }
  for (const s of later) {
    const p = firstFree(boxes, typeof s.box === 'number' ? s.box : 0);
    const q = p ?? { box: boxes.push(Array(BOX_SIZE).fill(null)) - 1, slot: 0 };
    boxes[q.box][q.slot] = s.id;
    at[s.id] = q;
  }
  return { boxes, at };
}

/** primo posto libero, partendo dal Box preferito e poi negli altri */
export function firstFree(boxes: (string | null)[][], prefer = 0): Place | null {
  const order = [prefer, ...boxes.map((_, i) => i).filter((i) => i !== prefer)];
  for (const b of order) {
    const k = boxes[b]?.indexOf(null) ?? -1;
    if (k >= 0) return { box: b, slot: k };
  }
  return null;
}

export const freeIn = (boxes: (string | null)[][], b: number) => (boxes[b] || []).filter((x) => !x).length;

/** proposte quando il Box scelto è pieno: altri Box con posto (più liberi prima) e un Box nuovo */
export function fullOptions(layout: BoxLayout, full: number): { box: number; free: number }[] {
  return layout.boxes
    .map((_, i) => ({ box: i, free: freeIn(layout.boxes, i) }))
    .filter((o) => o.box !== full && o.free > 0)
    .sort((a, b) => b.free - a.free || a.box - b.box);
}
