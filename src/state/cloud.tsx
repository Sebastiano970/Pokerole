// Account e sincronizzazione delle schede col cloud.
// L'app resta tutta sul telefono (funziona anche senza rete); quando c'è un account, ogni modifica
// viene mandata al cloud poco dopo, e ogni tanto si scaricano le modifiche fatte da altri dispositivi.
import { emitLogin } from './loginBus';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from '../core/cloud';
import { CloudError, type Session } from '../core/cloud';
import { backupPoll, listen, type Live, mine, presence, type Sub } from '../core/realtime';
import { CLOUD } from '../core/cloudConfig';
import { secret } from '../core/secret';
import { bindPhotoFetch, isPf, loadPhoto, pfId } from '../core/photos';
import { EMPTY_KIND, fromItems, incoming, type Item, type KindState, outgoing, type Row, toItems } from '../core/sync';
import type { Sheet } from '../core/types';
import type { Trainer } from '../core/trainer';
import { useSheetActions, useSheets } from './sheets';
import { useTrainer } from './trainer';
import { KEYS, write } from './storage';
import { type AppStatus, STATUS0, errCode, inMaintenance, parseAppStatus, tooOld } from '../core/appStatus';
import { APP_VERSION } from '../core/update';
import { OFF, type CloudStatus, type ErrInfo, type JoinRequest, type Lobby, type RosterEntry, type CloudApi } from './cloudTypes';
import { lobbyActions, normLobby } from './cloudLobby';
/** sul database non c'è ancora lobby_cards (tessere-lobby.sql): si usa lobby_roster */
let noCards = false;
export type { CloudApi, CloudStatus, JoinRequest, Lobby, LobbyMember, LobbyPeek, LobbyRow, LogLine, Notice, RosterEntry } from './cloudTypes';

interface SyncState {
  user: string;
  trainers: KindState;
  sheets: KindState;
  /** foto già caricate nel cloud */
  photos?: string[];
}
const fresh = (user: string): SyncState => ({ user, trainers: EMPTY_KIND, sheets: EMPTY_KIND });

const Ctx = createContext<CloudApi | null>(null);
/** controllo di riserva quando il tempo reale non è collegato (con il tempo reale: ogni 5 minuti) */
const EVERY = 30_000;
const CHUNK = 50;

/** allenatore appena creato e mai toccato (non va portato nel cloud se lì ci sono già i tuoi) */
function pristine(t: Trainer, sheets: Sheet[]) {
  return !t.name && !t.player && !t.photo && !t.notes && !t.concept && !sheets.some((s) => s.owner === t.id);
}

export function CloudProvider({ children }: { children: ReactNode }) {
  const sheets = useSheets();
  const sa = useSheetActions();
  const tr = useTrainer();
  const live = useRef({ sheets, sa, tr });
  live.current = { sheets, sa, tr };

  const [user, setUser] = useState<Session['user'] | null>(null);
  const [status, setStatus] = useState<CloudStatus>('off');
  const [last, setLast] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [errInfo, setErrInfo] = useState<ErrInfo | null>(null);
  // rete del telefono (NetInfo), modifiche in attesa, manutenzione e versione minima (app_status)
  const [net, setNet] = useState(true);
  const [pendingList, setPendingList] = useState<string[]>([]);
  const [appStatus, setAppStatus] = useState<AppStatus>(STATUS0);
  const netRef = useRef(true);
  const statusRef = useRef<AppStatus>(STATUS0);
  const [liveOn, setLiveOn] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [notice, setNotice] = useState('');
  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [lobbyReady, setLobbyReady] = useState(true);
  const [myRequests, setMyRequests] = useState<JoinRequest[]>([]);
  const [nickname, setNick] = useState<string | null | undefined>(undefined);
  /** primo profilo completato (undefined = non ancora saputo) */
  const [onboarded, setOnboarded] = useState<boolean | undefined>(undefined);
  const S = useRef<{ session: Session | null; sync: SyncState | null; busy: boolean; again: boolean; refreshing: Promise<Session> | null; timer: ReturnType<typeof setTimeout> | null; live: Live | null; lobbies: Lobby[] | null; leaving: Set<string>; nickDone: boolean; seenReq: Set<string>; full: boolean; liveOn: boolean }>({
    session: null,
    sync: null,
    busy: false,
    again: false,
    refreshing: null,
    timer: null,
    live: null,
    lobbies: null,
    leaving: new Set(),
    nickDone: false,
    seenReq: new Set(),
    // giro completo (anche lobby, nickname, richieste) oppure solo schede e allenatori
    full: true,
    liveOn: false,
  });

  const api2 = useMemo(() => {
    const keepSession = (s: Session | null) => {
      const old = S.current.session;
      S.current.session = s;
      if (s && old && s.access !== old.access) S.current.live?.token(s.access);
      setUser(s ? s.user : null);
      // nella memoria protetta solo il necessario per rientrare (il token breve resta in memoria)
      if (s) secret.set(KEYS.cloud, JSON.stringify({ refresh: s.refresh, user: s.user }));
      else secret.del(KEYS.cloud);
    };
    const keepSync = () => S.current.sync && write(KEYS.cloudSync, JSON.stringify(S.current.sync));

    /** token valido (rinnovato se sta per scadere) */
    const token = async (force = false): Promise<string> => {
      const s = S.current.session;
      if (!s) throw new CloudError('Non hai fatto l’accesso', 401);
      if (!force && s.exp - Date.now() > 60_000) return s.access;
      if (!S.current.refreshing)
        S.current.refreshing = api.refresh(s).finally(() => {
          S.current.refreshing = null;
        });
      try {
        const n = await S.current.refreshing;
        keepSession(n);
        return n.access;
      } catch (e) {
        if (e instanceof CloudError && e.status >= 400 && e.status < 500) {
          keepSession(null);
          setStatus('off');
          throw new CloudError('Sessione scaduta: accedi di nuovo', 401);
        }
        throw e;
      }
    };

    /** si manda una lobby solo se ne fai davvero parte (altrimenti il database rifiuterebbe la riga) */
    const validLobby = (l: unknown): string | null => (typeof l === 'string' && S.current.lobbies?.some((x) => x.id === l) ? l : null);
    /** campo in più delle schede: la lobby del loro allenatore (così cambia l'impronta e la scheda viene rimandata) */
    const sheetExtra = (trainers: Trainer[]) => {
      const by = new Map(trainers.map((t) => [t.id, t.lobby]));
      return (sh: Sheet) => ({ _lobby: validLobby(by.get(sh.owner ?? '')) });
    };
    /** nickname dal profilo (una volta per sessione); se il database non ha ancora la funzione resta "non caricato" */
    const loadNick = async (d: ReturnType<typeof api.db>) => {
      if (S.current.nickDone) return;
      try {
        const p = (await d.rpc('my_profile')) as { nickname?: string | null; onboarded?: boolean } | null;
        S.current.nickDone = true;
        // database senza la colonna «onboarded» (fase1-profilo.sql non eseguito): chi ha già un nickname ha già un profilo
        const ob = typeof p?.onboarded === 'boolean' ? p.onboarded : !!p?.nickname;
        setOnboarded((v) => (v === false && !ob ? false : ob));
        // durante il primo profilo il nickname si sceglie lì: niente finestra a parte
        setNick(p?.nickname ?? (ob ? null : undefined));
      } catch (e) {
        if (!(e instanceof CloudError) || e.status === 0) throw e;
        S.current.nickDone = true; // funzione mancante: non si chiede il nickname
        setOnboarded((v) => v ?? true);
      }
    };
    /** aggiorna l'elenco delle lobby; null se il database non ha ancora le funzioni */
    const loadLobbies = async (d: ReturnType<typeof api.db>): Promise<Lobby[] | null> => {
      try {
        const l = (((await d.rpc('my_lobbies')) as Lobby[] | null) ?? []).map(normLobby);
        const before = S.current.lobbies;
        // lobby sparite (chiusa dal Master o sei stato tolto)
        if (before)
          before
            .filter((b) => !l.some((x) => x.id === b.id) && !S.current.leaving.has(b.id))
            .forEach((b) => setNotice(b.role === 'gm' ? 'La lobby «' + b.name + '» è stata chiusa' : 'Non fai più parte della lobby «' + b.name + '»: i tuoi allenatori sono di nuovo privati'));
        S.current.leaving.clear();
        S.current.lobbies = l;
        setLobbies(l);
        setLobbyReady(true);
        return l;
      } catch (e) {
        if (e instanceof CloudError && (e.status === 404 || /my_lobbies|function/i.test(e.message))) {
          setLobbyReady(false);
          return null;
        }
        throw e;
      }
    };

    /** quale allenatore portare in una lobby quando il Master accetta (lobby → allenatore) */
    const whoMap = async (): Promise<Record<string, string>> => {
      try {
        return JSON.parse((await AsyncStorage.getItem(KEYS.joinWho)) || '{}') as Record<string, string>;
      } catch {
        return {};
      }
    };
    const pendingTrainer = (lobbyId: string, trainerId: string) => {
      whoMap().then((m) => AsyncStorage.setItem(KEYS.joinWho, JSON.stringify({ ...m, [lobbyId]: trainerId })).catch(() => {}));
    };
    /** le mie richieste d'ingresso; quelle accettate portano dentro l'allenatore scelto e spariscono */
    const loadRequests = async (d: ReturnType<typeof api.db>): Promise<JoinRequest[]> => {
      let rows: JoinRequest[];
      try {
        rows = ((await d.rpc('my_requests')) as JoinRequest[] | null) ?? [];
      } catch (e) {
        // database senza fase4a-ingressi.sql: nessuna richiesta
        if (e instanceof CloudError && e.status !== 0) {
          setMyRequests([]);
          return [];
        }
        throw e;
      }
      const ok = rows.filter((r) => r.status === 'accepted');
      if (ok.length) {
        const lobs = (await loadLobbies(d)) ?? [];
        const m = await whoMap();
        for (const r of ok) {
          if (!lobs.some((l) => l.id === r.lobby)) continue;
          const tid = m[r.lobby];
          const list = live.current.tr.list;
          bring(r.lobby, list.some((x) => x.id === tid) ? tid : (list[0]?.id ?? null));
          delete m[r.lobby];
          await d.rpc('drop_request', { l: r.lobby }).catch(() => {});
          setNotice('Il Master ti ha fatto entrare in «' + r.name + '»');
        }
        AsyncStorage.setItem(KEYS.joinWho, JSON.stringify(m)).catch(() => {});
      }
      const left = rows.filter((r) => r.status !== 'accepted');
      for (const r of left)
        if (r.status === 'declined' && !S.current.seenReq.has(r.lobby + r.at)) {
          S.current.seenReq.add(r.lobby + r.at);
          setNotice('Il Master di «' + r.name + '» non ti ha fatto entrare');
        } else S.current.seenReq.add(r.lobby + r.at);
      setMyRequests(left);
      return left;
    };

    const pushKind = async (d: ReturnType<typeof api.db>, uid: string, table: 'sheets' | 'trainers', items: Item[], st: KindState): Promise<KindState> => {
      const { up, gone } = outgoing(items, st);
      const sent = { ...st.sent };
      const rows: { row: object; id: string; h: string | null }[] = [
        ...up.map(({ item, h }) => ({
          id: item.id,
          h,
          row:
            table === 'sheets'
              ? { owner: uid, id: item.id, trainer_id: (item.data.owner as string) ?? null, lobby_id: validLobby(item.data._lobby), data: item.data, deleted: false }
              : { owner: uid, id: item.id, lobby_id: validLobby(item.data.lobby), data: item.data, deleted: false },
        })),
        ...gone.map((id) => ({ id, h: null, row: table === 'sheets' ? { owner: uid, id, trainer_id: null, lobby_id: null, data: {}, deleted: true } : { owner: uid, id, lobby_id: null, data: {}, deleted: true } })),
      ];
      for (let i = 0; i < rows.length; i += CHUNK) {
        const part = rows.slice(i, i + CHUNK);
        await d.upsert(table, part.map((r) => r.row));
        part.forEach((r) => {
          if (r.h) sent[r.id] = r.h;
          else delete sent[r.id];
        });
      }
      return { ...st, sent };
    };

    const pull = (d: ReturnType<typeof api.db>, uid: string, table: string, since: string) =>
      d.select(table, 'select=id,data,deleted,updated_at&owner=eq.' + uid + '&updated_at=gt.' + encodeURIComponent(since) + '&order=updated_at.asc') as Promise<Row[]>;

    const run = async (): Promise<void> => {
      const me = S.current;
      if (!me.session) return;
      // senza rete o con il server in manutenzione non si prova nemmeno: tutto resta sul telefono e parte dopo
      if (!netRef.current) {
        setStatus('offline');
        return;
      }
      if (inMaintenance(statusRef.current, Date.now())) {
        setStatus('maintenance');
        return;
      }
      // versione troppo vecchia per il cloud: si salva tutto sul telefono finché non aggiorni
      if (tooOld(statusRef.current, APP_VERSION)) {
        setStatus('outdated');
        return;
      }
      if (me.busy) {
        me.again = true;
        return;
      }
      me.busy = true;
      setStatus('sync');
      try {
        let tok = await token();
        let d = api.db(tok);
        const uid = me.session!.user.id;
        if (!me.sync || me.sync.user !== uid) me.sync = fresh(uid);
        const st = me.sync;
        // primo collegamento di questo dispositivo: non ha mai mandato né ricevuto nulla
        const first = st.trainers.since === EMPTY_KIND.since && !Object.keys(st.trainers.sent).length;
        let rowsT: Row[], rowsS: Row[];
        try {
          [rowsT, rowsS] = await Promise.all([pull(d, uid, 'trainers', st.trainers.since), pull(d, uid, 'sheets', st.sheets.since)]);
        } catch (e) {
          if (!(e instanceof CloudError) || e.status !== 401) throw e;
          tok = await token(true);
          d = api.db(tok);
          [rowsT, rowsS] = await Promise.all([pull(d, uid, 'trainers', st.trainers.since), pull(d, uid, 'sheets', st.sheets.since)]);
        }

        // ricevi: prima gli allenatori, poi le schede (che indicano a chi appartengono)
        const L = live.current;
        let localT = L.tr.list;
        if (first && rowsT.some((r) => !r.deleted) && localT.length === 1 && pristine(localT[0], L.sheets)) localT = [];
        const inT = incoming(toItems(localT), rowsT, st.trainers);
        let trainers = inT.items ? fromItems<Trainer>(inT.items) : localT;
        // mai restare senza allenatori: si tiene quello che c'era
        if (!trainers.length) trainers = L.tr.list;
        // lobby: gli allenatori di lobby da cui sei uscito (o chiuse) tornano privati
        // lobby, nickname e richieste solo nel giro completo (avvio, ritorno sull'app, ogni 5 minuti):
        // per le modifiche alle schede bastano schede e allenatori
        const full = me.full;
        me.full = false;
        let lobs: Lobby[] | null = null;
        if (full) {
          await loadNick(d);
          lobs = await loadLobbies(d);
          if (lobs) await loadRequests(d).catch(() => null);
        }
        let changedT = !!inT.items || localT !== L.tr.list;
        if (lobs) {
          const ids = new Set(lobs.map((x) => x.id));
          if (trainers.some((t) => t.lobby && !ids.has(t.lobby))) {
            trainers = trainers.map((t) => {
              if (!t.lobby || ids.has(t.lobby)) return t;
              const { lobby, ...rest } = t;
              void lobby;
              return rest as Trainer;
            });
            changedT = true;
          }
        }
        if (changedT) L.tr.replaceList(trainers);
        const extra = sheetExtra(trainers);
        const inS = incoming(toItems(L.sheets, extra), rowsS, st.sheets);
        const list = inS.items ? fromItems<Sheet>(inS.items) : L.sheets;
        if (inS.items) L.sa.replaceAll(list);
        st.trainers = inT.st;
        st.sheets = inS.st;
        keepSync();

        // foto dei miei allenatori non ancora nel cloud: si caricano una volta sola
        const sentPh = new Set(st.photos ?? []);
        const need = [...new Set((trainers.length ? trainers : L.tr.list).flatMap((t) => [t.photo?.uri, t.card?.bg?.uri, t.chatPic?.uri]).filter((u): u is string => isPf(u)).map(pfId))].filter((id) => !sentPh.has(id));
        for (const pid of need) {
          const data = await loadPhoto(pid, true);
          if (!data) continue;
          try {
            await d.upsertIgnore('photos', [{ owner: uid, id: pid, data }]);
            sentPh.add(pid);
          } catch (e) {
            // senza rete si riprova dopo; se manca la tabella (foto.sql non eseguito) le schede si sincronizzano lo stesso
            if (e instanceof CloudError && e.status === 0) throw e;
          }
        }
        st.photos = [...sentPh];

        // manda: quello che è cambiato qui
        st.trainers = await pushKind(d, uid, 'trainers', toItems(trainers.length ? trainers : L.tr.list), st.trainers);
        keepSync();
        st.sheets = await pushKind(d, uid, 'sheets', toItems(list, extra), st.sheets);
        keepSync();
        setLast(Date.now());
        setError('');
        setErrInfo(null);
        setStatus('ok');
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        setError(m);
        const code = e instanceof CloudError ? e.status : -1;
        if (S.current.session) setStatus(code === 0 ? 'offline' : 'error');
        // errore vero (non la rete che manca): la schermata «Bzzt…» con codice, Riprova, Segnala
        if (code !== 0) setErrInfo({ code: errCode(Math.max(0, code), m), status: Math.max(0, code), msg: m, at: Date.now() });
      } finally {
        me.busy = false;
        if (me.again) {
          me.again = false;
          later(400);
        }
      }
    };
    const later = (ms: number, full = false) => {
      if (full) S.current.full = true;
      if (S.current.timer) clearTimeout(S.current.timer);
      S.current.timer = setTimeout(() => {
        S.current.timer = null;
        run();
      }, ms);
    };

    /** porta un allenatore in una lobby (uno per lobby: gli altri tuoi allenatori di quella lobby tornano privati); null = nessuno */
    const bring = (lobbyId: string, trainerId: string | null) => {
      const L = live.current;
      const list = L.tr.list.map((t) => {
        if (t.id === trainerId) return { ...t, lobby: lobbyId };
        if (t.lobby !== lobbyId) return t;
        const { lobby, ...rest } = t;
        void lobby;
        return rest as Trainer;
      });
      L.tr.replaceList(list);
      later(300);
    };

    const start = async (s: Session) => {
      keepSession(s);
      const raw = await AsyncStorage.getItem(KEYS.cloudSync).catch(() => null);
      try {
        const p = raw ? (JSON.parse(raw) as SyncState) : null;
        S.current.sync = p && p.user === s.user.id ? p : fresh(s.user.id);
      } catch {
        S.current.sync = fresh(s.user.id);
      }
      keepSync();
      S.current.full = true;
      await run();
    };

    return {
      run,
      later,
      start,
      token,
      sheetExtra,
      signIn: async (email: string, password: string) => {
        await start(await api.signIn(email, password));
        emitLogin('in');
      },
      signUp: async (email: string, password: string, name = '') => {
        const sess = await api.signUp(email, password, name);
        if (!name.trim()) {
          // registrazione nuova: nome, foto e tessera si scelgono nel primo profilo
          S.current.nickDone = true;
          setNick(undefined);
          setOnboarded(false);
          await start(sess);
          emitLogin('up');
          return;
        }
        // niente finestra "scegli il nickname" mentre lo stiamo già salvando
        S.current.nickDone = true;
        setNick(name.trim());
        await start(sess);
        emitLogin('up');
        // il nickname scelto nella registrazione; se è già preso, comparirà la finestra per sceglierne un altro
        try {
          await api.db(await token()).rpc('set_nickname', { nick: name.trim() });
          S.current.nickDone = true;
          setNick(name.trim());
        } catch (e) {
          setNick(null);
          setNotice(e instanceof Error ? e.message : String(e));
        }
      },
      /** fine del primo profilo: segna il profilo come completato (e l'avatar disegnato scelto) */
      finishProfile: async (avatar: number | null) => {
        setOnboarded(true);
        try {
          await api.db(await token()).rpc('finish_profile', { av: avatar == null ? null : String(avatar) });
        } catch (e) {
          // funzione mancante (fase1-profilo.sql non eseguito): resta segnato su questo dispositivo
          if (!(e instanceof CloudError) || e.status === 0) throw e;
        }
      },
      setNickname: async (n: string) => {
        const d = api.db(await token());
        const v = (await d.rpc('set_nickname', { nick: n.trim() })) as string;
        S.current.nickDone = true;
        setNick(v);
        await loadLobbies(d).catch(() => null);
      },
      signOut: async (everywhere = false) => {
        const s = S.current.session;
        // per uscire ovunque serve un token valido
        if (everywhere && s) await token().catch(() => '');
        const cur = S.current.session ?? s;
        keepSession(null);
        S.current.sync = null;
        S.current.lobbies = null;
        S.current.nickDone = false;
        setNick(undefined);
        setOnboarded(undefined);
        setLobbies([]);
        AsyncStorage.removeItem(KEYS.cloudSync).catch(() => {});
        setStatus('off');
        setLast(null);
        setError('');
        if (cur) await api.signOut(cur, everywhere);
      },
      forgot: (email: string) => api.recover(email),
      sendLink: (email: string) => api.sendLink(email),
      resendSignup: (email: string) => api.resendSignup(email),
      signInCode: async (email: string, code: string) => {
        await start(await api.verifyCode(email, code));
        emitLogin('in');
      },
      access: () => S.current.session?.access ?? '',
      rpc: async (fn: string, args: object) => api.db(await token()).rpc(fn, args),
      select: async (table: string, query: string) => api.db(await token()).select(table, query),
      refreshLobbies: async () => {
        await loadLobbies(api.db(await token()));
      },
      // con le tessere complete (lobby_cards, v4); se sul database non c'è ancora, l'elenco di prima (lobby_roster)
      lobbyRoster: async (id: string) => {
        const d = api.db(await token());
        if (!noCards)
          try {
            return ((await d.rpc('lobby_cards', { l: id })) as RosterEntry[] | null) ?? [];
          } catch (e) {
            if (!(e instanceof api.CloudError) || ![400, 404].includes(e.status)) throw e;
            noCards = true;
          }
        return ((await d.rpc('lobby_roster', { l: id })) as RosterEntry[] | null) ?? [];
      },
      /** carica una mia foto nel cloud (se c'è già non cambia niente): la vede chi gioca con me */
      putPhoto: async (pid: string, data: string) => {
        const uid = S.current.session?.user.id;
        if (!uid) throw new Error('accesso richiesto');
        await api.db(await token()).upsertIgnore('photos', [{ owner: uid, id: pid, data }]);
      },
      /** scarica una foto (mia o di chi gioca con me) */
      fetchPhoto: async (pid: string) => {
        const rows = (await api.db(await token()).select('photos', 'select=data&id=eq.' + encodeURIComponent(pid) + '&limit=1')) as { data: string }[];
        return rows[0]?.data ?? null;
      },
      // lobby, consegne e dati dei giocatori (in cloudLobby.ts)
      ...lobbyActions({ token, loadLobbies, bring, later, leaving: S.current.leaving, me: () => S.current.session?.user.id ?? '', loadRequests, pendingTrainer }),
      deleteAccount: async () => {
        const tok = await token();
        let r: Response;
        try {
          r = await fetch(CLOUD.url + '/functions/v1/delete-account', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + tok, apikey: CLOUD.key, 'Content-Type': 'application/json' },
            body: JSON.stringify({ confirm: 'ELIMINA' }),
          });
        } catch {
          throw new Error('Nessuna connessione: riprova quando sei in rete');
        }
        if (r.status === 404) throw new Error('Eliminazione non ancora attiva: va pubblicata la funzione delete-account su Supabase');
        const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!r.ok || !j.ok) throw new Error(j.error ? j.error.charAt(0).toUpperCase() + j.error.slice(1) : 'Eliminazione non riuscita: riprova');
      },
      changePassword: async (password: string) => {
        await api.setPassword(await token(), password);
      },
    };
  }, []);

  // all'avvio: link dell'email (nuova password) oppure la sessione salvata
  useEffect(() => {
    (async () => {
      const loc = (globalThis as { location?: { hash: string; pathname: string; search: string }; history?: { replaceState: (a: null, b: string, c: string) => void } });
      const hash = loc.location?.hash || '';
      if (/access_token=|error_code=/.test(hash)) {
        // si toglie subito dall'indirizzo: i token non devono restare nella cronologia
        loc.history?.replaceState(null, '', loc.location!.pathname + loc.location!.search);
        try {
          const r = await api.sessionFromLink(hash);
          if (r && 'error' in r) setNotice(r.error);
          else if (r) {
            if (r.recovery) setRecovery(true);
            await api2.start(r.session);
            return;
          }
        } catch (e) {
          setNotice(e instanceof Error ? e.message : String(e));
        }
      }
      let raw = await secret.get(KEYS.cloud);
      if (!raw) {
        // versioni vecchie salvavano la sessione nella memoria normale: si sposta in quella protetta
        raw = await AsyncStorage.getItem(KEYS.cloud).catch(() => null);
        if (raw) AsyncStorage.removeItem(KEYS.cloud).catch(() => {});
      }
      if (!raw) return;
      const p = JSON.parse(raw) as { refresh?: string; user?: Session['user'] };
      // exp a 0: al primo uso si chiede subito un token nuovo
      if (p && p.refresh && p.user) api2.start({ access: '', refresh: p.refresh, exp: 0, user: p.user });
    })().catch(() => {});
  }, [api2]);

  // ogni modifica viene mandata subito (1,5 s per raggruppare i tocchi di fila: meno richieste)
  useEffect(() => {
    if (user) api2.later(1500);
  }, [sheets, tr.list, user, api2]);

  // le foto che sul dispositivo non ci sono si scaricano dal cloud (solo con l'accesso fatto)
  useEffect(() => {
    bindPhotoFetch(user ? api2.fetchPhoto : null);
    return () => bindPhotoFetch(null);
  }, [user, api2]);

  // avvisi in tempo reale: quando un altro dispositivo salva, scarichiamo subito
  const uid = user?.id;
  useEffect(() => {
    if (!uid) return;
    const l = listen(
      uid,
      mine(uid),
      () => S.current.session?.access ?? '',
      () => api2.later(150),
      (on) => {
        setLiveOn(on);
        S.current.liveOn = on;
        // appena (ri)collegati, recuperiamo quello che è cambiato nel frattempo
        if (on) api2.later(0, true);
      },
    );
    S.current.live = l;
    return () => {
      l.close();
      S.current.live = null;
      setLiveOn(false);
    };
  }, [uid, api2]);

  // chi è collegato in ogni mia lobby (Presence): il Master vede chi c'è, i PA vanno solo ai presenti
  const [online, setOnline] = useState<Record<string, string[]>>({});
  const lobbyIds = lobbies.map((l) => l.id).sort().join(',');
  useEffect(() => {
    if (!uid || !lobbyIds || !net) {
      setOnline({});
      return;
    }
    const chans = lobbyIds.split(',').map((id) =>
      presence(id, uid, () => S.current.session?.access ?? '', (ids) =>
        setOnline((o) => {
          const prev = o[id] ?? [];
          const next = [...new Set([...ids, uid])].sort();
          return prev.join() === next.join() ? o : { ...o, [id]: next };
        }),
      ),
    );
    return () => chans.forEach((ch) => ch.close());
  }, [uid, lobbyIds, net]);

  // le mie lobby in tempo reale: pausa, meteo, luogo e momento della sessione, e chi entra nelle lobby dove sono Master
  // (serve tempo-reale-lobby.sql; senza, arrivano comunque al ritorno sull'app o con il controllo ogni 5 minuti)
  const gmIds = lobbies
    .filter((l) => l.role === 'gm')
    .map((l) => l.id)
    .sort()
    .join(',');
  useEffect(() => {
    if (!uid || !lobbyIds) return;
    const subs: Sub[] = [{ table: 'lobbies', filter: 'id=in.(' + lobbyIds + ')' }];
    if (gmIds) subs.push({ table: 'lobby_members', filter: 'lobby_id=in.(' + gmIds + ')' });
    let t: ReturnType<typeof setTimeout> | null = null;
    const l = listen(
      'lobby-stato-' + uid,
      subs,
      () => S.current.session?.access ?? '',
      () => {
        if (t) clearTimeout(t);
        t = setTimeout(() => api2.refreshLobbies().catch(() => {}), 250);
      },
    );
    return () => {
      l.close();
      if (t) clearTimeout(t);
    };
  }, [uid, lobbyIds, gmIds, api2]);

  // ingressi in tempo reale: la risposta alle mie richieste, e (per il Master) le richieste nelle sue lobby
  const gmLobbies = lobbies
    .filter((l) => l.role === 'gm')
    .map((l) => l.id)
    .join(',');
  const watchReq = !!uid && lobbyReady && (myRequests.length > 0 || gmLobbies !== '');
  useEffect(() => {
    if (!uid || !watchReq) return;
    const subs: Sub[] = [{ table: 'join_requests', filter: 'user_id=eq.' + uid }, ...gmLobbies.split(',').filter(Boolean).map((id) => ({ table: 'join_requests' as const, filter: 'lobby_id=eq.' + id }))];
    const l = listen(
      'ingressi-' + uid,
      subs,
      () => S.current.session?.access ?? '',
      () => {
        api2.refreshLobbies().catch(() => {});
        api2.refreshRequests().catch(() => {});
      },
    );
    return () => l.close();
  }, [uid, watchReq, gmLobbies, api2]);

  // rete del telefono: senza rete si gioca offline, al ritorno parte subito quello che è in attesa
  useEffect(() => {
    // subito lo stato attuale, così il primo salvataggio non parte senza rete
    NetInfo.fetch()
      .then((s) => {
        const on = s.isConnected !== false && s.isInternetReachable !== false;
        netRef.current = on;
        setNet(on);
      })
      .catch(() => {});
    const off = NetInfo.addEventListener((s) => {
      const on = s.isConnected !== false && s.isInternetReachable !== false;
      const was = netRef.current;
      netRef.current = on;
      setNet(on);
      if (on && !was) api2.later(0, true);
      else if (!on && S.current.session) setStatus('offline');
    });
    return () => off();
  }, [api2]);

  // stato dell'app (manutenzione e versione minima): all'avvio, ogni 10 minuti e quando torni sull'app
  useEffect(() => {
    let dead = false;
    const read = async () => {
      try {
        const r = await fetch(CLOUD.url + '/rest/v1/app_status?id=eq.1&select=*', { headers: { apikey: CLOUD.key, Authorization: 'Bearer ' + CLOUD.key } });
        if (!r.ok) return;
        const s = parseAppStatus(await r.json());
        if (dead) return;
        const wasOff = inMaintenance(statusRef.current, Date.now());
        statusRef.current = s;
        setAppStatus(s);
        if (wasOff && !inMaintenance(s, Date.now())) api2.later(0, true);
      } catch {
        /* senza rete: resta quello che si sapeva */
      }
    };
    read();
    const iv = setInterval(read, 10 * 60_000);
    const sub = AppState.addEventListener('change', (st: string) => st === 'active' && read());
    // finita la manutenzione si riprova da soli
    const tick = setInterval(() => {
      const u = statusRef.current.maintenanceUntil;
      if (u && u <= Date.now() && u > Date.now() - 15_000) api2.later(0);
    }, 10_000);
    return () => {
      dead = true;
      clearInterval(iv);
      clearInterval(tick);
      sub.remove();
    };
  }, [api2]);

  // modifiche in attesa: quello che sul telefono è diverso dall'ultima versione salvata nel cloud
  useEffect(() => {
    if (!user) return setPendingList([]);
    const t = setTimeout(() => {
      const st = S.current.sync;
      const mineSt = st && st.user === user.id ? st : null;
      const list = live.current.tr.list;
      const kT = outgoing(toItems(list), mineSt ? mineSt.trainers : EMPTY_KIND);
      const kS = outgoing(toItems(live.current.sheets, api2.sheetExtra(list)), mineSt ? mineSt.sheets : EMPTY_KIND);
      const name = (d: Record<string, unknown>) => (typeof d.name === 'string' && d.name.trim() ? d.name.trim() : 'senza nome');
      setPendingList([
        ...kT.up.map((u) => 'Allenatore ' + name(u.item.data)),
        ...kS.up.map((u) => 'Scheda di ' + name(u.item.data)),
        ...(kT.gone.length ? [kT.gone.length === 1 ? 'Un allenatore tolto' : kT.gone.length + ' allenatori tolti'] : []),
        ...(kS.gone.length ? [kS.gone.length === 1 ? 'Una scheda tolta' : kS.gone.length + ' schede tolte'] : []),
      ]);
    }, 300);
    return () => clearTimeout(t);
  }, [sheets, tr.list, user, last, status]);

  // controllo di riserva (ogni 30 s solo se il tempo reale è giù, altrimenti ogni 5 minuti) e quando torni sull'app
  useEffect(() => {
    if (!user) return;
    const stop = backupPoll(() => api2.later(0, true), () => S.current.liveOn, EVERY);
    const sub = AppState.addEventListener('change', (s: string) => {
      if (s === 'active') api2.later(300, true);
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [user, api2]);

  const value = useMemo<CloudApi>(
    () => ({
      user,
      status,
      last,
      error,
      live: liveOn,
      net,
      online,
      pending: pendingList.length,
      pendingList,
      appStatus,
      errInfo,
      reportBug: async (code: string, details: Record<string, unknown>) => {
        if (!S.current.session) throw new Error('Per segnalare serve l’account: copia i dettagli e mandali tu');
        await api.db(await api2.token()).rpc('report_bug', { code, details });
      },
      signIn: api2.signIn,
      signUp: api2.signUp,
      signOut: api2.signOut,
      syncNow: () => api2.later(0, true),
      forgot: api2.forgot,
      sendLink: api2.sendLink,
      resendSignup: api2.resendSignup,
      signInCode: api2.signInCode,
      changePassword: api2.changePassword,
      deleteAccount: api2.deleteAccount,
      recovery,
      endRecovery: () => setRecovery(false),
      notice,
      clearNotice: () => setNotice(''),
      nickname,
      setNickname: api2.setNickname,
      putPhoto: api2.putPhoto,
      onboarded,
      finishProfile: api2.finishProfile,
      lobbies,
      lobbyReady,
      createLobby: api2.createLobby,
      joinLobby: api2.joinLobby,
      bringTrainer: api2.bringTrainer,
      leaveLobby: api2.leaveLobby,
      closeLobby: api2.closeLobby,
      kick: api2.kick,
      newCode: api2.newCode,
      peekLobby: api2.peekLobby,
      requestJoin: api2.requestJoin,
      answerJoin: api2.answerJoin,
      setLobbyRules: api2.setLobbyRules,
      myRequests,
      dropRequest: api2.dropRequest,
      refreshRequests: api2.refreshRequests,
      lobbyFeed: api2.lobbyFeed,
      sendNotice: api2.sendNotice,
      markNotice: api2.markNotice,
      sessionLog: api2.sessionLog,
      logSession: api2.logSession,
      rollLog: api2.rollLog,
      logRoll: api2.logRoll,
      setRollResult: api2.setRollResult,
      askRoll: api2.askRoll,
      closeAsk: api2.closeAsk,
      startSession: api2.startSession,
      pauseSession: api2.pauseSession,
      setScene: api2.setScene,
      setMoment: api2.setMoment,
      endSession: api2.endSession,
      setGmReads: api2.setGmReads,
      lobbyData: api2.lobbyData,
      access: api2.access,
      token: api2.token,
      rpc: api2.rpc,
      select: api2.select,
      refreshLobbies: api2.refreshLobbies,
      lobbyRoster: api2.lobbyRoster,
      patchRow: api2.patchRow,
      giveSheet: api2.giveSheet,
      giveTrainer: api2.giveTrainer,
    }),
    [user, status, last, error, errInfo, net, online, pendingList, appStatus, liveOn, recovery, notice, lobbies, lobbyReady, myRequests, nickname, onboarded, api2],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** account e stato del cloud (spento mentre l'app sta ancora caricando i dati) */
export function useCloud(): CloudApi {
  return useContext(Ctx) ?? OFF;
}
