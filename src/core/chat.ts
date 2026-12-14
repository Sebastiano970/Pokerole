// Chat della lobby (fase 4.6–4.9): messaggi, conversazioni (gruppo, privati a due, gruppi segreti),
// unione della copia sul telefono con i nuovi arrivati, messaggi non letti. Funzioni pure, provate nei test.

import { parsePhoto, type Photo } from './trainer';

export type MsgKind = 'rp' | 'ooc' | 'gm' | 'dice' | 'mon' | 'img';

/** chi parla: allenatore (nome, carattere della tessera, colore) e nickname del giocatore */
export interface Speaker {
  n: string;
  f: number;
  c: string;
  k: string;
  /** immagine del profilo della chat (foto «pf:» con l'inquadratura), se l'allenatore ne ha scelta una */
  p?: Photo;
  /** il Master che parla come un NPC: id dell'NPC e ritratto disegnato (quando non ha la foto) */
  npc?: string;
  a?: number;
}

export interface Msg {
  id: number;
  lobby_id: string;
  from_user: string;
  to_user: string | null;
  thread_id: string | null;
  kind: MsgKind;
  trainer_id: string | null;
  body: string;
  extra: Record<string, unknown> | null;
  created_at: string;
}

export interface Thread {
  id: string;
  title: string;
  by: string;
  at: string;
  /** ne faccio parte (altrimenti lo leggo solo come Master) */
  mine: boolean;
  members: string[];
}

const KINDS: MsgKind[] = ['rp', 'ooc', 'gm', 'dice', 'mon', 'img'];

/** un messaggio com'è arrivato dal database (null se non è valido) */
export function parseMsg(r: unknown): Msg | null {
  const x = (r && typeof r === 'object' ? r : null) as Record<string, unknown> | null;
  if (!x || typeof x.id !== 'number' || typeof x.lobby_id !== 'string' || typeof x.from_user !== 'string' || typeof x.created_at !== 'string') return null;
  if (!KINDS.includes(x.kind as MsgKind)) return null;
  return {
    id: x.id,
    lobby_id: x.lobby_id,
    from_user: x.from_user,
    to_user: typeof x.to_user === 'string' ? x.to_user : null,
    thread_id: typeof x.thread_id === 'string' ? x.thread_id : null,
    kind: x.kind as MsgKind,
    trainer_id: typeof x.trainer_id === 'string' ? x.trainer_id : null,
    body: typeof x.body === 'string' ? x.body : '',
    extra: x.extra && typeof x.extra === 'object' ? (x.extra as Record<string, unknown>) : null,
    created_at: x.created_at,
  };
}

/** chiave della conversazione: 'g' gruppo, 't:<id>' gruppo segreto, 'd:<a>:<b>' privato a due (in ordine) */
export function convKey(m: Pick<Msg, 'from_user' | 'to_user' | 'thread_id'>): string {
  if (m.thread_id) return 't:' + m.thread_id;
  if (m.to_user) return 'd:' + [m.from_user, m.to_user].sort().join(':');
  return 'g';
}
/** chiave del privato tra me e un'altra persona */
export const dmKey = (me: string, other: string) => 'd:' + [me, other].sort().join(':');
/** le due persone di un privato */
export const dmPair = (key: string): [string, string] => key.slice(2).split(':') as [string, string];

/** copia sul telefono + nuovi arrivati: senza doppioni, in ordine di tempo, al massimo `cap` (i più recenti) */
export function mergeMsgs(local: Msg[], incoming: Msg[], cap = 1500): Msg[] {
  const by = new Map<number, Msg>();
  for (const m of local) by.set(m.id, m);
  for (const m of incoming) by.set(m.id, m);
  const all = [...by.values()].sort((a, b) => (a.created_at === b.created_at ? a.id - b.id : a.created_at < b.created_at ? -1 : 1));
  return all.length > cap ? all.slice(all.length - cap) : all;
}

/** l'ultimo momento noto (per chiedere al database solo quello che è arrivato dopo) */
export const lastAt = (msgs: Msg[]) => (msgs.length ? msgs[msgs.length - 1].created_at : null);

/** messaggi non letti per conversazione (i miei non contano) */
export function unread(msgs: Msg[], seen: Record<string, string>, me: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of msgs) {
    if (m.from_user === me) continue;
    const k = convKey(m);
    const s = seen[k];
    if (!s || m.created_at > s) out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** quanti dadi sono successi (4, 5 o 6) */
export const diceHits = (d: number[]) => d.filter((x) => x >= 4).length;

/** il dato «chi parla» salvato nel messaggio */
export function speakerOf(m: Msg): Speaker | null {
  const w = m.extra?.who as Partial<Speaker> | undefined;
  if (!w || typeof w.n !== 'string') return null;
  // solo foto dell'app («pf:»): un indirizzo qualunque mandato da altri non si apre
  const p = parsePhoto(w.p);
  return { n: w.n, f: typeof w.f === 'number' ? w.f : 0, c: typeof w.c === 'string' ? w.c : '#1BA6CF', k: typeof w.k === 'string' ? w.k : '', ...(p && p.uri.startsWith('pf:') ? { p } : {}), ...(typeof w.npc === 'string' && w.npc ? { npc: w.npc.slice(0, 60), a: typeof w.a === 'number' ? Math.max(0, Math.round(w.a)) % 6 : 0 } : {}) };
}
