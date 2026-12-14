// Evoluzioni: stadio, costo in PA, metodo, specie in cui evolvere e linea evolutiva (calcoli puri)
import type { Pokemon, Sheet } from './types';
import { ATTRS, EVO_TP, RANKS } from './constants';
import { DEXI, EVOFROM, P, pname, speciesKey } from './db';
import { hpMax, speciesOf, wpMax } from './sheetRules';

/* ---------- evoluzioni ---------- */
const EVO_METHODS: [string, string][] = [
  ['Leaf/Sun Stone', 'Pietrafoglia o Pietrasolare'], ['Water Stone/Trade', 'Pietraidrica o scambio'],
  ['Moon Stone', 'Pietralunare'], ['Thunder Stone', 'Pietratuono'], ['Dusk Stone', 'Neropietra'],
  ['Ice Stone', 'Pietragelo'], ['Water Stone', 'Pietraidrica'], ['Leaf Stone', 'Pietrafoglia'],
  ['Sun Stone', 'Pietrasolare'], ['Shiny Stone', 'Pietrabrillo'], ['Oval Stone', 'Pietraovale'],
  ['Trade holding an Item', 'scambio tenendo uno strumento'], ['Different methods', 'metodi diversi (chiedi al Master)'],
  ['Razor Fang', 'Affilodente'], ['Razor Claw at Night', 'Affilartigli, di notte'], ['Razor Claw at Day', 'Affilartigli, di giorno'],
  ['Peat Moss & moon ritual', 'muschio di torba e rituale lunare'], ['Maxed out Attribute', 'un Attributo al massimo'],
  ['Trade', 'scambio'], ['Item', 'uno strumento'],
];
export type Stage = 0 | 1 | 2 | 3 | 'mega';
export interface EvoInfo {
  stage: Stage;
  time: string;
  method: string;
  kids: number[];
  cost: number | null;
}
export function evoInfoFor(p: Pokemon | null): EvoInfo {
  const e = p?.e || '';
  const d = p?.d || 0;
  let st: Stage = /Mega/.test(e) ? 'mega' : /First/.test(e) ? 1 : /Second/.test(e) ? 2 : /Final/.test(e) ? 3 : 0;
  const tm = (e.match(/\b(Fast|Medium|Slow)\b/) || [])[1] || '';
  let me = (e.match(/Evolves with:?\s*(?:a |an )?(.+?)(?:\.|$)/) || [])[1] || '';
  const kids: number[] = [];
  for (let i = 1; i < EVOFROM.length; i++) if (EVOFROM[i] === d) kids.push(i);
  if (!st && d) {
    let depth = 0, x = d;
    while (EVOFROM[x]) {
      depth++;
      x = EVOFROM[x];
    }
    st = (kids.length ? Math.min(3, depth + 1) : 3) as Stage;
  }
  if (st === 3 && kids.length) st = 2;
  if (me === ':') me = '';
  me = me.trim();
  const tr = EVO_METHODS.find((x) => x[0] === me);
  if (tr) me = tr[1];
  return { stage: st, time: tm, method: me, kids, cost: tm ? EVO_TP[tm] : null };
}
export const evoInfo = (s: Sheet) => evoInfoFor(speciesOf(s));

/* ---------- evoluzioni delle forme regionali ---------- */
const REGIONS = ['Alola', 'Galar', 'Hisui', 'Paldea'];
/** regione della forma (Vulpix di Alola → 'Alola'), '' per la forma normale */
export const regionOf = (p: Pokemon | null | undefined) => REGIONS.find((r) => (p?.f || '').startsWith(r)) || '';
/** evoluzioni che esistono solo da una forma regionale (numero del Pokédex → regione del genitore) */
const REGIONAL_ONLY: Record<number, string> = {
  862: 'Galar', 863: 'Galar', 864: 'Galar', 865: 'Galar', 866: 'Galar', 867: 'Galar', // Obstagoon, Perrserker, Cursola, Sirfetch'd, Mr. Rime, Runerigus
  902: 'Hisui', 903: 'Hisui', 904: 'Hisui', // Basculegion, Sneasler, Overqwil
  980: 'Paldea', // Clodsire
};
/**
 * In cosa può evolversi un Pokémon, come indici del Pokédex (quindi con la forma giusta):
 * - una forma regionale evolve nella stessa forma (Vulpix di Alola → Ninetales di Alola)
 *   o nella sua evoluzione esclusiva (Meowth di Galar → Perrserker);
 * - una forma normale evolve nella forma normale e anche nelle forme regionali che non hanno
 *   un genitore regionale (Pikachu → Raichu o Raichu di Alola, Quilava → Typhlosion di Hisui).
 */
/** evoluzioni «regalo»: arrivano insieme all'altra se c'è un posto libero in squadra (Nincada → Ninjask + Shedinja) */
export const BONUS_EVO: Record<number, number> = { 290: 292 };
/** indice del Pokémon regalo quando questa specie evolve, oppure null */
export function bonusEvo(p: Pokemon | null): number | null {
  const d = p ? BONUS_EVO[p.d] : undefined;
  return d != null && DEXI[d] != null ? DEXI[d] : null;
}

export function evoTargets(p: Pokemon | null): number[] {
  if (!p) return [];
  const gift = BONUS_EVO[p.d];
  const R = regionOf(p);
  const kids = evoInfoFor(p).kids;
  const exclusive = !!R && kids.some((k) => REGIONAL_ONLY[k] === R);
  const parentRegions = new Set(P.filter((x) => x.d === p.d).map(regionOf).filter(Boolean));
  const out: number[] = [];
  const add = (i: number | undefined) => {
    if (i != null && out.indexOf(i) < 0) out.push(i);
  };
  kids.forEach((k) => {
    if (k === gift) return;
    // forma «normale»: quella senza forma, o le «Forma N» non regionali (es. Basculegion maschio/femmina)
    const plain = P.filter((x) => x.d === k && !regionOf(x) && !/Mega|Core/.test(x.f || ''));
    const base = DEXI[k] ?? plain[0]?.i;
    if (base == null) return;
    if (REGIONAL_ONLY[k]) {
      if (REGIONAL_ONLY[k] === R) plain.forEach((x) => add(x.i));
      return;
    }
    if (exclusive) return;
    const forms = P.filter((x) => x.d === k && regionOf(x));
    if (R) {
      const same = forms.find((x) => regionOf(x) === R && !/Forma 2|Forma 3/.test(x.f || ''));
      add(same ? same.i : base);
    } else {
      add(base);
      forms.forEach((x) => {
        if (!parentRegions.has(regionOf(x)) && !/Forma [2-9]/.test(x.f || '')) add(x.i);
      });
    }
  });
  return out;
}

/** livelli della linea evolutiva, dalla forma base */
export function evoTree(d: number): number[][] {
  let r = d;
  while (EVOFROM[r]) r = EVOFROM[r];
  const levels = [[r]];
  const seen: Record<number, boolean> = { [r]: true };
  for (let k = 0; k < 4; k++) {
    const nx: number[] = [];
    levels[k].forEach((x) => {
      for (let i = 1; i < EVOFROM.length; i++)
        if (EVOFROM[i] === x && !seen[i]) {
          seen[i] = true;
          nx.push(i);
        }
    });
    if (!nx.length) break;
    levels.push(nx);
  }
  return levels;
}
export function stageName(st: Stage): string {
  return st === 'mega' ? 'Mega Evoluzione' : st === 1 ? 'Primo stadio' : st === 2 ? 'Secondo stadio' : st === 3 ? 'Stadio finale' : 'Sconosciuto';
}

/** evolve la scheda nella specie con quel numero di Pokédex (modifica s) */
/**
 * Evoluzione: la scheda diventa la nuova specie.
 * - attributi: i valori restano quelli di prima; base e massimi passano a quelli della nuova specie se sono più alti
 *   (se la nuova base supera il valore attuale, il valore sale alla base);
 * - rank: sale a quello suggerito per la nuova specie (non scende mai);
 * - mosse, skill, nome scelto, note e danni subiti restano;
 * - cambiano tipi, PS base e (se serve) l'abilità.
 */
export function evolveSheet(s: Sheet, pi: number): string | null {
  const p = P[pi];
  if (!p) return null;
  const old = s.species;
  const dmg = Math.max(0, hpMax(s) - s.hp);
  ATTRS.forEach(([k, , dk]) => {
    const o = p.s[dk];
    const nl = o ? o[1] : 3;
    const cur = s.attrs[k];
    cur.l = Math.max(cur.l, nl);
    // la base sale a quella della nuova specie (non scende mai); il valore resta, salvo che sia sotto la nuova base
    s.base[k] = Math.max(s.base[k] || 1, o ? o[0] : 1);
    cur.v = Math.max(cur.v, s.base[k]);
  });
  const nr = RANKS.indexOf(p.r as (typeof RANKS)[number]);
  if (nr > s.rank) s.rank = nr;
  if (s.name === old || s.name === old.replace(/ \(.*\)$/, '') || !s.name) s.name = p.n;
  s.sk = speciesKey(p);
  s.species = pname(p);
  s.types = p.t.slice();
  s.baseHP = p.h != null ? Math.max(p.h, s.baseHP) : s.baseHP;
  if (p.a.indexOf(s.ability) < 0) s.ability = p.a[0] || '';
  s.hp = Math.max(0, hpMax(s) - dmg);
  s.wp = Math.min(s.wp, wpMax(s));
  return p.n;
}

/* ---------- evoluzione in lobby (bozza S7): la paga il giocatore, la fa partire il Master ---------- */

/** il giocatore chiede di evolvere: spende i PA (fino a 0 se non bastano) e aspetta il Master */
export function requestEvo(s: Sheet, pi: number, cost: number, now = Date.now()): boolean {
  if (!P[pi] || s.evoReq) return false;
  const paid = Math.min(Math.max(0, cost), s.tp || 0);
  s.tp = Math.max(0, (s.tp || 0) - paid);
  s.evoReq = { pi, cost: paid, at: now };
  return true;
}

/** il giocatore ci ripensa: i PA tornano */
export function cancelEvo(s: Sheet): boolean {
  if (!s.evoReq) return false;
  s.tp = (s.tp || 0) + s.evoReq.cost;
  delete s.evoReq;
  return true;
}

/** il Master preme «Evolvi»: la scheda cambia specie e il telefono del giocatore mostrerà la scena */
export function approveEvo(s: Sheet): string | null {
  const r = s.evoReq;
  if (!r) return null;
  const from = s.name || s.species;
  const fromSk = s.sk;
  const n = evolveSheet(s, r.pi);
  if (!n) return null;
  delete s.evoReq;
  s.evoDone = { from, fromSk, pi: r.pi, cost: r.cost };
  return n;
}
