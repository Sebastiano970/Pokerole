// Collegamento a Supabase senza librerie: accesso (email e password) e chiamate al database con fetch.
// Funziona uguale sul telefono e nel browser.
import { CLOUD } from './cloudConfig';

export interface Session {
  access: string;
  refresh: string;
  /** scadenza del token, in millisecondi */
  exp: number;
  user: { id: string; email: string; name: string };
}

export class CloudError extends Error {
  constructor(msg: string, public status = 0) {
    super(msg);
  }
}

/** traduce gli errori di Supabase in frasi comprensibili */
export function italian(msg: string, status: number): string {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email o password sbagliate';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Esiste già un account con questa email';
  if (m.includes('password') && (m.includes('at least') || m.includes('short'))) return 'La password deve avere almeno 6 caratteri';
  if (m.includes('email') && (m.includes('invalid') || m.includes('format'))) return "L'indirizzo email non è valido";
  if (m.includes('rate limit') || status === 429) return 'Troppi tentativi: riprova tra qualche minuto';
  if (m.includes('email not confirmed')) return "Devi prima confermare l'email";
  if (m.includes('codice non valido')) return 'Codice della lobby non valido';
  if (m.includes('troppi tentativi')) return 'Troppi codici sbagliati: aspetta un minuto e riprova';
  if (m === 'lobby chiusa') return 'Lobby chiusa: il Master non accetta nuovi ingressi';
  if (m.includes("serve l'approvazione")) return "Serve l'approvazione del Master: chiedi di entrare";
  if (m === 'lobby piena') return 'La lobby è piena: il Master può aggiungere un posto';
  if (m.includes('troppe richieste in attesa')) return 'Hai già 5 richieste in attesa: aspetta una risposta o annullane una';
  if (m.includes('richiesta non più valida')) return 'Questa richiesta non è più in attesa';
  if (m.includes('posti da 1 a 12')) return 'I posti vanno da 1 a 12';
  if (m.includes('solo il master')) return 'Solo il Master può farlo';
  if (m.includes('different from the old')) return 'La nuova password deve essere diversa da quella vecchia';
  if (m.includes('weak') || m.includes('should contain')) return 'Password troppo debole: almeno 8 caratteri, con lettere e numeri';
  if (m.includes('expired') || m.includes('invalid') && m.includes('link')) return 'Il link è scaduto o è già stato usato: chiedine uno nuovo';
  if (m.includes('nickname già in uso')) return 'Questo nickname è già usato da un altro giocatore';
  if (m.includes('nickname non valido')) return 'Nickname non valido: da 3 a 20 caratteri, solo lettere, numeri, _ . -';
  if (m.includes('pokemon non nel cloud')) return 'Questo Pokémon non è ancora arrivato nel cloud: riprova tra qualche secondo';
  if (m.includes('pokemon già in uno scambio')) return 'Questo Pokémon è già in un altro scambio';
  if (m.includes('pokemon non più disponibile')) return "Uno dei due Pokémon non c'è più: lo scambio è annullato";
  if (m.includes('troppi scambi aperti')) return 'Hai già 5 scambi in attesa: aspetta una risposta o annullane uno';
  if (m.includes('scambio non più aperto') || m.includes('scambio non trovato')) return 'Questo scambio non è più aperto';
  if (m.includes('giocatore non è più nella lobby')) return 'Il giocatore non è più nella lobby: lo scambio è annullato';
  if (status === 401) return 'Sessione scaduta: accedi di nuovo';
  return msg || 'Errore del server (' + status + ')';
}

async function call(path: string, init: RequestInit & { token?: string } = {}): Promise<unknown> {
  const headers: Record<string, string> = { apikey: CLOUD.key, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) };
  if (init.token) headers.Authorization = 'Bearer ' + init.token;
  let r: Response;
  try {
    r = await fetch(CLOUD.url + path, { ...init, headers });
  } catch {
    throw new CloudError('Nessuna connessione', 0);
  }
  const text = await r.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!r.ok) {
    const b = (body || {}) as { msg?: string; message?: string; error_description?: string; error?: string };
    throw new CloudError(italian(b.msg || b.message || b.error_description || b.error || '', r.status), r.status);
  }
  return body;
}

interface AuthReply {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { id: string; email?: string; user_metadata?: { display_name?: string } };
}
function toSession(a: AuthReply): Session {
  if (!a.access_token || !a.refresh_token || !a.user) throw new CloudError("Account creato, ma serve confermare l'email prima di entrare");
  return {
    access: a.access_token,
    refresh: a.refresh_token,
    exp: Date.now() + (a.expires_in ?? 3600) * 1000,
    user: { id: a.user.id, email: a.user.email ?? '', name: a.user.user_metadata?.display_name ?? '' },
  };
}

export async function signUp(email: string, password: string, name: string): Promise<Session> {
  return toSession((await call('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: email.trim(), password, data: { display_name: name.trim() } }) })) as AuthReply);
}
/** accesso con email oppure con il nickname (senza «@»): il nickname passa dalla Edge Function «login-nickname» */
export async function signIn(email: string, password: string): Promise<Session> {
  const who = email.trim();
  if (!who.includes('@')) {
    try {
      return toSession((await call('/functions/v1/login-nickname', { method: 'POST', body: JSON.stringify({ nick: who, password }) })) as AuthReply);
    } catch (e) {
      if (e instanceof CloudError && e.status === 404) throw new CloudError("L'accesso con il nickname non è ancora attivo: usa l'email", 404);
      // funzione non pubblicata: il browser la vede come «nessuna connessione» (risposta senza permessi CORS)
      if (e instanceof CloudError && e.status === 0) throw new CloudError("Accesso con il nickname non raggiungibile: controlla la connessione o entra con l'email", 0);
      throw e;
    }
  }
  return toSession((await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: who, password }) })) as AuthReply);
}
/** nickname valido per l'accesso (stesse regole della registrazione) */
export const isNick = (s: string) => /^[A-Za-z0-9_.-]{3,20}$/.test(s.trim());
/** accesso senza password: manda l'email con il link (e il codice, se il modello dell'email lo contiene) */
export async function sendLink(email: string): Promise<void> {
  await call('/auth/v1/otp?redirect_to=' + encodeURIComponent(SITE), { method: 'POST', body: JSON.stringify({ email: email.trim(), create_user: false }) });
}
/** rimanda l'email di conferma dell'account */
export async function resendSignup(email: string): Promise<void> {
  await call('/auth/v1/resend', { method: 'POST', body: JSON.stringify({ type: 'signup', email: email.trim() }) });
}
/** il codice a 6 cifre dell'email (nell'app, dove il link apre il sito) */
export async function verifyCode(email: string, code: string): Promise<Session> {
  return toSession((await call('/auth/v1/verify', { method: 'POST', body: JSON.stringify({ type: 'email', email: email.trim(), token: code.trim() }) })) as AuthReply);
}
export async function refresh(s: Session): Promise<Session> {
  const n = toSession((await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh }) })) as AuthReply);
  return { ...n, user: { ...n.user, name: n.user.name || s.user.name } };
}
/** esce; con everywhere anche da tutti gli altri dispositivi */
export async function signOut(s: Session, everywhere = false): Promise<void> {
  await call('/auth/v1/logout' + (everywhere ? '?scope=global' : ''), { method: 'POST', token: s.access }).catch(() => {});
}

/** indirizzo del sito: il link di "Password dimenticata" riporta qui */
export const SITE = (() => {
  // nel sito: l'indirizzo da cui è aperto (Netlify, Cloudflare o altro); nell'app: quello scritto in cloudConfig
  const loc = (globalThis as { location?: { origin?: string; protocol?: string } }).location;
  return loc?.origin && /^https?:/.test(loc.protocol ?? '') ? loc.origin + '/' : CLOUD.site;
})();

/** regola delle password nuove (uguale a quella impostata su Supabase); stringa vuota = va bene */
export function passwordProblem(p: string): string {
  if (p.length < 8) return 'La password deve avere almeno 8 caratteri';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'La password deve contenere almeno una lettera e un numero';
  return '';
}

/** regola del nickname (uguale a quella del database); stringa vuota = va bene */
export function nicknameProblem(n: string): string {
  const t = n.trim();
  if (t.length < 3 || t.length > 20) return 'Il nickname deve avere da 3 a 20 caratteri';
  if (!/^[A-Za-z0-9_.-]+$/.test(t)) return 'Solo lettere senza accenti, numeri e _ . - (niente spazi)';
  return '';
}

/** manda l'email con il link per scegliere una nuova password */
export async function recover(email: string): Promise<void> {
  await call('/auth/v1/recover?redirect_to=' + encodeURIComponent(SITE), { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
}
/** cambia la password dell'account con cui sei dentro */
export async function setPassword(token: string, password: string): Promise<void> {
  await call('/auth/v1/user', { method: 'PUT', token, body: JSON.stringify({ password }) });
}

/**
 * Link dell'email (Password dimenticata): Supabase riporta al sito con i dati nella parte dopo il #.
 * Ritorna la sessione e se serve scegliere una nuova password; null se l'indirizzo non è un link di Supabase.
 */
export async function sessionFromLink(hash: string): Promise<{ session: Session; recovery: boolean } | { error: string } | null> {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (p.get('error') || p.get('error_code')) {
    const code = p.get('error_code') || '';
    return { error: code.includes('expired') ? 'Il link è scaduto o è già stato usato: chiedine uno nuovo' : italian(p.get('error_description') || '', 400) };
  }
  const access = p.get('access_token');
  const refreshT = p.get('refresh_token');
  if (!access || !refreshT) return null;
  const u = (await call('/auth/v1/user', { token: access })) as AuthReply['user'];
  return {
    session: toSession({ access_token: access, refresh_token: refreshT, expires_in: Number(p.get('expires_in')) || 3600, user: u }),
    recovery: p.get('type') === 'recovery',
  };
}

/** chiamate al database (tabelle e funzioni) con il token dell'utente */
export function db(token: string) {
  return {
    select: (table: string, query: string) => call('/rest/v1/' + table + '?' + query, { token }) as Promise<unknown[]>,
    upsert: (table: string, rows: object[]) =>
      call('/rest/v1/' + table + '?on_conflict=owner,id', {
        method: 'POST',
        token,
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      }),
    /** inserisce; se la riga c'è già la lascia com'è */
    upsertIgnore: (table: string, rows: object[]) =>
      call('/rest/v1/' + table + '?on_conflict=owner,id', {
        method: 'POST',
        token,
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      }),
    /** modifica le righe che corrispondono al filtro; ritorna quante ne ha toccate */
    update: async (table: string, query: string, values: object) =>
      ((await call('/rest/v1/' + table + '?' + query, { method: 'PATCH', token, headers: { Prefer: 'return=representation' }, body: JSON.stringify(values) })) as unknown[]).length,
    /** inserisce o sostituisce (conflitto sulla colonna data) */
    upsertOn: (table: string, rows: object[], conflict: string) =>
      call('/rest/v1/' + table + '?on_conflict=' + conflict, {
        method: 'POST',
        token,
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      }),
    /** inserisce righe nuove e le ritorna come le ha salvate il database */
    insert: (table: string, rows: object[]) =>
      call('/rest/v1/' + table, { method: 'POST', token, headers: { Prefer: 'return=representation' }, body: JSON.stringify(rows) }) as Promise<unknown[]>,
    /** elimina le righe che corrispondono al filtro */
    remove: (table: string, query: string) => call('/rest/v1/' + table + '?' + query, { method: 'DELETE', token, headers: { Prefer: 'return=minimal' } }),
    rpc: (fn: string, args: object = {}) => call('/rest/v1/rpc/' + fn, { method: 'POST', token, body: JSON.stringify(args) }),
  };
}
