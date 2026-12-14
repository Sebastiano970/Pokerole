// Lotta guidata (fase 10): turni, round, azioni, reazioni, cambi, campo, danni di fine round e la vista dei giocatori.
// I dadi si tirano dal vivo: qui niente esiti, solo il conto di chi agisce e quante azioni ha usato. Calcoli puri.
//
// Regole della casa (piano 10.3):
//  - 5 azioni per Pokémon a round; la n-esima azione chiede n successi; le mosse si possono ripetere finché ci sono azioni
//  - una volta per round: cambio Pokémon OPPURE oggetto (costa un'azione, anche fuori dal proprio turno)
//  - Reazione / Contrasto / Evasione: una per turno altrui, costano un'azione
//  - dopo un K.O. il cambio è gratis (niente azione, non usa il cambio del round); vale anche per gli NPC
//  - si catturano solo i selvatici
import type { Weather } from './battle';
import type { Terrain } from './abilities';

export const ACTIONS = 5;
export type FieldFx = 'trick' | 'grav' | 'magic' | 'wonder';
export interface FField {
  wx: Weather;
  tr: Terrain;
  fx: FieldFx[];
}
export const NO_FIELD: FField = { wx: '', tr: '', fx: [] };
export const FIELD_FX: [FieldFx, string, string][] = [
  ['trick', 'Distortozona', 'L’ordine di iniziativa si inverte: i più lenti agiscono per primi.'],
  ['grav', 'Gravità', 'Niente Volante né levitazione: tutti toccano terra.'],
  ['magic', 'Magicozona', 'Gli strumenti tenuti non hanno effetto.'],
  ['wonder', 'Mirabilzona', 'Difesa e Difesa Sp. si scambiano.'],
];

export interface Fighter {
  key: string;
  side: 'p' | 'f';
  name: string;
  /** chiave della specie (per lo sprite) */
  sk: string;
  /** cromatico ✦ (segnato dal Master con il d100 dal vivo) */
  sh: boolean;
  /** per i giocatori il nickname; per gli avversari 'SELVATICO' o il nome dell'NPC */
  who: string;
  /** giocatori: id dell'utente e della scheda */
  owner?: string;
  sheet?: string;
  /** avversari di un NPC: id dell'NPC */
  npc?: string;
  ini: number;
  hp: number;
  max: number;
  cond: string[];
  rank: number;
  types: string[];
  /** azioni usate nel round, di cui reazioni */
  u: number;
  rx: number;
  /** ha passato il resto del round */
  pass: boolean;
  /** ha già reagito nel turno attuale */
  rt: boolean;
  /** round in cui ha usato il cambio o l'oggetto (0 = mai) */
  swR: number;
  caught?: boolean;
  fled?: boolean;
}

export interface EorItem {
  key: string;
  /** danno (negativo = cura) */
  d: number;
  why: string;
}

export interface FightEnd {
  /** 1 vinta, 0 persa, 2 fuga */
  result: 0 | 1 | 2;
  at: string;
  /** Rank dell'avversario più forte */
  rank: number;
  multi: boolean;
}

export interface Fight {
  id: string;
  live: boolean;
  round: number;
  cur: number;
  field: FField;
  /** cosa vedono i giocatori dei PS avversari: 0 numeri, 1 solo barra, 2 niente */
  hpv: 0 | 1 | 2;
  list: Fighter[];
  eor: EorItem[] | null;
  eorDone: string[];
  log: string[];
  start: string;
  end: FightEnd | null;
  /** Pokémon in campo per ogni allenatore: 1 o 2 (Doppia VGC); manca nelle lotte vecchie = 1 */
  fmt?: 1 | 2;
  /** soldi in palio contro un NPC: p = quanto perde ogni giocatore se perde, f = quanto vince ogni giocatore se vince */
  stake?: { p: number; f: number };
  /** modalità: 'vgc' = Doppia VGC (1 contro 1 allenatore, 4 Pokémon a testa, 2 in campo); 'tag' = in coppia (2 giocatori contro 2 NPC, 2 Pokémon a testa, 1 in campo) */
  mode?: FightMode;
  /** scelta delle squadre prima della lotta: quanti Pokémon portare, chi deve scegliere e chi ha già scelto (id delle schede) */
  team?: TeamPick;
  /** squadra portata da ogni giocatore (id delle schede): i cambi solo tra questi */
  roster?: Record<string, string[]>;
}
export type FightMode = 'vgc' | 'tag';
export interface TeamPick {
  n: number;
  who: string[];
  got: Record<string, string[]>;
}
/** regole delle modalità: quanti Pokémon porta ogni allenatore, quanti in campo, quanti giocatori e NPC */
export const MODES: Record<FightMode, { bring: number; field: 1 | 2; players: number; npcs: number; label: string }> = {
  vgc: { bring: 4, field: 2, players: 1, npcs: 1, label: 'Doppia VGC' },
  tag: { bring: 2, field: 1, players: 2, npcs: 2, label: 'In coppia' },
};

export const out = (f: Fighter) => f.hp <= 0 || !!f.caught || !!f.fled;
export const canAct = (f: Fighter) => !out(f) && !f.pass && f.u < ACTIONS;
/** successi che servono per la prossima azione */
export const need = (f: Fighter) => f.u + 1;
export const NEED_LABEL = ['', 'FASTIDIOSA', 'IMPEGNATIVA', 'DIFFICILE', 'MOLTO DIFFICILE', 'QUASI IMPOSSIBILE'];

/** ordine di iniziativa (con Distortozona i più lenti prima); a pari iniziativa prima i giocatori */
export function sortIni(list: Fighter[], field: FField): Fighter[] {
  const rev = field.fx.includes('trick');
  return [...list].sort((a, b) => (rev ? a.ini - b.ini : b.ini - a.ini) || (a.side === b.side ? 0 : a.side === 'p' ? -1 : 1));
}

const touch = (st: Fight, list: Fighter[], keyNow: string | undefined): Fight => {
  const s = sortIni(list, st.field);
  const i = keyNow ? s.findIndex((x) => x.key === keyNow) : -1;
  return { ...st, list: s, cur: i >= 0 ? i : Math.min(st.cur, Math.max(0, s.length - 1)) };
};
const curKey = (st: Fight) => st.list[st.cur]?.key;
const upd = (st: Fight, key: string, f: (x: Fighter) => Fighter): Fighter[] => st.list.map((x) => (x.key === key ? f(x) : x));

/** nuova lotta: tutti con 5 azioni, ordinati per iniziativa */
export function startFight(list: Fighter[], field: FField = NO_FIELD, hpv: 0 | 1 | 2 = 1, id = String(Date.now()), now = new Date().toISOString()): Fight {
  const fresh = list.map((x) => ({ ...x, u: 0, rx: 0, pass: false, rt: false, swR: 0 }));
  const s = sortIni(fresh, field);
  const first = s.findIndex(canAct);
  return { id, live: true, round: 1, cur: Math.max(0, first), field, hpv, list: s, eor: null, eorDone: [], log: ['Lotta iniziata.'], start: now, end: null };
}

/** danni (e cure) di fine round per stati e meteo, da proporre al Master */
export function buildEor(list: Fighter[], field: FField): EorItem[] {
  const outl: EorItem[] = [];
  const BURN: Record<string, number> = { b1: 1, b2: 2, b3: 3 };
  for (const x of list) {
    if (out(x)) continue;
    for (const c of x.cond) {
      if (BURN[c]) outl.push({ key: x.key, d: BURN[c], why: 'Scottatura ' + c.slice(1) + '°' });
      if (c === 'poi') outl.push({ key: x.key, d: 2, why: 'Veleno' });
      if (c === 'poi2') outl.push({ key: x.key, d: 2, why: 'Iperveleno' });
    }
    if (field.wx === 'sand' && !x.types.some((t) => t === 'Rock' || t === 'Ground' || t === 'Steel')) outl.push({ key: x.key, d: 1, why: 'Tempesta di sabbia' });
    if (field.wx === 'hail' && !x.types.includes('Ice')) outl.push({ key: x.key, d: 1, why: 'Grandine' });
    // Campo Erboso: chi tocca terra recupera 1 PS (con Gravità anche i Volanti)
    if (field.tr === 'grassy' && x.hp < x.max && (!x.types.includes('Flying') || field.fx.includes('grav'))) outl.push({ key: x.key, d: -1, why: 'Campo Erboso: recupera 1 PS' });
  }
  return outl;
}

/** passa al prossimo che può agire; se nessuno, nuovo round (azioni da capo e danni di fine round da confermare) */
export function advance(st: Fight): Fight {
  const n = st.list.length;
  const cleared = st.list.map((x) => ({ ...x, rt: false }));
  for (let k = 1; k <= n; k++) {
    const j = (st.cur + k) % n;
    if (canAct(cleared[j])) return { ...st, list: cleared, cur: j };
  }
  const R = st.list.map((x) => ({ ...x, u: 0, rx: 0, pass: false, rt: false }));
  const f0 = Math.max(0, R.findIndex((x) => !out(x)));
  const eor = buildEor(R, st.field);
  return { ...st, list: R, cur: f0, round: st.round + 1, eor: eor.length ? eor : null, eorDone: [], log: [...st.log, 'Round ' + (st.round + 1) + '.'].slice(-80) };
}

/** chi è di turno ha fatto un'azione */
export const acted = (st: Fight) => advance({ ...st, list: upd(st, curKey(st) ?? '', (x) => ({ ...x, u: Math.min(ACTIONS, x.u + 1) })) });
/** chi è di turno passa il resto del round */
export const passRound = (st: Fight) => advance({ ...st, list: upd(st, curKey(st) ?? '', (x) => ({ ...x, pass: true })) });

/** può reagire (Reazione, Contrasto, Evasione) nel turno di un altro */
export const canReact = (st: Fight, key: string) => {
  const x = st.list.find((y) => y.key === key);
  return !!x && key !== curKey(st) && canAct(x) && !x.rt;
};
export function react(st: Fight, key: string, kind: string): Fight {
  if (!canReact(st, key)) return st;
  const x = st.list.find((y) => y.key === key)!;
  return { ...st, list: upd(st, key, (y) => ({ ...y, u: y.u + 1, rx: y.rx + 1, rt: true })), log: [...st.log, x.name + ': ' + kind + '.'].slice(-80) };
}

/** può usare il cambio o un oggetto in questo round (dopo un K.O. il cambio è sempre possibile) */
export const canSwap = (st: Fight, key: string) => {
  const x = st.list.find((y) => y.key === key);
  if (!x || x.caught || x.fled) return false;
  if (x.hp <= 0) return true;
  return x.swR !== st.round && x.u < ACTIONS;
};
export const canItem = (st: Fight, key: string) => {
  const x = st.list.find((y) => y.key === key);
  return !!x && !out(x) && x.swR !== st.round && x.u < ACTIONS;
};

/** entra un altro Pokémon al posto di `key`: dopo un K.O. è gratis, altrimenti costa un'azione e il cambio del round */
export function swap(st: Fight, key: string, inn: Pick<Fighter, 'name' | 'sk' | 'sh' | 'hp' | 'max' | 'ini' | 'cond' | 'rank' | 'types'> & { sheet?: string; newKey?: string }): Fight {
  const x = st.list.find((y) => y.key === key);
  if (!x || !canSwap(st, key)) return st;
  const ko = x.hp <= 0;
  const nk = inn.newKey ?? key;
  const now = curKey(st) === key ? nk : curKey(st);
  const list = st.list.map((y) =>
    y.key === key
      ? { ...y, ...inn, key: nk, sheet: inn.sheet ?? y.sheet, u: ko ? y.u : Math.min(ACTIONS, y.u + 1), swR: ko ? y.swR : st.round, rt: false, pass: false }
      : y,
  );
  return { ...touch(st, list, now), log: [...st.log, (x.who || '') + ': entra ' + inn.name + (ko ? ' (gratis dopo il K.O.)' : '') + '.'].slice(-80) };
}

/** usa un oggetto: costa un'azione e il cambio del round */
export function useItem(st: Fight, key: string, what: string): Fight {
  if (!canItem(st, key)) return st;
  return { ...st, list: upd(st, key, (y) => ({ ...y, u: y.u + 1, swR: st.round })), log: [...st.log, what + '.'].slice(-80) };
}

/** cambia i PS (tra 0 e il massimo) */
export const setHp = (st: Fight, key: string, hp: number): Fight => ({ ...st, list: upd(st, key, (y) => ({ ...y, hp: Math.max(0, Math.min(y.max, Math.round(hp))) })) });
export const setIni = (st: Fight, key: string, ini: number): Fight => touch(st, upd(st, key, (y) => ({ ...y, ini: Math.max(0, Math.round(ini)) })), curKey(st));
export const setCond = (st: Fight, key: string, cond: string[]): Fight => ({ ...st, list: upd(st, key, (y) => ({ ...y, cond })) });
export const setField = (st: Fight, field: FField): Fight => touch({ ...st, field }, st.list, curKey(st));

/** applica alcuni danni di fine round (quelli non ancora applicati) */
export function applyEor(st: Fight, idx: number[]): Fight {
  if (!st.eor) return st;
  let list = st.list;
  const done = [...st.eorDone];
  idx.forEach((i) => {
    const e = st.eor![i];
    const id = String(i);
    if (!e || done.includes(id)) return;
    done.push(id);
    list = list.map((x) => (x.key === e.key ? { ...x, hp: Math.max(0, Math.min(x.max, x.hp - e.d)) } : x));
  });
  return { ...st, list, eorDone: done, eor: done.length >= st.eor.length ? null : st.eor };
}

/** solo i selvatici si catturano */
export const catchable = (x: Fighter) => x.side === 'f' && !x.npc && !out(x);

/** fine lotta: il Rank più alto tra gli avversari e se erano più di uno (per i PA del Tavolo) */
export function endFight(st: Fight, result: 0 | 1 | 2, now = new Date().toISOString()): Fight {
  const foes = st.list.filter((x) => x.side === 'f');
  return { ...st, live: false, end: { result, at: now, rank: foes.reduce((a, x) => Math.max(a, x.rank), 0), multi: foes.length > 1 } };
}

/* ---------- vista dei giocatori: solo quello che possono sapere ---------- */
export interface PubFighter {
  key: string;
  side: 'p' | 'f';
  name: string;
  sk: string;
  sh: boolean;
  who: string;
  owner?: string;
  sheet?: string;
  ini: number;
  u: number;
  rx: number;
  pass: boolean;
  ko: boolean;
  caught?: boolean;
  fled?: boolean;
  /** giocatori: PS e stati; avversari: secondo la scelta del Master */
  hp?: number;
  max?: number;
  /** avversari con «solo barra»: PS in decimi */
  bar?: number;
  cond?: string[];
  catchable?: boolean;
  swR: number;
  rt: boolean;
}
export interface PubFight {
  id: string;
  live: boolean;
  round: number;
  cur: number;
  field: FField;
  list: PubFighter[];
  end: FightEnd | null;
  fmt?: 1 | 2;
  stake?: { p: number; f: number };
  mode?: FightMode;
  team?: TeamPick;
  roster?: Record<string, string[]>;
}

export function toPub(st: Fight): PubFight {
  return {
    id: st.id,
    live: st.live,
    round: st.round,
    cur: st.cur,
    field: st.field,
    end: st.end,
    ...(st.fmt ? { fmt: st.fmt } : {}),
    ...(st.stake ? { stake: st.stake } : {}),
    ...(st.mode ? { mode: st.mode } : {}),
    ...(st.team ? { team: st.team } : {}),
    ...(st.roster ? { roster: st.roster } : {}),
    list: st.list.map((x) => {
      const base: PubFighter = { key: x.key, side: x.side, name: x.name, sk: x.sk, sh: x.sh, who: x.who, ini: x.ini, u: x.u, rx: x.rx, pass: x.pass, ko: x.hp <= 0, swR: x.swR, rt: x.rt };
      if (x.caught) base.caught = true;
      if (x.fled) base.fled = true;
      if (x.side === 'p') return { ...base, owner: x.owner, sheet: x.sheet, hp: x.hp, max: x.max, cond: x.cond };
      if (catchable(x)) base.catchable = true;
      if (st.hpv === 0) return { ...base, hp: x.hp, max: x.max };
      if (st.hpv === 1) return { ...base, bar: Math.max(x.hp > 0 ? 1 : 0, Math.round((x.hp / Math.max(1, x.max)) * 10)) };
      return base;
    }),
  };
}

/** controllo per i test: nessun dato nascosto nella vista del giocatore */
export function leaks(p: PubFight, hpv: 0 | 1 | 2): string[] {
  const bad: string[] = [];
  for (const x of p.list) {
    const o = x as unknown as Record<string, unknown>;
    if (x.side === 'f') {
      if (hpv !== 0 && ('hp' in o || 'max' in o)) bad.push(x.key + ': PS');
      if ('cond' in o || 'types' in o || 'rank' in o) bad.push(x.key + ': dati nascosti');
    }
    if ('npc' in o) bad.push(x.key + ': npc');
  }
  return bad;
}
