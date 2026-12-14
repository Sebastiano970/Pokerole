// Forma dei dati del cloud (account, lobby) e il valore «spento» usato prima del caricamento
import { type Session } from '../core/cloud';
import type { Sheet } from '../core/types';
import type { Trainer } from '../core/trainer';
import type { LobbySession } from '../core/session';
import { type AppStatus, STATUS0 } from '../core/appStatus';

export type CloudStatus = 'off' | 'sync' | 'ok' | 'offline' | 'error' | 'maintenance' | 'outdated';

/** ultimo errore di salvataggio, per la schermata «Bzzt…» (fase 7.2) */
export interface ErrInfo {
  code: string;
  status: number;
  msg: string;
  at: number;
}

export interface LobbyMember {
  id: string;
  role: 'gm' | 'player';
  name: string;
}

export interface Lobby {
  id: string;
  name: string;
  code: string;
  role: 'gm' | 'player';
  owner: string;
  members: LobbyMember[];
  /** chiusa: il codice non fa entrare, si può solo chiedere */
  locked: boolean;
  /** giocatori al massimo (Master escluso) */
  max_players: number;
  /** ogni ingresso col codice va approvato dal Master */
  require_approval: boolean;
  /** richieste d'ingresso in attesa (solo per il Master) */
  requests: { id: string; name: string; at: string }[];
  /** sessione in corso e riepilogo dell'ultima */
  session: LobbySession;
  /** il Master può leggere le chat private tra giocatori (i giocatori lo vedono) */
  gm_reads_private: boolean;
}

/** avviso del Master (annuncio, ricompensa, tiro pubblico, inizio/fine sessione) */
export interface Notice {
  id: string;
  kind: 'ann' | 'reward' | 'roll' | 'session';
  body: string;
  payload: Record<string, unknown>;
  at: string;
  /** a tutti i giocatori */
  all: boolean;
  targets: string[];
  read: boolean;
  claimed: boolean;
  /** solo per il Master: quanti l'hanno letto / ritirato */
  reads: number | null;
  claims: number | null;
}

/** riga del registro della sessione (solo Master) */
export interface LogLine {
  kind: string;
  body: string;
  at: string;
}

/** un tiro del registro (bozza Y2) */
export type RollKind = 'prova' | 'lotta' | 'danno' | 'cattura' | 'libero' | 'richiesta';
export interface RollRow {
  id: number;
  user_id: string;
  who: string;
  label: string;
  kind: RollKind;
  /** nell'app (dadi veri) o al tavolo (solo quanti) */
  mode: 'app' | 'live';
  dice: number[] | null;
  pool: number;
  successes: number;
  secret: boolean;
  /** detto dal Master */
  result: 'ok' | 'ko' | null;
  ask_id: number | null;
  /** tirato senza rete, arrivato dopo con l'ora vera */
  offline?: boolean;
  created_at: string;
}
/** un tiro chiesto dal Master */
export interface RollAsk {
  id: number;
  label: string;
  targets: string[] | null;
  secret: boolean;
  open: boolean;
  created_at: string;
}
export interface RollLog {
  no: number;
  rolls: RollRow[];
  asks: RollAsk[];
}
export interface NewRoll {
  kind: RollKind;
  label: string;
  who: string;
  mode: 'app' | 'live';
  dice: number[] | null;
  pool: number;
  secret?: boolean;
  ask?: number | null;
  /** ora vera del tiro (ISO) per quelli fatti senza rete */
  at?: string | null;
}

/** cosa si sa di una lobby dal codice, prima di entrare */
export interface LobbyPeek {
  id: string;
  name: string;
  master: string;
  players: number;
  max_players: number;
  locked: boolean;
  require_approval: boolean;
  /** ne fai già parte */
  member: boolean;
  /** la tua richiesta d'ingresso, se c'è */
  request: 'pending' | 'accepted' | 'declined' | null;
}

/** una mia richiesta d'ingresso */
export interface JoinRequest {
  lobby: string;
  name: string;
  code: string;
  status: 'pending' | 'accepted' | 'declined';
  master: string;
  at: string;
}

export interface RosterEntry {
  user: string;
  role: 'gm' | 'player';
  nick: string;
  trainers: {
    id: string;
    name: string | null;
    photo: Trainer['photo'] | null;
    /** dati della tessera (lobby_cards): nome, rank, soldi, medaglie, foto, aspetto */
    card?: Partial<Trainer>;
    /** Pokémon che compaiono sulla tessera */
    comps?: { id: string; sk: string; sh?: boolean; name?: string; owner: string }[];
  }[];
}

/** riga di una scheda o di un allenatore vista dal Master */
export interface LobbyRow {
  owner: string;
  id: string;
  data: Record<string, unknown>;
  updated_at: string;
}

export interface CloudApi {
  user: Session['user'] | null;
  status: CloudStatus;
  /** ora dell'ultima sincronizzazione riuscita */
  last: number | null;
  error: string;
  /** collegamento in tempo reale attivo (le modifiche degli altri dispositivi arrivano subito) */
  live: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name?: string) => Promise<void>;
  /** esce; con everywhere anche da tutti gli altri dispositivi */
  signOut: (everywhere?: boolean) => Promise<void>;
  syncNow: () => void;
  /** email con il link per una nuova password */
  forgot: (email: string) => Promise<void>;
  /** accesso con il link (o il codice) via email, senza password */
  sendLink: (email: string) => Promise<void>;
  resendSignup: (email: string) => Promise<void>;
  signInCode: (email: string, code: string) => Promise<void>;
  changePassword: (password: string) => Promise<void>;
  /** il telefono ha la rete (NetInfo) */
  net: boolean;
  /** chi è collegato adesso, per lobby (id degli utenti, io compreso) */
  online: Record<string, string[]>;
  /** modifiche sul telefono non ancora salvate nel cloud (schede, allenatori, foto) */
  pending: number;
  /** cosa è in attesa, in parole («Scheda di Bulbasaur», «Allenatore Rosa», «Scheda tolta»), per la schermata offline */
  pendingList: string[];
  /** manutenzione e versione minima lette da app_status */
  appStatus: AppStatus;
  /** ultimo errore di salvataggio (null se tutto a posto) */
  errInfo: ErrInfo | null;
  /** manda una segnalazione (codice, ora, versione, dettagli) */
  reportBug: (code: string, details: Record<string, unknown>) => Promise<void>;
  /** elimina l'account nel cloud (Edge Function delete-account); dopo si chiama signOut. Le schede sul telefono restano */
  deleteAccount: () => Promise<void>;
  /** arrivato dal link "Password dimenticata": va scelta una nuova password */
  recovery: boolean;
  endRecovery: () => void;
  /** messaggio da mostrare una volta (per esempio link scaduto) */
  notice: string;
  clearNotice: () => void;
  /* ---- nickname ---- */
  /** undefined = non ancora caricato; null = da scegliere */
  nickname: string | null | undefined;
  setNickname: (n: string) => Promise<void>;
  /** primo profilo completato (undefined = non ancora saputo) */
  onboarded: boolean | undefined;
  finishProfile: (avatar: number | null) => Promise<void>;
  /* ---- lobby ---- */
  lobbies: Lobby[];
  /** false se sul database mancano le funzioni delle lobby (lobby.sql non ancora eseguito) */
  lobbyReady: boolean;
  /** crea una lobby; con le regole d'ingresso scelte (posti e approvazione) */
  createLobby: (name: string, rules?: { max_players: number; require_approval: boolean }) => Promise<Lobby | null>;
  /** entra con il codice portando questo allenatore */
  joinLobby: (code: string, trainerId: string) => Promise<string>;
  /** porta un altro allenatore (o nessuno) in una lobby di cui fai già parte */
  bringTrainer: (lobbyId: string, trainerId: string | null) => void;
  leaveLobby: (id: string) => Promise<void>;
  closeLobby: (id: string) => Promise<void>;
  kick: (id: string, user: string) => Promise<void>;
  newCode: (id: string) => Promise<string>;
  /** anteprima di una lobby dal codice (errore «codice non valido» se non c'è) */
  peekLobby: (code: string) => Promise<LobbyPeek>;
  /** chiede di entrare in una lobby chiusa o con approvazione; si porterà questo allenatore */
  requestJoin: (code: string, trainerId: string) => Promise<LobbyPeek>;
  /** il Master accetta o rifiuta una richiesta */
  answerJoin: (lobby: string, user: string, ok: boolean) => Promise<void>;
  /** il Master cambia le regole d'ingresso */
  setLobbyRules: (lobby: string, rules: { locked: boolean; max_players: number; require_approval: boolean }) => Promise<void>;
  /** le mie richieste d'ingresso (in attesa e con la risposta da vedere) */
  myRequests: JoinRequest[];
  /** annulla una richiesta o toglie una risposta già vista */
  dropRequest: (lobby: string) => Promise<void>;
  /** ricarica le mie richieste */
  refreshRequests: () => Promise<void>;
  /* ---- sessione e avvisi ---- */
  /** avvisi della lobby (gli ultimi 40) con la mia ricevuta */
  lobbyFeed: (lobby: string) => Promise<Notice[]>;
  /** il Master manda un avviso (a tutti se targets è null) */
  sendNotice: (lobby: string, kind: 'ann' | 'reward', body: string, payload: object, targets: string[] | null) => Promise<void>;
  /** il giocatore segna letto o ritira; per «claim» true solo la prima volta */
  markNotice: (id: string, what: 'read' | 'claim') => Promise<boolean>;
  /** registro della sessione (solo Master) */
  sessionLog: (lobby: string) => Promise<LogLine[]>;
  logSession: (lobby: string, kind: 'note' | 'capture' | 'battle' | 'roll', body: string) => Promise<void>;
  /* ---- registro tiri (fase 11) ---- */
  rollLog: (lobby: string) => Promise<RollLog | null>;
  logRoll: (lobby: string, r: NewRoll) => Promise<void>;
  setRollResult: (id: number, res: 'ok' | 'ko' | null) => Promise<void>;
  askRoll: (lobby: string, label: string, targets: string[] | null, secret: boolean) => Promise<void>;
  closeAsk: (id: number) => Promise<void>;
  startSession: (lobby: string, wx: string, place: string) => Promise<void>;
  pauseSession: (lobby: string, pause: boolean) => Promise<void>;
  setScene: (lobby: string, wx: string | null, place: string | null) => Promise<void>;
  /** momento della giornata (Alba, Giorno, Tramonto, Notte) */
  setMoment: (lobby: string, m: string) => Promise<void>;
  endSession: (lobby: string) => Promise<void>;
  /** il Master sceglie se leggere le chat private */
  setGmReads: (lobby: string, on: boolean) => Promise<void>;
  /** allenatori e schede dei giocatori di una lobby (solo per il Master) */
  lobbyData: (id: string) => Promise<{ trainers: LobbyRow[]; sheets: LobbyRow[] }>;
  /** token attuale (per il collegamento in tempo reale del pannello) */
  access: () => string;
  /** token valido (rinnovato se serve) per le chiamate al database */
  token: () => Promise<string>;
  /** chiamata a una funzione del database (scambi) */
  rpc: (fn: string, args: object) => Promise<unknown>;
  /** lettura di una tabella (scambi) */
  select: (table: string, query: string) => Promise<unknown[]>;
  /** ricarica l'elenco delle lobby e dei membri */
  refreshLobbies: () => Promise<void>;
  /** chi c'è nella lobby, con nome e foto dell'allenatore che porta (per tutti i membri) */
  lobbyRoster: (id: string) => Promise<RosterEntry[]>;
  /** carica una mia foto nel cloud (per l'immagine degli NPC nella chat) */
  putPhoto: (pid: string, data: string) => Promise<void>;
  /** il Master salva i dati di una scheda o di un allenatore di un giocatore */
  patchRow: (table: 'sheets' | 'trainers', owner: string, id: string, data: Record<string, unknown>) => Promise<void>;
  /** il Master consegna un Pokémon all'allenatore di un giocatore */
  giveSheet: (lobby: string, toUser: string, toTrainer: string, sheet: Sheet) => Promise<void>;
  /** il Master consegna un allenatore (con i suoi Pokémon) a un giocatore */
  giveTrainer: (lobby: string, toUser: string, trainer: Trainer, sheets: Sheet[]) => Promise<void>;
}

export const OFF: CloudApi = {
  user: null,
  status: 'off',
  last: null,
  error: '',
  live: false,
  signIn: async () => {},
  signUp: async () => {},
  signOut: async () => {},
  syncNow: () => {},
  forgot: async () => {},
  sendLink: async () => {},
  resendSignup: async () => {},
  signInCode: async () => {},
  changePassword: async () => {},
  deleteAccount: async () => {},
  net: true,
  online: {},
  pending: 0,
  pendingList: [],
  appStatus: STATUS0,
  errInfo: null,
  reportBug: async () => {},
  recovery: false,
  endRecovery: () => {},
  notice: '',
  clearNotice: () => {},
  nickname: undefined,
  setNickname: async () => {},
  onboarded: undefined,
  finishProfile: async () => {},
  lobbies: [],
  lobbyReady: false,
  createLobby: async () => null,
  joinLobby: async () => '',
  bringTrainer: () => {},
  leaveLobby: async () => {},
  closeLobby: async () => {},
  kick: async () => {},
  newCode: async () => '',
  peekLobby: async () => {
    throw new Error('Serve un account');
  },
  requestJoin: async () => {
    throw new Error('Serve un account');
  },
  answerJoin: async () => {},
  setLobbyRules: async () => {},
  myRequests: [],
  lobbyFeed: async () => [],
  sendNotice: async () => {},
  markNotice: async () => false,
  sessionLog: async () => [],
  logSession: async () => {},
  rollLog: async () => null,
  logRoll: async () => {},
  setRollResult: async () => {},
  askRoll: async () => {},
  closeAsk: async () => {},
  startSession: async () => {},
  pauseSession: async () => {},
  setScene: async () => {},
  setMoment: async () => {},
  endSession: async () => {},
  setGmReads: async () => {},
  dropRequest: async () => {},
  refreshRequests: async () => {},
  lobbyData: async () => ({ trainers: [], sheets: [] }),
  access: () => '',
  token: async () => {
    throw new Error('Serve l’account');
  },
  rpc: async () => null,
  select: async () => [],
  refreshLobbies: async () => {},
  lobbyRoster: async () => [],
  putPhoto: async () => {},
  patchRow: async () => {},
  giveSheet: async () => {},
  giveTrainer: async () => {},
};
