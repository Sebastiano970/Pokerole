// Misure e pezzi comuni delle pagine per PC (bozze PC / PCG)
import { createContext, useContext, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useColors } from '../../../state/store';
import { F } from '../../../ui/theme';

export const P = { ink: '#13202A', muted: '#4D5C67', line: '#D5E2E8', bg: '#EEF5F8', soft: '#F6FAFC', yellow: '#F2C81E', red: '#D8402B', green: '#3FD483', cyan: '#1BA6CF', body: '#2B3B47' } as const;
export const TOP_H = 64;
export const FOOT_H = 30;
export const RAIL_W = 76;
/** spazio tra le colonne e bordo della pagina */
export const GAP = 14;

/** riquadro bianco arrotondato delle colonne */
export function PcCard({ children, style, dark }: { children?: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  const c = useColors();
  return <View style={[pc.card, { backgroundColor: dark ? P.ink : c.surface }, style]}>{children}</View>;
}

/** etichetta mono maiuscola dei riquadri («ATTRIBUTI», «MOSSE · SOLO CONSULTAZIONE») */
export function Lab({ children, style, color }: { children: ReactNode; style?: StyleProp<TextStyle>; color?: string }) {
  const c = useColors();
  return <Text style={[pc.lab, { color: color ?? c.muted }, style]}>{children}</Text>;
}

/** titolo di colonna («Squadra», «Il gruppo») */
export function ColHead({ title, right }: { title: string; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={pc.colHead}>
      <Text style={[pc.colT, { color: c.ink }]}>{title}</Text>
      {right}
    </View>
  );
}

export const pc = StyleSheet.create({
  page: { flex: 1, flexDirection: 'row', gap: GAP, padding: GAP, minHeight: 0 },
  col: { gap: 8, minHeight: 0 },
  card: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
  lab: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  colHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  colT: { fontFamily: F.display, fontSize: 20 },
  link: { fontFamily: F.monoBold, fontSize: 10, color: '#0E7EA1' },
  mono: { fontFamily: F.mono, fontSize: 10 },
});

/** tasto «/»: ogni pagina registra la sua casella di ricerca (vale solo per la pagina in primo piano) */
export const SlashCtx = createContext<((fn: () => void) => () => void) | null>(null);
export function useSlash(ref: { current: { focus?: () => void } | null }) {
  const reg = useContext(SlashCtx);
  const r = useRef(ref);
  r.current = ref;
  useEffect(() => (reg ? reg(() => r.current.current?.focus?.()) : undefined), [reg]);
}

/** dati della lobby del Master caricati una volta sola per tutte le pagine del PC (un solo collegamento in tempo reale) */
export interface PcLobby {
  rows: import('../../../state/lobbyRows').LobbyRows | null;
  setRows: (r: import('../../../state/lobbyRows').LobbyRows | null) => void;
  load: () => void;
  data: { tr: { owner: string; t: import('../../../core/trainer').Trainer }[]; mons: import('../../../state/lobbyRows').RemoteMon[] };
}
export const PcLobbyCtx = createContext<PcLobby | null>(null);
export const usePcLobby = () => useContext(PcLobbyCtx);

export const ICON_PATHS = {
  team: 'M8 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M16 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M3 20c0-3 2-5 5-5s5 2 5 5 M11 20c0-3 2-5 5-5s5 2 5 5',
  enc: 'M4 20 L12 4 L20 20 M8 14h8',
  lobby: 'M5 12a7 7 0 0 1 14 0 M8 12a4 4 0 0 1 8 0 M12 12v8',
  box: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9',
  trainer: 'M4 6h16v12H4z M8 10h8 M8 14h5',
  bag: 'M7 8V6a5 5 0 0 1 10 0v2 M5 8h14v12H5z M9 13h6',
  dex: 'M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M9 8h6 M9 12h4',
  notes: 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z M9 3v18',
  rules: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14 M20 20l-4-4',
  plancia: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  tavolo: 'M4 6h16v12H4z M8 10h3 M8 14h8 M14 10h2',
  avvisi: 'M3 11l15-6v14L3 13z M7 12v6',
  npc: 'M8 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M2 20c0-3 3-5 6-5s6 2 6 5 M17 8h4 M17 12h4',
  settings:
    'M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3a1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8a1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
} as const;


export const RailIcon = ({ d, color, size = 20 }: { d: string; color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d={d} />
  </Svg>
);

const PLAYER_COLORS = ['#D8402B', '#2E9E62', '#7A4FB5', '#1BA6CF', '#B07A12', '#C9477A', '#5A62C8', '#0B6F8F'];
/** colore di un giocatore (avatar con l'iniziale) */
export const memberColor = (i: number) => PLAYER_COLORS[i % PLAYER_COLORS.length];

/** la pagina è quella in primo piano (le altre restano montate ma nascoste) */
export const PaneShownCtx = createContext(true);
export const usePaneShown = () => useContext(PaneShownCtx);

/* ---------- punti del tutorial: ogni riquadro importante si fa misurare (la luce segue le misure vere dello schermo) ---------- */
type Measure = (cb: (r: { x: number; y: number; w: number; h: number } | null) => void) => void;
const targets = new Map<string, Measure>();
export function measureTarget(id: string): Promise<{ x: number; y: number; w: number; h: number } | null> {
  const m = targets.get(id);
  return new Promise((res) => (m ? m(res) : res(null)));
}
export function TutTarget({ id, children, style }: { id: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const m: Measure = (cb) => {
      const v = ref.current as unknown as { measureInWindow?: (f: (x: number, y: number, w: number, h: number) => void) => void } | null;
      if (!v?.measureInWindow) return cb(null);
      v.measureInWindow((x, y, w, h) => cb(w > 0 && h > 0 ? { x, y, w, h } : null));
    };
    targets.set(id, m);
    return () => {
      if (targets.get(id) === m) targets.delete(id);
    };
  }, [id]);
  return (
    <View ref={ref} style={style} collapsable={false}>
      {children}
    </View>
  );
}
