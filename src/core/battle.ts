// Battaglia: meteo, campi, efficacia, abilità e modificatori temporanei, e come cambiano attributi e dadi delle mosse.
// Regole dal manuale (Weather Conditions, p. 88-89) e dagli effetti di mosse e abilità (core/abilities.ts).
import type { AttrKey, Sheet, SheetMove } from './types';
import { M, mIdx } from './db';
import { abilityMoveFx, abilityStats, convertType, ignoresWeather, permBonus, type Terrain, TERRAINS, terrainLabel } from './abilities';

export type Weather = '' | 'sun' | 'rain' | 'sand' | 'snow' | 'hail' | 'desolate' | 'typhoon' | 'winds';
export type Effectiveness = '' | 'super' | 'ultra' | 'weak' | 'barely';
/** chiavi dei modificatori temporanei: i 5 attributi più Difesa, Difesa Sp. e Precisione */
export type ModKey = AttrKey | 'def' | 'spdef' | 'acc';

export interface BattleCtx {
  weather: Weather;
  terrain?: Terrain;
  eff: Effectiveness;
  mods: Partial<Record<ModKey, number>>;
  /** livello di attivazione dell'abilità (0 spenta) */
  ab?: number;
}
export const NO_BATTLE: BattleCtx = { weather: '', eff: '', mods: {} };

export const WEATHERS: { k: Exclude<Weather, ''>; label: string; color: string; ink: string; note: string }[] = [
  { k: 'sun', label: 'Sole', color: '#ff9f43', ink: '#3a1d00', note: 'Mosse Fuoco +1 dado, mosse Acqua −1 al danno' },
  { k: 'rain', label: 'Pioggia', color: '#4d8fe8', ink: '#fff', note: 'Mosse Acqua +1 dado, mosse Fuoco −1 al danno' },
  { k: 'sand', label: 'Tempesta di sabbia', color: '#c9a25a', ink: '#2b1f08', note: 'Tipo Roccia +1 Difesa Sp.; 1 danno a fine round a chi non è Roccia, Terra o Acciaio' },
  { k: 'snow', label: 'Neve', color: '#8fd3ee', ink: '#0b2a36', note: 'Mosse Ghiaccio +1 dado, tipo Ghiaccio +1 Difesa' },
  { k: 'hail', label: 'Grandine', color: '#a9c4d9', ink: '#132433', note: '1 danno a fine round a chi non è Ghiaccio' },
  { k: 'desolate', label: 'Sole estremo', color: '#e8542e', ink: '#fff', note: 'Mosse Fuoco +2 dadi, le mosse Acqua falliscono' },
  { k: 'typhoon', label: 'Tifone', color: '#2b5fb8', ink: '#fff', note: 'Mosse Acqua +2 dadi, le mosse Fuoco falliscono' },
  { k: 'winds', label: 'Venti forti', color: '#9ab3c9', ink: '#132433', note: 'Mosse Volante +2 dadi' },
];
export const weatherLabel = (w: Weather) => WEATHERS.find((x) => x.k === w)?.label || '';

/**
 * Efficacia della mossa sul bersaglio. Regola del gruppo (al posto del manuale, p. 46):
 * le debolezze danno dadi di danno in più (super efficace +1 dado, estremamente efficace +2 dadi);
 * le resistenze tolgono danni dal totale (non molto efficace −1, quasi per niente efficace −2), ma almeno 1 danno arriva sempre.
 */
export const EFFECTS: { k: Exclude<Effectiveness, ''>; label: string; dmg: number }[] = [
  { k: 'super', label: 'Super efficace', dmg: 1 },
  { k: 'ultra', label: 'Estremamente efficace', dmg: 2 },
  { k: 'weak', label: 'Non molto efficace', dmg: -1 },
  { k: 'barely', label: 'Quasi per niente efficace', dmg: -2 },
];

const has = (s: Sheet, t: string) => s.types.indexOf(t) >= 0;
const isSnowy = (w: Weather) => w === 'snow' || w === 'hail';
const isSunny = (w: Weather) => w === 'sun' || w === 'desolate';
const isRainy = (w: Weather) => w === 'rain' || w === 'typhoon';
const MOD_KEYS: ModKey[] = ['str', 'dex', 'vit', 'spe', 'ins', 'def', 'spdef', 'acc'];

/** il meteo che vale per questo Pokémon (Antimeteo e Riparo annullano il meteo) */
export function weatherFor(s: Sheet, w: Weather): Weather {
  return ignoresWeather(s) ? '' : w;
}

export interface Bonus {
  key: ModKey;
  value: number;
  /** da dove viene: «Nuotovelox», «Neve»… */
  from: string;
}

/** bonus temporanei dati da meteo, campo e abilità (non dai modificatori manuali né dai permanenti) */
export function passiveBonuses(s: Sheet, ctx: BattleCtx, abilityName: (n: string) => string = (n) => n): Bonus[] {
  const w = weatherFor(s, ctx.weather);
  const out: Bonus[] = [];
  if (w === 'snow' && has(s, 'Ice')) out.push({ key: 'def', value: 1, from: 'Neve (tipo Ghiaccio)' });
  if (w === 'sand' && has(s, 'Rock')) out.push({ key: 'spdef', value: 1, from: 'Tempesta di sabbia (tipo Roccia)' });
  const ab = abilityStats(s, ctx);
  for (const k of MOD_KEYS) if (ab[k]) out.push({ key: k, value: ab[k]!, from: abilityName(s.ability) });
  return out;
}

/** totale dei bonus temporanei (meteo, abilità e modificatori manuali) per una chiave */
export function bonusFor(s: Sheet, ctx: BattleCtx, key: ModKey): number {
  return passiveBonuses(s, ctx).reduce((t, b) => (b.key === key ? t + b.value : t), 0) + (ctx.mods[key] || 0);
}
/** attributo con i bonus permanenti dell'abilità (Forza Pura…), anche fuori dalla battaglia */
export const sheetAttr = (s: Sheet, k: AttrKey) => s.attrs[k].v + (permBonus(s)[k] || 0);
/** valore di un attributo in battaglia (mai sotto 0) */
export const battleAttr = (s: Sheet, ctx: BattleCtx, k: AttrKey) => Math.max(0, sheetAttr(s, k) + bonusFor(s, ctx, k));
/** Rank Master (e Campione): +3 a PS, Volontà, Iniziativa di base, Difesa e Difesa Sp. (manuale, p. 31) */
export const rankBonus = (s: Sheet) => (s.rank >= 6 ? 3 : 0);
/** Difesa = Vitalità; Difesa Sp. = Intuito; più i bonus propri e quello del Rank Master */
export const battleDef = (s: Sheet, ctx: BattleCtx) => Math.max(0, battleAttr(s, ctx, 'vit') + bonusFor(s, ctx, 'def') + rankBonus(s));
export const battleSpDef = (s: Sheet, ctx: BattleCtx) => Math.max(0, battleAttr(s, ctx, 'ins') + bonusFor(s, ctx, 'spdef') + rankBonus(s));

export interface MoveBattle {
  /** dadi da aggiungere (o togliere) al danno */
  dmgDice: [string, number][];
  /** dadi da aggiungere alla Precisione */
  accDice: [string, number][];
  /** danno totale da togliere dopo il tiro (es. Acqua col Sole) */
  dmgMinus: number;
  /** danno totale da aggiungere dopo il tiro (Neuroforza) */
  dmgPlus: number;
  /** danni tolti dal totale per le resistenze (−1, −2); le debolezze invece sono dadi in più (in dmgDice) */
  effDmg: number;
  /** Bassa precisione finale della mossa */
  lowAcc: number;
  /** successi tolti alla Precisione dai modificatori (Precisione negativa) */
  accDown: number;
  neverMiss: boolean;
  fails: boolean;
  /** tipo con cui conta la mossa (Palla Clima, Pellecielo…) */
  type: string;
  stab: boolean;
  /** il dolore non toglie successi (Aiutofuoco… sulle mosse del suo tipo) */
  noPain: boolean;
  /** dadi bonus del colpo critico */
  critDice: number;
  alwaysCrit: boolean;
  /** successi oltre il richiesto per il colpo critico: 3, 2 con «Alto tasso di critico», 1 se vale due volte (Fortunello) */
  critAt: number;
  notes: string[];
}

/** testo inglese dell'effetto (per le parole chiave «Fist Move», «Recoil»…) */
const moveText = (m: SheetMove) => {
  const k = mIdx[m.n];
  return (k != null ? M[k].e : '') + ' ' + (m.ex || '');
};

/** come meteo, campo, abilità ed efficacia cambiano una mossa */
export function moveBattle(s: Sheet, m: SheetMove, ctx: BattleCtx, abilityName: (n: string) => string = (n) => n): MoveBattle {
  const w = weatherFor(s, ctx.weather);
  const terrain = ctx.terrain || '';
  const low = /Low Accuracy (\d)/i.exec(m.ex || '') || /Bassa precisione (\d)/i.exec(m.ex || '');
  const r: MoveBattle = {
    dmgDice: [], accDice: [], dmgMinus: 0, dmgPlus: 0, effDmg: 0, lowAcc: low ? parseInt(low[1], 10) : 0, accDown: 0, neverMiss: false, fails: false,
    type: convertType(s.ability, m.t, m.c), stab: false, noPain: false, critDice: 2, alwaysCrit: false, critAt: m.c !== 'sup' && /High Critical/i.test(moveText(m)) ? 2 : 3, notes: [],
  };
  // Palla Clima: cambia tipo e prende +2 dadi con qualsiasi meteo
  if (m.n === 'Weather Ball' && w) {
    r.type = isSunny(w) ? 'Fire' : isRainy(w) ? 'Water' : isSnowy(w) ? 'Ice' : w === 'sand' ? 'Rock' : w === 'winds' ? 'Flying' : r.type;
    r.dmgDice.push([weatherLabel(w), 2]);
  }
  const t = r.type;
  const dmg = m.c !== 'sup';
  r.stab = dmg && s.types.indexOf(t) >= 0;
  if (dmg) {
    if (w === 'sun' && t === 'Fire') r.dmgDice.push(['Sole', 1]);
    if (w === 'desolate' && t === 'Fire') r.dmgDice.push(['Sole estremo', 2]);
    if (w === 'rain' && t === 'Water') r.dmgDice.push(['Pioggia', 1]);
    if (w === 'typhoon' && t === 'Water') r.dmgDice.push(['Tifone', 2]);
    if (w === 'snow' && t === 'Ice') r.dmgDice.push(['Neve', 1]);
    if (w === 'winds' && t === 'Flying') r.dmgDice.push(['Venti forti', 2]);
    if (w === 'sun' && t === 'Water' && m.n !== 'Hydro Steam') {
      r.dmgMinus = 1;
      r.notes.push('Sole: −1 al danno totale');
    }
    if (w === 'rain' && t === 'Fire') {
      r.dmgMinus = 1;
      r.notes.push('Pioggia: −1 al danno totale');
    }
    if ((w === 'desolate' && t === 'Water') || (w === 'typhoon' && t === 'Fire')) {
      r.fails = true;
      r.notes.push('Con ' + weatherLabel(w) + ' questa mossa fallisce');
    }
    // campi
    if (terrain === 'electric' && t === 'Electric') r.dmgDice.push(['Campo Elettrico', 1]);
    if (terrain === 'grassy' && t === 'Grass') r.dmgDice.push(['Campo Erboso', 1]);
    if (terrain === 'psychic' && t === 'Psychic') r.dmgDice.push(['Campo Psichico', 1]);
    if (terrain === 'misty' && t === 'Dragon' && m.pw) {
      r.dmgDice.push(['Campo Nebbioso', -m.pw]);
      r.notes.push('Campo Nebbioso: Potenza 0');
    }
  }
  // mosse con regole proprie sul meteo
  if (m.n === 'Hydro Steam' && w === 'sun') r.dmgDice.push(['Sole', 2]);
  if (m.n === 'Avalanche' && w === 'snow') r.dmgDice.push(['Neve', 2]);
  if (m.n === 'Blizzard') {
    if (isSnowy(w)) {
      r.lowAcc = 0;
      r.neverMiss = true;
      r.notes.push(weatherLabel(w) + ': niente Bassa precisione, non manca mai il bersaglio');
    } else if (isSunny(w)) {
      r.lowAcc = 4;
      r.notes.push('Sole: Bassa precisione 4');
    }
  }
  if (m.n === 'Thunder' || m.n === 'Hurricane') {
    if (isRainy(w)) {
      r.lowAcc = 0;
      r.notes.push('Pioggia: niente Bassa precisione');
    } else if (isSunny(w)) {
      r.lowAcc = 4;
      r.notes.push('Sole: Bassa precisione 4');
    }
  }
  if ((m.n === 'Solar Beam' || m.n === 'Solar Blade') && w) {
    r.notes.push(isSunny(w) ? 'Sole: niente turno di carica' : 'Con questo meteo servono due azioni di carica');
  }
  if (m.n === 'Electro Shot' && isRainy(w)) r.notes.push('Pioggia: niente turno di carica');
  // abilità
  const fx = abilityMoveFx(s, ctx, { name: m.n, type: t, cat: m.c, pw: m.pw, text: moveText(m), stab: r.stab, lowAcc: r.lowAcc }, abilityName(s.ability));
  if (fx.stab != null) r.stab = fx.stab;
  if (dmg) r.dmgDice.push(...fx.dmgDice);
  r.accDice.push(...fx.accDice);
  r.lowAcc += fx.lowAccAdd;
  if (fx.lowAcc != null) r.lowAcc = fx.lowAcc;
  r.neverMiss = r.neverMiss || fx.neverMiss;
  r.dmgPlus += fx.dmgPlus;
  r.noPain = fx.noPain;
  r.critDice = fx.critDice;
  r.alwaysCrit = fx.alwaysCrit;
  if (fx.highCrit) {
    r.critAt = Math.max(1, r.critAt - 1);
    r.notes.push(abilityName(s.ability) + ': Alto tasso di critico (bastano ' + r.critAt + ' successi in più)');
  }
  if (fx.alwaysCrit) r.notes.push(abilityName(s.ability) + ': ogni colpo è un critico (+' + fx.critDice + ' dadi al danno)');
  r.notes.push(...fx.notes);
  // modificatore di Precisione: in più = dadi in più al tiro; in meno = successi tolti
  const am = bonusFor(s, ctx, 'acc');
  if (am > 0) r.accDice.push(['Precisione +', am]);
  if (am < 0) r.accDown = -am;
  if (r.neverMiss && r.lowAcc) r.lowAcc = 0;
  if (r.neverMiss) r.accDown = 0;
  // efficacia contro il bersaglio
  const e = EFFECTS.find((x) => x.k === ctx.eff);
  if (e && dmg) {
    if (e.dmg > 0) r.dmgDice.push([e.label, e.dmg]);
    else r.effDmg = e.dmg;
  }
  return r;
}

export { TERRAINS, terrainLabel, type Terrain };

// stato salvato della battaglia: meteo e round del campo, efficacia e modificatori per scheda
export interface PokeBattle {
  eff: Effectiveness;
  mods: Partial<Record<ModKey, number>>;
  /** abilità attivata a mano (0 spenta, oppure il conteggio o la scelta) */
  ab?: number;
}
export interface BattleState {
  weather: Weather;
  terrain: Terrain;
  round: number;
  per: Record<string, PokeBattle>;
}
export const EMPTY_BATTLE: BattleState = { weather: '', terrain: '', round: 1, per: {} };

export function parseBattle(raw: string | null | undefined): BattleState {
  try {
    const b = JSON.parse(raw || '');
    if (!b || typeof b !== 'object') return EMPTY_BATTLE;
    const weather = WEATHERS.some((w) => w.k === b.weather) ? (b.weather as Weather) : '';
    const terrain = TERRAINS.some((t) => t.k === b.terrain) ? (b.terrain as Terrain) : '';
    const round = Number.isFinite(b.round) ? Math.max(1, Math.min(99, Math.round(b.round))) : 1;
    const per: Record<string, PokeBattle> = {};
    if (b.per && typeof b.per === 'object') {
      for (const id of Object.keys(b.per)) {
        const p = b.per[id] || {};
        const mods: Partial<Record<ModKey, number>> = {};
        for (const k of ['str', 'dex', 'vit', 'spe', 'ins', 'def', 'spdef'] as ModKey[]) {
          const v = Number(p.mods?.[k]);
          if (v) mods[k] = Math.max(-6, Math.min(6, Math.round(v)));
        }
        const ab = Math.max(0, Math.min(3, Math.round(Number(p.ab) || 0)));
        per[id] = { eff: EFFECTS.some((e) => e.k === p.eff) ? p.eff : '', mods, ...(ab ? { ab } : {}) };
      }
    }
    return { weather, terrain, round, per };
  } catch {
    return EMPTY_BATTLE;
  }
}

