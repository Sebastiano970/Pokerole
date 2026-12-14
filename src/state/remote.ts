// Modifica a distanza: il Master apre le schede di un giocatore della sua lobby con le stesse schermate.
// Quando questo contesto c'è, le schermate nascondono i comandi che non hanno senso a distanza
// (eliminare, creare schede nuove, cambiare allenatore, foto).
import { createContext, useContext } from 'react';
import type { RouteBody } from './nav';

export interface Remote {
  lobby: string;
  /** utente proprietario delle schede */
  owner: string;
  /** nome del giocatore (per i messaggi) */
  player: string;
  /** allenatore del giocatore */
  trainer: string;
}
export const RemoteCtx = createContext<Remote | null>(null);
export const useRemote = () => useContext(RemoteCtx);

/** pagina di una scheda: quella normale, oppure quella del giocatore se siamo in modifica a distanza */
export function sheetRoute(r: Remote | null, id: string): RouteBody {
  return r ? { name: 'rsheet', id, owner: r.owner, trainer: r.trainer, lobby: r.lobby, player: r.player } : { name: 'sheet', id };
}
