// Quanti avvisi «da fare» ha il giocatore (tiri chiesti senza risposta + ricompense da ritirare), lobby per lobby.
// Serve al numero rosso sulla Lobby dell'Hub. Si aggiorna in tempo reale (avvisi e registro tiri), senza ricariche a tempo in più.
import { useEffect, useSyncExternalStore } from 'react';
import { useCloud } from './cloud';
import { useLobbyFeed } from './lobbyFeed';
import { useRollLog } from '../screens/lobby/RollLogScreen';

const counts: Record<string, number> = {};
let total = 0;
const subs = new Set<() => void>();
function set(lobby: string, n: number) {
  if (counts[lobby] === n) return;
  counts[lobby] = n;
  total = Object.values(counts).reduce((a, b) => a + b, 0);
  subs.forEach((f) => f());
}
export const useNoticeTodo = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => total,
  );

function Watch({ id }: { id: string }) {
  const cloud = useCloud();
  const { feed } = useLobbyFeed(id);
  const { log } = useRollLog(id);
  const me = cloud.user?.id ?? '';
  const n = feed.filter((x) => x.kind === 'reward' && !x.claimed).length + (log?.asks ?? []).filter((a) => a.open && !(log?.rolls ?? []).some((r) => r.ask_id === a.id && r.user_id === me)).length;
  useEffect(() => set(id, n), [id, n]);
  useEffect(() => () => set(id, 0), [id]);
  return null;
}

/** da montare una volta (Hub): guarda le lobby dove sei giocatore */
export function NoticeTodoWatch() {
  const cloud = useCloud();
  if (!cloud.user) return null;
  return (
    <>
      {cloud.lobbies
        .filter((l) => l.role === 'player')
        .map((l) => (
          <Watch key={l.id} id={l.id} />
        ))}
    </>
  );
}
