// Avvisi in tempo reale da Supabase (senza librerie): UN SOLO collegamento per tutta l'app, con dentro
// i vari «canali» (le mie schede, gli scambi, la chat, la lotta, chi è collegato…). Chi riceve un avviso
// scarica subito le modifiche. Un collegamento solo = meno connessioni, un solo battito ogni 25 s.
import { AppState } from 'react-native';
import { CLOUD } from './cloudConfig';

export interface Live {
  /** nuovo token dopo il rinnovo */
  token: (t: string) => void;
  close: () => void;
}

/** cosa ascoltare: tabella e filtro (es. owner=eq.<id> oppure lobby_id=eq.<id>) */
export interface Sub {
  table: 'sheets' | 'trainers' | 'trades' | 'join_requests' | 'lobby_notices' | 'messages' | 'fight_ticks' | 'fight_requests' | 'roll_log' | 'roll_asks' | 'lobbies' | 'lobby_members' | 'npcs' | 'npc_facts';
  filter: string;
}

/** le mie schede e i miei allenatori */
export const mine = (uid: string): Sub[] => [
  { table: 'sheets', filter: 'owner=eq.' + uid },
  { table: 'trainers', filter: 'owner=eq.' + uid },
];
/** scambi in cui sono coinvolto */
export const myTrades = (uid: string): Sub[] => [
  { table: 'trades', filter: 'from_user=eq.' + uid },
  { table: 'trades', filter: 'to_user=eq.' + uid },
];
/** schede e allenatori di una lobby (per il Master) */
export const ofLobby = (lobby: string): Sub[] => [
  { table: 'sheets', filter: 'lobby_id=eq.' + lobby },
  { table: 'trainers', filter: 'lobby_id=eq.' + lobby },
];


/** un canale dentro il collegamento unico */
interface Listener {
  onMsg: (event: string, payload: Record<string, unknown>) => void;
  onState?: (on: boolean) => void;
}
interface Chan {
  topic: string;
  join: () => object;
  /** tutte le schermate che ascoltano questo canale (es. Plancia, Tavolo e Incontri sulla stessa lobby) */
  ls: Set<Listener>;
  onMsg: (event: string, payload: Record<string, unknown>) => void;
  onState: (on: boolean) => void;
  joinRef: string;
  joined: boolean;
  getToken: () => string;
  retry: ReturnType<typeof setTimeout> | null;
}

const chans = new Map<string, Chan>();
let ws: WebSocket | null = null;
let ref = 0;
let jref = 0;
let beat: ReturnType<typeof setInterval> | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let wait = 1000;
const URL_ = () => CLOUD.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(CLOUD.key) + '&vsn=1.0.0';

const sendRaw = (topic: string, event: string, payload: object, joinRef?: string) => {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic, event, payload, ref: String(++ref), join_ref: joinRef ?? null }));
};

function joinChan(c: Chan) {
  if (!ws || ws.readyState !== 1) return;
  c.joinRef = String(++jref);
  c.joined = false;
  sendRaw(c.topic, 'phx_join', { ...c.join(), access_token: c.getToken() }, c.joinRef);
}

function connect() {
  if (ws || !chans.size) return;
  let s: WebSocket;
  try {
    s = new WebSocket(URL_());
  } catch {
    return again();
  }
  ws = s;
  s.onopen = () => {
    wait = 1000;
    chans.forEach(joinChan);
    beat = setInterval(() => {
      sendRaw('phoenix', 'heartbeat', {});
      // token rinnovato: lo passiamo ai canali (ogni 25 s costa solo se è cambiato)
      chans.forEach((c) => {
        const t = c.getToken();
        if (t && t !== lastTok.get(c.topic)) {
          lastTok.set(c.topic, t);
          if (c.joined) sendRaw(c.topic, 'access_token', { access_token: t }, c.joinRef);
        }
      });
    }, 25_000);
  };
  s.onmessage = (m) => {
    try {
      const d = JSON.parse(String(m.data)) as { event?: string; topic?: string; payload?: Record<string, unknown>; join_ref?: string };
      const c = d.topic ? chans.get(d.topic) : undefined;
      if (!c || !d.event) return;
      if (d.event === 'phx_reply') {
        if (d.join_ref === c.joinRef && !c.joined && (d.payload as { status?: string })?.status === 'ok') {
          c.joined = true;
          lastTok.set(c.topic, c.getToken());
          c.onState(true);
        }
        c.onMsg(d.event, d.payload ?? {});
      } else if (d.event === 'phx_error' || d.event === 'phx_close') {
        // solo questo canale: si rientra dopo un attimo (con il token nuovo)
        if (d.join_ref && d.join_ref !== c.joinRef) return;
        c.joined = false;
        c.onState(false);
        if (!c.retry)
          c.retry = setTimeout(() => {
            c.retry = null;
            if (chans.get(c.topic) === c) joinChan(c);
          }, 2000);
      } else c.onMsg(d.event, d.payload ?? {});
    } catch {
      /* messaggio non leggibile: si ignora */
    }
  };
  s.onclose = () => {
    if (ws !== s) return;
    chans.forEach((c) => {
      c.joined = false;
      c.onState(false);
    });
    again();
  };
  s.onerror = () => s.close();
}

function again() {
  if (beat) clearInterval(beat);
  beat = null;
  ws = null;
  if (retry || !chans.size) return;
  retry = setTimeout(() => {
    retry = null;
    connect();
  }, wait);
  wait = Math.min(wait * 2, 30_000);
}

const lastTok = new Map<string, string>();

function addChan(c: { topic: string; join: () => object; getToken: () => string } & Listener): Live {
  const me: Listener = { onMsg: c.onMsg, onState: c.onState };
  let ch = chans.get(c.topic);
  if (ch) {
    // stesso canale già aperto da un'altra schermata: ci si aggiunge, senza un secondo ingresso
    ch.ls.add(me);
    if (ch.joined) me.onState?.(true);
  } else {
    const ls = new Set<Listener>([me]);
    ch = {
      topic: c.topic,
      join: c.join,
      getToken: c.getToken,
      ls,
      onMsg: (e, p) => ls.forEach((l) => l.onMsg(e, p)),
      onState: (on) => ls.forEach((l) => l.onState?.(on)),
      joinRef: '',
      joined: false,
      retry: null,
    };
    chans.set(c.topic, ch);
    if (ws && ws.readyState === 1) joinChan(ch);
    else connect();
  }
  const mine = ch;
  return {
    token: (t) => mine.joined && sendRaw(mine.topic, 'access_token', { access_token: t }, mine.joinRef),
    close: () => {
      mine.ls.delete(me);
      if (!mine.ls.size) removeChan(mine);
    },
  };
}

function removeChan(c: Chan) {
  if (chans.get(c.topic) !== c) return;
  chans.delete(c.topic);
  lastTok.delete(c.topic);
  if (c.retry) clearTimeout(c.retry);
  if (c.joined) sendRaw(c.topic, 'phx_leave', {}, c.joinRef);
  // nessun canale rimasto: si chiude il collegamento
  if (!chans.size) {
    if (retry) clearTimeout(retry);
    retry = null;
    if (beat) clearInterval(beat);
    beat = null;
    const s0 = ws;
    ws = null;
    if (s0) {
      s0.onclose = null;
      s0.close();
    }
  }
}

/** modifiche a tabelle (schede, scambi, chat…): onChange a ogni modifica, onState quando il canale è attivo o cade */
export function listen(key: string, subs: Sub[], getToken: () => string, onChange: () => void, onState?: (on: boolean) => void): Live {
  return addChan({
    topic: 'realtime:pokerole-' + key,
    getToken,
    onState,
    join: () => ({
      config: {
        broadcast: { self: false },
        presence: { key: '' },
        postgres_changes: subs.map((x) => ({ event: '*', schema: 'public', table: x.table, filter: x.filter })),
      },
    }),
    onMsg: (event) => {
      if (event === 'postgres_changes') onChange();
    },
  });
}

/**
 * Chi è collegato a una lobby (Presence di Supabase Realtime): ognuno «si fa vedere» con il suo id
 * e riceve l'elenco degli altri. Nessun dato salvato: quando l'app si chiude, sparisce dall'elenco.
 */
export function presence(lobby: string, me: string, getToken: () => string, onUsers: (ids: string[]) => void): Live {
  const topic = 'realtime:pokerole-presenza-' + lobby;
  // chi c'è: id → quante connessioni (lo stesso utente da due dispositivi conta una volta)
  let state: Record<string, number> = {};
  const emit = () => onUsers(Object.keys(state).filter((k) => state[k] > 0));
  const count = (x: unknown) => (x && typeof x === 'object' && Array.isArray((x as { metas?: unknown[] }).metas) ? (x as { metas: unknown[] }).metas.length : 0);
  let live: Live | null = null;
  let tracked = false;
  live = addChan({
    topic,
    getToken,
    join: () => {
      tracked = false;
      state = {};
      return { config: { broadcast: { self: false }, presence: { key: me } } };
    },
    onState: (on) => {
      if (!on) {
        state = {};
        emit();
      }
    },
    onMsg: (event, payload) => {
      if (event === 'phx_reply' && (payload as { status?: string }).status === 'ok' && !tracked) {
        tracked = true;
        const c = chans.get(topic);
        if (c) sendRaw(topic, 'presence', { type: 'presence', event: 'track', payload: { at: Date.now() } }, c.joinRef);
      } else if (event === 'presence_state') {
        state = {};
        for (const [k, v] of Object.entries(payload)) state[k] = count(v);
        emit();
      } else if (event === 'presence_diff') {
        const p = payload as { joins?: Record<string, unknown>; leaves?: Record<string, unknown> };
        for (const [k, v] of Object.entries(p.joins ?? {})) state[k] = (state[k] ?? 0) + Math.max(1, count(v));
        for (const [k, v] of Object.entries(p.leaves ?? {})) state[k] = Math.max(0, (state[k] ?? 0) - Math.max(1, count(v)));
        emit();
      }
    },
  });
  return live;
}

/** controllo di riserva: ogni `fast` ms se il tempo reale è giù, ogni `slow` ms (5 min) se funziona; solo con l'app aperta */
export function backupPoll(fn: () => void, isLive: () => boolean, fast: number, slow = 300_000): () => void {
  let last = Date.now();
  const iv = setInterval(() => {
    if (AppState.currentState !== 'active') return;
    const gap = isLive() ? slow : fast;
    if (Date.now() - last >= gap - 500) {
      last = Date.now();
      fn();
    }
  }, Math.min(fast, 15_000));
  return () => clearInterval(iv);
}
