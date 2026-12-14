// Regole di base della scheda: valori derivati, punti, nuova scheda e riparazione, debolezze (calcoli puri)
import type { AttrKey, MoveCat, Pokemon, RollAttr, Sheet, SheetMove, SkillKey } from './types';
import { rankBonus, sheetAttr } from './battle';
import { AMAP, ATTRS, RANK_POINTS, RANKS, SKILL_KEYS, SOCIAL, TYPES } from './constants';
import { fixKey, M, NATURES, P, pname, spByKey, speciesKey, TYPE_CHART } from './db';
import { GENDER_RATES } from '../data/genderRates';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const rid = () => Math.random().toString(36).slice(2, 8);
export const d6 = (n: number) => Array.from({ length: Math.max(0, n) }, () => 1 + Math.floor(Math.random() * 6));

export { rankBonus };
/** Rank Master (e Campione): 2 dadi in più in tutti i tiri che usano una Skill (manuale, p. 31) */
export const skillRankDice = (s: Sheet) => (s.rank >= 6 ? 2 : 0);
/** dadi dati da una Skill in un tiro: i suoi punti, più i 2 dadi del Rank Master */
export const skillDice = (s: Sheet, k: SkillKey | '') => (k ? (s.skills[k] || 0) + skillRankDice(s) : 0);
/** limite di un attributo: il Campione può superare di 2 quello della specie (manuale, p. 31) */
export const attrCap = (s: Sheet, k: AttrKey) => s.attrs[k].l + (s.rank >= 7 ? 2 : 0);

/** PS = PS base + Vitalità; Volontà = Percezione + 3; dal Rank Master +3 a entrambi */
export const hpMax = (s: Sheet) => s.baseHP + s.attrs.vit.v + rankBonus(s);
export const wpMax = (s: Sheet) => s.attrs.ins.v + 3 + rankBonus(s) + (s.wpPlus || 0);
/** Difesa = Vitalità, Difesa Sp. = Percezione (dal Rank Master +3) */
export const defense = (s: Sheet) => s.attrs.vit.v + rankBonus(s);
export const spDefense = (s: Sheet) => s.attrs.ins.v + rankBonus(s);
/** Iniziativa di base: Destrezza + Allerta (dal Rank Master +3); in battaglia si aggiunge 1d6 */
export const initiative = (s: Sheet) => s.attrs.dex.v + s.skills.alert + rankBonus(s);
/** dadi per schivare: Dexterity + Evasion */
export const evasion = (s: Sheet) => s.attrs.dex.v + skillDice(s, 'evasion');
/** dadi di lotta: Strength + Brawl */
export const brawl = (s: Sheet) => s.attrs.str.v + skillDice(s, 'brawl');
/** Contrasto: l'attributo d'attacco più alto (Forza o Speciale) + Contrasto */
export const clash = (s: Sheet) => Math.max(s.attrs.str.v, s.attrs.spe.v) + skillDice(s, 'clash');
export const teamCount = (list: Sheet[]) => list.filter((x) => x.team).length;

export function speciesOf(s: Sheet): Pokemon | null {
  const i = spByKey[s.sk];
  return i != null ? P[i] : null;
}
export const sheetDex = (s: Sheet) => speciesOf(s)?.d ?? 0;

/** punti spesi rispetto ai punti del Rank */
export function points(s: Sheet) {
  const rp = RANK_POINTS[s.rank];
  let a = 0, so = 0, k = 0;
  ATTRS.forEach(([key]) => (a += s.attrs[key].v - (s.base[key] || 1)));
  SOCIAL.forEach(([key]) => (so += s.social[key] - 1));
  SKILL_KEYS.forEach(([key]) => (k += s.skills[key]));
  k += s.extra?.v ?? 0;
  return { a: [a, rp[0]] as [number, number], s: [so, rp[1]] as [number, number], k: [k, rp[2]] as [number, number] };
}

/** penalità del dolore: sotto metà PS -1, a 1 PS -2 */
export function pain(s: Sheet): number {
  if (s.hp <= 0) return 0;
  if (s.hp <= 1) return 2;
  if (s.hp <= Math.floor(hpMax(s) / 2)) return 1;
  return 0;
}
export const painNet = (s: Sheet) => Math.max(0, pain(s) - s.ignored);

export function attrValue(s: Sheet, k: RollAttr): number {
  if (k === 'will') return wpMax(s);
  if ((s.attrs as Record<string, { v: number }>)[k]) return sheetAttr(s, k as AttrKey);
  return (s.social as Record<string, number>)[k] || 0;
}
export function attrLabel(k: string): string {
  if (k === 'will') return 'Volontà';
  const all: [string, string][] = [...ATTRS.map((a) => [a[0], a[1]] as [string, string]), ...SOCIAL];
  return all.find((a) => a[0] === k)?.[1] ?? k;
}
export function skillLabel(k: string): string {
  if (!k) return '-';
  return SKILL_KEYS.find((s) => s[0] === k)?.[1] ?? k;
}
function skillKeyOf(t: string): SkillKey | '' {
  const x = (t || '').toLowerCase().split('/')[0].trim();
  return (SKILL_KEYS.find((s) => s[0] === x)?.[0] as SkillKey) ?? '';
}

/** mossa della scheda a partire dal Movedex */
export function moveFromData(mi: number): SheetMove {
  const m = M[mi];
  const c: MoveCat = /^Phys/.test(m.c) ? 'phys' : /^Spec/.test(m.c) ? 'spec' : 'sup';
  const parts = String(m.ac || '').split('+');
  const aa = (AMAP[(parts[0] || '').toLowerCase().split('/')[0].trim()] || 'dex') as RollAttr;
  let pw = parseInt(String(m.pw || '0').replace('*', ''), 10);
  if (isNaN(pw)) pw = 0;
  return { n: m.n, t: m.t === 'None' ? 'Normal' : m.t, c, pw, aa, as: skillKeyOf(parts[1]), ac: m.ac, ex: m.e };
}

export function normalizeSheet(s: Sheet) {
  ATTRS.forEach(([k]) => {
    const o = s.attrs[k];
    o.l = clamp(o.l, 1, 12);
    o.v = clamp(o.v, 1, attrCap(s, k));
  });
  s.hp = clamp(s.hp, 0, hpMax(s));
  s.wp = clamp(s.wp, 0, wpMax(s));
}

/**
 * Dopo una modifica: se è cambiato il massimo dei PS (Vitalità, PS base) e i PS attuali non sono stati toccati,
 * i PS attuali seguono il massimo e il danno subito resta uguale (5/5 → 6/6, 4/5 → 5/6).
 */
export function keepDamage(before: Sheet, after: Sheet) {
  const d = hpMax(after) - hpMax(before);
  if (!d || after.hp !== before.hp) return;
  after.hp = clamp(before.hp + d, before.hp > 0 ? 1 : 0, hpMax(after));
}

/* ---------- sesso ---------- */
/** -1 senza sesso, 0 solo maschi, 8 solo femmine, null sconosciuto */
export function genderRate(s: Sheet): number | null {
  const c = GENDER_RATES.charAt(sheetDex(s));
  return c === 'x' ? -1 : c === '' || c === '?' ? null : +c;
}
export function rollGender(s: Sheet): '' | 'm' | 'f' {
  const r = genderRate(s);
  return r === -1 ? '' : r === 0 ? 'm' : r === 8 ? 'f' : r == null ? '' : Math.random() * 8 < r ? 'f' : 'm';
}
export function canSwitchGender(s: Sheet): boolean {
  const r = genderRate(s);
  return r != null && r > 0 && r < 8;
}

/** natura a caso (una natura c'è sempre) */
export const randomNature = () => NATURES[Math.floor(Math.random() * NATURES.length)].id;

/* ---------- nuova scheda ---------- */
export function newSheet(p: Pokemon | null, teamNow: number): Sheet {
  const attrs = {} as Sheet['attrs'];
  const base = {} as Sheet['base'];
  ATTRS.forEach(([k, , dk]) => {
    const o = p ? p.s[dk] : null;
    const v = o ? o[0] : 1, l = o ? o[1] : 3;
    attrs[k] = { v, l };
    base[k] = v;
  });
  const social = {} as Sheet['social'];
  SOCIAL.forEach(([k]) => (social[k] = 1));
  const skills = {} as Sheet['skills'];
  SKILL_KEYS.forEach(([k]) => (skills[k] = 0));
  const s: Sheet = {
    id: rid(),
    sk: p ? speciesKey(p) : '',
    name: p ? p.n : 'Nuovo Pokémon',
    species: p ? pname(p) : '',
    types: p ? p.t.slice() : ['Normal'],
    rank: p ? Math.max(0, RANKS.indexOf(p.r as (typeof RANKS)[number])) : 0,
    baseHP: p && p.h != null ? p.h : 3,
    attrs, social, skills,
    happiness: 2, loyalty: 2,
    ability: p && p.a[0] ? p.a[0] : '',
    base, moves: [], hp: 0, wp: 0, ignored: 0, notes: '', tp: 0,
  };
  s.hp = hpMax(s);
  s.wp = wpMax(s);
  s.team = teamNow < 6;
  s.gender = rollGender(s);
  s.nature = randomNature();
  return s;
}

/** sistema schede vecchie o importate */
export function repairSheet(raw: Partial<Sheet>, teamNow: number): Sheet | null {
  if (!raw || typeof raw !== 'object' || !raw.attrs) return null;
  const s = JSON.parse(JSON.stringify(raw)) as Sheet;
  s.id = s.id || rid();
  if (typeof s.sk === 'string') s.sk = fixKey(s.sk);
  s.types = Array.isArray(s.types) && s.types.length ? s.types : ['Normal'];
  s.moves = Array.isArray(s.moves) ? s.moves : [];
  s.social = s.social || ({} as Sheet['social']);
  SOCIAL.forEach(([k]) => (s.social[k] = s.social[k] || 1));
  s.skills = s.skills || ({} as Sheet['skills']);
  SKILL_KEYS.forEach(([k]) => (s.skills[k] = s.skills[k] || 0));
  s.base = s.base || ({} as Sheet['base']);
  ATTRS.forEach(([k]) => {
    s.attrs[k] = s.attrs[k] || { v: 1, l: 3 };
    s.base[k] = s.base[k] || 1;
  });
  s.rank = clamp(s.rank || 0, 0, RANKS.length - 1);
  s.ignored = s.ignored || 0;
  s.notes = s.notes || '';
  if (typeof s.box !== 'number' || s.box < 0 || s.box > 99) delete s.box;
  if (typeof s.slot !== 'number' || s.slot < 0 || s.slot > 29) delete s.slot;
  if (typeof s.team !== 'boolean') s.team = teamNow < 6;
  if (s.gender === undefined) s.gender = rollGender(s);
  if (!s.nature || !NATURES.some((n) => n.id === s.nature)) s.nature = randomNature();
  if (!s.ability) s.ability = speciesOf(s)?.a[0] || '';
  normalizeSheet(s);
  return s;
}

/* ---------- debolezze ---------- */
export function matchups(types: string[]): Record<string, number> {
  const o: Record<string, number> = {};
  TYPES.forEach((a) => {
    let m = 1;
    types.forEach((d) => {
      if (d) {
        const v = TYPE_CHART[a]?.[d];
        if (v !== undefined) m *= v;
      }
    });
    o[a] = m;
  });
  return o;
}
