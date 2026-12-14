// Chat della lobby sul telefono (fase 4.6–4.9): copia locale (AsyncStorage) che si apre subito, poi arrivano
// i messaggi nuovi con chat_since dall'ultimo visto; in tempo reale mentre la chat (o la lobby) è aperta.
// Una sola copia e un solo collegamento per lobby, condivisi da tutte le schermate che la usano.
import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCloud } from './store';
import type { CloudApi } from './cloudTypes';
import { backupPoll, listen, type Live } from '../core/realtime';
import { CloudError } from '../core/cloud';
import { convKey, lastAt, mergeMsgs, type Msg, parseMsg, type Thread, unread } from '../core/chat';

const MSGS = (l: string) => 'pokerole-chat-' + l;
const SEEN = (l: string) => 'pokerole-chat-visto-' + l;

interface Room {
  msgs: Msg[];
  seen: Record<string, string>;
  threads: Thread[];
  /** false = il database non ha ancora la chat (fase4c-chat.sql non eseguito) */
  ok: boolean;
  loaded: boolean;
  subs: Set<() => void>;
  live: Live | null;
  iv: (() => void) | null;
  on: boolean;
  busy: boolean;
  again: boolean;
  cloud: CloudApi;
}
const rooms = new Map<string, Room>();

const emit = (r: Room) => r.subs.forEach((f) => f());

async function pull(l: string, r: Room) {
  if (!r.cloud.user) return;
  if (r.busy) {
    r.again = true;
    return;
  }
  r.busy = true;
  try {
    // a blocchi da 200 finché ce ne sono
    for (let i = 0; i < 10; i++) {
      const rows = ((await r.cloud.rpc('chat_since', { l, after: lastAt(r.msgs) ?? '-infinity', n: 200 })) as unknown[] | null) ?? [];
      const got = rows.map(parseMsg).filter((x): x is Msg => !!x);
      if (got.length) {
        r.msgs = mergeMsgs(r.msgs, got);
        AsyncStorage.setItem(MSGS(l), JSON.stringify(r.msgs)).catch(() => {});
      }
      if (rows.length < 200) break;
    }
    r.threads = (((await r.cloud.rpc('my_threads', { l })) as Thread[] | null) ?? []).filter((t) => t && typeof t.id === 'string');
    r.ok = true;
  } catch (e) {
    if (e instanceof CloudError && e.status !== 0 && /chat_since|my_threads|function|404/i.test(e.message + ' ' + e.status)) r.ok = false;
  } finally {
    r.busy = false;
    emit(r);
    if (r.again) {
      r.again = false;
      pull(l, r);
    }
  }
}

function open(l: string, cloud: CloudApi): Room {
  let r = rooms.get(l);
  if (!r) {
    r = { msgs: [], seen: {}, threads: [], ok: true, loaded: false, subs: new Set(), live: null, iv: null, on: false, busy: false, again: false, cloud };
    rooms.set(l, r);
    const room = r;
    Promise.all([AsyncStorage.getItem(MSGS(l)), AsyncStorage.getItem(SEEN(l))])
      .then(([a, b]) => {
        try {
          const loc = a ? (JSON.parse(a) as unknown[]).map(parseMsg).filter((x): x is Msg => !!x) : [];
          room.msgs = mergeMsgs(loc, room.msgs);
          room.seen = { ...(b ? (JSON.parse(b) as Record<string, string>) : {}), ...room.seen };
        } catch {
          /* copia rovinata: si riparte dal cloud */
        }
      })
      .catch(() => {})
      .finally(() => {
        room.loaded = true;
        emit(room);
        pull(l, room);
      });
  }
  r.cloud = cloud;
  return r;
}

function start(l: string, r: Room) {
  if (r.live || !r.cloud.user) return;
  r.live = listen('chat-' + l, [{ table: 'messages', filter: 'lobby_id=eq.' + l }], () => r.cloud.access(), () => pull(l, r), (on) => {
    r.on = on;
    if (on) pull(l, r);
  });
  // i messaggi arrivano dal tempo reale; riserva ogni 45 s solo se è giù, altrimenti ogni 5 minuti
  r.iv = backupPoll(() => pull(l, r), () => r.on, 45_000);
}
function stop(r: Room) {
  r.live?.close();
  r.live = null;
  r.iv?.();
  r.iv = null;
  r.on = false;
}

export interface ChatApi {
  msgs: Msg[];
  threads: Thread[];
  /** messaggi non letti per conversazione */
  unread: Record<string, number>;
  /** totale non letti */
  total: number;
  ok: boolean;
  loaded: boolean;
  /** segna letta una conversazione fino all'ultimo messaggio */
  seen: (key: string) => void;
  send: (a: { kind: Msg['kind']; body: string; to?: string | null; thread?: string | null; extra?: object | null; trainer?: string | null }) => Promise<void>;
  createThread: (title: string, members: string[]) => Promise<string>;
  refresh: () => void;
}

/** la chat di una lobby (copia sul telefono + tempo reale) */
export function useLobbyChat(lobby: string | undefined): ChatApi {
  const cloud = useCloud();
  const [, force] = useState(0);
  const room = useRef<Room | null>(null);
  const me = cloud.user?.id ?? '';
  useEffect(() => {
    if (!lobby || !cloud.user) return;
    const r = open(lobby, cloud);
    room.current = r;
    const f = () => force((x) => x + 1);
    r.subs.add(f);
    start(lobby, r);
    f();
    return () => {
      r.subs.delete(f);
      if (!r.subs.size) stop(r);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, cloud.user?.id]);
  const r = lobby && cloud.user ? (rooms.get(lobby) ?? null) : null;
  if (r) r.cloud = cloud;
  const un = r ? unread(r.msgs, r.seen, me) : {};
  return {
    msgs: r?.msgs ?? [],
    threads: r?.threads ?? [],
    unread: un,
    total: Object.values(un).reduce((a, b) => a + b, 0),
    ok: r?.ok ?? true,
    loaded: r?.loaded ?? false,
    seen: (key) => {
      if (!r || !lobby) return;
      const last = r.msgs.filter((m) => m.from_user !== me && convKey(m) === key).reduce<string | null>((a, m) => (!a || m.created_at > a ? m.created_at : a), null);
      if (!last || (r.seen[key] && r.seen[key] >= last)) return;
      r.seen = { ...r.seen, [key]: last };
      AsyncStorage.setItem(SEEN(lobby), JSON.stringify(r.seen)).catch(() => {});
      emit(r);
    },
    send: async ({ kind, body, to = null, thread = null, extra = null, trainer = null }) => {
      if (!r || !lobby) return;
      const row = parseMsg(await cloud.rpc('send_message', { l: lobby, kind, body, to_u: to, extra, trainer, th: thread }));
      if (row) {
        r.msgs = mergeMsgs(r.msgs, [row]);
        AsyncStorage.setItem(MSGS(lobby), JSON.stringify(r.msgs)).catch(() => {});
        emit(r);
      }
    },
    createThread: async (title, members) => {
      if (!r || !lobby) return '';
      const id = (await cloud.rpc('create_thread', { l: lobby, title, members })) as string;
      await pull(lobby, r);
      return id;
    },
    refresh: () => {
      if (r && lobby) pull(lobby, r);
    },
  };
}
