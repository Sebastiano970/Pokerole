// Pezzi comuni delle app del Master (Plancia e Tavolo): colori dei giocatori, PS, stati, salvataggi sulle schede
// dei giocatori (senza avvisi: le modifiche arrivano alle loro schede in tempo reale).
import type { CloudApi, Lobby } from '../../state/cloudTypes';
import type { LobbyRows, RemoteMon } from '../../state/lobbyRows';
import { repairSheet } from '../../core/rules';
import { hpMax, wpMax } from '../../core/sheetRules';
import type { Sheet } from '../../core/types';
import { CONDS } from '../../core/constants';
import { repairTrainer, trainerHpMax, trainerWpMax } from '../../core/trainer';

/** colore fisso di ogni giocatore (in ordine di ingresso nella lobby) */
export const PLAYER_COLORS = ['#D8402B', '#2E9E62', '#7A4FB5', '#1BA6CF', '#B07A12', '#C9477A', '#0B6F8F', '#5A62C8', '#2E6F8E', '#8A5A30'];
export const playerColor = (lobby: Lobby, user: string) => {
  const i = lobby.members.filter((m) => m.role !== 'gm').findIndex((m) => m.id === user);
  return PLAYER_COLORS[(i < 0 ? 0 : i) % PLAYER_COLORS.length];
};
export const initial = (n: string) => (n.trim()[0] || '?').toUpperCase();

/** colore della barra dei PS (bozze M1/M2) */
export const hpCol = (hp: number, max: number) => {
  const r = max > 0 ? hp / max : 0;
  return r <= 0 ? '#93A7B2' : r > 0.5 ? '#3FD483' : r > 0.25 ? '#F2C81E' : '#D8402B';
};

/** stati attivi della scheda: [chiave, nome, colore sfondo, colore testo] */
export const activeConds = (s: Sheet) => CONDS.filter(([k]) => s.cond?.[k]);

/** «in difficoltà»: PS a un quarto o meno, oppure uno stato addosso */
export const inTrouble = (s: Sheet) => hpMax(s) > 0 && (s.hp / hpMax(s) <= 0.25 || activeConds(s).length > 0);

/** i Pokémon in squadra di un giocatore, nell'ordine della sua squadra */
export const teamOf = (mons: RemoteMon[], user: string) =>
  mons
    .filter((m) => m.owner === user && m.sheet.team)
    .sort((a, b) => Number((a.row.data as { _pos?: number })._pos ?? 0) - Number((b.row.data as { _pos?: number })._pos ?? 0));

/**
 * Salva una scheda di un giocatore cambiando solo i campi dati: il resto della riga (posizione nella lista,
 * lobby) resta com'era, così sul telefono del giocatore non si sposta niente.
 */
export async function patchMon(cloud: CloudApi, m: { owner: string; row: { id: string; data: Record<string, unknown> } }, change: Partial<Sheet>) {
  await cloud.patchRow('sheets', m.owner, m.row.id, { ...m.row.data, ...change });
}

/** copia delle righe con alcune schede cambiate (per mostrare subito il cambio prima che arrivi dal cloud) */
export function withChanges(rows: LobbyRows, changes: Record<string, Partial<Sheet>>): LobbyRows {
  return {
    ...rows,
    sheets: rows.sheets.map((r) => (changes[r.owner + '|' + r.id] ? { ...r, data: { ...r.data, ...changes[r.owner + '|' + r.id] } } : r)),
  };
}

/** Centro Pokémon: PS e Volontà al massimo; con `clear` anche senza stati. Solo i Pokémon in squadra (e gli allenatori) */
export async function healGroup(cloud: CloudApi, lobby: Lobby, rows: LobbyRows, o: { clear: boolean; trainers: boolean }) {
  if (o.trainers)
    for (const r of rows.trainers) {
      const t = repairTrainer(r.data);
      await cloud.patchRow('trainers', r.owner, r.id, { ...r.data, hp: trainerHpMax(t), wp: trainerWpMax(t) });
    }
  for (const r of rows.sheets) {
    const s = repairSheet(r.data as Partial<Sheet>, 0);
    if (!s || s.wild || !s.team) continue;
    await cloud.patchRow('sheets', r.owner, r.id, { ...r.data, hp: hpMax(s), wp: wpMax(s), ...(o.clear ? { cond: {} } : {}) });
  }
  await cloud.logSession(lobby.id, 'note', o.clear ? 'Riposo al Centro Pokémon: tutti i Pokémon curati.' : 'Centro Pokémon: allenatori e Pokémon curati.').catch(() => {});
}

/** ore:minuti della sessione (bozza M1: «2:47») */
export const hm = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h + ':' + String(m).padStart(2, '0');
};

/** dagli Incontri al Tavolo: i Punti allenamento già impostati con com'è finita la lotta */
export interface PaPreset {
  lobby: string;
  foe: number;
  won: boolean;
  multi: boolean;
  /** Pokémon dei giocatori entrati in lotta (owner|id) */
  field: string[];
}
let paPreset: PaPreset | null = null;
const paLs = new Set<() => void>();
/** il Tavolo già aperto (PC: resta montato) prende subito la fine lotta, senza aspettare di essere riaperto */
export const onPaPreset = (f: () => void) => {
  paLs.add(f);
  return () => {
    paLs.delete(f);
  };
};
export const setPaPreset = (p: PaPreset | null) => {
  paPreset = p;
  if (p) setTimeout(() => paLs.forEach((f) => f()), 0);
};
export const takePaPreset = (lobby: string) => {
  const p = paPreset && paPreset.lobby === lobby ? paPreset : null;
  if (p) paPreset = null;
  return p;
};
