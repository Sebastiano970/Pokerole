// Disegna una pennellata creata da fxkit.brush dentro un <Svg>: corpo pieno, setole e schizzi
import { Circle, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { blot, rng, type Stroke } from './fxkit';

export function Ink({ s, color, opacity = 1 }: { s: Stroke; color: string; opacity?: number }) {
  return (
    <G opacity={opacity}>
      <Path d={s.wash} fill={color} opacity={0.13} />
      <Circle cx={s.head.x} cy={s.head.y} r={s.head.r} fill={color} opacity={0.94} />
      <Path d={s.core} fill={color} opacity={0.9} />
      {s.hairs.map((h, i) => (
        <Path key={i} d={h.d} fill="none" stroke={color} strokeWidth={h.w} strokeOpacity={h.o} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {s.dots.map((d, i) => (
        <Circle key={'d' + i} cx={d.x} cy={d.y} r={d.r} fill={color} opacity={d.o} />
      ))}
    </G>
  );
}

/** macchia d'acquerello credibile: velature sovrapposte, bordo più carico dove il pigmento si asciuga, grana */
export function Wash({ x, y, r, color, seed }: { x: number; y: number; r: number; color: string; seed: number }) {
  // calcolo semplice (niente hook): lo usa anche la versione Skia, che legge il disegno senza montarlo
  const g = (() => {
    const rr = rng(seed * 31 + 7);
    const grains = Array.from({ length: Math.round(r * 0.9) }, () => {
      const a = rr() * Math.PI * 2;
      const d = Math.sqrt(rr()) * r * 0.85;
      return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r: 0.3 + rr() * 0.7, o: 0.15 + rr() * 0.3 };
    });
    return {
      base: blot(x, y, r, seed, 0.2),
      layers: [0, 1, 2].map((i) => blot(x + (rr() - 0.5) * r * 0.3, y + (rr() - 0.5) * r * 0.3, r * (0.78 - i * 0.14), seed + 10 + i, 0.3)),
      grains,
    };
  })();
  return (
    <G>
      <Path d={g.base} fill={color} opacity={0.22} />
      {g.layers.map((d, i) => (
        <Path key={i} d={d} fill={color} opacity={0.14 + i * 0.03} />
      ))}
      <Path d={g.base} fill="none" stroke={color} strokeWidth={1.1} strokeOpacity={0.45} strokeLinejoin="round" />
      {g.grains.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={color} opacity={p.o} />
      ))}
    </G>
  );
}

/** petalo di ciliegio con la piccola tacca in punta */
export const SAKURA_PETAL = 'M0 6C-4.2 4 -6 -1.2 -3 -5.4L0 -3.6L3 -5.4C6 -1.2 4.2 4 0 6Z';

/** fiore di ciliegio: cinque petali con la tacca, cuore scuro e stami */
export function Blossom({ x, y, s, rot = 0, id = 'sk' }: { x: number; y: number; s: number; rot?: number; id?: string }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <Path key={a} d={SAKURA_PETAL} transform={`rotate(${a}) translate(0 -6)`} fill={'url(#' + id + ')'} stroke="#E58FAA" strokeWidth={0.4} />
      ))}
      <Circle r={2.2} fill="#D9476F" opacity={0.85} />
      {[0, 51, 103, 154, 206, 257, 309].map((a) => (
        <G key={a} transform={`rotate(${a})`}>
          <Path d="M0 0L0 -4.2" stroke="#C2385F" strokeWidth={0.45} />
          <Circle cx={0} cy={-4.4} r={0.6} fill="#FFE08A" />
        </G>
      ))}
    </G>
  );
}
/** sfumatura dei petali (da mettere nei <Defs> con lo stesso id) */
export function BlossomGrad({ id = 'sk' }: { id?: string }) {
  return (
    <LinearGradient id={id} x1="0" y1="1" x2="0" y2="0">
      <Stop offset="0" stopColor="#F48FB1" />
      <Stop offset="0.55" stopColor="#FFD1DC" />
      <Stop offset="1" stopColor="#FFF3F6" />
    </LinearGradient>
  );
}
