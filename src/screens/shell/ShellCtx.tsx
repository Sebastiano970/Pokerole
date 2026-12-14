// Guscio del telefono: quale app è aperta, le app recenti, Strumenti e Recenti, ingressi e uscite
import { createContext, useContext } from 'react';
import type { RouteBody } from '../../state/nav';
import type { AppId } from './apps';
import type { RotoMood } from '../../ui/Roto';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ShellApi {
  /** app in primo piano (null = Hub) */
  cur: AppId | null;
  /** app tenute in memoria, la più recente per prima (massimo 5) */
  recents: AppId[];
  /** apre un'app con il suo ingresso; `route` = pagina da aprire subito dentro l'app */
  open: (id: AppId, route?: RouteBody) => void;
  /** torna all'Hub con l'uscita «Torna nella tessera» */
  toHub: () => void;
  /** ogni app registra il suo «indietro» (fogli aperti, pagine della pila) */
  registerBack: (id: AppId, fn: () => boolean) => () => void;
  /** tasto Indietro della barra (e di Android) */
  back: () => void;
  /** passa a un'app recente senza ingresso (da Recenti) */
  resume: (id: AppId) => void;
  close: (id: AppId) => void;
  closeAll: () => void;
  /** l'Hub fa un rimbalzo (tasto Hub premuto nell'Hub) */
  bounce: number;
  /** tessera che rimbalza dopo un'uscita */
  pop: { id: AppId; n: number } | null;
  /** le tessere dell'Hub si registrano per l'uscita e l'ingresso */
  registerTile: (id: AppId, measure: (cb: (r: Rect) => void) => void) => () => void;
  /** pagina da aprire appena l'app è pronta */
  takeRoute: (id: AppId) => RouteBody | null;
  /** cambia quando c'è una pagina nuova da aprire */
  routeTick: number;
  tools: boolean;
  setTools: (v: boolean) => void;
  recentsOpen: boolean;
  setRecentsOpen: (v: boolean) => void;
  /** foglio di Roto */
  roto: boolean;
  setRoto: (v: boolean) => void;
  /** Roto ha qualcosa di nuovo da dire (puntino rosso) */
  rotoNews: boolean;
  /** collegati al cloud (Roto sveglio) */
  online: boolean;
  /** espressione di Roto: dorme senza rete, avviso se la sincronizzazione ha un errore, curioso con Strumenti aperto */
  rotoMood: RotoMood;
  /** altezza della barra di sistema (compresa la zona sicura) */
  barH: number;
  /** app che sta facendo ora il suo ingresso (il contenuto aspetta la fine, come nelle bozze) */
  entering?: AppId | null;
}

export const ShellCtx = createContext<ShellApi | null>(null);

export function useShell(): ShellApi {
  const v = useContext(ShellCtx);
  if (!v) throw new Error('Shell mancante');
  return v;
}

/** fuori dal guscio (PC): null */
export const useShellMaybe = () => useContext(ShellCtx);
