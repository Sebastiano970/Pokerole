// Avvisi di una lobby in tempo reale: si ricaricano quando il Master manda qualcosa (o apre/chiude la sessione)
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCloud } from './store';
import type { Notice } from './cloudTypes';
import { backupPoll, listen } from '../core/realtime';

export function useLobbyFeed(lobby: string | undefined) {
  const cloud = useCloud();
  const C = useRef(cloud);
  C.current = cloud;
  const [feed, setFeed] = useState<Notice[]>([]);
  const [ready, setReady] = useState(false);
  const reload = useCallback(async () => {
    if (!lobby || !C.current.user) return;
    try {
      setFeed(await C.current.lobbyFeed(lobby));
      setReady(true);
    } catch {
      /* senza rete: si riprova al prossimo avviso o tra un minuto */
    }
  }, [lobby]);
  useEffect(() => {
    if (!lobby || !cloud.user) return;
    reload();
    let t: ReturnType<typeof setTimeout> | null = null;
    let on = false;
    const l = listen(
      'avvisi-' + lobby,
      [{ table: 'lobby_notices', filter: 'lobby_id=eq.' + lobby }],
      () => C.current.access(),
      () => {
        if (t) clearTimeout(t);
        t = setTimeout(() => {
          reload();
          // inizio e fine sessione cambiano anche la lobby
          C.current.refreshLobbies().catch(() => {});
        }, 200);
      },
      (x) => {
        on = x;
        if (x) reload();
      },
    );
    // riserva: ogni 60 s solo se il tempo reale è giù, altrimenti ogni 5 minuti
    const stop = backupPoll(reload, () => on, 60_000);
    return () => {
      l.close();
      stop();
      if (t) clearTimeout(t);
    };
  }, [lobby, cloud.user, reload]);
  return { feed, ready, reload };
}
