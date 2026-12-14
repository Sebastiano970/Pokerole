// Sessione della lobby (fase 4.3–4.5): tempo trascorso, meteo e luoghi, ricompense del Master nello Zaino,
// Centro Pokémon. Funzioni pure, provate nei test.
import { type BagItem, type Trainer, trainerHpMax, trainerWpMax } from './trainer';
import { CAT_BY, usableInBattle } from './inventory';
import type { Sheet } from './types';
import { hpMax, rid, wpMax } from './sheetRules';

export const WX = ['Sereno', 'Sole', 'Pioggia', 'Tempesta di sabbia', 'Grandine', 'Nebbia'];
export const PLACES = ['Città', 'Bosco', 'Grotta', 'Mare', 'Montagna'];
/** momento della giornata (fase 9.1) */
export const MOMENTS = ['Alba', 'Giorno', 'Tramonto', 'Notte'];

/** riepilogo di una sessione chiusa (calcolato dal database) */
export interface SessionSummary {
  no: number;
  /** durata in secondi (senza le pause) */
  dur: number;
  rolls: number;
  captures: number;
  rewards: number;
  moments: string[];
  ended_at: string;
}

/** stato della sessione salvato nella lobby */
export interface LobbySession {
  no: number;
  active: boolean;
  paused: boolean;
  started_at?: string;
  /** secondi già passati prima dell'ultima pausa */
  elapsed: number;
  wx: string;
  place: string;
  /** momento della giornata ('' se non scelto) */
  tod: string;
  last: SessionSummary | null;
}

export const SESSION0: LobbySession = { no: 0, active: false, paused: false, elapsed: 0, wx: '', place: '', tod: '', last: null };

const n0 = (v: unknown, d = 0) => (typeof v === 'number' && isFinite(v) ? v : typeof v === 'string' && v.trim() && isFinite(Number(v)) ? Number(v) : d);

/** la sessione com'è arrivata dal database (anche vuota o di un database senza la fase 4b) */
export function parseSession(raw: unknown): LobbySession {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const l = r.last && typeof r.last === 'object' ? (r.last as Record<string, unknown>) : null;
  return {
    no: Math.max(0, Math.floor(n0(r.no))),
    active: r.active === true,
    paused: r.paused === true,
    started_at: typeof r.started_at === 'string' ? r.started_at : undefined,
    elapsed: Math.max(0, n0(r.elapsed)),
    wx: typeof r.wx === 'string' ? r.wx : '',
    place: typeof r.place === 'string' ? r.place : '',
    tod: typeof r.tod === 'string' && MOMENTS.includes(r.tod) ? r.tod : '',
    last: l
      ? {
          no: Math.floor(n0(l.no)),
          dur: Math.max(0, Math.round(n0(l.dur))),
          rolls: Math.floor(n0(l.rolls)),
          captures: Math.floor(n0(l.captures)),
          rewards: Math.floor(n0(l.rewards)),
          moments: Array.isArray(l.moments) ? l.moments.filter((x): x is string => typeof x === 'string').slice(0, 6) : [],
          ended_at: typeof l.ended_at === 'string' ? l.ended_at : '',
        }
      : null,
  };
}

/** secondi di gioco della sessione in corso (le pause non contano) */
export function sessionSeconds(s: LobbySession, now: number): number {
  if (!s.active) return 0;
  const run = !s.paused && s.started_at ? Math.max(0, (now - Date.parse(s.started_at)) / 1000) : 0;
  return Math.floor(s.elapsed + run);
}

/** 01:24:10 */
export const clock = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return [h, m, s].map((x) => String(x).padStart(2, '0')).join(':');
};

/** 3h 12m · 45m · 2m */
export const shortDur = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? h + 'h ' + m + 'm' : Math.max(1, m) + 'm';
};

/** ricompensa del Master: soldi, oggetti del catalogo [id, quanti], medaglie */
export interface Reward {
  money: number;
  items: [string, number][];
  medals: number;
}

export function parseReward(raw: unknown): Reward {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const items = Array.isArray(r.items)
    ? r.items
        .filter((x): x is [string, number] => Array.isArray(x) && typeof x[0] === 'string' && !!CAT_BY[x[0]] && n0(x[1]) > 0)
        .map(([id, n]) => [id, Math.min(99, Math.floor(n0(n)))] as [string, number])
        .slice(0, 20)
    : [];
  return { money: Math.max(0, Math.min(1_000_000, Math.floor(n0(r.money)))), items, medals: Math.max(0, Math.min(8, Math.floor(n0(r.medals)))) };
}

/** a parole: «500 ₽, 2 Pozione, 1 medaglia» */
export function rewardText(r: Reward): string {
  const out: string[] = [];
  if (r.money) out.push(r.money.toLocaleString('it-IT') + ' ₽');
  for (const [id, n] of r.items) out.push(n + ' ' + (CAT_BY[id]?.it ?? id));
  if (r.medals) out.push(r.medals === 1 ? '1 medaglia' : r.medals + ' medaglie');
  return out.join(', ');
}

/** mette la ricompensa nello Zaino dell'allenatore: soldi, oggetti nella tasca giusta, medaglie libere accese */
export function applyReward(t: Trainer, r: Reward): Trainer {
  const x: Trainer = { ...t, smallPocket: t.smallPocket.map((b) => ({ ...b })), bigPocket: t.bigPocket.map((b) => ({ ...b })), badges: [...t.badges] };
  x.money = Math.min(99_999_999, x.money + r.money);
  for (const [id, n] of r.items) {
    const it = CAT_BY[id];
    if (!it) continue;
    const k = usableInBattle(it) ? 'smallPocket' : 'bigPocket';
    const same: BagItem | undefined = x.smallPocket.find((b) => b.ref === id) ?? x.bigPocket.find((b) => b.ref === id);
    if (same) {
      same.qty = Math.min(999, same.qty + n);
      same.isNew = true;
    } else x[k].push({ id: rid(), name: '', qty: n, ref: id, isNew: true, ...(it.units ? { left: it.units } : {}) });
  }
  let m = r.medals;
  for (let i = 0; i < x.badges.length && m > 0; i++)
    if (!x.badges[i]) {
      x.badges[i] = true;
      m--;
    }
  return x;
}

/** Centro Pokémon: PS e Volontà al massimo per l'allenatore */
export const healTrainer = (t: Trainer): Trainer => ({ ...t, hp: trainerHpMax(t), wp: trainerWpMax(t) });
/** Centro Pokémon: PS e Volontà al massimo per il Pokémon */
export const healSheet = (s: Sheet): Sheet => ({ ...s, hp: hpMax(s), wp: wpMax(s) });
