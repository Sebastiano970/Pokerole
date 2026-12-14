// Scambi tra giocatori della stessa lobby: elenco (dal cloud, in tempo reale), proposte da rispondere,
// animazione quando uno scambio va a buon fine (su tutti e due i telefoni).
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCloud } from './store';
import { backupPoll, listen, myTrades } from '../core/realtime';
import { type Snap, snapName } from '../screens/lobby/TradeAnim';
import { TradeFx } from '../ui/fx/TradeFx';
import { TradePrompt } from '../screens/lobby/TradeUI';
import { useOverlay } from '../ui/overlay';

export interface Trade {
  id: string;
  lobby_id: string;
  from_user: string;
  to_user: string;
  from_sheet: string;
  to_sheet: string | null;
  from_snap: Snap;
  to_snap: Snap | null;
  status: 'proposed' | 'countered' | 'done' | 'declined' | 'cancelled';
  created_at: string;
  updated_at: string;
}
export interface TradeApi {
  /** scambi aperti e quelli appena chiusi */
  trades: Trade[];
  propose: (lobby: string, toUser: string, sheet: string) => Promise<void>;
  counter: (t: string, sheet: string) => Promise<void>;
  accept: (t: string) => Promise<void>;
  end: (t: string) => Promise<void>;
  /** apre la finestra per rispondere a uno scambio */
  open: (t: string) => void;
  /** nome di un giocatore (dalle lobby) */
  nick: (lobby: string, user: string) => string;
}
const Ctx = createContext<TradeApi | null>(null);
const SEEN = 'pokerole-scambi-visti';
/** gli scambi finiti si guardano solo se recenti (l'animazione non parte giorni dopo) */
const RECENT = 15 * 60_000;

export function TradeProvider({ children }: { children: ReactNode }) {
  const cloud = useCloud();
  const ov = useOverlay();
  const uid = cloud.user?.id;
  const [trades, setTrades] = useState<Trade[]>([]);
  const [anim, setAnim] = useState<Trade | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  // proposte rimandate con «Più tardi» (si ritrovano nella pagina della lobby)
  const later = useRef(new Set<string>());
  const seen = useRef<Set<string> | null>(null);
  const queue = useRef<Trade[]>([]);
  // scambi visti aperti in questa sessione: quando si chiudono l'avviso parte comunque (anche con l'orologio sballato)
  const wasOpen = useRef(new Set<string>());
  const C = useRef(cloud);
  C.current = cloud;

  const nick = useCallback(
    (lobby: string, user: string) => C.current.lobbies.find((l) => l.id === lobby)?.members.find((m) => m.id === user)?.name || 'un giocatore',
    [],
  );

  const load = useCallback(async () => {
    if (!C.current.user) return;
    const since = new Date(Date.now() - RECENT).toISOString();
    try {
      const rows = (await C.current.select('trades', 'select=*&or=' + encodeURIComponent('(status.in.(proposed,countered),updated_at.gt.' + since + ')') + '&order=created_at.asc')) as Trade[];
      setTrades(rows);
    } catch {
      /* senza rete (o scambi non ancora attivi sul database): si riprova dopo */
    }
  }, []);

  // all'accesso, in tempo reale e ogni tanto
  useEffect(() => {
    if (!uid) {
      setTrades([]);
      return;
    }
    load();
    let on = false;
    const l = listen('scambi-' + uid, myTrades(uid), () => C.current.access(), () => load(), (x) => {
      on = x;
      if (x) load();
    });
    // riserva: ogni 45 s solo se il tempo reale è giù, altrimenti ogni 5 minuti
    const stop = backupPoll(load, () => on, 45_000);
    return () => {
      l.close();
      stop();
    };
  }, [uid, load]);

  // scambi appena conclusi: animazione (una volta sola), e chi ha proposto viene avvisato del rifiuto
  useEffect(() => {
    if (!uid) return;
    (async () => {
      if (!seen.current) {
        const raw = await AsyncStorage.getItem(SEEN).catch(() => null);
        seen.current = new Set(raw ? (JSON.parse(raw) as string[]) : []);
      }
      const S = seen.current;
      let changed = false;
      for (const t of trades) {
        if (t.status === 'proposed' || t.status === 'countered') {
          wasOpen.current.add(t.id);
          continue;
        }
        if (S.has(t.id) || (!wasOpen.current.has(t.id) && Date.now() - Date.parse(t.updated_at) > RECENT)) continue;
        if (t.status === 'done') {
          S.add(t.id);
          changed = true;
          queue.current.push(t);
          C.current.syncNow();
        } else if (t.status === 'declined' && t.from_user === uid) {
          S.add(t.id);
          changed = true;
          ov.toast(nick(t.lobby_id, t.to_user) + ' ha rifiutato lo scambio di ' + snapName(t.from_snap));
        } else if (t.status === 'cancelled' && t.to_user === uid) {
          S.add(t.id);
          changed = true;
          ov.toast('Lo scambio con ' + nick(t.lobby_id, t.from_user) + ' è stato annullato');
        }
      }
      if (changed) AsyncStorage.setItem(SEEN, JSON.stringify([...S].slice(-60))).catch(() => {});
      setAnim((a) => a ?? queue.current.shift() ?? null);
    })();
  }, [trades, uid, ov, nick]);

  // la prima proposta a cui devo rispondere si apre da sola (se non l'ho rimandata)
  useEffect(() => {
    if (!uid || prompt || anim) return;
    const t = trades.find((x) => !later.current.has(x.id) && ((x.status === 'proposed' && x.to_user === uid) || (x.status === 'countered' && x.from_user === uid)));
    if (t) setPrompt(t.id);
  }, [trades, uid, prompt, anim]);

  // la finestra aperta su uno scambio che nel frattempo si è chiuso: si chiude
  useEffect(() => {
    if (prompt && !trades.some((t) => t.id === prompt && (t.status === 'proposed' || t.status === 'countered'))) setPrompt(null);
  }, [trades, prompt]);

  const after = useCallback(async (p: Promise<unknown>) => {
    await p;
    await load();
  }, [load]);

  const api = useMemo<TradeApi>(
    () => ({
      trades,
      propose: (lobby, toUser, sheet) => after(C.current.rpc('propose_trade', { l: lobby, to_u: toUser, sheet })),
      counter: (t, sheet) => after(C.current.rpc('counter_trade', { t, sheet })),
      accept: (t) => after(C.current.rpc('accept_trade', { t })),
      end: (t) => after(C.current.rpc('end_trade', { t })),
      open: (t) => {
        later.current.delete(t);
        setPrompt(t);
      },
      nick,
    }),
    [trades, after, nick],
  );

  const cur = prompt ? trades.find((t) => t.id === prompt) : undefined;
  const mineFrom = anim?.from_user === uid;
  return (
    <Ctx.Provider value={api}>
      {children}
      <TradePrompt
        trade={cur && (cur.status === 'proposed' || cur.status === 'countered') ? cur : null}
        onClose={(postpone) => {
          if (postpone && prompt) later.current.add(prompt);
          setPrompt(null);
        }}
      />
      {anim && anim.to_snap ? (
        <TradeFx
          key={anim.id}
          give={mineFrom ? anim.from_snap : anim.to_snap}
          get={mineFrom ? anim.to_snap : anim.from_snap}
          other={nick(anim.lobby_id, mineFrom ? anim.to_user : anim.from_user)}
          onDone={() => {
            setAnim(queue.current.shift() ?? null);
            C.current.syncNow();
          }}
        />
      ) : null}
    </Ctx.Provider>
  );
}

const OFF: TradeApi = { trades: [], propose: async () => {}, counter: async () => {}, accept: async () => {}, end: async () => {}, open: () => {}, nick: () => '' };
export function useTrades(): TradeApi {
  return useContext(Ctx) ?? OFF;
}
