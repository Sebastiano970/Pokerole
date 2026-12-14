// Fotogrammi chiave come nei CSS delle bozze, ma con Animated di React Native (anche sul thread nativo).
// Un solo valore `t` va da 0 a 1 in tutta la durata dell'effetto; ogni pezzo legge i suoi fotogrammi da lì.
import { Animated, Easing } from 'react-native';

export type Frames = [number, number][];
export type Ease = (x: number) => number;

/** curve delle bozze (cubic-bezier) */
export const bz = (a: number, b: number, c: number, d: number): Ease => Easing.bezier(a, b, c, d);
export const IN_OUT: Ease = Easing.bezier(0.42, 0, 0.58, 1);
export const EASE_IN: Ease = Easing.bezier(0.42, 0, 1, 1);
export const EASE_OUT_CSS: Ease = Easing.bezier(0, 0, 0.58, 1);
export const CSS_EASE: Ease = Easing.bezier(0.25, 0.1, 0.25, 1);

/** rallentamento deciso nel Concept: tutto ×1,7 */
export const SLOW = 1.7;

export interface Part {
  /** durata del pezzo (ms della bozza, senza rallentamento) */
  dur?: number;
  /** ritardo del pezzo (ms della bozza) */
  delay?: number;
  ease?: Ease;
  /** aggiunge «deg» (rotazioni) */
  deg?: boolean;
}

/**
 * Trasforma fotogrammi [percentuale 0–1 del pezzo, valore] in un'interpolazione di `t`.
 * `total` è la durata intera dell'effetto (ms della bozza): i pezzi con ritardo vi si collocano dentro.
 */
export function kf(t: Animated.Value, total: number, frames: Frames, o: Part = {}): Animated.AnimatedInterpolation<number> {
  const dur = o.dur ?? total;
  const dl = o.delay ?? 0;
  const ease = o.ease;
  const inR: number[] = [];
  const out: number[] = [];
  const push = (p: number, v: number) => {
    const x = Math.max(0, Math.min(1, (dl + p * dur) / total));
    if (inR.length && x < inR[inR.length - 1]) return;
    inR.push(x);
    out.push(v);
  };
  const fr = [...frames].sort((a, b) => a[0] - b[0]);
  if (fr[0][0] > 0 || dl > 0) {
    inR.push(0);
    out.push(fr[0][1]);
  }
  for (let i = 0; i < fr.length; i++) {
    const [p, v] = fr[i];
    const prev = fr[i - 1];
    if (prev && ease && prev[1] !== v && p > prev[0]) {
      // la curva tra due fotogrammi si approssima con alcuni punti intermedi
      for (let k = 1; k < 8; k++) push(prev[0] + ((p - prev[0]) * k) / 8, prev[1] + (v - prev[1]) * ease(k / 8));
    }
    push(p, v);
  }
  if (inR[inR.length - 1] < 1) {
    inR.push(1);
    out.push(out[out.length - 1]);
  }
  if (o.deg) return t.interpolate({ inputRange: inR, outputRange: out.map((v) => v + 'deg'), extrapolate: 'clamp' }) as unknown as Animated.AnimatedInterpolation<number>;
  return t.interpolate({ inputRange: inR, outputRange: out, extrapolate: 'clamp' });
}

/** valore fisso: comodo dove un pezzo non cambia */
export const still = (v: number) => new Animated.Value(v);

/** fa partire `t` da 0 a 1 in `total`×1,7 ms */
export function run(t: Animated.Value, total: number, done?: () => void, slow = SLOW) {
  t.setValue(0);
  const a = Animated.timing(t, { toValue: 1, duration: total * slow, easing: Easing.linear, useNativeDriver: true });
  a.start(({ finished }) => finished && done?.());
  return a;
}
