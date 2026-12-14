// Decorazioni che abbracciano la tessera allenatore (sopra, ai lati e sotto, anche fuori dal bordo).
// Tamarre: Cyber, Fiamme, Fulmini · Cute: Gattino, Nuvole e luna · Pokémon: Poké Ball · Creativa: Sumi-e (pennello giapponese).
// Tutte le animazioni usano Animated col driver nativo (spostamenti, rotazioni, scala, opacità), ai tempi ×1,7.
import { useMemo } from 'react';
import { Animated, Platform } from 'react-native';

/** Android: i livelli animati come «texture» della GPU (si muovono senza ridisegnarsi a ogni fotogramma) */
const HW = Platform.OS === 'android' ? ({ renderToHardwareTextureAndroid: true } as const) : {};
import { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { FxSvg, FxView } from './fxPrim';
import { SLOW, brush, rng, smoothPts, useBack, useFlicker, useFxPaused, useLoop, type Pt } from './fxkit';
import { FX_SKIA, SkiaFxHost } from './fxSkia';
import { Blossom, BlossomGrad, Ink, SAKURA_PETAL, Wash } from './Ink';
import { F } from './theme';

/** tessera 300×440 dentro un riquadro più grande, per lo spazio delle decorazioni */
export const CW = 300;
export const CH = 460;
export const MX = 28;
export const MT = 58;
export const MB = 40;
export const TW = CW + 2 * MX;
export const TH = CH + MT + MB;
const X0 = MX;
const Y0 = MT;
const X1 = MX + CW;
const Y1 = MT + CH;
const CX = TW / 2;
const R = 22;

/** un livello SVG grande quanto tutto il riquadro */
function Full({ children, style }: { children: React.ReactNode; style?: object }) {
  return (
    <FxView {...HW} pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: TW, height: TH }, style]}>
      <FxSvg width={TW} height={TH}>
        {children}
      </FxSvg>
    </FxView>
  );
}
/** un livello SVG piccolo, posizionato (per le parti che ruotano o tremolano attorno a un loro punto) */
function Bit({ x, y, w, h, vb, children, style }: { x: number; y: number; w: number; h: number; vb?: string; children: React.ReactNode; style?: object }) {
  return (
    <FxView {...HW} pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: w, height: h }, style]}>
      <FxSvg width={w} height={h} viewBox={vb ?? `0 0 ${w} ${h}`}>
        {children}
      </FxSvg>
    </FxView>
  );
}
const cardRect = (o: number) => {
  const x = X0 - o;
  const y = Y0 - o;
  const w = CW + 2 * o;
  const h = CH + 2 * o;
  const r = R + o;
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
};

/** punti lungo il bordo arrotondato della tessera (senso orario dall'alto a sinistra), con la normale verso l'esterno */
function perim(step = 2): { p: Pt; n: Pt }[] {
  const out: { p: Pt; n: Pt }[] = [];
  const line = (x0: number, y0: number, x1: number, y1: number, n: Pt) => {
    const l = Math.hypot(x1 - x0, y1 - y0);
    const k = Math.max(1, Math.round(l / step));
    for (let i = 0; i < k; i++) out.push({ p: [x0 + ((x1 - x0) * i) / k, y0 + ((y1 - y0) * i) / k], n });
  };
  const arc = (cx: number, cy: number, a0: number) => {
    const k = Math.max(4, Math.round((Math.PI * R) / 2 / step));
    for (let i = 0; i < k; i++) {
      const a = ((a0 + (90 * i) / k) * Math.PI) / 180;
      out.push({
        p: [cx + Math.cos(a) * R, cy + Math.sin(a) * R],
        n: [Math.cos(a), Math.sin(a)],
      });
    }
  };
  line(X0 + R, Y0, X1 - R, Y0, [0, -1]);
  arc(X1 - R, Y0 + R, -90);
  line(X1, Y0 + R, X1, Y1 - R, [1, 0]);
  arc(X1 - R, Y1 - R, 0);
  line(X1 - R, Y1, X0 + R, Y1, [0, 1]);
  arc(X0 + R, Y1 - R, 90);
  line(X0, Y1 - R, X0, Y0 + R, [-1, 0]);
  arc(X0 + R, Y0 + R, 180);
  return out;
}

function Twinkle({ x, y, s, delay, color = '#FFFFFF', edge }: { x: number; y: number; s: number; delay: number; color?: string; edge?: string }) {
  const v = useFlicker([0, 1, 1, 0], 380 * SLOW, 1300 * SLOW, true, delay);
  return (
    <Bit
      x={x - s / 2}
      y={y - s / 2}
      w={s}
      h={s}
      vb="-12 -12 24 24"
      style={{
        opacity: v,
        transform: [
          {
            scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
          },
        ],
      }}
    >
      <Path d="M0 -12C1.2 -3 3 -1.2 12 0C3 1.2 1.2 3 0 12C-1.2 3 -3 1.2 -12 0C-3 -1.2 -1.2 -3 0 -12Z" fill={color} stroke={edge} strokeWidth={edge ? 1.6 : 0} />
    </Bit>
  );
}

/* =================== FULMINI (tamarra, Elettro) =================== */
function jag(a: Pt, b: Pt, seed: number, amp: number): string {
  const r = rng(seed);
  const n = 9;
  let d = 'M' + a[0] + ' ' + a[1];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy);
  const nx = -dy / l;
  const ny = dx / l;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const o = (r() - 0.5) * 2 * amp * Math.sin(t * Math.PI);
    d += 'L' + (a[0] + dx * t + nx * o).toFixed(1) + ' ' + (a[1] + dy * t + ny * o).toFixed(1);
  }
  return d + 'L' + b[0] + ' ' + b[1];
}
function Bolt({ a, b, seed, delay }: { a: Pt; b: Pt; seed: number; delay: number }) {
  const v1 = useFlicker([0, 1, 0.2, 1, 0], 45 * SLOW, (1500 + (seed % 4) * 500) * SLOW, true, delay);
  const v2 = useFlicker([0, 0, 1, 0, 0.8, 0], 45 * SLOW, (1500 + (seed % 4) * 500) * SLOW, true, delay);
  const d1 = jag(a, b, seed, 12);
  const d2 = jag(a, b, seed + 50, 14);
  const one = (d: string, v: Animated.Value) => (
    <Full style={{ opacity: v }}>
      <Path d={d} fill="none" stroke="#FFE45C" strokeWidth={6} strokeOpacity={0.3} strokeLinejoin="round" />
      <Path d={d} fill="none" stroke="#FFF7C2" strokeWidth={2} strokeLinejoin="round" />
      <Path d={d} fill="none" stroke="#FFFFFF" strokeWidth={0.8} strokeLinejoin="round" />
    </Full>
  );
  return (
    <>
      {one(d1, v1)}
      {one(d2, v2)}
    </>
  );
}
function Fulmini() {
  const glow = useBack(900 * SLOW);
  return (
    <>
      <Full
        style={{
          opacity: glow.interpolate({
            inputRange: [0, 1],
            outputRange: [0.45, 1],
          }),
        }}
      >
        <Path d={cardRect(3)} fill="none" stroke="#FFD400" strokeWidth={9} strokeOpacity={0.25} />
        <Path d={cardRect(1)} fill="none" stroke="#F5C400" strokeWidth={3} />
        <Path d={cardRect(1)} fill="none" stroke="#FFF7C2" strokeWidth={1} />
      </Full>
      <Bolt a={[X0 - 6, Y0 + 30]} b={[X0 + 90, Y0 - 14]} seed={1} delay={0} />
      <Bolt a={[X1 + 8, Y0 + 60]} b={[X1 - 70, Y0 - 16]} seed={2} delay={700} />
      <Bolt a={[X1 + 10, Y0 + 180]} b={[X1 + 6, Y0 + 300]} seed={3} delay={1300} />
      <Bolt a={[X0 - 10, Y0 + 240]} b={[X0 - 4, Y0 + 360]} seed={4} delay={400} />
      <Bolt a={[X0 + 40, Y1 + 12]} b={[X0 + 160, Y1 + 8]} seed={5} delay={1800} />
      <Bolt a={[X1 - 20, Y1 + 14]} b={[X1 - 130, Y1 + 6]} seed={6} delay={1000} />
      <Twinkle x={X0 - 6} y={Y0 - 4} s={16} delay={200} color="#FFF7C2" />
      <Twinkle x={X1 + 8} y={Y1 + 4} s={14} delay={1100} color="#FFF7C2" />
    </>
  );
}

/* =================== GATTINO (cute) =================== */
const FUR = '#FFF7F3';
const FUR_L = '#E9BCC8';
function CatEar({ side }: { side: -1 | 1 }) {
  const v = useFlicker([0, 1, 0, 1, 0], 110 * SLOW, (side < 0 ? 3000 : 4300) * SLOW, true, side < 0 ? 600 : 2100);
  const cx = side < 0 ? X0 + 56 : X1 - 56;
  const by = Y0 - 18;
  const W = 80;
  const H = 66;
  const o = side;
  return (
    <Bit
      x={cx - W / 2}
      y={by - H + 10}
      w={W}
      h={H}
      vb={`${-W / 2} ${-H + 10} ${W} ${H}`}
      style={{
        transformOrigin: '50% 85%',
        transform: [
          {
            rotate: v.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', o * 8 + 'deg'],
            }),
          },
        ],
      }}
    >
      <Path d={`M-30 6Q${o * -6} -64 ${o * 14} -52Q${o * 28} -30 30 6Z`} fill={FUR} stroke={FUR_L} strokeWidth={1.6} strokeLinejoin="round" />
      <Path d={`M-17 0Q${o * -2} -42 ${o * 11} -36Q${o * 19} -20 18 0Z`} fill="#FFB8CB" />
      <Path d={`M${o * 2} -8l${o * 4} -10M${o * 8} -6l${o * 5} -8`} stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" />
    </Bit>
  );
}
function CatEyes() {
  const v = useFlicker([1, 0.1, 1], 90 * SLOW, 3400 * SLOW, true, 800);
  return (
    <Bit x={CX - 40} y={Y0 - 14} w={80} h={20} style={{ transformOrigin: '50% 50%', transform: [{ scaleY: v }] }}>
      <Ellipse cx={14} cy={10} rx={4.6} ry={5.6} fill="#5A3A3F" />
      <Ellipse cx={66} cy={10} rx={4.6} ry={5.6} fill="#5A3A3F" />
      <Circle cx={15.6} cy={7.8} r={1.6} fill="#FFFFFF" />
      <Circle cx={67.6} cy={7.8} r={1.6} fill="#FFFFFF" />
    </Bit>
  );
}
function CatTail() {
  const v = useBack(2600 * SLOW);
  const W = 70;
  const H = 70;
  return (
    <Bit
      x={X1 - 34}
      y={Y1 - 30}
      w={W}
      h={H}
      vb="0 0 90 100"
      style={{
        transformOrigin: '20% 15%',
        transform: [
          {
            rotate: v.interpolate({
              inputRange: [0, 1],
              outputRange: ['-10deg', '14deg'],
            }),
          },
        ],
      }}
    >
      <Path d="M16 18C26 60 40 82 66 90C78 94 84 84 80 76" fill="none" stroke={FUR_L} strokeWidth={15} strokeLinecap="round" />
      <Path d="M16 18C26 60 40 82 66 90C78 94 84 84 80 76" fill="none" stroke={FUR} strokeWidth={12} strokeLinecap="round" />
      <Path d="M70 91C78 93 84 84 80 76" fill="none" stroke="#FFB8CB" strokeWidth={12} strokeLinecap="round" />
    </Bit>
  );
}
function Gattino() {
  // testa a pelliccia: bordo fatto di tanti cerchi morbidi che scendono un po' sulla tessera
  const fluff = useMemo(() => {
    const out: Pt[] = [];
    for (let x = X0 - 4; x <= X1 + 4; x += 15) out.push([x, Y0 + 20 + Math.sin(x * 0.7) * 2]);
    return out;
  }, []);
  const paw = (x: number) => (
    <G>
      <Ellipse cx={x} cy={Y0 + 30} rx={19} ry={13} fill={FUR} stroke={FUR_L} strokeWidth={1.4} />
      <Ellipse cx={x} cy={Y0 + 33} rx={6} ry={4.6} fill="#FFB8CB" />
      <Circle cx={x - 9} cy={Y0 + 25} r={2.6} fill="#FFB8CB" />
      <Circle cx={x} cy={Y0 + 22.5} r={2.6} fill="#FFB8CB" />
      <Circle cx={x + 9} cy={Y0 + 25} r={2.6} fill="#FFB8CB" />
    </G>
  );
  return (
    <>
      <CatTail />
      <CatEar side={-1} />
      <CatEar side={1} />
      <Full>
        <Path d={cardRect(2)} fill="none" stroke="#FFC9D8" strokeWidth={4} />
        <Path d={`M${X0 - 14} ${Y0 + 18}C${X0 - 16} ${Y0 - 20} ${X0 + 10} ${Y0 - 34} ${CX} ${Y0 - 34}C${X1 - 10} ${Y0 - 34} ${X1 + 16} ${Y0 - 20} ${X1 + 14} ${Y0 + 18}Z`} fill={FUR} stroke={FUR_L} strokeWidth={1.6} />
        {fluff.map(([x, y], i) => (
          <Circle key={i} cx={x} cy={y} r={10} fill={FUR} />
        ))}
        <Path d={fluff.map(([x, y], i) => (i ? 'A10 10 0 0 0 ' : 'M') + x.toFixed(1) + ' ' + (y + 10).toFixed(1)).join(' ')} fill="none" stroke={FUR_L} strokeWidth={1.2} />
        {/* guance, nasino e bocca «ω» */}
        <Ellipse cx={CX - 44} cy={Y0 + 4} rx={9} ry={5} fill="#FFB8CB" opacity={0.8} />
        <Ellipse cx={CX + 44} cy={Y0 + 4} rx={9} ry={5} fill="#FFB8CB" opacity={0.8} />
        <Path d={`M${CX - 3} ${Y0 - 2}h6l-3 3z`} fill="#F08AA5" />
        <Path d={`M${CX - 9} ${Y0 + 2}q4.5 6 9 0q4.5 6 9 0`} fill="none" stroke="#8A5560" strokeWidth={1.6} strokeLinecap="round" />
        <Path d={`M${CX - 66} ${Y0 - 4}l-18 -3M${CX - 66} ${Y0 + 1}l-18 2M${CX + 66} ${Y0 - 4}l18 -3M${CX + 66} ${Y0 + 1}l18 2`} stroke={FUR_L} strokeWidth={1.2} strokeLinecap="round" />
        {paw(X0 + 64)}
        {paw(X1 - 64)}
      </Full>
      <CatEyes />
      <Twinkle x={X0 + 10} y={Y0 - 40} s={14} delay={0} color="#FFE08A" edge="#E5B53A" />
      <Twinkle x={X1 - 6} y={Y0 - 44} s={11} delay={900 * SLOW} color="#FFE08A" edge="#E5B53A" />
      <Twinkle x={X1 + 16} y={Y1 + 22} s={12} delay={1500 * SLOW} color="#FFE08A" edge="#E5B53A" />
    </>
  );
}

/* =================== NUVOLE E LUNA (cute) =================== */
const cloudD = (s: number) =>
  `M${-30 * s} ${10 * s}A${12 * s} ${12 * s} 0 0 1 ${-24 * s} ${-8 * s}A${15 * s} ${15 * s} 0 0 1 ${2 * s} ${-16 * s}A${13 * s} ${13 * s} 0 0 1 ${24 * s} ${-6 * s}A${11 * s} ${11 * s} 0 0 1 ${30 * s} ${10 * s}Z`;
function Cloud({ x, y, s, i }: { x: number; y: number; s: number; i: number }) {
  const v = useBack((5200 + i * 900) * SLOW, true, i * 500);
  const W = 70 * s;
  const H = 34 * s;
  return (
    <Bit
      x={x - W / 2}
      y={y - H / 2}
      w={W}
      h={H}
      vb={`${-35 * s} ${-19 * s} ${W} ${H}`}
      style={{
        transform: [
          {
            translateX: v.interpolate({
              inputRange: [0, 1],
              outputRange: [-5, 5],
            }),
          },
        ],
      }}
    >
      <Defs>
        <LinearGradient id={'cl' + i} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#E3D6FF" />
        </LinearGradient>
      </Defs>
      <Path d={cloudD(s)} fill={'url(#cl' + i + ')'} stroke="#CDB8FF" strokeWidth={1.2} />
    </Bit>
  );
}
function MoonFace() {
  const v = useBack(4400 * SLOW);
  return (
    <Bit
      x={X1 - 64}
      y={Y0 - 54}
      w={80}
      h={80}
      vb="-40 -40 80 80"
      style={{
        transform: [
          {
            rotate: v.interpolate({
              inputRange: [0, 1],
              outputRange: ['-9deg', '7deg'],
            }),
          },
        ],
      }}
    >
      <Defs>
        <LinearGradient id="mf" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFF8D6" />
          <Stop offset="1" stopColor="#FFD86B" />
        </LinearGradient>
      </Defs>
      <Path d="M8 -30A30 30 0 1 0 30 8A24 24 0 0 1 8 -30Z" fill="url(#mf)" stroke="#E2B640" strokeWidth={1.4} />
      <Path d="M-12 2q4 4 8 0" fill="none" stroke="#9C6B1E" strokeWidth={1.6} strokeLinecap="round" />
      <Ellipse cx={-14} cy={10} rx={4} ry={2.4} fill="#FFB3C7" opacity={0.8} />
      <Path d="M-6 12q3 3 6 0" fill="none" stroke="#9C6B1E" strokeWidth={1.4} strokeLinecap="round" />
    </Bit>
  );
}
function HangStar({ x, len, i }: { x: number; len: number; i: number }) {
  const v = useBack((2800 + i * 500) * SLOW, true, i * 400);
  const W = 30;
  const H = len + 16;
  return (
    <Bit
      x={x - W / 2}
      y={Y0 - 4}
      w={W}
      h={H}
      style={{
        transformOrigin: '50% 0%',
        transform: [
          {
            rotate: v.interpolate({
              inputRange: [0, 1],
              outputRange: ['-9deg', '9deg'],
            }),
          },
        ],
      }}
    >
      <Path d={`M15 0V${len}`} stroke="#CDB8FF" strokeWidth={1} />
      <Path d="M15 -9l2.6 5.6 6.1.9-4.4 4.3 1 6.1-5.3-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" transform={`translate(0 ${len + 4})`} fill="#FFE08A" stroke="#E2B640" strokeWidth={1} strokeLinejoin="round" />
    </Bit>
  );
}
function Nuvole() {
  return (
    <>
      <Full>
        <Path d={cardRect(2)} fill="none" stroke="#E3D6FF" strokeWidth={4} />
        <Path d={cardRect(2)} fill="none" stroke="#FFFFFF" strokeWidth={1} strokeDasharray="1 7" strokeLinecap="round" />
      </Full>
      <HangStar x={X0 + 70} len={26} i={0} />
      <HangStar x={X0 + 112} len={44} i={1} />
      <HangStar x={X0 + 150} len={18} i={2} />
      <MoonFace />
      <Cloud x={X0 + 20} y={Y0 - 6} s={1.1} i={0} />
      <Cloud x={X0 + 4} y={Y1 - 4} s={1.5} i={1} />
      <Cloud x={X0 + 74} y={Y1 + 16} s={1.1} i={2} />
      <Cloud x={X1 - 6} y={Y1 + 8} s={1.3} i={3} />
      <Twinkle x={X0 - 10} y={Y0 + 120} s={12} delay={0} color="#FFFFFF" />
      <Twinkle x={X1 + 14} y={Y0 + 70} s={14} delay={700 * SLOW} color="#FFF6C9" />
      <Twinkle x={X1 + 12} y={Y0 + 260} s={10} delay={1400 * SLOW} color="#FFFFFF" />
      <Twinkle x={X0 + 120} y={Y1 + 26} s={11} delay={2000 * SLOW} color="#FFF6C9" />
    </>
  );
}

/* =================== SUMI-E (creativa: pennello giapponese) =================== */
function Petal({ x, y, delay, drift }: { x: number; y: number; delay: number; drift: number }) {
  const t = useLoop(7000 * SLOW, true, delay);
  return (
    <Bit
      x={x}
      y={y}
      w={12}
      h={10}
      vb="-6 -5 12 10"
      style={{
        opacity: t.interpolate({
          inputRange: [0, 0.1, 0.85, 1],
          outputRange: [0, 1, 0.9, 0],
        }),
        transform: [
          {
            translateY: t.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 300],
            }),
          },
          {
            translateX: t.interpolate({
              inputRange: [0, 0.3, 0.6, 1],
              outputRange: [0, drift, -drift * 0.4, drift * 0.8],
            }),
          },
          {
            rotate: t.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '540deg'],
            }),
          },
        ],
      }}
    >
      <Path d="M-5 0C-3 -5 3 -5 5 -1C3 0 1 3 -1 4C-3 3 -5 2 -5 0Z" fill="#F7A8B8" stroke="#E07A93" strokeWidth={0.5} />
    </Bit>
  );
}
function Plum({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <Circle key={a} cx={0} cy={-4.6} r={3.8} fill="#D8402B" opacity={0.92} transform={`rotate(${a})`} />
      ))}
      <Circle r={2.4} fill="#FFF3D6" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <Path key={a} d="M0 0L0 -3.4" stroke="#7A1E12" strokeWidth={0.6} transform={`rotate(${a})`} />
      ))}
    </G>
  );
}
function SumiE({ ink }: { ink: string }) {
  const s1 = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [X0 - 6, Y0 + 210],
            [X0 - 12, Y0 + 110],
            [X0 - 4, Y0 + 20],
            [X0 + 40, Y0 - 14],
            [X0 + 130, Y0 - 20],
            [X1 - 40, Y0 - 12],
          ],
          1.6,
        ),
        19,
        3,
        0.45,
        1.1,
        32,
      ),
    [],
  );
  const s2 = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [X1 + 8, Y1 - 170],
            [X1 + 12, Y1 - 60],
            [X1 - 10, Y1 + 12],
            [X1 - 120, Y1 + 18],
          ],
          1.6,
        ),
        15,
        9,
        0.4,
        1.2,
        28,
      ),
    [],
  );
  // ramo di pruno: una pennellata sottile con i fiori rossi
  const s3 = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [X1 - 4, Y0 - 30],
            [X1 - 40, Y0 - 34],
            [X1 - 80, Y0 - 46],
          ],
          1.2,
        ),
        4.5,
        15,
        0.6,
        0.7,
        12,
      ),
    [],
  );
  return (
    <>
      <Full>
        <Ink s={s1} color={ink} />
        <Ink s={s2} color={ink} />
        <Ink s={s3} color={ink} opacity={0.9} />
        <Plum x={X1 - 34} y={Y0 - 38} s={1.1} />
        <Plum x={X1 - 72} y={Y0 - 50} s={0.85} />
        <Plum x={X1 - 6} y={Y0 - 24} s={0.7} />
        {/* sigillo rosso (hanko) */}
        <G transform={`translate(${X0 + 6} ${Y1 - 4}) rotate(-5)`}>
          <Rect x={-15} y={-15} width={30} height={30} rx={3} fill="#C8321F" opacity={0.92} />
          <Path d="M-9 -8H9M0 -8V10M-8 -1H8M-7 6L-2 2M7 6L2 2M-9 10H9" stroke="#FBEFE6" strokeWidth={2.2} strokeLinecap="square" opacity={0.95} />
          <Rect x={-15} y={-15} width={30} height={30} rx={3} fill="none" stroke="#FBEFE6" strokeWidth={0.8} opacity={0.5} />
        </G>
      </Full>
      <Petal x={X1 - 40} y={Y0 - 40} delay={0} drift={-18} />
      <Petal x={X1 - 74} y={Y0 - 46} delay={2300 * SLOW} drift={-26} />
      <Petal x={X1 - 12} y={Y0 - 26} delay={4500 * SLOW} drift={12} />
      <Petal x={X1 - 56} y={Y0 - 36} delay={5900 * SLOW} drift={-10} />
    </>
  );
}

/** parte dietro la tessera (alcune decorazioni hanno pezzi che passano sotto) */
/* =================== COSTELLAZIONI (magica, come la Polvere di stelle) =================== */
/** polvere di stelle lungo il perimetro (sempre uguale per lo stesso seme) */
function dustDots(seed: number, n: number, cols: string[]) {
  const r = rng(seed);
  // polvere lungo il perimetro, un po' dentro e un po' fuori dal bordo
  const per = 2 * (CW + CH);
  return Array.from({ length: n }, () => {
    const at = r() * per;
    const off = (r() - 0.35) * 22;
    let x: number;
    let y: number;
    if (at < CW) [x, y] = [X0 + at, Y0 - off];
    else if (at < CW + CH) [x, y] = [X1 + off, Y0 + at - CW];
    else if (at < 2 * CW + CH) [x, y] = [X1 - (at - CW - CH), Y1 + off];
    else [x, y] = [X0 - off, Y1 - (at - 2 * CW - CH)];
    return {
      x,
      y,
      r: 0.6 + r() ** 2 * 2.4,
      c: cols[Math.floor(r() * cols.length)],
      o: 0.45 + r() * 0.55,
    };
  });
}
function DustLayer({ seed, n, dur, delay, cols }: { seed: number; n: number; dur: number; delay: number; cols: string[] }) {
  const v = useBack(dur, true, delay);
  const dots = useMemo(() => dustDots(seed, n, cols), [seed, n, cols]);
  return (
    <Full
      style={{
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
      }}
    >
      {dots.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.c} opacity={p.o} />
      ))}
    </Full>
  );
}
function Constellation({ pts, line, node, delay }: { pts: Pt[]; line: string; node: string; delay: number }) {
  const v = useBack(3600 * SLOW, true, delay);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join('');
  return (
    <>
      <Full
        style={{
          opacity: v.interpolate({
            inputRange: [0, 1],
            outputRange: [0.35, 0.9],
          }),
        }}
      >
        <Path d={d} fill="none" stroke={line} strokeWidth={0.9} strokeDasharray="3 2" />
      </Full>
      <Full>
        {pts.map((p, i) => (
          <G key={i}>
            <Circle cx={p[0]} cy={p[1]} r={i % 2 ? 3.4 : 4.6} fill={node} opacity={0.22} />
            <Circle cx={p[0]} cy={p[1]} r={i % 2 ? 1.3 : 1.9} fill={node} />
          </G>
        ))}
      </Full>
    </>
  );
}
function Shooting({ col }: { col: string }) {
  const t = useLoop(6500 * SLOW, true, 1200);
  return (
    <FxView
      {...HW}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: X0 - 40,
        top: Y0 - 30,
        width: 70,
        height: 3,
        borderRadius: 2,
        opacity: t.interpolate({
          inputRange: [0, 0.04, 0.16, 0.2, 1],
          outputRange: [0, 1, 1, 0, 0],
        }),
        transform: [
          {
            translateX: t.interpolate({
              inputRange: [0, 0.2, 1],
              outputRange: [0, 300, 300],
            }),
          },
          {
            translateY: t.interpolate({
              inputRange: [0, 0.2, 1],
              outputRange: [0, 70, 70],
            }),
          },
          { rotate: '13deg' },
        ],
      }}
    >
      <FxSvg width={70} height={3}>
        <Defs>
          <LinearGradient id="shoot" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={col} stopOpacity="0" />
            <Stop offset="1" stopColor={col} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={70} height={3} rx={1.5} fill="url(#shoot)" />
      </FxSvg>
    </FxView>
  );
}
const STAR_A: Pt[] = [
  [X0 - 14, Y0 + 70],
  [X0 + 8, Y0 + 30],
  [X0 + 30, Y0 - 10],
  [X0 + 78, Y0 - 24],
  [X0 + 118, Y0 - 12],
];
const STAR_B: Pt[] = [
  [X1 - 120, Y1 + 22],
  [X1 - 70, Y1 + 30],
  [X1 - 26, Y1 + 16],
  [X1 + 14, Y1 - 24],
  [X1 + 6, Y1 - 76],
];
function Costellazioni({ dark }: { dark: boolean }) {
  // sulla pagina chiara le stelle sono blu notte e oro, su quella scura bianche e oro chiaro
  const cols = useMemo(() => (dark ? ['#FFFFFF', '#FFF1B8', '#C9E4FF'] : ['#5B67E8', '#E5B53A', '#8A6CF2']), [dark]);
  const line = dark ? '#C9DCFF' : '#7B86F2';
  const node = dark ? '#FFFFFF' : '#4E5AD9';
  return (
    <>
      <Full>
        <Path d={cardRect(1)} fill="none" stroke={dark ? '#C9DCFF' : '#8E98F5'} strokeWidth={1.2} strokeOpacity={0.7} />
      </Full>
      <DustLayer seed={3} n={64} dur={2600 * SLOW} delay={0} cols={cols} />
      <DustLayer seed={8} n={56} dur={3400 * SLOW} delay={700} cols={cols} />
      <DustLayer seed={15} n={48} dur={2000 * SLOW} delay={1300} cols={cols} />
      <Constellation pts={STAR_A} line={line} node={node} delay={0} />
      <Constellation pts={STAR_B} line={line} node={node} delay={1500 * SLOW} />
      <Twinkle x={X1 + 10} y={Y0 + 40} s={18} delay={0} color={dark ? '#FFF6C9' : '#FFE08A'} edge={dark ? undefined : '#C99A1E'} />
      <Twinkle x={X0 - 10} y={Y1 - 120} s={14} delay={900 * SLOW} color={dark ? '#FFFFFF' : '#C9CEFF'} edge={dark ? undefined : '#5B67E8'} />
      <Twinkle x={CX + 40} y={Y0 - 22} s={12} delay={1700 * SLOW} color={dark ? '#FFF6C9' : '#FFE08A'} edge={dark ? undefined : '#C99A1E'} />
      <Shooting col={dark ? '#FFFFFF' : '#5B67E8'} />
    </>
  );
}

/* =================== ACQUERELLO (creativa) =================== */
function Bloom({ x, y, r, color, seed, i }: { x: number; y: number; r: number; color: string; seed: number; i: number }) {
  const v = useBack((6200 + i * 700) * SLOW, true, i * 600);
  const S = r * 2.8;
  return (
    <Bit
      x={x - S / 2}
      y={y - S / 2}
      w={S}
      h={S}
      vb={`${x - S / 2} ${y - S / 2} ${S} ${S}`}
      style={{
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }),
        transform: [
          {
            scale: v.interpolate({
              inputRange: [0, 1],
              outputRange: [0.97, 1.04],
            }),
          },
        ],
      }}
    >
      <Wash x={x} y={y} r={r} color={color} seed={seed} />
    </Bit>
  );
}
/** bordo dipinto ad acquerello: una fascia dal contorno irregolare, velata in più passate di colore */
function WashBorder() {
  const bands = useMemo(() => {
    const P = perim(3);
    const C = ['#E86A9A', '#8E7CE0', '#2FA394', '#4E9BE6'];
    return [0, 1, 2].map((k) => {
      const r = rng(90 + k);
      const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
      const n = P.length;
      const outer: string[] = [];
      const inner: string[] = [];
      P.forEach(({ p, n: nn }, i) => {
        const t = (i / n) * Math.PI * 2;
        const w = 7 + 4 * Math.sin(t * 3 + ph[0]) + 2.5 * Math.sin(t * 11 + ph[1]) + 1.2 * Math.sin(t * 29 + ph[2]);
        const o1 = 2 + w * (0.75 + k * 0.12);
        const o2 = -2 - w * 0.25;
        outer.push((p[0] + nn[0] * o1).toFixed(1) + ' ' + (p[1] + nn[1] * o1).toFixed(1));
        inner.push((p[0] + nn[0] * o2).toFixed(1) + ' ' + (p[1] + nn[1] * o2).toFixed(1));
      });
      return {
        d: 'M' + outer.join('L') + 'Z M' + inner.reverse().join('L') + 'Z',
        c: C[k],
      };
    });
  }, []);
  return (
    <Full>
      <Defs>
        <LinearGradient id="wbG" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#E86A9A" />
          <Stop offset="0.35" stopColor="#F59A6B" />
          <Stop offset="0.65" stopColor="#8E7CE0" />
          <Stop offset="1" stopColor="#2FA394" />
        </LinearGradient>
      </Defs>
      {bands.map((b, i) => (
        <G key={i}>
          <Path d={b.d} fill="url(#wbG)" fillRule="evenodd" opacity={0.16 + i * 0.04} />
          <Path d={b.d} fill="none" stroke="url(#wbG)" strokeWidth={0.8} strokeOpacity={0.35} />
        </G>
      ))}
    </Full>
  );
}
function Acquerello() {
  const drops = useMemo(() => {
    const r = rng(77);
    const C = ['#E86A9A', '#F59A6B', '#8E7CE0', '#2FA394', '#4E9BE6'];
    return Array.from({ length: 22 }, (_, i) => {
      const corner = i % 2;
      const bx = corner ? X1 - 10 : X0 + 14;
      const by = corner ? Y1 - 6 : Y0 + 8;
      const a = r() * Math.PI * 2;
      const d = 40 + r() * 46;
      return {
        x: bx + Math.cos(a) * d,
        y: by + Math.sin(a) * d,
        r: 0.6 + r() ** 2 * 2.6,
        c: C[Math.floor(r() * C.length)],
        o: 0.35 + r() * 0.4,
      };
    });
  }, []);
  return (
    <>
      <WashBorder />
      <Bloom x={X0 + 12} y={Y0 + 14} r={44} color="#E86A9A" seed={1} i={0} />
      <Bloom x={X0 + 54} y={Y0 - 10} r={28} color="#F59A6B" seed={2} i={1} />
      <Bloom x={X0 - 8} y={Y0 + 66} r={24} color="#8E7CE0" seed={3} i={2} />
      <Bloom x={X1 - 22} y={Y0 - 8} r={18} color="#F2C14E" seed={4} i={3} />
      <Bloom x={X1 - 8} y={Y1 - 12} r={48} color="#2FA394" seed={5} i={4} />
      <Bloom x={X1 - 56} y={Y1 + 12} r={30} color="#4E9BE6" seed={6} i={5} />
      <Bloom x={X1 + 8} y={Y1 - 70} r={22} color="#8E7CE0" seed={7} i={6} />
      <Bloom x={X0 + 18} y={Y1 + 8} r={19} color="#E86A9A" seed={8} i={7} />
      <Full>
        {drops.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.c} opacity={p.o} />
        ))}
      </Full>
    </>
  );
}

/* =================== AURORA (magica): cielo notturno nel banner, veli di luce con l'orlo luminoso =================== */
const BAN_H = 158;
type Veil = {
  cols: [string, string, string];
  dur: number;
  dir: 1 | -1;
  phase: number;
  amp: number;
  hgt: number;
  base: number;
  breathe: number;
};
function AuroraVeil({ v, i }: { v: Veil; i: number }) {
  const t = useLoop(v.dur);
  const b = useBack(v.breathe, true, i * 700);
  const id = 'av' + i;
  const g = useMemo(() => {
    const rays: string[] = [];
    const edge: string[] = [];
    const P = CW;
    for (let x = 0; x <= 2 * P; x += 2) {
      const w = (2 * Math.PI * x) / P;
      // orlo del velo: onde lente più pieghe strette
      const b0 = v.base + v.amp * Math.sin(w * 2 + v.phase) + 4 * Math.sin(w * 7 + v.phase * 3) + 1.5 * Math.sin(w * 17 + v.phase);
      const h = v.hgt * (0.5 + 0.5 * Math.sin(w * 3 + v.phase * 1.7) ** 2) * (0.85 + 0.15 * Math.sin(w * 13 + v.phase));
      rays.push(`M${x} ${b0.toFixed(1)}V${(b0 - h).toFixed(1)}`);
      edge.push((x ? 'L' : 'M') + x + ' ' + b0.toFixed(1));
    }
    return { rays: rays.join(''), edge: edge.join('') };
  }, [v]);
  return (
    <FxView
      {...HW}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 2 * CW,
        height: BAN_H,
        transformOrigin: `50% ${(v.base / BAN_H) * 100}%`,
        transform: [
          {
            translateX: t.interpolate({
              inputRange: [0, 1],
              outputRange: v.dir < 0 ? [0, -CW] : [-CW, 0],
            }),
          },
          {
            scaleY: b.interpolate({
              inputRange: [0, 1],
              outputRange: [0.86, 1.12],
            }),
          },
        ],
      }}
    >
      <FxSvg width={2 * CW} height={BAN_H}>
        <Defs>
          <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={v.base + v.amp + 8} x2="0" y2={v.base - v.hgt - v.amp}>
            <Stop offset="0" stopColor={v.cols[0]} stopOpacity="0" />
            <Stop offset="0.1" stopColor={v.cols[0]} stopOpacity="1" />
            <Stop offset="0.35" stopColor={v.cols[1]} stopOpacity="0.75" />
            <Stop offset="0.75" stopColor={v.cols[2]} stopOpacity="0.3" />
            <Stop offset="1" stopColor={v.cols[2]} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d={g.rays} stroke={'url(#' + id + ')'} strokeWidth={2.6} strokeOpacity={0.55} />
        <Path d={g.edge} fill="none" stroke={v.cols[0]} strokeWidth={6} strokeOpacity={0.22} />
        <Path d={g.edge} fill="none" stroke="#EFFFF6" strokeWidth={1.1} strokeOpacity={0.75} />
      </FxSvg>
    </FxView>
  );
}
const VEILS: Veil[] = [
  {
    cols: ['#B6FFD8', '#2BFF9E', '#B07CFF'],
    dur: 19000 * SLOW,
    dir: -1,
    phase: 0,
    amp: 11,
    hgt: 84,
    base: 118,
    breathe: 4200 * SLOW,
  },
  {
    cols: ['#C9FFE9', '#3DE6C0', '#FF7AD9'],
    dur: 27000 * SLOW,
    dir: 1,
    phase: 2.3,
    amp: 9,
    hgt: 64,
    base: 96,
    breathe: 5200 * SLOW,
  },
  {
    cols: ['#E9FFF3', '#7CFFCB', '#5BB8FF'],
    dur: 14000 * SLOW,
    dir: -1,
    phase: 4.4,
    amp: 6,
    hgt: 42,
    base: 136,
    breathe: 3400 * SLOW,
  },
];
/** il cielo e i veli stanno nel banner, sotto il ritratto: si disegnano dentro la tessera */
export function DecoBanner({ i }: { i: number }) {
  const paused = useFxPaused();
  if (i !== 7) return null;
  if (FX_SKIA)
    return (
      <SkiaFxHost w={CW} h={BAN_H} run={!paused}>
        <AuroraSky />
      </SkiaFxHost>
    );
  return <AuroraSky />;
}
function AuroraSky() {
  const stars = useMemo(() => {
    const r = rng(61);
    return Array.from({ length: 34 }, () => ({
      x: r() * CW,
      y: r() * 90,
      r: 0.3 + r() ** 3 * 1.3,
      o: 0.4 + r() * 0.6,
    }));
  }, []);
  return (
    <FxView
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: CW,
        height: BAN_H,
        overflow: 'hidden',
      }}
    >
      <FxSvg width={CW} height={BAN_H} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#030816" stopOpacity="0.92" />
            <Stop offset="0.6" stopColor="#0A1C33" stopOpacity="0.85" />
            <Stop offset="1" stopColor="#0E2A3F" stopOpacity="0.7" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={CW} height={BAN_H} fill="url(#sky)" />
        {stars.map((p, k) => (
          <Circle key={k} cx={p.x} cy={p.y} r={p.r} fill="#FFFFFF" opacity={p.o} />
        ))}
      </FxSvg>
      {VEILS.map((v, k) => (
        <AuroraVeil key={k} v={v} i={k} />
      ))}
      {/* orizzonte: una linea di montagne scure */}
      <FxSvg width={CW} height={BAN_H} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Path d={`M0 ${BAN_H}V142L26 128L44 136L70 118L96 134L122 124L150 138L178 120L204 132L232 116L260 130L284 122L${CW} 132V${BAN_H}Z`} fill="#06101E" opacity={0.9} />
      </FxSvg>
    </FxView>
  );
}
function Aurora({ dark }: { dark: boolean }) {
  return (
    <>
      <Full>
        <Path d={cardRect(4)} fill="none" stroke="#2BFF9E" strokeWidth={7} strokeOpacity={0.14} />
        <Path d={cardRect(1)} fill="none" stroke="#7CFFCB" strokeWidth={1.4} strokeOpacity={0.75} />
      </Full>
      <Twinkle x={X0 + 40} y={Y0 + 20} s={10} delay={0} color="#FFFFFF" />
      <Twinkle x={X0 + 210} y={Y0 + 26} s={8} delay={800 * SLOW} color="#FFF6C9" />
      <Twinkle x={X1 - 30} y={Y0 + 52} s={9} delay={1500 * SLOW} color="#FFFFFF" />
      <Twinkle x={X1 + 10} y={Y0 - 14} s={12} delay={600 * SLOW} color={dark ? '#FFFFFF' : '#C9F7FF'} edge={dark ? undefined : '#2BA98A'} />
    </>
  );
}

/* =================== SAKURA: ramo a pennello e fiori di ciliegio, petali che attraversano la tessera =================== */
function SakuraFall({ x, y, delay, drift, fall }: { x: number; y: number; delay: number; drift: number; fall: number }) {
  const t = useLoop(8000 * SLOW, true, delay);
  return (
    <Bit
      x={x}
      y={y}
      w={14}
      h={14}
      vb="-7 -7 14 14"
      style={{
        opacity: t.interpolate({
          inputRange: [0, 0.08, 0.85, 1],
          outputRange: [0, 1, 0.9, 0],
        }),
        transform: [
          {
            translateY: t.interpolate({
              inputRange: [0, 1],
              outputRange: [0, fall],
            }),
          },
          {
            translateX: t.interpolate({
              inputRange: [0, 0.3, 0.6, 1],
              outputRange: [0, drift, -drift * 0.5, drift],
            }),
          },
          {
            rotate: t.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '600deg'],
            }),
          },
          {
            scaleX: t.interpolate({
              inputRange: [0, 0.25, 0.5, 0.75, 1],
              outputRange: [1, 0.35, 1, 0.35, 1],
            }),
          },
        ],
      }}
    >
      <Path d={SAKURA_PETAL} fill="#FFC2D3" stroke="#E58FAA" strokeWidth={0.5} />
    </Bit>
  );
}
function SakuraCard({ ink }: { ink: string }) {
  const sway = useBack(6000 * SLOW);
  const bark = ink === '#16181C' ? '#3B2A2E' : '#E9DCD6';
  const main = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [X0 - 20, Y0 + 150],
            [X0 - 2, Y0 + 80],
            [X0 + 30, Y0 + 18],
            [X0 + 90, Y0 - 16],
            [X0 + 170, Y0 - 30],
          ],
          1.4,
        ),
        12,
        41,
        0.5,
        1,
        24,
      ),
    [],
  );
  const twA = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [X0 + 30, Y0 + 18],
            [X0 + 60, Y0 + 30],
            [X0 + 96, Y0 + 26],
          ],
          1.2,
        ),
        4.2,
        43,
        0.5,
        0.9,
        10,
      ),
    [],
  );
  const twB = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [X0 + 90, Y0 - 16],
            [X0 + 116, Y0 - 44],
            [X0 + 140, Y0 - 50],
          ],
          1.2,
        ),
        3.6,
        45,
        0.5,
        0.9,
        10,
      ),
    [],
  );
  const twC = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [X0 - 2, Y0 + 80],
            [X0 - 22, Y0 + 66],
            [X0 - 26, Y0 + 50],
          ],
          1.2,
        ),
        3.4,
        47,
        0.5,
        0.9,
        10,
      ),
    [],
  );
  const fl: [number, number, number, number][] = [
    [X0 + 96, Y0 + 26, 1.4, 10],
    [X0 + 70, Y0 + 34, 1, 50],
    [X0 + 140, Y0 - 50, 1.25, -15],
    [X0 + 118, Y0 - 38, 0.9, 30],
    [X0 + 170, Y0 - 30, 1.15, 5],
    [X0 + 50, Y0 + 4, 1.05, -40],
    [X0 + 14, Y0 + 44, 1.2, 20],
    [X0 - 26, Y0 + 50, 1, 70],
    [X0 - 12, Y0 + 96, 0.95, -10],
    [X0 + 150, Y0 - 12, 0.8, 45],
  ];
  return (
    <>
      <FxView
        {...HW}
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: TW,
          height: TH,
          transformOrigin: `${((X0 - 20) / TW) * 100}% ${((Y0 + 150) / TH) * 100}%`,
          transform: [
            {
              rotate: sway.interpolate({
                inputRange: [0, 1],
                outputRange: ['-0.8deg', '0.8deg'],
              }),
            },
          ],
        }}
      >
        <FxSvg width={TW} height={TH}>
          <Defs>
            <BlossomGrad id="skC" />
          </Defs>
          <Ink s={main} color={bark} />
          <Ink s={twA} color={bark} />
          <Ink s={twB} color={bark} />
          <Ink s={twC} color={bark} />
          {fl.map(([x, y, sc, r], i) => (
            <Blossom key={i} x={x} y={y} s={sc} rot={r} id="skC" />
          ))}
          {[
            [X0 + 82, Y0 + 40],
            [X0 + 128, Y0 - 56],
            [X0 + 36, Y0 + 26],
            [X0 - 20, Y0 + 82],
          ].map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={3} fill="#F7A8BE" stroke="#E58FAA" strokeWidth={0.6} />
          ))}
        </FxSvg>
      </FxView>
      <SakuraFall x={X0 + 96} y={Y0 + 30} delay={0} drift={-30} fall={380} />
      <SakuraFall x={X0 + 140} y={Y0 - 40} delay={1700 * SLOW} drift={24} fall={420} />
      <SakuraFall x={X0 + 60} y={Y0 + 20} delay={3200 * SLOW} drift={-18} fall={360} />
      <SakuraFall x={X0 + 170} y={Y0 - 20} delay={4600 * SLOW} drift={34} fall={440} />
      <SakuraFall x={X0 + 20} y={Y0 + 60} delay={6100 * SLOW} drift={-12} fall={300} />
      <SakuraFall x={X0 + 120} y={Y0 + 10} delay={7000 * SLOW} drift={20} fall={400} />
    </>
  );
}

export function DecoBack(_: { i: number }) {
  return null;
}
/** parte davanti alla tessera (indici di DECOS in core/look) */
function DecoInner({ i, ink, dark }: { i: number; ink: string; dark: boolean }) {
  if (i === 1) return <Fulmini />;
  if (i === 2) return <Gattino />;
  if (i === 3) return <Nuvole />;
  if (i === 4) return <SumiE ink={ink} />;
  if (i === 5) return <Costellazioni dark={dark} />;
  if (i === 6) return <Acquerello />;
  if (i === 7) return <Aurora dark={dark} />;
  if (i === 8) return <SakuraCard ink={ink} />;
  return null;
}
export function DecoFront({ i, ink, dark }: { i: number; ink: string; dark: boolean }) {
  const paused = useFxPaused();
  if (!i) return null;
  // app: tutta la decorazione in un'unica tela Skia (invece di tanti livelli grandi come la tessera)
  if (FX_SKIA)
    return (
      <SkiaFxHost w={TW} h={TH} run={!paused}>
        <DecoInner i={i} ink={ink} dark={dark} />
      </SkiaFxHost>
    );
  return <DecoInner i={i} ink={ink} dark={dark} />;
}
