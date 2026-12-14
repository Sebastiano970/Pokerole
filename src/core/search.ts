// Ricerca dei Pokémon nel selettore "Aggiungi" e nel Pokédex
import type { Pokemon } from './types';
import { type BiomeId, biomesOf } from './biomes';
import { genOf, RANKS } from './constants';
import { matchTokens, norm, P, pname, pokeSearch, tokens } from './db';

export type PickSort = 'dex' | 'az' | 'rank';
export interface PickFilter {
  t1: string;
  t2: string;
  rank: string;
  sort: PickSort;
}
const RKI: Record<string, number> = {};
RANKS.forEach((r, i) => (RKI[r] = i));

/** risultati del selettore: prima chi inizia con il testo, poi chi lo contiene */
export function pickResults(q: string, f: PickFilter): Pokemon[] {
  const tk = tokens(q);
  const out: [number, number, Pokemon][] = [];
  P.forEach((p) => {
    if (f.t1 && p.t.indexOf(f.t1) < 0) return;
    if (f.t2 && p.t.indexOf(f.t2) < 0) return;
    if (f.rank && p.r !== f.rank) return;
    const nm = norm(pname(p)), words = nm.split(/[\s()-]+/);
    let sc = 0;
    for (const x of tk) {
      if (/^\d+$/.test(x) && String(p.d) === x) continue;
      if (nm.indexOf(x) === 0) continue;
      if (words.some((w) => w.indexOf(x) === 0)) {
        sc = Math.max(sc, 1);
        continue;
      }
      if (nm.indexOf(x) >= 0) {
        sc = Math.max(sc, 2);
        continue;
      }
      return;
    }
    out.push([sc, p.d, p]);
  });
  const dx = (a: [number, number, Pokemon], b: [number, number, Pokemon]) => a[1] - b[1] || (a[2].f || '').localeCompare(b[2].f || '');
  const rk = (p: Pokemon) => (RKI[p.r] == null ? 99 : RKI[p.r]);
  const cmp =
    f.sort === 'az'
      ? (a: [number, number, Pokemon], b: [number, number, Pokemon]) => pname(a[2]).localeCompare(pname(b[2]), 'it') || dx(a, b)
      : f.sort === 'rank'
        ? (a: [number, number, Pokemon], b: [number, number, Pokemon]) => rk(a[2]) - rk(b[2]) || dx(a, b)
        : dx;
  out.sort((a, b) => a[0] - b[0] || cmp(a, b));
  return out.map((x) => x[2]);
}

export interface DexFilter {
  gen: string;
  type: string;
  rank: string;
  biome?: string;
}
/** forme della stessa specie (stesso numero di Pokédex), la base per prima */
export const FORMS: Record<number, Pokemon[]> = {};
for (const p of P) (FORMS[p.d] ??= []).push(p);
for (const k in FORMS) FORMS[k].sort((a, b) => Number(!!a.f) - Number(!!b.f) || a.i - b.i);
/** la voce del Pokédex di una specie: la forma base */
export const baseOf = (p: Pokemon) => FORMS[p.d][0];
/** le 1025 voci del Pokédex, in ordine di numero */
export const DEX_BASE: Pokemon[] = Object.keys(FORMS)
  .map(Number)
  .sort((a, b) => a - b)
  .map((d) => FORMS[d][0]);

/** Pokédex: una voce per specie; mega e forme stanno dentro la voce (la ricerca le trova lo stesso) */
export function dexResults(q: string, f: DexFilter): Pokemon[] {
  const tk = tokens(q);
  const hit = (p: Pokemon) => {
    if (f.gen !== '' && genOf(p.d) !== +f.gen) return false;
    if (f.type && p.t.indexOf(f.type) < 0) return false;
    if (f.rank && p.r !== f.rank) return false;
    if (f.biome && biomesOf(p).indexOf(f.biome as BiomeId) < 0) return false;
    return matchTokens(pokeSearch[p.i], tk);
  };
  return DEX_BASE.filter((b) => FORMS[b.d].some(hit));
}
