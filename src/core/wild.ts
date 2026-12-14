// Generatore di Pokémon selvatici: sceglie una specie con i filtri dati (o a caso) e ne fa una scheda completa
// con attributi, skill, mosse, abilità, natura, sesso e strumento, secondo i punti del Rank.
import type { AttrKey, Pokemon, Sheet, SkillKey } from './types';
import { ATTRS, genOf, RANK_POINTS, RANKS, SKILL_KEYS, SKILL_LIMIT, SOCIAL, TYPE_IT, TYPES } from './constants';
import { ITEMS, M, mIdx, NATURES, P } from './db';
import { type BiomeId, biomesOf, biomeWeight } from './biomes';
import { damageAttr, evoInfoFor, genderRate, hpMax, moveFromData, newSheet, wpMax } from './rules';
import { GENDER_RATES } from '../data/genderRates';

/* ---------- categorie speciali (per numero di Pokédex) ---------- */
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const LEGENDARY = new Set([
  144,
  145,
  146,
  150,
  243,
  244,
  245,
  249,
  250,
  ...range(377, 384),
  ...range(480, 488),
  ...range(638, 646),
  716,
  717,
  718,
  772,
  773,
  ...range(785, 792),
  800,
  888,
  889,
  890,
  891,
  892,
  ...range(894, 898),
  905,
  ...range(1001, 1004),
  1007,
  1008,
  ...range(1014, 1017),
  1024,
]);
export const MYTHICAL = new Set([151, 251, 385, 386, ...range(489, 494), 647, 648, 649, 719, 720, 721, 801, 802, 807, 808, 809, 893, 1025]);
export const ULTRA_BEAST = new Set([...range(793, 799), ...range(803, 806)]);
export const PARADOX = new Set([...range(984, 995), 1005, 1006, 1009, 1010, ...range(1020, 1023)]);
export type Special = 'L' | 'M' | 'P' | 'UB';
export const SPECIALS: [Special, string, Set<number>][] = [
  ['L', 'Leggendari', LEGENDARY],
  ['M', 'Misteriosi', MYTHICAL],
  ['P', 'Paradosso', PARADOX],
  ['UB', 'Ultracreature', ULTRA_BEAST],
];
export const specialOf = (d: number): Special | null => SPECIALS.find((x) => x[2].has(d))?.[0] ?? null;

/* ---------- opzioni ---------- */
export type StageOpt = 1 | 2 | 3;
export interface WildOpts {
  /** specie fissata (indice nel Pokédex) oppure null = a caso */
  species: number | null;
  /** Rank: -1 = quello suggerito della specie */
  rank: number;
  /** «fino a» questo Rank: ognuno esce con un Rank a caso tra il suo (della specie) e quello scelto */
  upTo?: boolean;
  /** habitat ammessi (anche più di uno, per zone miste); vuoto = qualsiasi */
  biomes: BiomeId[];
  /** tipi richiesti ('' = qualsiasi) */
  types: [string, string];
  typeMode: 'any' | 'single' | 'dual';
  /** generazioni (0-8); vuoto = tutte */
  gens: number[];
  /** stadi evolutivi; vuoto = tutti */
  stages: StageOpt[];
  /** 'random', 'first', 'second' oppure il nome di un'abilità */
  ability: string;
  gender: 'random' | 'm' | 'f' | 'none';
  /** '' = a caso */
  nature: string;
  /** probabilità (0-100) che tenga uno strumento */
  itemChance: number;
  itemMode: 'type' | 'any';
  /** mosse d'attacco e di supporto mescolate a caso; se falso preferisce le mosse d'attacco */
  mixMoves: boolean;
  /** i punti vanno soprattutto negli attributi usati dalle sue mosse */
  leanMoves: boolean;
  /** quanto seguire i punti forti della specie (0-100) */
  lean: number;
}
export const DEFAULT_WILD: WildOpts = {
  species: null,
  rank: 2,
  biomes: [],
  types: ['', ''],
  typeMode: 'any',
  gens: [],
  stages: [],
  ability: 'random',
  gender: 'random',
  nature: '',
  itemChance: 25,
  itemMode: 'type',
  mixMoves: true,
  leanMoves: true,
  lean: 60,
};

type Rng = () => number;
const pick = <T>(a: T[], r: Rng): T => a[Math.floor(r() * a.length)];
/** sceglie un indice in base ai pesi */
function weighted(w: number[], r: Rng): number {
  const tot = w.reduce((a, b) => a + Math.max(0, b), 0);
  if (tot <= 0) return Math.floor(r() * w.length);
  let x = r() * tot;
  for (let i = 0; i < w.length; i++) {
    x -= Math.max(0, w[i]);
    if (x < 0) return i;
  }
  return w.length - 1;
}

/* ---------- specie ---------- */
const rankIdx = (p: Pokemon) => Math.max(0, RANKS.indexOf(p.r as (typeof RANKS)[number]));
/** sesso possibile per la specie (dal numero di Pokédex) */
function genderOk(p: Pokemon, g: WildOpts['gender']): boolean {
  if (g === 'random') return true;
  const ch = GENDER_RATES.charAt(p.d);
  const rate = ch === 'x' ? -1 : ch === '' || ch === '?' ? null : +ch;
  if (g === 'none') return rate === -1;
  if (rate === -1) return false;
  return g === 'm' ? rate !== 8 : rate !== 0;
}

/** le specie che rispettano i filtri */
export function candidates(o: WildOpts): Pokemon[] {
  return P.filter((p) => {
    if (p.f && /Mega|Gigamax/.test(p.f)) return false;
    // Leggendari, Misteriosi, Paradosso e Ultracreature non escono mai a caso: solo se scelti come specie
    if (specialOf(p.d)) return false;
    if (o.gens.length && o.gens.indexOf(genOf(p.d)) < 0) return false;
    if (o.biomes.length && !biomesOf(p).some((b) => o.biomes.indexOf(b) >= 0)) return false;
    if (o.typeMode === 'single' && p.t.length !== 1) return false;
    if (o.typeMode === 'dual' && p.t.length < 2) return false;
    for (const t of o.types) if (t && p.t.indexOf(t) < 0) return false;
    if (o.stages.length) {
      const st = evoInfoFor(p).stage;
      if (typeof st !== 'number' || o.stages.indexOf((st || 3) as StageOpt) < 0) return false;
    }
    // un Pokémon selvatico non è più forte del Rank scelto
    if (o.rank >= 0 && rankIdx(p) > o.rank) return false;
    if (!genderOk(p, o.gender)) return false;
    return true;
  });
}

/* ---------- strumenti ---------- */
const TYPE_BY_IT: Record<string, string> = Object.fromEntries(TYPES.map((t) => [TYPE_IT[t], t]));
/** strumento che potenzia un tipo (Carbonella per il Fuoco), dal testo dell'effetto */
const TYPE_ITEM: Record<string, string> = {};
ITEMS.forEach((it) => {
  const m = /mosse di tipo (\w+)/.exec(it.fx);
  if (it.cat === 'Danno per tipo' && m && TYPE_BY_IT[m[1]]) TYPE_ITEM[TYPE_BY_IT[m[1]]] = it.id;
});
function rollItem(p: Pokemon, o: WildOpts, r: Rng): string | undefined {
  if (r() * 100 >= o.itemChance) return undefined;
  if (o.itemMode === 'type') {
    const opts = p.t.map((t) => TYPE_ITEM[t]).filter(Boolean);
    if (opts.length) return pick(opts, r);
    // nessuno strumento del suo tipo: una bacca
    const berries = ITEMS.filter((it) => it.cat === 'Bacche');
    if (berries.length) return pick(berries, r).id;
  }
  return pick(ITEMS, r).id;
}

/* ---------- mosse ---------- */
/** quante mosse conosce: Percezione + 3 (manuale 3.0) */
export const moveSlots = (s: Sheet) => s.attrs.ins.v + 3;
function rollMoves(p: Pokemon, rank: number, n: number, mix: boolean, r: Rng) {
  const pool = p.m.filter((x) => RANKS.indexOf(x[2] as (typeof RANKS)[number]) <= rank && mIdx[x[0]] != null).map((x) => mIdx[x[0]]);
  const uniq = Array.from(new Set(pool));
  const shuffled = uniq
    .map((k) => [k, r()] as [number, number])
    .sort((a, b) => a[1] - b[1])
    .map((x) => x[0]);
  if (mix) return shuffled.slice(0, n);
  // preferisce le mosse d'attacco: prima quelle, poi il supporto se non bastano
  const atk = shuffled.filter((k) => !/support/i.test(M[k].c));
  const sup = shuffled.filter((k) => /support/i.test(M[k].c));
  return [...atk, ...sup].slice(0, n);
}

/* ---------- punti ---------- */
function spendAttributes(s: Sheet, o: WildOpts, moveAttrs: Partial<Record<AttrKey, number>>, r: Rng) {
  let pts = RANK_POINTS[s.rank][0];
  const keys = ATTRS.map((a) => a[0]);
  const lean = o.lean / 100;
  // punti forti della specie: il limite massimo rispetto agli altri
  const lim = keys.map((k) => s.attrs[k].l);
  const maxL = Math.max(...lim);
  while (pts > 0) {
    const w = keys.map((k, i) => {
      if (s.attrs[k].v >= s.attrs[k].l) return 0;
      const strong = (lim[i] / maxL) ** 2;
      let x = 1 - lean + lean * strong * 3;
      if (o.leanMoves && moveAttrs[k]) x += 2 * moveAttrs[k]!;
      return x;
    });
    if (w.every((x) => x <= 0)) break;
    s.attrs[keys[weighted(w, r)]].v++;
    pts--;
  }
}
function spendSocial(s: Sheet, r: Rng) {
  let pts = RANK_POINTS[s.rank][1];
  const keys = SOCIAL.map((x) => x[0]);
  while (pts > 0) {
    const free = keys.filter((k) => s.social[k] < 5);
    if (!free.length) break;
    s.social[pick(free, r)]++;
    pts--;
  }
}
function spendSkills(s: Sheet, moveSkills: Partial<Record<SkillKey, number>>, r: Rng) {
  let pts = RANK_POINTS[s.rank][2];
  const cap = SKILL_LIMIT[s.rank];
  const keys = SKILL_KEYS.map((x) => x[0]);
  // per lottare servono le skill delle mosse, poi Evasione, Scontro e Allerta
  const base: Partial<Record<SkillKey, number>> = { evasion: 2, clash: 1.5, alert: 1.5, brawl: 1, channel: 1 };
  while (pts > 0) {
    const w = keys.map((k) => (s.skills[k] >= cap ? 0 : 0.4 + (base[k] || 0) + 2.5 * (moveSkills[k] || 0)));
    if (w.every((x) => x <= 0)) break;
    s.skills[keys[weighted(w, r)]]++;
    pts--;
  }
}

/* ---------- generazione ---------- */
export interface WildResult {
  sheet: Sheet | null;
  /** quante specie rispettavano i filtri */
  pool: number;
  error?: string;
}

export function generateWild(o: WildOpts, r: Rng = Math.random): WildResult {
  const list = o.species != null ? [P[o.species]].filter(Boolean) : candidates(o);
  if (!list.length) return { sheet: null, pool: 0, error: 'Nessun Pokémon rispetta questi filtri: allargane qualcuno.' };
  // nei biomi scelti chi ci vive esce più spesso di chi ci si è solo espanso
  const p =
    o.biomes.length && o.species == null
      ? list[
          weighted(
            list.map((x) => biomeWeight(x, o.biomes)),
            r,
          )
        ]
      : pick(list, r);
  const s = newSheet(p, 99);
  s.team = false;
  // Rank: quello scelto; «fino a»: a caso tra quello della specie e quello scelto (Chimchar fino a Standard: Rookie o
  // Standard; Monferno, che nasce Standard, solo Standard); -1: quello della specie
  const own = rankIdx(p);
  s.rank = o.rank >= 0 ? (o.upTo && own <= o.rank ? own + Math.floor(r() * (o.rank - own + 1)) : Math.max(o.rank, 0)) : own;
  // abilità
  const abs = p.a.filter(Boolean);
  if (o.ability === 'first' && abs[0]) s.ability = abs[0];
  else if (o.ability === 'second' && abs[1]) s.ability = abs[1];
  else if (o.ability !== 'random' && abs.indexOf(o.ability) >= 0) s.ability = o.ability;
  else s.ability = abs.length ? pick(abs, r) : '';
  // sesso
  const rate = genderRate(s);
  if (o.gender === 'm' || o.gender === 'f') s.gender = o.gender;
  else if (rate === -1) s.gender = '';
  else if (rate != null) s.gender = rate === 0 ? 'm' : rate === 8 ? 'f' : r() * 8 < rate ? 'f' : 'm';
  // natura e strumento
  s.nature = o.nature && NATURES.some((n) => n.id === o.nature) ? o.nature : pick(NATURES, r).id;
  s.item = rollItem(p, o, r);
  // prima le mosse (servono a decidere dove mettere i punti), con gli slot dati dall'Intuito di partenza
  const firstMoves = rollMoves(p, s.rank, moveSlots(s) + 2, o.mixMoves, r);
  const moveAttrs: Partial<Record<AttrKey, number>> = {};
  const moveSkills: Partial<Record<SkillKey, number>> = {};
  firstMoves.forEach((k) => {
    const m = moveFromData(k);
    if (m.c !== 'sup') {
      const a = damageAttr(m);
      moveAttrs[a] = (moveAttrs[a] || 0) + 1;
    }
    if (m.aa === 'str' || m.aa === 'dex' || m.aa === 'vit' || m.aa === 'spe' || m.aa === 'ins') moveAttrs[m.aa] = (moveAttrs[m.aa] || 0) + 0.5;
    if (m.as) moveSkills[m.as] = (moveSkills[m.as] || 0) + 1;
  });
  const tot = Object.values(moveAttrs).reduce((a, b) => a + (b || 0), 0) || 1;
  (Object.keys(moveAttrs) as AttrKey[]).forEach((k) => (moveAttrs[k] = moveAttrs[k]! / tot));
  const totS = Object.values(moveSkills).reduce((a, b) => a + (b || 0), 0) || 1;
  (Object.keys(moveSkills) as SkillKey[]).forEach((k) => (moveSkills[k] = moveSkills[k]! / totS));
  spendAttributes(s, o, moveAttrs, r);
  spendSocial(s, r);
  spendSkills(s, moveSkills, r);
  // mosse finali: tante quante ne permette l'Intuito finale
  s.moves = firstMoves.slice(0, moveSlots(s)).map(moveFromData);
  s.hp = hpMax(s);
  s.wp = wpMax(s);
  return { sheet: s, pool: list.length };
}
