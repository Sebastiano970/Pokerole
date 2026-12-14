// NPC della lobby (fase 9.4, bozza M3): dati, ruoli, filtri e ricerca. Calcoli puri.
// Il Master li vede tutti con le note segrete; i giocatori solo quelli mostrati, le informazioni scoperte
// da loro e i Pokémon che hanno visto (li filtra il database con lobby_npcs).
import { DEXI, norm, P, pname, spByKey, speciesKey } from './db';
import { evoInfoFor } from './evolution';
import { RANKS } from './constants';
import { DEFAULT_WILD, generateWild } from './wild';
import type { Sheet } from './types';
import { type Age, repairTrainer, type TAttr, type TSkill, type TSocial } from './trainer';

/** ruoli con il loro colore (bozza M3) */
export const NPC_ROLES: [string, string][] = [
  ['Capopalestra', '#2E9E62'],
  ['Rivale', '#D8402B'],
  ['Allenatore', '#1BA6CF'],
  ['Abitante', '#B07A12'],
  ['Nemico', '#13202A'],
  ['Alleato', '#7A4FB5'],
];
export const NPC_TEAM_MAX = 6;

/** un Pokémon della squadra dell'NPC; `seen` = come l'hanno visto i giocatori l'ultima volta (null = mai visto) */
export interface NpcMon {
  sk: string;
  rank: number;
  seen: string | null;
  /** cromatico ✦ (deciso dal Master) */
  sh?: boolean;
  /** scheda completa del Pokémon (solo il Master: i giocatori ricevono soltanto «seen»); si crea la prima volta che la apri */
  s?: Sheet;
}

/** scheda del Pokémon di un NPC: quella salvata, oppure una nuova generata dal Pokédex con il suo Rank */
export function npcMonSheet(m: NpcMon): Sheet | null {
  if (m.s && m.s.sk === m.sk) return m.s;
  const i = spByKey[m.sk];
  if (i == null) return null;
  const r = generateWild({ ...DEFAULT_WILD, species: i, rank: m.rank });
  return r.sheet ? ({ ...r.sheet, sh: m.sh || undefined } as Sheet) : null;
}

export interface NpcData {
  name: string;
  role: number;
  place: string;
  rank: number;
  /** ritratto disegnato (quando non c'è una foto) */
  av: number;
  team: NpcMon[];
  /** inquadratura della foto (come l'editor della foto dell'allenatore): misure, posizione, zoom, rotazione */
  pf?: NpcFrame;
  /** statistiche da allenatore (solo il Master: i giocatori non le ricevono mai) */
  stats?: NpcStats;
}

/** statistiche dell'NPC: le stesse della scheda allenatore (età, attributi, sociali, skill, due extra) */
export interface NpcStats {
  age: Age;
  attrs: Record<TAttr, number>;
  social: Record<TSocial, number>;
  skills: Record<TSkill, number>;
  extra: { name: string; v: number }[];
}

/** una scheda salvata con la forma giusta (quella vera la ripara repairSheet quando serve) */
function okSheet(x: unknown) {
  const s = x as Partial<Sheet> | null;
  return !!s && typeof s === 'object' && typeof s.sk === 'string' && !!s.attrs && Array.isArray(s.types) && Array.isArray(s.moves);
}

/** statistiche sistemate (passano dalla stessa riparazione della scheda allenatore) */
export function normStats(x: unknown): NpcStats | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const t = repairTrainer(x);
  return { age: t.age, attrs: t.attrs, social: t.social, skills: t.skills, extra: t.extra.map((e) => ({ name: e.name.slice(0, 30), v: e.v })) };
}

/** statistiche vuote di un nuovo NPC (adulto, tutto a 1, skill a 0) */
export const newStats = (): NpcStats => normStats({ age: 'adult' })!;

export interface NpcFrame { w: number; h: number; x: number; y: number; z: number; r: number }

/** inquadratura valida o niente */
export function normFrame(x: unknown): NpcFrame | undefined {
  const r = (x && typeof x === 'object' ? x : null) as Record<string, unknown> | null;
  if (!r) return undefined;
  const n = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : NaN);
  const f = { w: n(r.w, 1, 20000), h: n(r.h, 1, 20000), x: n(r.x, -10, 10), y: n(r.y, -10, 10), z: n(r.z, 1, 8), r: n(r.r, -720, 720) };
  return Object.values(f).some((v) => Number.isNaN(v)) ? undefined : f;
}

export interface NpcFact {
  id: string;
  body: string;
  to_all: boolean;
  to_users: string[];
  pos: number;
}

/** NPC come lo vede il Master */
export interface Npc {
  id: string;
  lobby_id: string;
  data: NpcData;
  portrait: string | null;
  notes: string;
  hidden: boolean;
  updated_at: string;
  facts: NpcFact[];
}

/** NPC come lo vede un giocatore */
export interface NpcSeen {
  id: string;
  name: string;
  role: number;
  place: string;
  rank: number;
  av: number;
  portrait: string | null;
  pf?: NpcFrame;
  facts: string[];
  seen: string[];
}

const int = (x: unknown, lo: number, hi: number, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : d);
const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
const placeOf = (x: unknown) => {
  const p = str(x, 80).trim();
  return p === 'Da decidere' ? '' : p;
};

/** dati dell'NPC sistemati (valori mancanti o strani → valori di partenza) */
export function normNpcData(x: unknown): NpcData {
  const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const team = Array.isArray(r.team) ? r.team : [];
  return {
    name: str(r.name, 60),
    role: int(r.role, 0, NPC_ROLES.length - 1, 2),
    // «Dove si trova» è facoltativo: vuoto = non si mostra (il vecchio «Da decidere» conta come vuoto)
    place: placeOf(r.place),
    rank: int(r.rank, 0, RANKS.length - 1, 1),
    av: int(r.av, 0, 99, 0),
    team: team
      .map((m) => (m && typeof m === 'object' ? (m as Record<string, unknown>) : {}))
      .filter((m) => typeof m.sk === 'string' && spByKey[m.sk] != null)
      .slice(0, NPC_TEAM_MAX)
      .map((m) => ({ sk: m.sk as string, rank: int(m.rank, 0, 5, 1), seen: typeof m.seen === 'string' && spByKey[m.seen] != null ? m.seen : null, ...(m.sh === true ? { sh: true } : {}), ...(okSheet(m.s) ? { s: m.s as Sheet } : {}) })),
    ...(normFrame(r.pf) ? { pf: normFrame(r.pf) } : {}),
    ...(normStats(r.stats) ? { stats: normStats(r.stats) } : {}),
  };
}

export function normNpc(r: Record<string, unknown>, facts: Record<string, unknown>[] = []): Npc {
  return {
    id: String(r.id),
    lobby_id: String(r.lobby_id ?? ''),
    data: normNpcData(r.data),
    portrait: typeof r.portrait === 'string' && r.portrait ? r.portrait : null,
    notes: str(r.notes, 4000),
    hidden: r.hidden !== false,
    updated_at: String(r.updated_at ?? ''),
    facts: facts
      .filter((f) => f.npc_id === r.id)
      .map((f) => ({ id: String(f.id), body: str(f.body, 600), to_all: !!f.to_all, to_users: Array.isArray(f.to_users) ? (f.to_users as unknown[]).map(String) : [], pos: int(f.pos, -1e6, 1e6, 0) }))
      .sort((a, b) => a.pos - b.pos),
  };
}

export function normSeen(x: Record<string, unknown>): NpcSeen {
  return {
    id: String(x.id),
    name: str(x.name, 60),
    role: int(x.role, 0, NPC_ROLES.length - 1, 2),
    place: placeOf(x.place),
    rank: int(x.rank, 0, RANKS.length - 1, 1),
    av: int(x.av, 0, 99, 0),
    portrait: typeof x.portrait === 'string' && x.portrait ? x.portrait : null,
    ...(normFrame(x.pf) ? { pf: normFrame(x.pf) } : {}),
    facts: Array.isArray(x.facts) ? (x.facts as unknown[]).filter((f): f is string => typeof f === 'string') : [],
    seen: Array.isArray(x.seen) ? (x.seen as unknown[]).filter((s): s is string => typeof s === 'string' && spByKey[s] != null) : [],
  };
}

/** informazione scoperta da qualcuno */
export const factOn = (f: NpcFact) => f.to_all || f.to_users.length > 0;

/** filtri della lista: Tutti, Con squadra, Conosciuti, Segreti */
export const NPC_FILTERS: [string, (n: Npc) => boolean][] = [
  ['Tutti', () => true],
  ['Con squadra', (n) => n.data.team.length > 0],
  ['Conosciuti', (n) => !n.hidden],
  ['Segreti', (n) => n.hidden],
];

/** cerca per nome o luogo (senza accenti né maiuscole) */
export function npcMatch(n: Npc, q: string): boolean {
  const k = norm(q.trim());
  return !k || norm(n.data.name + ' ' + n.data.place).includes(k);
}

/** nome della specie da una chiave («53|Persian|» → «Persian») */
export const monName = (sk: string) => {
  const i = spByKey[sk];
  return i == null ? '' : pname(P[i]);
};

/** in cosa può evolvere (prima specie), null se non evolve */
export function npcEvo(sk: string): string | null {
  const i = spByKey[sk];
  if (i == null) return null;
  const ev = evoInfoFor(P[i]);
  if (ev.stage === 'mega') return null;
  for (const d of ev.kids) {
    const j = DEXI[d];
    if (j != null && P[j]) return speciesKey(P[j]);
  }
  return null;
}

/** stato «visto» di un Pokémon della squadra: mai visto, visto così, oppure visto prima che evolvesse */
export const seenState = (m: NpcMon): 'no' | 'yes' | 'old' => (!m.seen ? 'no' : m.seen === m.sk ? 'yes' : 'old');
/** tocco sul bollino «visto»: mai visto → visto; visto → mai visto; visto vecchio → aggiornato */
export const toggleSeen = (m: NpcMon): NpcMon => ({ ...m, seen: !m.seen ? m.sk : m.seen !== m.sk ? m.sk : null });
