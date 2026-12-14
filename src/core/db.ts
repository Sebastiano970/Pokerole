// Dati del manuale caricati una volta sola, con gli indici di ricerca
import type { Ability, Item, Move, Nature, Pokemon } from './types';
import { TYPE_IT } from './constants';
import pokemonJson from '../data/pokemon.json';
import movesJson from '../data/moves.json';
import abilitiesJson from '../data/abilities.json';
import namesJson from '../data/names_it.json';
import naturesJson from '../data/natures.json';
import itemsJson from '../data/items.json';
import evofromJson from '../data/evofrom.json';
import typechartJson from '../data/typechart.json';

export const P = pokemonJson as unknown as Pokemon[];
export const M = movesJson as unknown as Move[];
export const A = abilitiesJson as unknown as Ability[];
export const NIT = namesJson as unknown as { m: Record<string, string>; a: Record<string, string> };
export const NATURES = naturesJson as unknown as Nature[];
export const ITEMS = itemsJson as unknown as Item[];
export const EVOFROM = evofromJson as unknown as number[];
export const TYPE_CHART = typechartJson as unknown as Record<string, Record<string, number>>;

export const ITEM_BY: Record<string, Item> = {};
ITEMS.forEach((x) => (ITEM_BY[x.id] = x));

/** toglie accenti e maiuscole per la ricerca */
export function norm(s: unknown): string {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function pname(p: Pokemon): string {
  return p.n + (p.f ? ' (' + p.f + ')' : '');
}
export function speciesKey(p: Pokemon): string {
  return p.d + '|' + p.n + '|' + (p.f || '');
}

export const mIdx: Record<string, number> = {};
export const aIdx: Record<string, number> = {};
M.forEach((m, i) => (mIdx[m.n] = i));
A.forEach((a, i) => (aIdx[a.n] = i));

/** per ogni mossa: [indice Pokémon, rank] di chi la impara */
export const learned: [number, string][][] = M.map(() => []);
/** per ogni abilità: indici dei Pokémon che la hanno */
export const owners: number[][] = A.map(() => []);
/** chiave specie -> indice */
export const spByKey: Record<string, number> = {};
/** numero Pokédex -> indice della forma base */
export const DEXI: Record<number, number> = {};

export const pokeSearch: string[] = [];
export const moveSearch: string[] = [];
export const abilSearch: string[] = [];

P.forEach((p) => {
  const seen: Record<number, boolean> = {};
  p.m.forEach((x) => {
    const k = mIdx[x[0]];
    if (k != null && !seen[k]) {
      seen[k] = true;
      learned[k].push([p.i, x[2]]);
    }
  });
  p.a.forEach((n) => {
    const k = aIdx[n];
    if (k != null) owners[k].push(p.i);
  });
  spByKey[speciesKey(p)] = p.i;
  if (!p.f && DEXI[p.d] == null) DEXI[p.d] = p.i;
  pokeSearch[p.i] = norm(
    [p.n, p.f, '#' + p.d, p.t.join(' '), p.t.map((t) => TYPE_IT[t]).join(' '), p.a.join(' '), p.r, p.c].join(' | '),
  );
});
// chiavi vecchie: nella 3.0 Gouging Fire aveva il numero 1021 (di Raging Bolt); le schede salvate così si ritrovano lo stesso
const LEGACY_KEYS: Record<string, string> = { '1021|Gouging Fire|': '1020|Gouging Fire|' };
for (const [old, now] of Object.entries(LEGACY_KEYS)) if (spByKey[now] != null && spByKey[old] == null) spByKey[old] = spByKey[now];
/** chiave specie aggiornata (le vecchie diventano quelle giuste) */
export const fixKey = (k: string) => (spByKey[k] != null ? speciesKey(P[spByKey[k]]) : k);

M.forEach((m, i) => {
  moveSearch[i] = norm([m.n, NIT.m[m.n] || '', m.t, TYPE_IT[m.t], m.c, m.e, m.ei || '', m.ac, m.dm].join(' | '));
});
A.forEach((a, i) => {
  abilSearch[i] = norm([a.n, NIT.a[a.n] || '', a.e, a.d, a.ei || '', a.di || ''].join(' | '));
});

export function matchTokens(sx: string, tokens: string[]): boolean {
  for (const t of tokens) if (sx.indexOf(t) < 0) return false;
  return true;
}
export function tokens(q: string): string[] {
  return norm(q).split(/\s+/).filter(Boolean);
}
