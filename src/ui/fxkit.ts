// Attrezzi comuni per le decorazioni animate di tessera e ritratto: cicli col driver nativo, numeri a caso ripetibili,
// pennellate a inchiostro credibili (tante setole che si assottigliano e si spezzano verso la fine, come un pennello asciutto).
import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Animated, Easing } from 'react-native';

/** tutte le animazioni delle bozze sono rallentate di 1,7 */
export const SLOW = 1.7;

/*
 * Pausa delle animazioni in ciclo (anelli, decorazioni, Roto, tasto Poké Ball) mentre è aperto un editor a tutto schermo:
 * sul telefono tante animazioni dietro rubano fotogrammi e il trascinamento della foto va a scatti.
 */
let fxPausedN = 0;
const fxSubs = new Set<() => void>();
export function pauseFx(on: boolean) {
  fxPausedN = Math.max(0, fxPausedN + (on ? 1 : -1));
  fxSubs.forEach((f) => f());
}
/** «questa parte non si vede» (un'app nascosta dietro un'altra, l'Hub coperto da un'app): i cicli si fermano */
export const FxHiddenCtx = createContext(false);
export function useFxPaused() {
  const hidden = useContext(FxHiddenCtx);
  const paused = useSyncExternalStore(
    (f) => {
      fxSubs.add(f);
      return () => fxSubs.delete(f);
    },
    () => fxPausedN > 0,
    () => false,
  );
  return paused || hidden;
}

/*
 * Modalità Skia (solo app): dentro una tela Skia le decorazioni non usano Animated ma descrivono i loro cicli
 * (FxVal: segmenti di tempo + interpolazioni). Un solo orologio sul thread grafico li calcola tutti.
 * Fuori da Skia (sito, o parti normali) i cicli restano quelli di Animated col driver nativo.
 */
export const SkiaModeCtx = createContext(false);
/** easing come cubic-bezier [x1, y1, x2, y2] */
export type Bez = [number, number, number, number];
export const LIN: Bez = [0, 0, 1, 1];
export const IO: Bez = [0.42, 0, 0.58, 1];
export type FxSeg = [number, number, number, number, Bez]; // da t0 a t1 (ms nel ciclo), da «from» a «to»
export type FxNode = { k: 'seg'; per: number; init: number; segs: FxSeg[] } | { k: 'interp'; p: FxNode; inR: number[]; outR: number[]; clamp: boolean };
/** valore animato descritto (al posto di Animated.Value dentro Skia): si può interpolare come quello vero */
export class FxVal {
  n: FxNode;
  constructor(n: FxNode) {
    this.n = n;
  }
  interpolate(c: { inputRange: number[]; outputRange: (number | string)[]; extrapolate?: string; extrapolateLeft?: string; extrapolateRight?: string }) {
    // gradi e radianti diventano numeri in radianti (Skia ruota in radianti)
    const outR = c.outputRange.map((v) => (typeof v === 'number' ? v : v.endsWith('rad') ? parseFloat(v) : v.endsWith('deg') ? (parseFloat(v) * Math.PI) / 180 : parseFloat(v)));
    return new FxVal({ k: 'interp', p: this.n, inR: c.inputRange, outR, clamp: c.extrapolate === 'clamp' || c.extrapolateRight === 'clamp' });
  }
}
export const fxSeg = (per: number, init: number, segs: FxSeg[]) => new FxVal({ k: 'seg', per, init, segs });
const loopNode = (ms: number, delay: number) => fxSeg(delay + ms, 0, [[delay, delay + ms, 0, 1, LIN]]);
const backNode = (ms: number, delay: number) =>
  fxSeg(delay + ms, 0, [
    [delay, delay + ms / 2, 0, 1, IO],
    [delay + ms / 2, delay + ms, 1, 0, IO],
  ]);
const flickNode = (vals: number[], step: number, pause: number, delay: number) => {
  const last = vals[vals.length - 1] ?? 0;
  return fxSeg(
    delay + vals.length * step + pause,
    last,
    vals.map((v, k): FxSeg => [delay + k * step, delay + (k + 1) * step, k ? vals[k - 1] : last, v, LIN]),
  );
};

/** da 0 a 1 e ricomincia (lineare) */
export function useLoop(ms: number, on = true, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  const off = useFxPaused();
  const sk = useContext(SkiaModeCtx);
  const fx = useMemo(() => (sk ? loopNode(ms, delay) : null), [sk, ms, delay]);
  useEffect(() => {
    if (!on || off || sk) return;
    const run = Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true });
    const a = Animated.loop(delay ? Animated.sequence([Animated.delay(delay), run]) : run);
    a.start();
    return () => a.stop();
  }, [off, ms, on, delay, v, sk]);
  return fx && on ? (fx as unknown as Animated.Value) : v;
}

/** avanti e indietro, morbido (0 → 1 → 0) */
export function useBack(ms: number, on = true, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  const off = useFxPaused();
  const sk = useContext(SkiaModeCtx);
  const fx = useMemo(() => (sk ? backNode(ms, delay) : null), [sk, ms, delay]);
  useEffect(() => {
    if (!on || off || sk) return;
    const e = Easing.bezier(0.42, 0, 0.58, 1);
    const seq = [Animated.timing(v, { toValue: 1, duration: ms / 2, easing: e, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: ms / 2, easing: e, useNativeDriver: true })];
    const a = Animated.loop(Animated.sequence(delay ? [Animated.delay(delay), ...seq] : seq));
    a.start();
    return () => a.stop();
  }, [off, ms, on, delay, v, sk]);
  return fx && on ? (fx as unknown as Animated.Value) : v;
}

/** lampeggi: una sequenza di valori (opacità) a passi di `step` ms, poi pausa */
export function useFlicker(vals: number[], step: number, pause: number, on = true, delay = 0) {
  const v = useRef(new Animated.Value(vals[0] ?? 0)).current;
  const key = vals.join(',');
  const off = useFxPaused();
  const sk = useContext(SkiaModeCtx);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fx = useMemo(() => (sk ? flickNode(vals, step, pause, delay) : null), [sk, key, step, pause, delay]);
  useEffect(() => {
    if (!on || off || sk) return;
    const seq: Animated.CompositeAnimation[] = [];
    if (delay) seq.push(Animated.delay(delay));
    vals.forEach((x) => seq.push(Animated.timing(v, { toValue: x, duration: step, easing: Easing.linear, useNativeDriver: true })));
    seq.push(Animated.delay(pause));
    const a = Animated.loop(Animated.sequence(seq));
    a.start();
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off, key, step, pause, on, delay, v, sk]);
  return fx && on ? (fx as unknown as Animated.Value) : v;
}

/** numeri a caso sempre uguali per lo stesso seme */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** rumore morbido 1D (valori a caso interpolati) */
function noise1(r: () => number, n = 64) {
  const v = Array.from({ length: n + 1 }, () => r());
  return (x: number) => {
    const t = (((x % n) + n) % n) as number;
    const i = Math.floor(t);
    const f = t - i;
    const s = f * f * (3 - 2 * f);
    return v[i] * (1 - s) + v[i + 1] * s;
  };
}

export type Pt = [number, number];
const f1 = (n: number) => n.toFixed(1);

/** punti lungo un arco di cerchio (angoli in gradi, 0 = destra, senso orario) */
export function arcPts(cx: number, cy: number, r: number, a0: number, sweep: number, step = 2): Pt[] {
  const len = (Math.abs(sweep) * Math.PI * r) / 180;
  const n = Math.max(8, Math.round(len / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + (sweep * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt;
  });
}

/** punti di una spezzata, ricampionati a passo costante */
export function polyPts(pts: Pt[], step = 2): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const l = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(l / step));
    for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return out;
}

/** curva morbida (Catmull-Rom) per i punti dati, ricampionata */
export function smoothPts(ctrl: Pt[], step = 2): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.round(l / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

export interface Stroke {
  /** il corpo pieno dove il pennello è carico */
  core: string;
  /** alone leggero attorno al corpo: l'inchiostro che sbava un po' nella carta */
  wash: string;
  /** attacco del pennello (cerchio morbido all'inizio) */
  head: { x: number; y: number; r: number };
  /** setole: tratti sottili, spezzati dove l'inchiostro finisce */
  hairs: { d: string; w: number; o: number }[];
  /** schizzi d'inchiostro */
  dots: { x: number; y: number; r: number; o: number }[];
}

/**
 * pennellata a inchiostro lungo `pts`:
 * w = larghezza massima, press = quanto è lunga la parte piena (0..1), dry = quanto si sfilaccia verso la fine
 */
/** upto: fin dove è già stata tracciata (0..1), per animare il disegno a fotogrammi */
export function brush(pts: Pt[], w: number, seed: number, press = 0.5, dry = 1, hairsN = 26, upto = 1): Stroke {
  const r = rng(seed);
  const n = pts.length;
  const nor: Pt[] = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    return [ty / l, -tx / l];
  });
  // larghezza: appoggio rapido, pieno con la pressione che cambia, poi si assottiglia
  const press1 = noise1(r, 16);
  const width = (f: number) => {
    const inn = f < 0.05 ? 0.78 + (f / 0.05) * 0.22 : 1;
    const out = f < press ? 1 : Math.max(0.1, 1 - ((f - press) / (1 - press)) ** 1.2 * 0.88);
    const pr = 0.8 + press1(f * 5) * 0.34;
    return w * inn * out * pr;
  };
  const edge = noise1(r);
  const edge2 = noise1(r);
  // corpo: bordo un po' irregolare, solo dove il pennello è ancora carico
  const last = Math.max(1, Math.floor((n - 1) * upto));
  const coreEnd = Math.min(last, Math.floor(n * Math.min(0.95, press + 0.12)));
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let i = 0; i <= coreEnd; i++) {
    const f = i / (n - 1);
    const h = width(f) / 2;
    const j1 = 0.82 + edge(i * 0.35) * 0.22;
    const j2 = 0.82 + edge2(i * 0.35) * 0.22;
    L.push([pts[i][0] + nor[i][0] * h * j1, pts[i][1] + nor[i][1] * h * j1]);
    R.push([pts[i][0] - nor[i][0] * h * j2, pts[i][1] - nor[i][1] * h * j2]);
  }
  const head = pts[0];
  const washPts = (k: number): string => {
    const A: string[] = [];
    const B: string[] = [];
    for (let i = 0; i <= coreEnd; i++) {
      const h = (width(i / (n - 1)) / 2) * k;
      A.push(f1(pts[i][0] + nor[i][0] * h) + ' ' + f1(pts[i][1] + nor[i][1] * h));
      B.push(f1(pts[i][0] - nor[i][0] * h) + ' ' + f1(pts[i][1] - nor[i][1] * h));
    }
    return 'M' + A.join('L') + 'L' + B.reverse().join('L') + 'Z';
  };
  const wash = washPts(1.22);
  const core =
    'M' +
    L.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L') +
    'L' +
    R.reverse()
      .map((p) => f1(p[0]) + ' ' + f1(p[1]))
      .join('L') +
    'Z';
  const hairs: Stroke['hairs'] = [];
  for (let j = 0; j < hairsN; j++) {
    const o = -1 + (2 * (j + 0.5)) / hairsN + (r() - 0.5) * (1.6 / hairsN);
    const nz = noise1(r);
    const endF = 1 - r() * 0.22 * dry * (0.4 + Math.abs(o));
    const startF = r() * 0.02;
    const hw = (w / hairsN) * (1.5 + r() * 0.9);
    const op = 0.72 + r() * 0.28;
    let d = '';
    let pen = false;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      if (f < startF || f > endF || i > last) {
        pen = false;
        continue;
      }
      // l'inchiostro manca a strisce: più verso la fine e verso i bordi del pennello
      const thr = Math.max(0, (f - press * 0.6) * 1.35) * (0.4 + Math.abs(o) * 0.9) * dry;
      const ink = nz(i * 0.12 + j * 7) > thr;
      if (!ink) {
        pen = false;
        continue;
      }
      const h = (width(f) / 2) * o;
      const x = pts[i][0] + nor[i][0] * h;
      const y = pts[i][1] + nor[i][1] * h;
      d += (pen ? 'L' : 'M') + f1(x) + ' ' + f1(y);
      pen = true;
    }
    if (d) hairs.push({ d, w: hw, o: op });
  }
  const dots: Stroke['dots'] = [];
  const k = 4 + Math.floor(r() * 4);
  for (let i = 0; i < k; i++) {
    const at = Math.floor(r() * n * 0.4);
    const side = r() < 0.5 ? -1 : 1;
    const k2 = 0.7 + r() * 0.9;
    const rr = 0.4 + r() * 1.3;
    const oo = 0.5 + r() * 0.5;
    if (at > last) continue;
    const p = pts[at];
    const dist = width(at / (n - 1)) * k2;
    dots.push({ x: p[0] + nor[at][0] * dist * side, y: p[1] + nor[at][1] * dist * side, r: rr, o: oo });
  }
  return { core, wash, head: { x: head[0], y: head[1], r: width(0) * 0.46 }, hairs, dots };
}

/** macchia d'acquerello: contorno irregolare attorno a (cx, cy) */
export function blot(cx: number, cy: number, r: number, seed: number, rough = 0.22, n = 72): string {
  const rr = rng(seed);
  const k1 = 2 + Math.floor(rr() * 2);
  const k2 = 3 + Math.floor(rr() * 3);
  const k3 = 7 + Math.floor(rr() * 3);
  const p1 = rr() * 6.28;
  const p2 = rr() * 6.28;
  const p3 = rr() * 6.28;
  const sx = 0.8 + rr() * 0.45;
  const sy = 0.8 + rr() * 0.45;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const m = 1 + rough * (0.6 * Math.sin(a * k1 + p1) + 0.3 * Math.sin(a * k2 + p2) + 0.1 * Math.sin(a * k3 + p3));
    d += (i ? 'L' : 'M') + f1(cx + Math.cos(a) * r * m * sx) + ' ' + f1(cy + Math.sin(a) * r * m * sy);
  }
  return d + 'Z';
}
