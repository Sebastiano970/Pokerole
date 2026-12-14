// Manda i tiri fatti nell'app al Registro tiri della lobby (bozza Y2), solo se c'è una sessione aperta.
// Senza rete il tiro resta in coda sul telefono (con l'ora vera) e parte da solo quando la rete torna.
// Senza account, senza lobby o con il database senza fase11-tiri.sql non succede niente.
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCloud } from './cloud';
import { useTrainer } from './trainer';
import type { NewRoll } from './cloudTypes';
import { CloudError } from '../core/cloud';

type Report = Omit<NewRoll, 'who'> & { who?: string };
export interface QueuedRoll {
  lobby: string;
  roll: NewRoll;
}

const KEY = 'pokerole-tiri-coda';
const MAX = 60;
let queue: QueuedRoll[] = [];
let loaded = false;
const subs = new Set<(q: QueuedRoll[]) => void>();
const save = () => {
  subs.forEach((f) => f(queue));
  AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => {});
};
async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    if (Array.isArray(v)) queue = [...v.filter((x) => x && typeof x.lobby === 'string' && x.roll), ...queue].slice(-MAX);
    subs.forEach((f) => f(queue));
  } catch {
    // coda illeggibile: si riparte vuota
  }
}
const isNet = (e: unknown) => !(e instanceof CloudError) || e.status === 0;

/** i tiri in attesa di rete (per la pagina Connessione) */
export function useRollQueue() {
  const [q, setQ] = useState(queue);
  useEffect(() => {
    subs.add(setQ);
    load();
    return () => {
      subs.delete(setQ);
    };
  }, []);
  return q;
}

/** manda la coda quando c'è rete: va montato una volta sola (SystemHost) */
export function useRollQueueFlush() {
  const cloud = useCloud();
  const q = useRollQueue();
  const on = !!cloud.user && cloud.net;
  useEffect(() => {
    if (!on || !q.length) return;
    let stop = false;
    (async () => {
      while (!stop && queue.length) {
        const x = queue[0];
        try {
          await cloud.logRoll(x.lobby, x.roll);
        } catch (e) {
          // ancora senza rete: si riprova più tardi; altri errori (lobby chiusa, database vecchio): il tiro si scarta
          if (isNet(e)) return;
        }
        queue = queue.slice(1);
        save();
      }
    })();
    return () => {
      stop = true;
    };
  }, [on, q.length, cloud]);
}

function send(cloud: ReturnType<typeof useCloud>, lobby: string, roll: NewRoll) {
  const queued = () => {
    queue = [...queue, { lobby, roll: { ...roll, at: roll.at ?? new Date().toISOString() } }].slice(-MAX);
    save();
  };
  if (!cloud.net) return queued();
  cloud.logRoll(lobby, roll).catch((e) => {
    if (isNet(e)) queued();
  });
}

/** la lobby dove si gioca adesso: quella dell'allenatore, se ha una sessione aperta */
export function usePlayLobby(trainerId?: string) {
  const cloud = useCloud();
  const tr = useTrainer();
  const t = (trainerId && tr.list.find((x) => x.id === trainerId)) || tr.t;
  const l = cloud.lobbies.find((x) => x.id === t.lobby) ?? null;
  return { lobby: l && l.session.active ? l : null, who: t.name || cloud.nickname || 'Allenatore' };
}

/** funzione che registra un tiro; `trainerId` = l'allenatore della scheda (se diverso da quello attivo) */
export function useRollReport(trainerId?: string) {
  const cloud = useCloud();
  const { lobby, who } = usePlayLobby(trainerId);
  const id = lobby?.id ?? null;
  return useCallback(
    (r: Report) => {
      if (!id) return;
      send(cloud, id, { ...r, who: r.who ?? who });
    },
    [cloud, id, who],
  );
}

/** come useRollReport, ma per una lobby precisa (lotta, Plancia) */
export function useLobbyRoll(lobbyId: string | null | undefined, who: string) {
  const cloud = useCloud();
  const l = cloud.lobbies.find((x) => x.id === lobbyId);
  const id = l && l.session.active ? l.id : null;
  return useCallback(
    (r: Report) => {
      if (!id) return;
      send(cloud, id, { ...r, who: r.who ?? who });
    },
    [cloud, id, who],
  );
}
