// «Forse cercavi…»: il nome di Pokémon più vicino a quello scritto (distanza di Levenshtein, senza accenti e maiuscole)
import { P, pname } from './db';

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

let names: { key: string; show: string; i: number }[] | null = null;
function all() {
  if (!names) {
    const seen = new Set<string>();
    names = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const show = pname(p).replace(/\s*\(.*\)$/, '');
      const key = norm(show);
      if (key && !seen.has(key)) {
        seen.add(key);
        names.push({ key, show, i });
      }
    }
  }
  return names;
}

/** il nome più vicino; null se nessuno è abbastanza vicino (al massimo 1 errore ogni 3 lettere) */
export function closestName(q: string): string | null {
  const k = norm(q);
  if (k.length < 3) return null;
  let best: { show: string; d: number } | null = null;
  for (const n of all()) {
    if (Math.abs(n.key.length - k.length) > 3) continue;
    const d = levenshtein(k, n.key);
    if (!best || d < best.d) best = { show: n.show, d };
  }
  return best && best.d > 0 && best.d <= Math.max(1, Math.floor(k.length / 3)) ? best.show : null;
}

/** i nomi più vicini (al massimo n), dal più simile, con l'indice della specie per la miniatura */
export function closestNames(q: string, n = 2): { name: string; i: number }[] {
  const k = norm(q);
  if (k.length < 3) return [];
  const lim = Math.max(1, Math.floor(k.length / 3));
  const out: { name: string; i: number; d: number }[] = [];
  for (const x of all()) {
    if (Math.abs(x.key.length - k.length) > 3) continue;
    const d = levenshtein(k, x.key);
    if (d > 0 && d <= lim) out.push({ name: x.show, i: x.i, d });
  }
  return out
    .sort((a, b) => a.d - b.d || a.name.localeCompare(b.name))
    .slice(0, n)
    .map(({ name, i }) => ({ name, i }));
}
