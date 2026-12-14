// Motore Skia delle decorazioni (solo app). Le decorazioni della tessera e degli anelli sono scritte una volta sola con
// FxView / FxSvg (fxPrim.tsx): nel sito diventano Animated.View e Svg, qui diventano gruppi e disegni di un'unica tela
// Skia. Gli SVG fermi si «registrano» una volta in una Picture (si ridisegna solo la registrazione); opacità e
// trasformazioni animate le calcola un solo orologio sul thread grafico (Reanimated), con gli stessi tempi di prima.
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { BlurMask, Canvas, createPicture, Group, Picture, RoundedRect, Skia, rect, vec, type Transforms3d } from '@shopify/react-native-skia';
import { cancelAnimation, Easing, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { Circle, ClipPath, Defs, Ellipse, G, Line, LinearGradient, Path, Polygon, Polyline, RadialGradient, Rect, Stop } from 'react-native-svg';
import { FxVal, SkiaModeCtx, type FxNode } from './fxkit';
import { svgSer } from './svgSer';

export const FX_SKIA = true;

/** orologio in ms che ricomincia ogni 10 minuti (il salto non si nota) */
const PERIOD = 600000;
const ClockCtx = createContext<SharedValue<number> | null>(null);
/** ritagli per «si vede» / «non si vede» (opacità 0) */
const ALL = rect(-10000, -10000, 20000, 20000);
const NONE = rect(0, 0, 0, 0);

function useClockMs(run: boolean): SharedValue<number> {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!run) {
      cancelAnimation(t);
      return;
    }
    t.value = withTiming(PERIOD, { duration: Math.max(1, PERIOD - t.value), easing: Easing.linear }, (done) => {
      if (!done) return;
      t.value = 0;
      t.value = withRepeat(withTiming(PERIOD, { duration: PERIOD, easing: Easing.linear }), -1, false);
    });
    return () => cancelAnimation(t);
  }, [run, t]);
  return t;
}

/** la tela: tutte le decorazioni dentro si disegnano qui (i contesti non attraversano la tela: li rimettiamo dentro) */
export function SkiaFxHost({ w, h, run, children, style }: { w: number; h: number; run: boolean; children: ReactNode; style?: object }) {
  const t = useClockMs(run);
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: w, height: h }, style]}>
      <Canvas style={{ width: w, height: h }}>
        <SkiaModeCtx.Provider value={true}>
          <ClockCtx.Provider value={t}>{children}</ClockCtx.Provider>
        </SkiaModeCtx.Provider>
      </Canvas>
    </View>
  );
}

/* ---------- calcolo dei valori sul thread grafico ---------- */
function bez(x: number, e: number[]) {
  'worklet';
  const [x1, y1, x2, y2] = e;
  if (x1 === 0 && y1 === 0 && x2 === 1 && y2 === 1) return x;
  // trova t con x(t) = x (bisezione), poi y(t)
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 14; i++) {
    const cx = 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
    if (cx < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
}
function evalFx(n0: FxNode, time: number): number {
  'worklet';
  // catena di interpolazioni fino al ciclo di base (senza ricorsione: più sicuro sul thread grafico)
  const chain: FxNode[] = [];
  let n = n0;
  while (n.k === 'interp') {
    chain.push(n);
    n = n.p;
  }
  let x = n.init;
  const l = time % n.per;
  let done = false;
  for (let i = 0; i < n.segs.length && !done; i++) {
    const s = n.segs[i];
    if (l < s[0]) done = true;
    else if (l < s[1]) {
      x = s[2] + (s[3] - s[2]) * bez((l - s[0]) / (s[1] - s[0]), s[4]);
      done = true;
    } else x = s[3];
  }
  for (let c = chain.length - 1; c >= 0; c--) {
    const q = chain[c];
    if (q.k !== 'interp') continue;
    const a = q.inR;
    const b = q.outR;
    const m = a.length;
    if (x <= a[0]) x = q.clamp || m < 2 ? b[0] : b[0] + ((b[1] - b[0]) * (x - a[0])) / (a[1] - a[0] || 1);
    else if (x >= a[m - 1]) x = q.clamp || m < 2 ? b[m - 1] : b[m - 1] + ((b[m - 1] - b[m - 2]) * (x - a[m - 1])) / (a[m - 1] - a[m - 2] || 1);
    else {
      for (let k = 1; k < m; k++) {
        if (x <= a[k]) {
          x = b[k - 1] + (b[k] - b[k - 1]) * ((x - a[k - 1]) / (a[k] - a[k - 1] || 1));
          break;
        }
      }
    }
  }
  return x;
}

/* ---------- valori: numero fisso, Animated.Value fermo, o FxVal ---------- */
type Num = { c: number } | { n: FxNode };
const deg = (v: string) => (v.endsWith('rad') ? parseFloat(v) : (parseFloat(v) * Math.PI) / 180);
function num(v: unknown, angle = false): Num | null {
  if (v == null) return null;
  if (v instanceof FxVal) return { n: v.n };
  if (typeof v === 'number') return { c: v };
  if (typeof v === 'string') return { c: angle ? deg(v) : parseFloat(v) };
  const g = (v as { __getValue?: () => unknown }).__getValue;
  if (typeof g === 'function') return num(g.call(v), angle);
  return null;
}
const pct = (s: unknown, size: number, dflt: number) => (typeof s === 'string' && s.endsWith('%') ? (parseFloat(s) / 100) * size : typeof s === 'number' ? s : dflt);

type TItem = [string, Num];
function useFxStyle(style: unknown) {
  const s = (StyleSheet.flatten(style as object) || {}) as Record<string, unknown>;
  const w = typeof s.width === 'number' ? s.width : 0;
  const h = typeof s.height === 'number' ? s.height : 0;
  const left = typeof s.left === 'number' ? s.left : 0;
  const top = typeof s.top === 'number' ? s.top : 0;
  const op = num(s.opacity) ?? { c: 1 };
  const tr: TItem[] = [];
  for (const it of (s.transform as Record<string, unknown>[] | undefined) ?? []) {
    const k = Object.keys(it)[0];
    const v = num(it[k], k.startsWith('rotate') || k.startsWith('skew'));
    if (!v) continue;
    tr.push([k === 'rotateZ' ? 'rotate' : k, v]);
  }
  const [ox, oy] = typeof s.transformOrigin === 'string' ? s.transformOrigin.split(' ') : [];
  const origin = vec(pct(ox, w, w / 2), pct(oy, h, h / 2));
  return { s, w, h, left, top, op, tr, origin };
}

/** FxView dentro Skia: un gruppo con posizione, trasformazioni, opacità, ritaglio, fondo e alone */
export function SkFxView({ style, children }: { style?: unknown; children?: ReactNode }) {
  const t = useContext(ClockCtx);
  const z = useFxStyle(style);
  const opN = z.op;
  const trN = z.tr;
  const opacity = useDerivedValue(() => {
    if ('c' in opN) return opN.c;
    return evalFx(opN.n, t ? t.value : 0);
  });
  const transform = useDerivedValue(() => {
    const out: Record<string, number>[] = [];
    for (let i = 0; i < trN.length; i++) {
      const v = trN[i][1];
      const x = 'c' in v ? v.c : evalFx(v.n, t ? t.value : 0);
      out.push({ [trN[i][0]]: x });
    }
    return out as unknown as Transforms3d;
  });
  // ATTENZIONE: in Skia l'opacità di un gruppo non arriva ai disegni registrati (Picture / SVG): li disegna sempre pieni.
  // Per questo un'opacità animata (o minore di 1) passa da un livello (saveLayer) con la sua trasparenza; quando è
  // a 0 il livello si salta del tutto (ritaglio vuoto), così i lampi spenti non costano niente.
  const layered = !('c' in opN) || opN.c < 1;
  const layer = useDerivedValue(() => {
    const p = Skia.Paint();
    p.setAlphaf(Math.max(0, Math.min(1, opacity.value)));
    return p;
  });
  const vis = useDerivedValue(() => (opacity.value > 0.003 ? ALL : NONE));
  const bg = typeof z.s.backgroundColor === 'string' ? z.s.backgroundColor : null;
  const r = typeof z.s.borderRadius === 'number' ? z.s.borderRadius : 0;
  const glow = bg && typeof z.s.shadowOpacity === 'number' && z.s.shadowOpacity > 0 ? { c: (z.s.shadowColor as string) || bg, b: (typeof z.s.shadowRadius === 'number' ? z.s.shadowRadius : 4) / 2 } : null;
  const clip = z.s.overflow === 'hidden' && z.w && z.h ? rect(0, 0, z.w, z.h) : undefined;
  const body = (
    <>
      {glow ? (
        <RoundedRect x={0} y={0} width={z.w} height={z.h} r={r} color={glow.c}>
          <BlurMask blur={glow.b} style="normal" />
        </RoundedRect>
      ) : null}
      {bg ? <RoundedRect x={0} y={0} width={z.w} height={z.h} r={r} color={bg} /> : null}
      {children}
    </>
  );
  return (
    <Group transform={[{ translateX: z.left }, { translateY: z.top }]}>
      <Group origin={z.origin} transform={trN.length ? transform : undefined} clip={clip}>
        {layered ? (
          <Group clip={vis}>
            <Group layer={layer}>{body}</Group>
          </Group>
        ) : (
          body
        )}
      </Group>
    </Group>
  );
}

/* ---------- SVG fermi: da elementi react-native-svg a testo SVG, poi registrati in una Picture ---------- */
const TAG = new Map<unknown, string>([
  [Path, 'path'],
  [Circle, 'circle'],
  [Ellipse, 'ellipse'],
  [G, 'g'],
  [Rect, 'rect'],
  [Defs, 'defs'],
  [LinearGradient, 'linearGradient'],
  [RadialGradient, 'radialGradient'],
  [Stop, 'stop'],
  [Line, 'line'],
  [Polygon, 'polygon'],
  [Polyline, 'polyline'],
  [ClipPath, 'clipPath'],
]);
const ser = (node: unknown) => svgSer(node, TAG);

/** FxSvg dentro Skia: lo stesso disegno, registrato una volta sola */
export function SkFxSvg({ width, height, viewBox, style, children }: { width: number; height: number; viewBox?: string; style?: unknown; children?: ReactNode }) {
  const body = ser(children);
  const s = (StyleSheet.flatten(style as object) || {}) as Record<string, unknown>;
  const x = typeof s.left === 'number' ? s.left : 0;
  const y = typeof s.top === 'number' ? s.top : 0;
  const pic = useMemo(() => {
    const src = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '"' + (viewBox ? ' viewBox="' + viewBox + '"' : '') + '>' + body + '</svg>';
    const svg = Skia.SVG.MakeFromString(src);
    if (!svg) return null;
    return createPicture((c) => c.drawSvg(svg, width, height), rect(0, 0, width, height));
  }, [body, width, height, viewBox]);
  if (!pic) return null;
  return (
    <Group transform={[{ translateX: x }, { translateY: y }]}>
      <Picture picture={pic} />
    </Group>
  );
}
