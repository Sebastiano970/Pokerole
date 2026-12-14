// Azioni sulle lobby del cloud: creare, entrare, uscire, chiudere, consegnare Pokémon e allenatori,
// leggere e modificare i dati dei giocatori (per il Master). Usate dal CloudProvider.
import * as api from '../core/cloud';
import { CloudError, italian } from '../core/cloud';
import type { Sheet } from '../core/types';
import type { Trainer } from '../core/trainer';
import type { JoinRequest, Lobby, LobbyPeek, LobbyRow, LogLine, NewRoll, Notice, RollLog } from './cloudTypes';
import { parseSession } from '../core/session';

export interface LobbyDeps {
  /** token valido dell'account */
  token: () => Promise<string>;
  /** ricarica l'elenco delle lobby */
  loadLobbies: (d: ReturnType<typeof api.db>) => Promise<Lobby[] | null>;
  /** porta un allenatore in una lobby (null = nessuno) */
  bring: (lobbyId: string, trainerId: string | null) => void;
  /** sincronizza tra ms millisecondi */
  later: (ms: number) => void;
  /** lobby da cui stai uscendo (non vanno più sincronizzate) */
  leaving: Set<string>;
  /** id dell'utente collegato */
  me: () => string;
  /** ricarica le mie richieste d'ingresso */
  loadRequests: (d: ReturnType<typeof api.db>) => Promise<JoinRequest[]>;
  /** ricorda quale allenatore portare quando la richiesta verrà accettata */
  pendingTrainer: (lobbyId: string, trainerId: string) => void;
}

/** la riga di una lobby dal database, con i valori di partenza se il database non ha ancora le regole d'ingresso */
export const normLobby = (l: Partial<Lobby> & { id: string }): Lobby => ({
  name: '',
  code: '',
  role: 'player',
  owner: '',
  members: [],
  ...l,
  locked: !!l.locked,
  max_players: typeof l.max_players === 'number' ? l.max_players : 6,
  require_approval: !!l.require_approval,
  requests: Array.isArray(l.requests) ? l.requests : [],
  session: parseSession(l.session),
  gm_reads_private: !!l.gm_reads_private,
});

export function lobbyActions(x: LobbyDeps) {
  return {
    patchRow: async (table: 'sheets' | 'trainers', owner: string, id: string, data: Record<string, unknown>) => {
      const n = await api.db(await x.token()).update(table, 'owner=eq.' + owner + '&id=eq.' + encodeURIComponent(id), { data });
      if (!n) throw new CloudError('Non puoi più modificare questa scheda (il giocatore è uscito dalla lobby?)', 403);
    },
    giveSheet: async (lobby: string, toUser: string, toTrainer: string, sheet: Sheet) => {
      await api.db(await x.token()).rpc('give_sheet', { l: lobby, to_user: toUser, to_trainer: toTrainer, sheet });
    },
    giveTrainer: async (lobby: string, toUser: string, trainer: Trainer, sheets: Sheet[]) => {
      const d = api.db(await x.token());
      const { lobby: _l, ...t } = trainer;
      void _l;
      const nid = (await d.rpc('give_trainer', { l: lobby, to_user: toUser, trainer: t })) as string;
      for (const s of sheets) await d.rpc('give_sheet', { l: lobby, to_user: toUser, to_trainer: nid, sheet: { ...s, team: undefined } });
    },
    createLobby: async (name: string, rules?: { max_players: number; require_approval: boolean }) => {
      const d = api.db(await x.token());
      const l = (await d.rpc('create_lobby', { lobby_name: name.trim() })) as { id: string } | null;
      if (l && rules) await d.rpc('set_lobby_rules', { l: l.id, is_locked: false, maxp: rules.max_players, approval: rules.require_approval });
      const all = await x.loadLobbies(d);
      return all?.find((x) => x.id === l?.id) ?? null;
    },
    joinLobby: async (code: string, trainerId: string) => {
      const d = api.db(await x.token());
      let l: { id: string; name: string };
      try {
        // enter_lobby non dà «errore» per un codice sbagliato: così il tentativo resta contato (fase 7.6)
        const r = (await d.rpc('enter_lobby', { lobby_code: code.trim() })) as { ok?: boolean; id?: string; name?: string; error?: string };
        if (!r?.ok || !r.id) throw new Error(italian(r?.error || 'codice non valido', 400));
        l = { id: r.id, name: r.name ?? '' };
      } catch (e) {
        // database senza fase7-sistema.sql: si entra come prima
        if (!(e instanceof CloudError) || e.status !== 404) throw e;
        l = (await d.rpc('join_lobby', { lobby_code: code.trim() })) as { id: string; name: string };
      }
      await x.loadLobbies(d);
      x.bring(l.id, trainerId);
      return l.name;
    },
    peekLobby: async (code: string) => {
      const r = (await api.db(await x.token()).rpc('peek_lobby', { lobby_code: code.trim() })) as LobbyPeek & { error?: string };
      if (r?.error) throw new Error(italian(r.error, 400));
      return r;
    },
    requestJoin: async (code: string, trainerId: string) => {
      const d = api.db(await x.token());
      const r = (await d.rpc('request_join', { lobby_code: code.trim() })) as { status: string; lobby: string; error?: string };
      if (r?.error) throw new Error(italian(r.error, 400));
      if (r.status === 'gia_dentro') {
        await x.loadLobbies(d);
        x.bring(r.lobby, trainerId);
      } else x.pendingTrainer(r.lobby, trainerId);
      await x.loadRequests(d);
      const p = (await d.rpc('peek_lobby', { lobby_code: code.trim() })) as LobbyPeek & { error?: string };
      if (p?.error) throw new Error(italian(p.error, 400));
      return p;
    },
    answerJoin: async (lobby: string, user: string, ok: boolean) => {
      const d = api.db(await x.token());
      await d.rpc('answer_join', { l: lobby, u: user, ok });
      await x.loadLobbies(d);
    },
    setLobbyRules: async (lobby: string, r: { locked: boolean; max_players: number; require_approval: boolean }) => {
      const d = api.db(await x.token());
      await d.rpc('set_lobby_rules', { l: lobby, is_locked: r.locked, maxp: r.max_players, approval: r.require_approval });
      await x.loadLobbies(d);
    },
    dropRequest: async (lobby: string) => {
      const d = api.db(await x.token());
      await d.rpc('drop_request', { l: lobby });
      await x.loadRequests(d);
    },
    lobbyFeed: async (lobby: string) => {
      try {
        return ((await api.db(await x.token()).rpc('lobby_feed', { l: lobby })) as Notice[] | null) ?? [];
      } catch (e) {
        // database senza fase4b-sessione.sql: nessun avviso
        if (e instanceof CloudError && e.status !== 0) return [];
        throw e;
      }
    },
    sendNotice: async (lobby: string, kind: 'ann' | 'reward', body: string, payload: object, targets: string[] | null) => {
      await api.db(await x.token()).rpc('send_notice', { l: lobby, k: kind, b: body, p: payload, t: targets });
    },
    markNotice: async (id: string, what: 'read' | 'claim') => !!(await api.db(await x.token()).rpc('mark_notice', { n: id, what })),
    sessionLog: async (lobby: string) => {
      try {
        return ((await api.db(await x.token()).rpc('session_log_of', { l: lobby })) as LogLine[] | null) ?? [];
      } catch (e) {
        if (e instanceof CloudError && e.status !== 0) return [];
        throw e;
      }
    },
    logSession: async (lobby: string, kind: 'note' | 'capture' | 'battle' | 'roll', body: string) => {
      await api.db(await x.token()).rpc('log_session', { l: lobby, k: kind, b: body });
    },
    rollLog: async (lobby: string) => {
      try {
        return ((await api.db(await x.token()).rpc('roll_log_of', { l: lobby })) as RollLog | null) ?? null;
      } catch (e) {
        // database senza fase11-tiri.sql: niente registro, il resto va avanti
        if (e instanceof CloudError && e.status !== 0) return null;
        throw e;
      }
    },
    logRoll: async (lobby: string, r: NewRoll) => {
      await api.db(await x.token()).rpc('log_roll', { l: lobby, k: r.kind, lab: r.label, who: r.who, md: r.mode, d: r.dice, pool: r.pool, secret: !!r.secret, ask: r.ask ?? null, ...(r.at ? { at: r.at } : {}) });
    },
    setRollResult: async (id: number, res: 'ok' | 'ko' | null) => {
      await api.db(await x.token()).rpc('set_roll_result', { r: id, res });
    },
    askRoll: async (lobby: string, label: string, targets: string[] | null, secret: boolean) => {
      await api.db(await x.token()).rpc('ask_roll', { l: lobby, lab: label, t: targets, secret });
    },
    closeAsk: async (id: number) => {
      await api.db(await x.token()).rpc('close_ask', { a: id });
    },
    startSession: async (lobby: string, wx: string, place: string) => {
      const d = api.db(await x.token());
      await d.rpc('start_session', { l: lobby, wx, place });
      await x.loadLobbies(d);
    },
    pauseSession: async (lobby: string, pause: boolean) => {
      const d = api.db(await x.token());
      await d.rpc('pause_session', { l: lobby, on_pause: pause });
      await x.loadLobbies(d);
    },
    setScene: async (lobby: string, wx: string | null, place: string | null) => {
      const d = api.db(await x.token());
      await d.rpc('set_scene', { l: lobby, wx, place });
      await x.loadLobbies(d);
    },
    setMoment: async (lobby: string, m: string) => {
      const d = api.db(await x.token());
      try {
        await d.rpc('set_moment', { l: lobby, m });
      } catch (e) {
        // database senza la fase 9: il momento non si salva, il resto va avanti
        if (e instanceof CloudError && e.status === 404) throw new Error('Per il momento della giornata serve fase9-master.sql nel database');
        throw e;
      }
      await x.loadLobbies(d);
    },
    endSession: async (lobby: string) => {
      const d = api.db(await x.token());
      await d.rpc('end_session', { l: lobby });
      await x.loadLobbies(d);
    },
    setGmReads: async (lobby: string, on: boolean) => {
      const d = api.db(await x.token());
      await d.rpc('set_gm_reads_private', { l: lobby, on_: on });
      await x.loadLobbies(d);
    },
    refreshRequests: async () => {
      await x.loadRequests(api.db(await x.token()));
    },
    bringTrainer: (lobbyId: string, trainerId: string | null) => x.bring(lobbyId, trainerId),
    leaveLobby: async (id: string) => {
      const d = api.db(await x.token());
      x.leaving.add(id);
      await d.rpc('leave_lobby', { l: id });
      x.bring(id, null);
      await x.loadLobbies(d);
      x.later(0);
    },
    closeLobby: async (id: string) => {
      const d = api.db(await x.token());
      x.leaving.add(id);
      await d.rpc('close_lobby', { l: id });
      x.bring(id, null);
      await x.loadLobbies(d);
      x.later(0);
    },
    kick: async (id: string, user: string) => {
      const d = api.db(await x.token());
      await d.rpc('kick_member', { l: id, u: user });
      await x.loadLobbies(d);
    },
    newCode: async (id: string) => {
      const d = api.db(await x.token());
      const c = (await d.rpc('new_lobby_code', { l: id })) as string;
      await x.loadLobbies(d);
      return c;
    },
    lobbyData: async (id: string) => {
      const d = api.db(await x.token());
      const me = x.me();
      const q = 'select=owner,id,data,updated_at&lobby_id=eq.' + id + '&deleted=is.false&owner=neq.' + me + '&order=updated_at.asc';
      const [trainers, sheets] = (await Promise.all([d.select('trainers', q), d.select('sheets', q)])) as [LobbyRow[], LobbyRow[]];
      return { trainers, sheets };
    },
  };
}
