// Abilità che cambiano statistiche o mosse, lette dagli effetti del manuale.
// Quattro famiglie:
//  - permanenti: alzano l'attributo anche oltre il massimo (Forza Pura, Macroforza)
//  - condizionate: si accendono da sole con meteo, campo, PS bassi o problemi di stato
//  - da attivare: scattano dopo un evento («la prima volta che…», «se un nemico va KO…») e si accendono a mano
//  - sulle mosse: dadi in più per tipo o parola chiave (Ferropugno → mosse pugno +1)
import type { AttrKey, Sheet } from './types';
import type { BattleCtx, ModKey, Weather } from './battle';

export type Terrain = '' | 'electric' | 'grassy' | 'psychic' | 'misty';
export const TERRAINS: { k: Exclude<Terrain, ''>; label: string; color: string; ink: string; note: string }[] = [
  { k: 'electric', label: 'Campo Elettrico', color: '#f2c94c', ink: '#2e2300', note: 'Mosse Elettro +1 dado; chi tocca terra non può addormentarsi' },
  { k: 'grassy', label: 'Campo Erboso', color: '#6fcf7f', ink: '#0d2b13', note: 'Mosse Erba +1 dado; chi è nel campo recupera 1 PS a fine round' },
  { k: 'psychic', label: 'Campo Psichico', color: '#e87fb8', ink: '#3a0d24', note: 'Mosse Psico +1 dado; chi tocca terra non può usare mosse con Reazione' },
  { k: 'misty', label: 'Campo Nebbioso', color: '#f3b6e0', ink: '#3a1030', note: 'Niente problemi di stato; le mosse Drago hanno Potenza 0' },
];
export const terrainLabel = (t: Terrain) => TERRAINS.find((x) => x.k === t)?.label || '';

/** quando un'abilità si accende */
export type AbCond =
  | 'perm' | 'battle' | 'sun' | 'rain' | 'sand' | 'snowy' | 'eterrain' | 'gterrain' | 'halfhp' | 'ailment' | 'burn' | 'poison' | 'trigger' | 'move';

/** come si attiva a mano: interruttore, contatore (fino a max) o scelta tra opzioni */
export type Trigger =
  | { kind: 'toggle'; label: string }
  | { kind: 'count'; label: string; max: number; perRound?: boolean }
  | { kind: 'choice'; label: string; options: string[] };

type Stats = Partial<Record<ModKey, number>>;
interface AbFx {
  cond: AbCond;
  /** bonus alle statistiche; n = livello di attivazione (1 se acceso, il conteggio per i contatori) */
  stats?: (s: Sheet, n: number) => Stats;
  trig?: Trigger;
}

const highest = (s: Sheet): AttrKey =>
  (['str', 'dex', 'vit', 'spe', 'ins'] as AttrKey[]).reduce((a, b) => (s.attrs[b].v > s.attrs[a].v ? b : a), 'str');
/** +1 all'attributo più alto, +2 se è la Destrezza */
const topBoost = (s: Sheet): Stats => {
  const k = highest(s);
  return { [k]: k === 'dex' ? 2 : 1 };
};
const once = (label: string): Trigger => ({ kind: 'toggle', label });
const upTo3 = (label: string): Trigger => ({ kind: 'count', label, max: 3 });

/** Macroforza / Forza Pura: +1 fino al Rank Advanced, +2 da Expert in su */
const powerByRank = (s: Sheet): Stats => ({ str: s.rank >= 4 ? 2 : 1 });

export const ABILITY_FX: Record<string, AbFx> = {
  // permanenti
  'Huge Power': { cond: 'perm', stats: powerByRank },
  'Pure Power': { cond: 'perm', stats: powerByRank },
  // sempre attive in battaglia
  'Intrepid Sword': { cond: 'battle', stats: () => ({ str: 2 }) },
  'Dauntless Shield': { cond: 'battle', stats: () => ({ def: 2 }) },
  'Gorilla Tactics': { cond: 'battle', stats: () => ({ str: 1 }) },
  // Ogerpon: Forma 2 (Focolare) e Forma 4 (Pietrascudo) Forza, le altre Destrezza
  'Embody Aspect': { cond: 'battle', stats: (s) => (/Forma [24]/.test(s.sk) ? { str: 2 } : { dex: 2 }) },
  // meteo
  Chlorophyll: { cond: 'sun', stats: () => ({ dex: 2 }) },
  'Swift Swim': { cond: 'rain', stats: () => ({ dex: 2 }) },
  'Sand Rush': { cond: 'sand', stats: () => ({ dex: 1 }) },
  'Slush Rush': { cond: 'snowy', stats: () => ({ dex: 1 }) },
  'Solar Power': { cond: 'sun', stats: () => ({ spe: 2 }) },
  'Orichalcum Pulse': { cond: 'sun', stats: () => ({ str: 2 }) },
  'Flower Gift': { cond: 'sun', stats: () => ({ str: 2, spdef: 2 }) },
  Protosynthesis: { cond: 'sun', stats: topBoost },
  // campi
  'Grass Pelt': { cond: 'gterrain', stats: () => ({ def: 2 }) },
  'Hadron Engine': { cond: 'eterrain', stats: () => ({ spe: 2 }) },
  'Quark Drive': { cond: 'eterrain', stats: topBoost },
  'Surge Surfer': { cond: 'eterrain', stats: () => ({ dex: 2 }) },
  // PS a metà o meno
  'Anger Shell': { cond: 'halfhp', stats: () => ({ str: 1, spe: 1, dex: 1, def: -1, spdef: -1 }) },
  Berserk: { cond: 'halfhp', stats: () => ({ spe: 2 }) },
  Blaze: { cond: 'move' },
  Overgrow: { cond: 'move' },
  Torrent: { cond: 'move' },
  Swarm: { cond: 'move' },
  // problemi di stato
  Guts: { cond: 'ailment', stats: () => ({ str: 2 }) },
  'Quick Feet': { cond: 'ailment', stats: () => ({ dex: 2 }) },
  'Marvel Scale': { cond: 'ailment', stats: () => ({ def: 2 }) },
  'Flare Boost': { cond: 'burn', stats: () => ({ spe: 2 }) },
  'Toxic Boost': { cond: 'poison', stats: () => ({ str: 2 }) },
  // da attivare dopo un evento
  'Anger Point': { cond: 'trigger', stats: () => ({ str: 3 }), trig: once('Ha subito un colpo critico') },
  Competitive: { cond: 'trigger', stats: () => ({ spe: 2 }), trig: once('Un nemico gli ha abbassato un attributo') },
  Defiant: { cond: 'trigger', stats: () => ({ str: 2 }), trig: once('Gli hanno abbassato un attributo') },
  'Guard Dog': { cond: 'trigger', stats: () => ({ str: 2 }), trig: once('Un nemico ha provato ad abbassargli la Forza') },
  'Motor Drive': { cond: 'trigger', stats: () => ({ dex: 1 }), trig: once('Colpito da una mossa Elettro') },
  Rattled: { cond: 'trigger', stats: () => ({ dex: 1 }), trig: once('Colpito da Coleottero, Buio o Spettro, o davanti a Prepotenza') },
  'Sap Sipper': { cond: 'trigger', stats: () => ({ str: 1 }), trig: once('Colpito da una mossa Erba') },
  'Thermal Exchange': { cond: 'trigger', stats: () => ({ str: 1 }), trig: once('Colpito da una mossa Fuoco') },
  Stamina: { cond: 'trigger', stats: () => ({ def: 1, spdef: 1 }), trig: once('Ha subito danni da una mossa') },
  Steadfast: { cond: 'trigger', stats: () => ({ dex: 1 }), trig: once('Ha tentennato') },
  'Steam Engine': { cond: 'trigger', stats: () => ({ dex: 3 }), trig: once('Colpito da una mossa Fuoco o Acqua') },
  Unburden: { cond: 'trigger', stats: () => ({ dex: 2 }), trig: once('Ha perso o usato lo strumento') },
  'Water Compaction': { cond: 'trigger', stats: () => ({ def: 2 }), trig: once('Colpito da una mossa Acqua') },
  'Well-Baked Body': { cond: 'trigger', stats: () => ({ def: 2 }), trig: once('Colpito da una mossa Fuoco') },
  'Weak Armor': { cond: 'trigger', stats: () => ({ dex: 1, def: -1 }), trig: once('Colpito da una mossa Fisica') },
  Minus: { cond: 'trigger', stats: () => ({ spe: 2 }), trig: once('Un alleato in campo ha Più') },
  Plus: { cond: 'trigger', stats: () => ({ spe: 2 }), trig: once('Un alleato in campo ha Meno') },
  Moxie: { cond: 'trigger', stats: (_, n) => ({ str: n }), trig: upTo3('Nemici mandati KO') },
  'Chilling Neigh': { cond: 'trigger', stats: (_, n) => ({ str: n }), trig: upTo3('Nemici mandati KO') },
  'Grim Neigh': { cond: 'trigger', stats: (_, n) => ({ spe: n }), trig: upTo3('Nemici mandati KO') },
  'Soul-Heart': { cond: 'trigger', stats: (_, n) => ({ spe: n }), trig: upTo3('Nemici mandati KO') },
  'Beast Boost': { cond: 'trigger', stats: (s, n) => ({ [highest(s)]: n }), trig: upTo3('Nemici mandati KO') },
  Justified: { cond: 'trigger', stats: (_, n) => ({ str: n }), trig: upTo3('Colpito da mosse Buio') },
  'Supreme Overlord': { cond: 'trigger', stats: (_, n) => ({ str: n, spe: n }), trig: upTo3('Alleati andati KO') },
  'Speed Boost': { cond: 'trigger', stats: (_, n) => ({ dex: n }), trig: { kind: 'count', label: 'Round passati (sale da solo col round)', max: 3, perRound: true } },
  Download: { cond: 'trigger', stats: (_, n) => (n === 1 ? { str: 1 } : { spe: 1 }), trig: { kind: 'choice', label: 'Il Master sceglie', options: ['Forza +1', 'Speciale +1'] } },
  Rivalry: { cond: 'trigger', stats: (_, n) => ({ str: n === 1 ? 1 : -1 }), trig: { kind: 'choice', label: 'Bersaglio', options: ['Stesso genere +1', 'Genere opposto −1'] } },
  // da attivare, ma agiscono sulle mosse
  Analytic: { cond: 'trigger', trig: once('Ha meno Iniziativa del bersaglio') },
  'Flash Fire': { cond: 'trigger', trig: once('Colpito da una mossa Fuoco') },
  Electromorphosis: { cond: 'trigger', trig: once('Ha subito danni: prossima mossa Elettro') },
  'Wind Power': { cond: 'trigger', trig: once('Colpito da una mossa Vento: prossima mossa Elettro') },
  'Sheer Force': { cond: 'trigger', trig: once('Ignora gli effetti aggiunti delle mosse') },
  'No Guard': { cond: 'trigger', trig: once('Rinuncia a protezioni, Evasione e Scontro nel round') },
  "Mind's Eye": { cond: 'trigger', trig: once('È notte') },
  Merciless: { cond: 'trigger', trig: once('Il bersaglio è avvelenato') },
};

const COND_TEXT: Record<AbCond, string> = {
  perm: 'Sempre attiva: alza l\'attributo anche oltre il massimo',
  battle: 'Sempre attiva in battaglia',
  sun: 'Si attiva con il Sole',
  rain: 'Si attiva con la Pioggia',
  sand: 'Si attiva con la Tempesta di sabbia',
  snowy: 'Si attiva con Neve o Grandine',
  eterrain: 'Si attiva con il Campo Elettrico',
  gterrain: 'Si attiva con il Campo Erboso',
  halfhp: 'Si attiva con metà PS o meno',
  ailment: 'Si attiva con un problema di stato (paralisi, scottatura, sonno, veleno o congelamento)',
  burn: 'Si attiva quando è scottato',
  poison: 'Si attiva quando è avvelenato',
  trigger: 'Si attiva quando succede',
  move: 'Agisce sulle mosse',
};

const isSunny = (w: Weather) => w === 'sun' || w === 'desolate';
const isRainy = (w: Weather) => w === 'rain' || w === 'typhoon';
const AILMENTS = ['par', 'b1', 'b2', 'b3', 'slp', 'poi', 'poi2', 'frz'];
const has = (s: Sheet, k: string) => !!s.cond?.[k];
export const halfHP = (s: Sheet) => s.hp > 0 && s.hp <= Math.floor((s.baseHP + s.attrs.vit.v) / 2);
/** Antimeteo e Riparo annullano il meteo per questo Pokémon */
export const ignoresWeather = (s: Sheet) => s.ability === 'Cloud Nine' || s.ability === 'Air Lock';

/** livello di attivazione dell'abilità: 0 spenta, poi 1, 2, 3… */
function level(s: Sheet, ctx: BattleCtx): number {
  const fx = ABILITY_FX[s.ability];
  if (!fx) return 0;
  const w: Weather = ignoresWeather(s) ? '' : ctx.weather;
  const t = ctx.terrain || '';
  switch (fx.cond) {
    case 'perm':
    case 'battle':
    case 'move':
      return 1;
    case 'sun': return isSunny(w) ? 1 : 0;
    case 'rain': return isRainy(w) ? 1 : 0;
    case 'sand': return w === 'sand' ? 1 : 0;
    case 'snowy': return w === 'snow' || w === 'hail' ? 1 : 0;
    case 'eterrain': return t === 'electric' ? 1 : 0;
    case 'gterrain': return t === 'grassy' ? 1 : 0;
    case 'halfhp': return halfHP(s) ? 1 : 0;
    case 'ailment': return AILMENTS.some((k) => has(s, k)) ? 1 : 0;
    case 'burn': return has(s, 'b1') || has(s, 'b2') || has(s, 'b3') ? 1 : 0;
    case 'poison': return has(s, 'poi') || has(s, 'poi2') ? 1 : 0;
    case 'trigger': return ctx.ab || 0;
  }
}

/** bonus permanenti (contano anche fuori dalla battaglia e alzano il massimo) */
export function permBonus(s: Sheet): Partial<Record<AttrKey, number>> {
  const fx = ABILITY_FX[s.ability];
  return fx?.cond === 'perm' && fx.stats ? (fx.stats(s, 1) as Partial<Record<AttrKey, number>>) : {};
}

/** bonus temporanei dell'abilità in questo momento della battaglia */
export function abilityStats(s: Sheet, ctx: BattleCtx): Stats {
  const fx = ABILITY_FX[s.ability];
  if (!fx?.stats || fx.cond === 'perm') return {};
  const n = level(s, ctx);
  return n ? fx.stats(s, n) : {};
}

export interface AbilityInfo {
  /** l'abilità fa qualcosa che l'app calcola */
  known: boolean;
  active: boolean;
  level: number;
  when: string;
  trig?: Trigger;
}
export function abilityInfo(s: Sheet, ctx: BattleCtx): AbilityInfo {
  const fx = ABILITY_FX[s.ability] || (MOVE_ABILITIES.has(s.ability) ? { cond: 'move' as AbCond } : null);
  if (!fx) return { known: false, active: false, level: 0, when: '' };
  const n = ABILITY_FX[s.ability] ? level(s, ctx) : 1;
  return { known: true, active: n > 0, level: n, when: COND_TEXT[fx.cond], trig: fx.trig };
}

/* ---------- abilità sulle mosse ---------- */

export interface MoveInfo {
  name: string;
  /** tipo con cui conta la mossa (può cambiare con le abilità) */
  type: string;
  cat: 'phys' | 'spec' | 'sup';
  pw: number;
  /** testo dell'effetto in inglese (dal Movedex) per le parole chiave */
  text: string;
  stab: boolean;
  lowAcc: number;
}
export interface MoveAbilityFx {
  dmgDice: [string, number][];
  accDice: [string, number][];
  /** variazione della Bassa precisione (null = invariata, 0 = tolta) */
  lowAcc: number | null;
  lowAccAdd: number;
  neverMiss: boolean;
  /** danni in più sul totale */
  dmgPlus: number;
  /** il dolore non toglie successi */
  noPain: boolean;
  /** dadi bonus del critico (2 normalmente) */
  critDice: number;
  /** la mossa è sempre critica */
  alwaysCrit: boolean;
  /** l'abilità dà «Alto tasso di critico» (Fortunello) */
  highCrit: boolean;
  stab: boolean | null;
  notes: string[];
}

/** tipo della mossa dopo Pellecielo, Pixellamento, Galvanizzante, Pellegelo, Normalità */
export function convertType(ability: string, type: string, cat: string): string {
  if (cat === 'sup') return type;
  if (ability === 'Normalize') return 'Normal';
  if (type !== 'Normal') return type;
  const map: Record<string, string> = { Aerilate: 'Flying', Pixilate: 'Fairy', Galvanize: 'Electric', Refrigerate: 'Ice' };
  return map[ability] || type;
}

const KW = {
  fist: /\bFist Move\b|\bPunch\b/i,
  bite: /\bBite Move\b/i,
  cutter: /\bCutter Move\b/i,
  sound: /\bSound(?:-| )?(?:Based )?Move\b/i,
  wind: /\bWind Move\b/i,
  recoil: /\bRecoil\b/i,
  ranged: /(^|[^-])\bRanged\b/,
  multi: /\b(Double Action|Triple Action|Successive Actions)\b/i,
  berry: /\bBerr(y|ies)\b/i,
  added: /Chance Di|Increase|Reduce|inflict|Flinch|Burn|Poison|Paraly|Confus|Sleep|Freeze/i,
};

/** abilità che agiscono solo sulle mosse (per dire «Agisce sulle mosse» nella card) */
export const MOVE_ABILITIES = new Set([
  'Adaptability', 'Aerilate', 'Pixilate', 'Galvanize', 'Refrigerate', 'Normalize', 'Libero', 'Protean', 'Dragon Maw', 'Transistor',
  'Water Bubble', 'Rocky Payload', 'Steelworker', 'Steely Spirit', 'Dark Aura', 'Fairy Aura', 'Hustle', 'Iron Fist', 'Strong Jaw',
  'Sharpness', 'Punk Rock', 'Wind Rider', 'Mega Launcher', 'Reckless', 'Technician', 'Tough Claws', 'Ripen', 'Compound Eyes',
  'Skill Link', 'Sand Force', 'Neuroforce', 'Sniper', 'Super Luck', 'Parental Bond', 'Victory Star', 'Long Reach', 'Gale Wings',
  'Prankster', 'Triage', 'Mycelium Might',
]);

/** cosa fa l'abilità del Pokémon a questa mossa */
export function abilityMoveFx(s: Sheet, ctx: BattleCtx, m: MoveInfo, abilityName: string): MoveAbilityFx {
  const r: MoveAbilityFx = { dmgDice: [], accDice: [], lowAcc: null, lowAccAdd: 0, neverMiss: false, dmgPlus: 0, noPain: false, critDice: 2, alwaysCrit: false, highCrit: false, stab: null, notes: [] };
  const ab = s.ability;
  const A = abilityName;
  const dmg = m.cat !== 'sup';
  const on = level(s, ctx) > 0;
  const add = (n: number) => r.dmgDice.push([A, n]);
  const w: Weather = ignoresWeather(s) ? '' : ctx.weather;
  switch (ab) {
    case 'Adaptability': if (dmg && m.stab) add(1); break;
    case 'Aerilate': if (dmg && m.type === 'Flying') add(1); break;
    case 'Pixilate': if (dmg && m.type === 'Fairy') add(1); break;
    case 'Galvanize': if (dmg && m.type === 'Electric') add(1); break;
    case 'Refrigerate': if (dmg && m.type === 'Ice') add(1); break;
    case 'Normalize': if (dmg && m.type === 'Normal') add(1); break;
    case 'Libero':
    case 'Protean': if (dmg) r.stab = true; break;
    case 'Dragon Maw': if (dmg && m.type === 'Dragon') add(2); break;
    case 'Transistor': if (dmg && m.type === 'Electric') add(2); break;
    case 'Water Bubble': if (dmg && m.type === 'Water') add(2); break;
    case 'Rocky Payload': if (dmg && m.type === 'Rock') add(1); break;
    case 'Steelworker':
    case 'Steely Spirit': if (dmg && m.type === 'Steel') add(1); break;
    case 'Dark Aura': if (dmg && m.type === 'Dark') add(2); break;
    case 'Fairy Aura': if (dmg && m.type === 'Fairy') add(2); break;
    case 'Hustle':
      if (m.cat === 'phys') {
        add(2);
        r.lowAccAdd = 1;
      }
      break;
    case 'Iron Fist': if (dmg && KW.fist.test(m.text + ' ' + m.name)) add(1); break;
    case 'Strong Jaw': if (dmg && KW.bite.test(m.text)) add(1); break;
    case 'Sharpness': if (dmg && KW.cutter.test(m.text)) add(1); break;
    case 'Punk Rock': if (dmg && KW.sound.test(m.text)) add(1); break;
    case 'Wind Rider': if (dmg && KW.wind.test(m.text)) add(1); break;
    case 'Mega Launcher': if (dmg && /\b(Pulse|Aura)\b/.test(m.name)) add(2); break;
    case 'Reckless': if (dmg && KW.recoil.test(m.text)) add(2); break;
    case 'Technician': if (dmg && m.pw >= 1 && m.pw <= 2) add(1); break;
    case 'Tough Claws': if (m.cat === 'phys' && !KW.ranged.test(m.text)) add(1); break;
    case 'Ripen': if (dmg && KW.berry.test(m.text)) add(2); break;
    case 'Compound Eyes': if (m.lowAcc > 0) r.accDice.push([A, 2]); break;
    case 'Skill Link': if (KW.multi.test(m.text)) r.accDice.push([A, 2]); break;
    case 'Sand Force': if (dmg && w === 'sand' && (m.type === 'Ground' || m.type === 'Steel' || m.type === 'Rock')) add(1); break;
    case 'Neuroforce':
      if (dmg && (ctx.eff === 'super' || ctx.eff === 'ultra')) {
        r.dmgPlus = 1;
        r.notes.push(A + ': +1 danno perché la mossa è efficace');
      }
      break;
    case 'Sniper': if (dmg) r.critDice = 3; break;
    case 'Super Luck': if (dmg) r.highCrit = true; break;
    case 'Parental Bond': if (dmg) r.notes.push(A + ': tira il danno due volte e tieni il risultato più alto'); break;
    case 'Victory Star': if (dmg) r.neverMiss = true; break;
    case 'Long Reach': r.notes.push(A + ': la mossa conta come A distanza'); break;
    case 'Gale Wings': if (m.type === 'Flying') r.notes.push(A + ': la mossa ha Reazione 1'); break;
    case 'Prankster': if (m.cat === 'sup') r.notes.push(A + ': la mossa ha Reazione 1'); break;
    case 'Mycelium Might': if (m.cat === 'sup') { r.neverMiss = true; r.notes.push(A + ': Reazione tardiva 1'); } break;
    case 'Blaze': if (m.type === 'Fire') { r.noPain = true; if (dmg && halfHP(s)) add(2); } break;
    case 'Overgrow': if (m.type === 'Grass') { r.noPain = true; if (dmg && halfHP(s)) add(2); } break;
    case 'Torrent': if (m.type === 'Water') { r.noPain = true; if (dmg && halfHP(s)) add(2); } break;
    case 'Swarm': if (m.type === 'Bug') { r.noPain = true; if (dmg && halfHP(s)) add(2); } break;
    // da attivare
    case 'Analytic': if (on && dmg) add(1); break;
    case 'Flash Fire': if (on && dmg && m.type === 'Fire') add(1); break;
    case 'Electromorphosis':
    case 'Wind Power': if (on && dmg && m.type === 'Electric') add(2); break;
    case 'Sheer Force':
      if (on && dmg && KW.added.test(m.text)) {
        add(2);
        r.notes.push(A + ': senza gli effetti aggiunti della mossa');
      }
      break;
    case 'No Guard': if (on) r.lowAcc = 0; break;
    case "Mind's Eye": if (on) r.neverMiss = true; break;
    case 'Merciless': if (on && dmg) r.alwaysCrit = true; break;
  }
  return r;
}
