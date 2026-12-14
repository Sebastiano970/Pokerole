// Decorazioni animate attorno al ritratto tondo della tessera allenatore.
// Il ritratto sta nel quadrato 0..100 (centro 50,50, raggio 50); qui si disegna fino a PAD unità fuori.
// Tutte le animazioni usano Animated col driver nativo (spostamenti, rotazioni, scala, opacità), ai tempi ×1,7.
import { useContext, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, View, Platform } from 'react-native';

/** Android: i livelli animati come «texture» della GPU (si muovono senza ridisegnarsi a ogni fotogramma) */
const HW = Platform.OS === 'android' ? ({ renderToHardwareTextureAndroid: true } as const) : {};
import { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SHAPE_PTS } from './shapePts';
import { FxSvg, FxView } from './fxPrim';
import { LIN, SLOW, SkiaModeCtx, arcPts, brush, fxSeg, rng, smoothPts, useBack, useFlicker, useFxPaused, useLoop, type Pt } from './fxkit';
import { FX_SKIA, SkiaFxHost } from './fxSkia';
import { Blossom, BlossomGrad, Ink, SAKURA_PETAL } from './Ink';

const PAD = 30;
const BOX = 100 + 2 * PAD;
const VB = `${-PAD} ${-PAD} ${BOX} ${BOX}`;

export type RingKind = 'scanner' | 'neon' | 'brush' | 'sparkle' | 'fireice' | 'moon' | 'aura' | 'stardust' | 'sakura' | 'galaxy';

/** decorazione per indice di RINGS (core/look): null = solo un tratto semplice o niente */
export const RING_FX: (RingKind | null)[] = [null, 'scanner', 'neon', 'brush', 'sparkle', 'fireice', 'moon', 'aura', 'stardust', 'sakura', 'galaxy'];

const circ = (k: number): Pt[] => {
  const p = SHAPE_PTS[0];
  const out: Pt[] = [];
  for (let i = 0; i < p.length; i += 2) out.push([50 + (p[i] - 50) * k, 50 + (p[i + 1] - 50) * k]);
  return out;
};
const pathOf = (pts: Pt[], close = true) => pts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('') + (close ? 'Z' : '');
const spin = (v: Animated.Value, dir = 1) => ({
  transform: [
    {
      rotate: v.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', dir * 360 + 'deg'],
      }),
    },
  ],
});

/** un livello SVG che occupa tutto il riquadro della decorazione */
function Layer({ u, children, style }: { u: number; children: React.ReactNode; style?: object }) {
  const W = BOX * u;
  return (
    <FxView {...HW} pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: W, height: W }, style]}>
      <FxSvg width={W} height={W} viewBox={VB}>
        {children}
      </FxSvg>
    </FxView>
  );
}

/** un pallino che corre sul cerchio: translate interpolato sui punti */
function Runner({ pts, t, u, r, color, glow, lag = 0, op = 1 }: { pts: Pt[]; t: Animated.Value; u: number; r: number; color: string; glow?: string; lag?: number; op?: number }) {
  const n = pts.length;
  const input = Array.from({ length: n + 1 }, (_, i) => i / n);
  const at = (i: number) => pts[(((i - lag) % n) + n) % n];
  const tx = t.interpolate({
    inputRange: input,
    outputRange: input.map((_, i) => (at(i)[0] + PAD - r) * u),
  });
  const ty = t.interpolate({
    inputRange: input,
    outputRange: input.map((_, i) => (at(i)[1] + PAD - r) * u),
  });
  const d = 2 * r * u;
  return (
    <FxView
      {...HW}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: d,
        height: d,
        borderRadius: d / 2,
        backgroundColor: color,
        opacity: op,
        shadowColor: glow ?? color,
        shadowOpacity: glow ? 1 : 0,
        shadowRadius: d,
        shadowOffset: { width: 0, height: 0 },
        transform: [{ translateX: tx }, { translateY: ty }],
      }}
    />
  );
}

/** stellina a quattro punte che si accende e si spegne */
function Twinkle({ x, y, u, s, delay, color = '#FFFFFF', edge }: { x: number; y: number; u: number; s: number; delay: number; color?: string; edge?: string }) {
  const v = useFlicker([0, 1, 1, 0], 380 * SLOW, 1300 * SLOW, true, delay);
  const size = s * u;
  return (
    <FxView
      {...HW}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (x + PAD) * u - size / 2,
        top: (y + PAD) * u - size / 2,
        width: size,
        height: size,
        opacity: v,
        transform: [
          {
            scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
          },
        ],
      }}
    >
      <FxSvg width={size} height={size} viewBox="-12 -12 24 24">
        <Path d="M0 -12C1.2 -3 3 -1.2 12 0C3 1.2 1.2 3 0 12C-1.2 3 -3 1.2 -12 0C-3 -1.2 -1.2 -3 0 -12Z" fill={color} stroke={edge} strokeWidth={edge ? 1.6 : 0} />
      </FxSvg>
    </FxView>
  );
}

/* ---------- Scanner ---------- */
function Scanner({ u }: { u: number }) {
  const t = useLoop(12000 * SLOW);
  const pts = useMemo(() => circ(1.12), []);
  return (
    <>
      <Layer u={u}>
        <Path d={pathOf(pts)} fill="none" stroke="#FFFFFF" strokeWidth={2} strokeDasharray="4 7" strokeLinecap="round" opacity={0.9} />
      </Layer>
      <Runner pts={pts} t={t} u={u} r={3} color="#7FE3FF" glow="#7FE3FF" />
    </>
  );
}

/* ---------- Neon: colori che scorrono lungo il bordo + scintilla radar ---------- */
const NEON = ['#FF2BD6', '#7A5CFF', '#1FD1FF', '#2BFF9E', '#FFE45C', '#FF8A3D', '#FF2BD6'];
function Neon({ u }: { u: number }) {
  // sul cerchio i colori scorrono ruotando la sfumatura: basta far girare il livello
  const t = useLoop(6000 * SLOW);
  const g = useBack(2400 * SLOW);
  const d = pathOf(circ(1.1));
  return (
    <>
      <Layer u={u} style={spin(t)}>
        <Defs>
          <LinearGradient id="neonG" gradientUnits="userSpaceOnUse" x1={-10} y1={50} x2={110} y2={50}>
            {NEON.map((c, i) => (
              <Stop key={i} offset={i / (NEON.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Path d={d} fill="none" stroke="url(#neonG)" strokeWidth={5} strokeOpacity={0.45} />
        <Path d={d} fill="none" stroke="url(#neonG)" strokeWidth={2.6} />
      </Layer>
      <Layer
        u={u}
        style={[
          spin(t),
          {
            opacity: g.interpolate({
              inputRange: [0, 1],
              outputRange: [0.5, 1],
            }),
          },
        ]}
      >
        <Path d={d} fill="none" stroke="url(#neonG)" strokeWidth={11} strokeOpacity={0.18} />
      </Layer>
      <Layer u={u}>
        <Path d={d} fill="none" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={0.8} />
      </Layer>
    </>
  );
}

/* ---------- Ensō: un pennello traccia l'inchiostro nero lungo il cerchio, resta, svanisce e ricomincia ---------- */
// la pennellata è sempre intera: la scoprono due mezzi riquadri che ruotano (tendina circolare), tutto col driver nativo
const ENSO_A0 = 128; // dove appoggia il pennello (gradi, 0 = destra, senso orario)
function Enso({ u, halo }: { u: number; halo: boolean }) {
  const s0 = useMemo(() => brush(arcPts(50, 50, 59, ENSO_A0, 318, 1.2), 13, 7, 0.42, 1.1, 30), []);
  const W = BOX * u;
  const v0 = useRef(new Animated.Value(0)).current;
  const fade0 = useRef(new Animated.Value(1)).current;
  const off = useFxPaused();
  // dentro Skia: lo stesso ciclo descritto a tempi (parte, scopre la pennellata, aspetta, sfuma)
  const sk = useContext(SkiaModeCtx);
  const fx = useMemo(() => {
    if (!sk) return null;
    const a = 1 + 300 * SLOW;
    const b = a + 2100 * SLOW;
    const c = b + 2600 * SLOW;
    const d = c + 900 * SLOW;
    const per = d + 250 * SLOW;
    return {
      v: fxSeg(per, 0, [[a, b, 0, 1, [0.42, 0, 0.3, 1]]]),
      fade: fxSeg(per, 1, [
        [c, d, 1, 0, [0.25, 0.46, 0.45, 0.94]],
        [d, per, 0, 0, LIN],
      ]),
    };
  }, [sk]);
  const v = fx ? (fx.v as unknown as Animated.Value) : v0;
  const fade = fx ? (fx.fade as unknown as Animated.Value) : fade0;
  useEffect(() => {
    if (off || sk) return;
    const ease = Easing.bezier(0.42, 0, 0.3, 1);
    const a = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(fade, {
            toValue: 1,
            duration: 1,
            useNativeDriver: true,
          }),
          Animated.timing(v, {
            toValue: 0,
            duration: 1,
            useNativeDriver: true,
          }),
        ]),
        Animated.delay(300 * SLOW),
        Animated.timing(v, {
          toValue: 1,
          duration: 2100 * SLOW,
          easing: ease,
          useNativeDriver: true,
        }),
        Animated.delay(2600 * SLOW),
        Animated.timing(fade, {
          toValue: 0,
          duration: 900 * SLOW,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(250 * SLOW),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [v, fade, off, sk]);
  const R0 = ENSO_A0 + 90; // la tendina parte da «ore 12»: la giro fin dove appoggia il pennello
  const deg = (x: number) => x + 'deg';
  const r1 = v.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '180deg', '180deg'],
  });
  const r1n = v.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '-180deg', '-180deg'],
  });
  const r2 = v.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '0deg', '180deg'],
  });
  const r2n = v.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '0deg', '-180deg'],
  });
  const tipRot = v.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const ink = (
    <FxView
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: W,
        height: W,
        transform: [{ rotate: deg(-R0) }],
      }}
    >
      <FxSvg width={W} height={W} viewBox={VB}>
        {halo ? <Path d={s0.wash} fill="#FFFFFF" opacity={0.4} /> : null}
        <Ink s={s0} color="#141414" />
      </FxSvg>
    </FxView>
  );
  const half = W / 2;
  return (
    <FxView
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: W,
        height: W,
        opacity: fade,
        transform: [{ rotate: deg(R0) }],
      }}
    >
      {/* prima metà del giro: finestra destra */}
      <FxView
        style={{
          position: 'absolute',
          left: half,
          top: 0,
          width: half,
          height: W,
          overflow: 'hidden',
        }}
      >
        <FxView
          style={{
            position: 'absolute',
            left: -half,
            top: 0,
            width: half,
            height: W,
            overflow: 'hidden',
            transformOrigin: '100% 50%',
            transform: [{ rotate: r1 }],
          }}
        >
          <FxView
            {...HW}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: W,
              height: W,
              transformOrigin: '50% 50%',
              transform: [{ rotate: r1n }],
            }}
          >
            {ink}
          </FxView>
        </FxView>
      </FxView>
      {/* seconda metà: finestra sinistra */}
      <FxView
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: half,
          height: W,
          overflow: 'hidden',
        }}
      >
        <FxView
          style={{
            position: 'absolute',
            left: half,
            top: 0,
            width: half,
            height: W,
            overflow: 'hidden',
            transformOrigin: '0% 50%',
            transform: [{ rotate: r2 }],
          }}
        >
          <FxView
            {...HW}
            style={{
              position: 'absolute',
              left: -half,
              top: 0,
              width: W,
              height: W,
              transformOrigin: '50% 50%',
              transform: [{ rotate: r2n }],
            }}
          >
            {ink}
          </FxView>
        </FxView>
      </FxView>
      {/* la punta del pennello che corre davanti all'inchiostro */}
      <FxView
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: W,
          height: W,
          transform: [{ rotate: tipRot }],
          opacity: v.interpolate({
            inputRange: [0, 0.03, 0.8, 0.9, 1],
            outputRange: [0, 1, 0.85, 0, 0],
          }),
        }}
      >
        <FxView
          {...HW}
          style={{
            position: 'absolute',
            left: half - 5 * u,
            top: (PAD - 9 - 6) * u,
            width: 10 * u,
            height: 12 * u,
            borderRadius: 6 * u,
            backgroundColor: '#141414',
            transform: [
              {
                scale: v.interpolate({
                  inputRange: [0, 0.45, 1],
                  outputRange: [1.15, 1, 0.35],
                }),
              },
            ],
          }}
        />
      </FxView>
    </FxView>
  );
}

/* ---------- Scintille: filo d'oro con stelline ---------- */
function Sparkle({ u }: { u: number }) {
  const pts = useMemo(() => circ(1.1), []);
  const stars = pts.filter((_, i) => i % 9 === 3);
  return (
    <>
      <Layer u={u}>
        <Path d={pathOf(pts)} fill="none" stroke="#E5C46B" strokeWidth={3.2} />
        <Path d={pathOf(pts)} fill="none" stroke="#FFF3C4" strokeWidth={0.8} opacity={0.8} />
      </Layer>
      {stars.map(([x, y], i) => (
        <Twinkle key={i} x={x} y={y} u={u} s={i % 2 ? 13 : 17} delay={((i * 5) % stars.length) * 200 * SLOW} edge="#E5C46B" />
      ))}
    </>
  );
}

/* ---------- Fuoco e ghiaccio: due mezzelune luminose che girano ---------- */
function FireIce({ u }: { u: number }) {
  const t = useLoop(9000 * SLOW);
  const g = useBack(2600 * SLOW);
  const arc = (a0: number) => {
    const p = arcPts(50, 50, 57, a0, 170, 2);
    return pathOf(p, false);
  };
  const sparks = useMemo(() => {
    const r = rng(11);
    return Array.from({ length: 14 }, (_, i) => {
      const a = (i < 7 ? 180 : 0) + r() * 170;
      const rr = 58 + (r() - 0.3) * 10;
      return {
        x: 50 + Math.cos((a * Math.PI) / 180) * rr,
        y: 50 + Math.sin((a * Math.PI) / 180) * rr,
        r: 0.6 + r() * 1.2,
        c: i < 7 ? '#FFD27A' : '#BFF0FF',
      };
    });
  }, []);
  return (
    <>
      <Layer u={u} style={spin(t)}>
        <Defs>
          <LinearGradient id="fiF" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFE07A" />
            <Stop offset="0.5" stopColor="#FF8A2B" />
            <Stop offset="1" stopColor="#E8380D" />
          </LinearGradient>
          <LinearGradient id="fiI" x1="1" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor="#E9FBFF" />
            <Stop offset="0.5" stopColor="#4FB8FF" />
            <Stop offset="1" stopColor="#3A4BFF" />
          </LinearGradient>
        </Defs>
        {[14, 8, 4.5, 2.2].map((w, i) => (
          <G key={w} opacity={[0.12, 0.25, 0.6, 1][i]}>
            <Path d={arc(185)} fill="none" stroke="url(#fiF)" strokeWidth={w} strokeLinecap="round" />
            <Path d={arc(5)} fill="none" stroke="url(#fiI)" strokeWidth={w} strokeLinecap="round" />
          </G>
        ))}
        {sparks.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.c} />
        ))}
      </Layer>
      <Layer
        u={u}
        style={{
          opacity: g.interpolate({
            inputRange: [0, 1],
            outputRange: [0.25, 0.7],
          }),
        }}
      >
        <Defs>
          <RadialGradient id="fiGlow" cx="50" cy="50" r="68" gradientUnits="userSpaceOnUse">
            <Stop offset="0.72" stopColor="#FFFFFF" stopOpacity="0" />
            <Stop offset="0.84" stopColor="#B57CFF" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#B57CFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={50} cy={50} r={68} fill="url(#fiGlow)" />
      </Layer>
    </>
  );
}

/* ---------- Luna e fiori (cute) ---------- */
/** mezzaluna: la parte del cerchio grande che resta fuori dal cerchio spostato */
function crescent(): string {
  const C1: Pt = [50, 50];
  const R1 = 65;
  const C2: Pt = [63, 37];
  const R2 = 60;
  const ring = (c: Pt, r: number, keep: (p: Pt) => boolean) => {
    const all = Array.from({ length: 360 }, (_, a) => [c[0] + Math.cos((a * Math.PI) / 180) * r, c[1] + Math.sin((a * Math.PI) / 180) * r] as Pt);
    const ok = all.map(keep);
    const s0 = ok.findIndex((v, i) => v && !ok[(i + 359) % 360]);
    const out: Pt[] = [];
    for (let i = 0; i < 360; i++) {
      const j = (s0 + i) % 360;
      if (!ok[j]) break;
      out.push(all[j]);
    }
    return out;
  };
  const outer = ring(C1, R1, (p) => Math.hypot(p[0] - C2[0], p[1] - C2[1]) > R2);
  let inner = ring(C2, R2, (p) => Math.hypot(p[0] - C1[0], p[1] - C1[1]) < R1);
  const end = outer[outer.length - 1];
  if (Math.hypot(inner[0][0] - end[0], inner[0][1] - end[1]) > Math.hypot(inner[inner.length - 1][0] - end[0], inner[inner.length - 1][1] - end[1])) inner = inner.reverse();
  return pathOf([...outer, ...inner]);
}
function Bloom({ x, y, s, rot = 0 }: { x: number; y: number; s: number; rot?: number }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <Path key={a} d="M0 0C-4.2 -3 -4.6 -9.5 0 -11.5C4.6 -9.5 4.2 -3 0 0Z" fill="url(#petal)" stroke="#B9A2EE" strokeWidth={0.45} transform={`rotate(${a})`} />
      ))}
      <Circle r={2.3} fill="#FFD36B" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <Circle key={a} cx={0} cy={-3.1} r={0.55} fill="#E5A12A" transform={`rotate(${a})`} />
      ))}
    </G>
  );
}
function Moon({ u }: { u: number }) {
  const glow = useBack(3600 * SLOW);
  const sway = useBack(5200 * SLOW);
  const star = useBack(3000 * SLOW, true, 400);
  const W = BOX * u;
  const d = useMemo(crescent, []);
  return (
    <>
      <Layer
        u={u}
        style={{
          opacity: glow.interpolate({
            inputRange: [0, 1],
            outputRange: [0.35, 0.8],
          }),
        }}
      >
        <Path d={d} fill="none" stroke="#C9B6FF" strokeWidth={9} strokeOpacity={0.35} strokeLinejoin="round" />
      </Layer>
      <Layer u={u}>
        <Defs>
          <LinearGradient id="moonG" x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.55" stopColor="#EFE7FF" />
            <Stop offset="1" stopColor="#C2ABFF" />
          </LinearGradient>
        </Defs>
        <Path d={d} fill="url(#moonG)" stroke="#A88BEA" strokeWidth={0.9} strokeLinejoin="round" />
        {/* crateri appena accennati nella parte spessa */}
        <Circle cx={0} cy={64} r={2.6} fill="#B9A2EE" opacity={0.35} />
        <Circle cx={-8} cy={46} r={1.6} fill="#B9A2EE" opacity={0.3} />
        <Circle cx={10} cy={84} r={1.9} fill="#B9A2EE" opacity={0.3} />
      </Layer>
      {/* mazzolino di fiori: ondeggia piano attorno al suo centro */}
      <FxView
        {...HW}
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: W,
          height: W,
          transformOrigin: `${((12 + PAD) / BOX) * 100}% ${((98 + PAD) / BOX) * 100}%`,
          transform: [
            {
              rotate: sway.interpolate({
                inputRange: [0, 1],
                outputRange: ['-4deg', '4deg'],
              }),
            },
          ],
        }}
      >
        <FxSvg width={W} height={W} viewBox={VB}>
          <Defs>
            <LinearGradient id="petal" x1="0" y1="0" x2="0" y2="-1">
              <Stop offset="0" stopColor="#E7DCFF" />
              <Stop offset="1" stopColor="#FFFFFF" />
            </LinearGradient>
          </Defs>
          <Path d="M2 108C-6 104 -12 96 -13 86C-6 90 -1 98 2 108Z" fill="#8FD3B6" stroke="#5FAF8C" strokeWidth={0.5} />
          <Path d="M24 112C30 108 33 100 32 92C26 97 23 104 24 112Z" fill="#8FD3B6" stroke="#5FAF8C" strokeWidth={0.5} />
          <Bloom x={10} y={100} s={1.35} rot={10} />
          <Bloom x={-6} y={82} s={0.95} rot={-20} />
          <Bloom x={27} y={108} s={0.85} rot={30} />
          <Circle cx={-10} cy={98} r={2.4} fill="#F4EDFF" stroke="#B9A2EE" strokeWidth={0.5} />
          <Circle cx={36} cy={100} r={1.9} fill="#F4EDFF" stroke="#B9A2EE" strokeWidth={0.5} />
        </FxSvg>
      </FxView>
      {/* stellina appesa alla punta in alto */}
      <FxView
        {...HW}
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: W,
          height: W,
          transformOrigin: `${((106 + PAD) / BOX) * 100}% ${((14 + PAD) / BOX) * 100}%`,
          transform: [
            {
              rotate: star.interpolate({
                inputRange: [0, 1],
                outputRange: ['-12deg', '12deg'],
              }),
            },
          ],
        }}
      >
        <FxSvg width={W} height={W} viewBox={VB}>
          <Path d="M106 14V30" stroke="#B9A2EE" strokeWidth={0.7} />
          <Path d="M106 27l2 4.2 4.6.7-3.3 3.2.8 4.6-4.1-2.2-4.1 2.2.8-4.6-3.3-3.2 4.6-.7z" fill="#FFE08A" stroke="#E2B640" strokeWidth={0.7} strokeLinejoin="round" />
        </FxSvg>
      </FxView>
      <Twinkle x={110} y={60} u={u} s={11} delay={0} color="#FFF6C9" />
      <Twinkle x={84} y={-14} u={u} s={9} delay={700 * SLOW} color="#FFFFFF" />
      <Twinkle x={-16} y={40} u={u} s={10} delay={1300 * SLOW} color="#FFF6C9" />
      <Twinkle x={52} y={118} u={u} s={8} delay={1900 * SLOW} color="#FFFFFF" />
    </>
  );
}

/* ---------- Aura magica: fumo che ondeggia ---------- */
function wisp(seed: number, rad: number, amp: number) {
  const r = rng(seed);
  const k = [2 + Math.floor(r() * 2), 4 + Math.floor(r() * 2), 7];
  const ph = k.map(() => r() * Math.PI * 2);
  const pts: Pt[] = [];
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const rr = rad + amp * (Math.sin(a * k[0] + ph[0]) * 0.6 + Math.sin(a * k[1] + ph[1]) * 0.3 + Math.sin(a * k[2] + ph[2]) * 0.15);
    pts.push([50 + Math.cos(a) * rr, 50 + Math.sin(a) * rr]);
  }
  return pathOf(pts);
}
function Aura({ u }: { u: number }) {
  const a = useLoop(14000 * SLOW);
  const b = useLoop(19000 * SLOW);
  const c = useLoop(11000 * SLOW);
  const br = useBack(4400 * SLOW);
  const ds = useMemo(() => [wisp(3, 58, 6), wisp(8, 60, 7.5), wisp(13, 56, 5)], []);
  const one = (d: string, col: string, v: Animated.Value, dir: number, w: number) => (
    <Layer
      u={u}
      style={{
        transform: [
          ...spin(v, dir).transform,
          {
            scale: br.interpolate({
              inputRange: [0, 1],
              outputRange: [0.98, 1.04],
            }),
          },
        ],
      }}
    >
      <Path d={d} fill="none" stroke={col} strokeWidth={w * 3.2} strokeOpacity={0.12} />
      <Path d={d} fill="none" stroke={col} strokeWidth={w * 1.6} strokeOpacity={0.3} />
      <Path d={d} fill="none" stroke="#FFFFFF" strokeWidth={w * 0.5} strokeOpacity={0.75} />
    </Layer>
  );
  return (
    <>
      {one(ds[0], '#9B7BFF', a, 1, 3)}
      {one(ds[1], '#C9B8FF', b, -1, 2.4)}
      {one(ds[2], '#7FC8FF', c, 1, 2)}
      <Twinkle x={102} y={18} u={u} s={9} delay={0} />
      <Twinkle x={-6} y={78} u={u} s={8} delay={900 * SLOW} />
      <Twinkle x={30} y={-10} u={u} s={7} delay={1600 * SLOW} />
    </>
  );
}

/* ---------- Polvere di stelle: due giri di brillantini che orbitano ---------- */
function Stardust({ u }: { u: number }) {
  const a = useLoop(16000 * SLOW);
  const b = useLoop(24000 * SLOW);
  const tw = useBack(1800 * SLOW);
  const ring1 = useMemo(() => {
    const r = rng(21);
    return Array.from({ length: 34 }, () => {
      const ang = r() * Math.PI * 2;
      const rr = 55 + r() * 9;
      return {
        x: 50 + Math.cos(ang) * rr,
        y: 50 + Math.sin(ang) * rr,
        r: 0.3 + r() * 1.3,
        o: 0.4 + r() * 0.6,
      };
    });
  }, []);
  const ring2 = useMemo(() => {
    const r = rng(34);
    return Array.from({ length: 22 }, () => {
      const ang = r() * Math.PI * 2;
      const rr = 60 + r() * 12;
      return {
        x: 50 + Math.cos(ang) * rr,
        y: 50 + Math.sin(ang) * rr,
        r: 0.4 + r() * 1.6,
        o: 0.3 + r() * 0.6,
      };
    });
  }, []);
  return (
    <>
      <Layer u={u}>
        <Circle cx={50} cy={50} r={54} fill="none" stroke="#FFE9A8" strokeWidth={1.2} strokeOpacity={0.85} />
      </Layer>
      <Layer u={u} style={spin(a)}>
        {ring1.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={i % 3 ? '#FFFFFF' : '#FFE08A'} opacity={p.o} />
        ))}
      </Layer>
      <Layer
        u={u}
        style={{
          ...spin(b, -1),
          opacity: tw.interpolate({
            inputRange: [0, 1],
            outputRange: [0.45, 1],
          }),
        }}
      >
        {ring2.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={i % 2 ? '#C9F2FF' : '#FFFFFF'} opacity={p.o} />
        ))}
      </Layer>
      <Twinkle x={104} y={30} u={u} s={14} delay={0} color="#FFF6C9" />
      <Twinkle x={-8} y={60} u={u} s={11} delay={700 * SLOW} />
      <Twinkle x={60} y={112} u={u} s={9} delay={1300 * SLOW} color="#FFF6C9" />
    </>
  );
}

/* ---------- Sakura: ramo a pennello che abbraccia il ritratto, fiori di ciliegio e petali che cadono ---------- */
function FallPetal({ u, x, y, delay, drift, fall }: { u: number; x: number; y: number; delay: number; drift: number; fall: number }) {
  const t = useLoop(4600 * SLOW, true, delay);
  const S = 9 * u;
  return (
    <FxView
      {...HW}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (x + PAD) * u - S / 2,
        top: (y + PAD) * u - S / 2,
        width: S,
        height: S,
        opacity: t.interpolate({
          inputRange: [0, 0.12, 0.8, 1],
          outputRange: [0, 1, 0.9, 0],
        }),
        transform: [
          {
            translateY: t.interpolate({
              inputRange: [0, 1],
              outputRange: [0, fall * u],
            }),
          },
          {
            translateX: t.interpolate({
              inputRange: [0, 0.35, 0.7, 1],
              outputRange: [0, drift * u, -drift * 0.4 * u, drift * 0.7 * u],
            }),
          },
          {
            rotate: t.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '420deg'],
            }),
          },
        ],
      }}
    >
      <FxSvg width={S} height={S} viewBox="-7 -7 14 14">
        <Path d={SAKURA_PETAL} fill="#FFC2D3" stroke="#E58FAA" strokeWidth={0.5} />
      </FxSvg>
    </FxView>
  );
}
function Sakura({ u }: { u: number }) {
  const sway = useBack(5600 * SLOW);
  const W = BOX * u;
  // ramo principale: dal basso a sinistra sale attorno al ritratto fino in alto a destra; due rametti
  const br = useMemo(() => brush(arcPts(50, 50, 60, 150, 170, 1.2), 5.4, 31, 0.55, 0.9, 14), []);
  const tw1 = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [3, 32],
            [-6, 18],
            [-12, 10],
          ],
          1,
        ),
        2.6,
        33,
        0.5,
        0.8,
        8,
      ),
    [],
  );
  const tw2 = useMemo(
    () =>
      brush(
        smoothPts(
          [
            [60, -10],
            [72, -18],
            [84, -18],
          ],
          1,
        ),
        2.4,
        35,
        0.5,
        0.8,
        8,
      ),
    [],
  );
  const flowers: [number, number, number, number][] = [
    [-6, 74, 1.05, 10],
    [-10, 50, 0.85, 40],
    [-12, 10, 0.95, -20],
    [6, 16, 0.7, 60],
    [22, -6, 1.1, 15],
    [46, -11, 0.8, -30],
    [84, -18, 0.9, 25],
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
          width: W,
          height: W,
          transformOrigin: `${((5 + PAD) / BOX) * 100}% ${((85 + PAD) / BOX) * 100}%`,
          transform: [
            {
              rotate: sway.interpolate({
                inputRange: [0, 1],
                outputRange: ['-1.6deg', '1.6deg'],
              }),
            },
          ],
        }}
      >
        <FxSvg width={W} height={W} viewBox={VB}>
          <Defs>
            <BlossomGrad id="skR" />
          </Defs>
          <Ink s={br} color="#3B2A2E" />
          <Ink s={tw1} color="#3B2A2E" />
          <Ink s={tw2} color="#3B2A2E" />
          {flowers.map(([x, y, sc, r], i) => (
            <Blossom key={i} x={x} y={y} s={sc} rot={r} id="skR" />
          ))}
          <Circle cx={-14} cy={64} r={2.4} fill="#F7A8BE" stroke="#E58FAA" strokeWidth={0.5} />
          <Circle cx={34} cy={-14} r={2} fill="#F7A8BE" stroke="#E58FAA" strokeWidth={0.5} />
          <Circle cx={68} cy={-22} r={1.8} fill="#F7A8BE" stroke="#E58FAA" strokeWidth={0.5} />
        </FxSvg>
      </FxView>
      <FallPetal u={u} x={22} y={-2} delay={0} drift={-8} fall={90} />
      <FallPetal u={u} x={82} y={-14} delay={1600 * SLOW} drift={10} fall={110} />
      <FallPetal u={u} x={-8} y={30} delay={2900 * SLOW} drift={-6} fall={70} />
      <FallPetal u={u} x={48} y={-8} delay={3900 * SLOW} drift={7} fall={100} />
    </>
  );
}

/* ---------- Galassia: spirale di polvere di stelle che gira attorno al ritratto ---------- */
function Galaxy({ u }: { u: number }) {
  const a = useLoop(30000 * SLOW);
  const b = useLoop(44000 * SLOW);
  const g = useBack(4200 * SLOW);
  const arms = useMemo(() => {
    const r = rng(51);
    const out: { x: number; y: number; r: number; c: string; o: number }[] = [];
    const C = ['#FFFFFF', '#E3D6FF', '#C9E4FF', '#FFE9C2', '#FFC2E0'];
    for (let arm = 0; arm < 3; arm++) {
      for (let i = 0; i < 110; i++) {
        const t = i / 109;
        const rad = 53 + t * 24 + (r() - 0.5) * 4;
        const ang = (arm * 2 * Math.PI) / 3 + t * 2.6 + (r() - 0.5) * 0.18;
        out.push({
          x: 50 + Math.cos(ang) * rad,
          y: 50 + Math.sin(ang) * rad,
          r: (1 - t * 0.6) * (0.6 + r() * 1.5),
          c: C[Math.floor(r() * C.length)],
          o: (1 - t * 0.5) * (0.6 + r() * 0.4),
        });
      }
    }
    return out;
  }, []);
  const dust = useMemo(() => {
    const r = rng(57);
    return Array.from({ length: 40 }, () => {
      const ang = r() * Math.PI * 2;
      const rad = 54 + r() * 22;
      return {
        x: 50 + Math.cos(ang) * rad,
        y: 50 + Math.sin(ang) * rad,
        r: 0.3 + r() * 0.8,
        o: 0.3 + r() * 0.5,
      };
    });
  }, []);
  return (
    <>
      <Layer
        u={u}
        style={{
          opacity: g.interpolate({
            inputRange: [0, 1],
            outputRange: [0.55, 1],
          }),
        }}
      >
        <Defs>
          <RadialGradient id="neb" cx="50" cy="50" r="78" gradientUnits="userSpaceOnUse">
            <Stop offset="0.62" stopColor="#7B5CFF" stopOpacity="0" />
            <Stop offset="0.72" stopColor="#7B5CFF" stopOpacity="0.45" />
            <Stop offset="0.84" stopColor="#E05BC8" stopOpacity="0.22" />
            <Stop offset="1" stopColor="#3B6BFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={50} cy={50} r={78} fill="url(#neb)" />
        <Circle cx={50} cy={50} r={53} fill="none" stroke="#E3D6FF" strokeWidth={1.2} strokeOpacity={0.85} />
      </Layer>
      <Layer u={u} style={spin(a)}>
        {arms.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.c} opacity={p.o} />
        ))}
      </Layer>
      <Layer u={u} style={spin(b, -1)}>
        {dust.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#FFFFFF" opacity={p.o} />
        ))}
      </Layer>
      <Twinkle x={106} y={22} u={u} s={13} delay={0} color="#FFF6C9" />
      <Twinkle x={-10} y={70} u={u} s={10} delay={900 * SLOW} />
      <Twinkle x={70} y={114} u={u} s={8} delay={1700 * SLOW} color="#E3D6FF" />
    </>
  );
}

/**
 * la decorazione animata attorno al ritratto tondo: va messa nello stesso riquadro del ritratto
 * (size × size, viewBox −6..106) e copre anche fuori, dove la decorazione si allarga
 */
export function RingFx({ kind, size, ink }: { kind: RingKind; size: number; ink: string }) {
  const u = size / 112; // un'unità del disegno del ritratto in pixel
  const off = (PAD - 6) * u;
  const W = BOX * u;
  const k = kind;
  const paused = useFxPaused();
  const parts = (
    <>
      {k === 'scanner' ? <Scanner u={u} /> : null}
      {k === 'neon' ? <Neon u={u} /> : null}
      {k === 'brush' ? <Enso u={u} halo={ink === '#FFFFFF'} /> : null}
      {k === 'sparkle' ? <Sparkle u={u} /> : null}
      {k === 'fireice' ? <FireIce u={u} /> : null}
      {k === 'moon' ? <Moon u={u} /> : null}
      {k === 'aura' ? <Aura u={u} /> : null}
      {k === 'stardust' ? <Stardust u={u} /> : null}
      {k === 'sakura' ? <Sakura u={u} /> : null}
      {k === 'galaxy' ? <Galaxy u={u} /> : null}
    </>
  );
  // app: tutto l'anello in un'unica tela Skia
  if (FX_SKIA)
    return (
      <SkiaFxHost w={W} h={W} run={!paused} style={{ left: -off, top: -off }}>
        {parts}
      </SkiaFxHost>
    );
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -off, top: -off, width: W, height: W }}>
      {parts}
    </View>
  );
}
