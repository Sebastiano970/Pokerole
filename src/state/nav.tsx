// Navigazione: quattro sezioni principali (Pokémon, allenatore, Pokédex, selvatici) e una pila di pagine sopra
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, useWindowDimensions } from 'react-native';
import { DESK_MIN, PHONE_DEVICE } from '../ui/area';

export type Tab = 'mine' | 'trainer' | 'pokedex' | 'wild';
export type RouteBody =
  | { name: 'sheet'; id: string; sec?: 'moves' | 'main' | 'dice' }
  | { name: 'poke'; i: number; mine?: boolean }
  | { name: 'move'; i: number }
  | { name: 'abil'; i: number }
  | { name: 'lobby'; id: string }
  /** lobby vista da un giocatore */
  | { name: 'plobby'; id: string }
  /** schede di un giocatore aperte dal Master */
  | { name: 'rsheet'; id: string; owner: string; trainer: string; lobby: string; player: string }
  | { name: 'rtrainer'; id: string; owner: string; lobby: string; player: string }
  /** Studio della tessera dell'allenatore attivo */
  | { name: 'studio' }
  /** chat della lobby */
  | { name: 'chat'; id: string }
  /** Impostazioni (pagina completa) */
  | { name: 'settings' }
  /** Plancia e Tavolo del Master (su PC: pagina completa) */
  | { name: 'plancia' }
  | { name: 'tavolo' }
  | { name: 'incontri' }
  | { name: 'npc' }
  /** Registro tiri della sessione (bozza Y2) */
  | { name: 'rolls'; id: string }
  /** Connessione: stato del cloud e coda (bozza O1) */
  | { name: 'net' }
  /** Avvisi del giocatore (bozza L6) */
  | { name: 'notices'; id: string };
export type Anim = 'up' | 'left' | 'right' | 'fade';
export type Route = RouteBody & { key: string; anim: Anim };

interface Nav {
  tab: Tab;
  stack: Route[];
  setTab: (t: Tab) => void;
  push: (r: RouteBody, anim?: Anim) => void;
  /** sostituisce la pagina in cima (es. scheda successiva) */
  replace: (r: RouteBody, anim?: Anim) => void;
  pop: () => void;
  popAll: () => void;
  /** chiamato dalla pagina quando l'animazione di uscita è finita */
  removed: (key: string) => void;
  closing: Record<string, boolean>;
  /** impaginazione per PC: le pagine si aprono nel pannello a destra invece che sopra a tutto */
  desk: boolean;
  /** pagina aperta nel pannello della sezione attuale (solo PC), con la sua cronologia */
  pane: Route | null;
  paneDepth: number;
  /** su PC: altre schede aperte accanto a quella principale (sezione attuale) */
  side: Route[];
  openBeside: (r: RouteBody) => void;
  closeSide: (key: string) => void;
  /** porta una scheda affiancata al posto di quella principale */
  promote: (key: string) => void;
  /** su PC: il tocco arriva dal pannello di destra (true) o dall'elenco (false) */
  markFrom: (pane: boolean) => void;
  /** registra un gestore per il tasto indietro (modali aperte) */
  onBack: (fn: () => boolean) => () => void;
}

const Ctx = createContext<Nav | null>(null);
let seq = 0;
const mkKey = () => 'r' + ++seq;

/** dentro il guscio del telefono ogni app ha la sua pila: il tasto Indietro lo gestisce il guscio */
export interface ShellLink {
  /** registra la funzione «indietro» di questa app (true = gestito) */
  register: (fn: () => boolean) => () => void;
  /** dalla prima schermata dell'app: torna all'Hub */
  toHub: () => void;
}

export function NavProvider({ children, shell }: { children: React.ReactNode; shell?: ShellLink }) {
  const [tab, setTabS] = useState<Tab>('mine');
  const [stack, setStack] = useState<Route[]>([]);
  const [closing, setClosing] = useState<Record<string, boolean>>({});
  const { width } = useWindowDimensions();
  const desk = !shell && width >= DESK_MIN && !PHONE_DEVICE;
  // su PC ogni sezione ha il suo pannello: cambiando sezione e tornando indietro ritrovi la pagina che avevi aperto
  const [panes, setPanes] = useState<Record<Tab, Route[]>>({ mine: [], trainer: [], pokedex: [], wild: [] });
  const [sides, setSides] = useState<Record<Tab, Route[]>>({ mine: [], trainer: [], pokedex: [], wild: [] });
  const sameAs = (a: RouteBody, b: RouteBody) => a.name === b.name && ('id' in a ? a.id === (b as { id?: string }).id : (a as { i: number }).i === (b as { i?: number }).i);
  const dk = useRef(desk);
  dk.current = desk;
  const backFns = useRef<(() => boolean)[]>([]);
  const st = useRef({ tab, stack, closing, fromPane: false });
  st.current = { tab, stack, closing, fromPane: st.current?.fromPane ?? false };

  const pop = useCallback(() => {
    const live = st.current.stack.filter((r) => !st.current.closing[r.key]);
    const top = live[live.length - 1];
    if (top) setClosing((c) => ({ ...c, [top.key]: true }));
  }, []);

  // cambiando impaginazione la pagina aperta resta aperta: dal pannello del PC passa sopra la home del telefono e viceversa
  const prevDesk = useRef(desk);
  useEffect(() => {
    if (prevDesk.current === desk) return;
    prevDesk.current = desk;
    if (desk) {
      const live = st.current.stack.filter((r) => !st.current.closing[r.key]);
      const top = live[live.length - 1];
      setStack([]);
      setClosing({});
      if (top) setPanes((p) => ({ ...p, [st.current.tab]: [{ ...top, anim: 'fade' }] }));
    } else {
      setPanes((p) => {
        const h = p[st.current.tab];
        if (h.length) setStack(h.map((r) => ({ ...r, anim: 'fade' as Anim })));
        return { mine: [], trainer: [], pokedex: [], wild: [] };
      });
    }
  }, [desk]);

  /** su PC: una scheda o un Pokémon scelto dall'elenco ricomincia la cronologia del pannello; i collegamenti dentro la pagina la allungano */
  const paneOp = (fn: (h: Route[]) => Route[]) => setPanes((p) => ({ ...p, [st.current.tab]: fn(p[st.current.tab]) }));
  const nav = useMemo<Nav>(
    () => ({
      tab, stack, closing, desk,
      pane: desk ? (panes[tab][panes[tab].length - 1] ?? null) : null,
      paneDepth: panes[tab].length,
      side: desk ? sides[tab] : [],
      openBeside: (r) => {
        const t = st.current.tab;
        setPanes((p) => {
          const main = p[t][p[t].length - 1];
          if (!main) return { ...p, [t]: [{ ...r, key: mkKey(), anim: 'fade' } as Route] };
          if (sameAs(main, r)) return p;
          setSides((sd) => (sd[t].some((x) => sameAs(x, r)) ? sd : { ...sd, [t]: [...sd[t], { ...r, key: mkKey(), anim: 'fade' } as Route].slice(-2) }));
          return p;
        });
      },
      closeSide: (key) => setSides((sd) => ({ ...sd, [st.current.tab]: sd[st.current.tab].filter((x) => x.key !== key) })),
      promote: (key) => {
        const t = st.current.tab;
        setSides((sd) => {
          const r = sd[t].find((x) => x.key === key);
          if (!r) return sd;
          let rest = sd[t].filter((x) => x.key !== key);
          setPanes((p) => {
            const main = p[t][p[t].length - 1];
            if (main) rest = [...rest, main];
            return { ...p, [t]: [r] };
          });
          return { ...sd, [t]: rest };
        });
      },
      setTab: (t) => setTabS(t),
      markFrom: (f) => {
        st.current.fromPane = f;
      },
      push: (r, anim = 'up') => {
        if (dk.current) {
          const root = (st.current.tab === 'mine' && r.name === 'sheet') || (st.current.tab === 'pokedex' && r.name === 'poke' && !st.current.fromPane);
          return paneOp((h) => (root ? [] : h).concat({ ...r, key: mkKey(), anim: 'fade' } as Route));
        }
        setStack((s) => [...s, { ...r, key: mkKey(), anim } as Route]);
      },
      replace: (r, anim = 'left') => {
        if (dk.current) return paneOp((h) => h.slice(0, -1).concat({ ...r, key: mkKey(), anim: 'fade' } as Route));
        const live = st.current.stack.filter((x) => !st.current.closing[x.key]);
        const top = live[live.length - 1];
        const next = { ...r, key: mkKey(), anim } as Route;
        setStack((s) => [...s, next]);
        // la vecchia pagina resta sotto finché la nuova non è entrata
        if (top) setTimeout(() => setStack((z) => z.filter((x) => x.key !== top.key)), 420);
      },
      pop: () => (dk.current ? paneOp((h) => h.slice(0, -1)) : pop()),
      popAll: () => (dk.current ? paneOp(() => []) : setClosing(() => Object.fromEntries(st.current.stack.map((r) => [r.key, true])))),
      removed: (key) => {
        setStack((s) => s.filter((r) => r.key !== key));
        setClosing((c) => {
          const n = { ...c };
          delete n[key];
          return n;
        });
      },
      onBack: (fn) => {
        backFns.current.push(fn);
        return () => {
          backFns.current = backFns.current.filter((f) => f !== fn);
        };
      },
    }),
    [tab, stack, closing, pop, desk, panes, sides],
  );

  const back = useCallback(() => {
    for (let i = backFns.current.length - 1; i >= 0; i--) if (backFns.current[i]()) return true;
    const live = st.current.stack.filter((r) => !st.current.closing[r.key]);
    if (live.length) {
      pop();
      return true;
    }
    if (shell) {
      shell.toHub();
      return true;
    }
    if (st.current.tab !== 'mine') {
      setTabS('mine');
      return true;
    }
    return false;
  }, [pop, shell]);

  useEffect(() => {
    if (shell) return shell.register(back);
    const sub = BackHandler.addEventListener('hardwareBackPress', back);
    return () => sub.remove();
  }, [back, shell]);

  return <Ctx.Provider value={nav}>{children}</Ctx.Provider>;
}

const PopCtx = createContext<(() => void) | null>(null);
/** dentro una scheda affiancata, "indietro" chiude quel pannello invece della pagina principale */
export function PopScope({ pop, children }: { pop: () => void; children: React.ReactNode }) {
  return <PopCtx.Provider value={pop}>{children}</PopCtx.Provider>;
}

export function useNav(): Nav {
  const n = useContext(Ctx);
  const o = useContext(PopCtx);
  if (!n) throw new Error('NavProvider mancante');
  return useMemo(() => (o ? { ...n, pop: o } : n), [n, o]);
}

/** chiude una modale con il tasto indietro di Android finché è aperta */
export function useBackClose(open: boolean, close: () => void) {
  const { onBack } = useNav();
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (!open) return;
    return onBack(() => {
      ref.current();
      return true;
    });
  }, [open, onBack]);
}
