// Schede e allenatori dei giocatori di una lobby, per il Master: si caricano e si aggiornano in tempo reale
// (raggruppando i cambi di fila). Lo usano la pagina della lobby, la Plancia e il Tavolo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCloud } from './cloud';
import { useTrainer } from './trainer';
import type { Lobby, LobbyRow, RosterEntry } from './cloudTypes';
import { backupPoll, listen, ofLobby } from '../core/realtime';
import { repairTrainer, type Trainer } from '../core/trainer';
import { repairSheet } from '../core/rules';
import type { Sheet } from '../core/types';

export interface LobbyRows {
  trainers: LobbyRow[];
  sheets: LobbyRow[];
}

/** una scheda di un giocatore con chi la possiede */
export interface RemoteMon {
  owner: string;
  trainer: string;
  sheet: Sheet;
  row: LobbyRow;
}

export function useLobbyRows(id: string | null) {
  const cloud = useCloud();
  const { lobbyData, access, refreshLobbies } = cloud;
  const [rows, setRows] = useState<LobbyRows | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    if (!id) return;
    // anche l'elenco dei membri (chi entra, chi esce)
    refreshLobbies().catch(() => {});
    lobbyData(id)
      .then((r) => {
        setRows(r);
        setErr('');
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [id, lobbyData, refreshLobbies]);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setRows(null);
    if (!id) return;
    load();
    let on = false;
    const l = listen(
      'lobby-' + id,
      ofLobby(id),
      access,
      () => {
        if (t.current) clearTimeout(t.current);
        t.current = setTimeout(load, 250);
      },
      (x) => (on = x),
    );
    // riserva: ogni 60 s solo se il tempo reale è giù, altrimenti ogni 5 minuti
    const stop = backupPoll(load, () => on, 60_000);
    return () => {
      l.close();
      stop();
      if (t.current) clearTimeout(t.current);
    };
  }, [id, load, access]);
  return { rows, setRows, err, load };
}

/** allenatori e schede già sistemati (le schede vuote o rotte restano fuori) */
export function useLobbyData(rows: LobbyRows | null) {
  return useMemo(() => {
    const tr = (rows?.trainers ?? []).map((r) => ({ owner: r.owner, t: repairTrainer(r.data) as Trainer, row: r }));
    const mons: RemoteMon[] = [];
    for (const r of rows?.sheets ?? []) {
      const s = repairSheet(r.data as Partial<Sheet>, 0);
      if (s && !s.wild) mons.push({ owner: r.owner, trainer: s.owner ?? '', sheet: s, row: r });
    }
    return { tr, mons };
  }, [rows]);
}

const KEY = 'pokerole-plancia-lobby';
// scelta condivisa tra Plancia, Tavolo e guscio (una sola, salvata sul telefono)
let picked: string | null = null;
let loaded = false;
const ls = new Set<(v: string | null) => void>();
const setPicked = (v: string) => {
  picked = v;
  ls.forEach((f) => f(v));
  AsyncStorage.setItem(KEY, v).catch(() => {});
};

/** la lobby su cui lavora la Plancia: l'ultima scelta, altrimenti la prima dove sono Master */
export function useMasterLobby(): [Lobby | null, (id: string) => void, Lobby[]] {
  const cloud = useCloud();
  const mine = useMemo(() => cloud.lobbies.filter((l) => l.role === 'gm'), [cloud.lobbies]);
  const [pick, setPick] = useState<string | null>(picked);
  useEffect(() => {
    ls.add(setPick);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem(KEY)
        .then((v) => {
          if (v && picked == null) {
            picked = v;
            ls.forEach((f) => f(v));
          }
        })
        .catch(() => {});
    }
    return () => {
      ls.delete(setPick);
    };
  }, []);
  const { master } = useRole();
  // in modalità giocatore la Plancia non c'è: nessuna lobby da Master
  const cur = master ? (mine.find((l) => l.id === pick) ?? mine[0] ?? null) : null;
  return [cur, setPicked, mine];
}

// ---------- Master o giocatore ----------
// Chi è Master in una lobby e giocatore in un'altra sceglie come usare l'app: la scelta vale per telefono e PC
// (una sola, salvata sul dispositivo). Senza lobby da Master si è sempre giocatori.
const RKEY = 'pokerole-ruolo';
let role: 'gm' | 'player' | null = null;
let rLoaded = false;
const rls = new Set<(v: 'gm' | 'player' | null) => void>();
const setRole = (v: 'gm' | 'player') => {
  role = v;
  rls.forEach((f) => f(v));
  AsyncStorage.setItem(RKEY, v).catch(() => {});
};

export function useRole(): { canMaster: boolean; canPlay: boolean; master: boolean; setMaster: (v: boolean) => void } {
  const cloud = useCloud();
  const [r, setR] = useState(role);
  useEffect(() => {
    rls.add(setR);
    if (!rLoaded) {
      rLoaded = true;
      AsyncStorage.getItem(RKEY)
        .then((v) => {
          if ((v === 'gm' || v === 'player') && role == null) setRole(v);
        })
        .catch(() => {});
    }
    return () => {
      rls.delete(setR);
    };
  }, []);
  const canMaster = cloud.lobbies.some((l) => l.role === 'gm');
  const canPlay = cloud.lobbies.some((l) => l.role === 'player');
  return { canMaster, canPlay, master: canMaster && r !== 'player', setMaster: (v) => setRole(v ? 'gm' : 'player') };
}

/** chi c'è nella lobby e con quali allenatori: si ricarica quando cambiano i membri
 *  o quando qualcuno crea, rinomina o sposta un allenatore (tempo reale, con riserva) */
export function useRoster(id: string | null, memberKey: string) {
  const { lobbyRoster, access } = useCloud();
  const [roster, setRoster] = useState<RosterEntry[] | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const load = () =>
      lobbyRoster(id)
        .then((r) => alive && setRoster(r))
        .catch(() => alive && setRoster((x) => x));
    load();
    let on = false;
    const l = listen(
      'roster-' + id,
      ofLobby(id).filter((x) => x.table === 'trainers'),
      access,
      () => {
        if (t.current) clearTimeout(t.current);
        t.current = setTimeout(load, 400);
      },
      (x) => (on = x),
    );
    const stop = backupPoll(load, () => on, 90_000);
    return () => {
      alive = false;
      l.close();
      stop();
      if (t.current) clearTimeout(t.current);
    };
  }, [id, lobbyRoster, access, memberKey]);
  return roster;
}

// ---------- lobby in cui gioco ----------
// Chi gioca in più lobby sceglie quale sta guardando (Lobby, Incontri, barra in alto del PC).
// Scegliendo una lobby si apre anche l'allenatore che ci hai portato, se c'è.
const PKEY = 'pokerole-lobby-giocatore';
let pPicked: string | null = null;
let pLoaded = false;
const pls = new Set<(v: string | null) => void>();
const setPPicked = (v: string) => {
  pPicked = v;
  pls.forEach((f) => f(v));
  AsyncStorage.setItem(PKEY, v).catch(() => {});
};
export function usePlayerLobby(): [Lobby | null, (id: string) => void, Lobby[]] {
  const cloud = useCloud();
  const tr = useTrainer();
  const mine = useMemo(() => cloud.lobbies.filter((l) => l.role !== 'gm'), [cloud.lobbies]);
  const [pick, setPick] = useState<string | null>(pPicked);
  useEffect(() => {
    pls.add(setPick);
    if (!pLoaded) {
      pLoaded = true;
      AsyncStorage.getItem(PKEY)
        .then((v) => {
          if (v && pPicked == null) {
            pPicked = v;
            pls.forEach((f) => f(v));
          }
        })
        .catch(() => {});
    }
    return () => {
      pls.delete(setPick);
    };
  }, []);
  // se apri un allenatore che hai portato in una lobby, quella diventa la lobby in cui giochi
  const tl = tr.t.lobby;
  useEffect(() => {
    if (tl && mine.some((l) => l.id === tl) && tl !== pPicked) setPPicked(tl);
  }, [tl, mine]);
  const cur = mine.find((l) => l.id === pick) ?? mine.find((l) => l.id === tl) ?? mine[0] ?? null;
  const choose = useCallback(
    (id: string) => {
      setPPicked(id);
      const t = tr.list.find((x) => x.lobby === id);
      if (t && t.id !== tr.t.id) tr.select(t.id);
    },
    [tr],
  );
  return [cur, choose, mine];
}
