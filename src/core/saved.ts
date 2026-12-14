// Lettura delle schede salvate (testo JSON) con riparazione di quelle vecchie o incomplete
import type { Sheet } from './types';
import { repairSheet, teamCount } from './rules';

/** legge le schede salvate e ripara quelle vecchie o incomplete */
export function parseSheets(raw: string | null): Sheet[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const out: Sheet[] = [];
    arr.forEach((x) => {
      const s = repairSheet(x, teamCount(out));
      if (s) out.push(s);
    });
    return out;
  } catch {
    return [];
  }
}
