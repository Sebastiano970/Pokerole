// Animazione della cattura (bozza V3), tutta ×1,7 e solo Animated con il driver nativo.
// Fase «A»: lancio, il Pokémon entra nella sfera, la sfera cade e aspetta l'esito del Master.
// Poi l'esito: preso (3 scossoni e click), si libera (0–3 scossoni) o fallimento critico (la sfera si rompe).
// La sfera è l'icona dell'oggetto lanciato (divisa in due metà per aprirsi), il Pokémon il suo sprite.
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop, Circle as SCircle } from 'react-native-svg';
import { Image } from '../Img';
import { G5Img } from '../g5';
import { bz, IN_OUT, kf, SLOW } from './kf';
import { F } from '../theme';
import { play, playCry, prefetchCries, type Sound, SOUNDS } from '../../audio/sound';
import { MonImg } from '../../screens/master/encParts';
import { ART, SPRITES } from '../../data/images';
import { P, spByKey } from '../../core/db';

const dexOf = (sk: string) => {
  const i = spByKey[sk];
  return i != null ? P[i]?.d : undefined;
};

export type CapOut = 'ok' | 'e0' | 'e1' | 'e2' | 'e3' | 'cr';
export type CapPhase = 'A' | CapOut;

const W = 390;
const H = 844;
const BX = 153;
const BY = 398;
const BS = 84;

/** fotogrammi con una curva diversa per ogni tratto (come animation-timing-function nei keyframes) */
function seg(t: Animated.Value, total: number, delay: number, dur: number, fr: [number, number, ((x: number) => number)?][]) {
  const inR: number[] = [0];
  const out: number[] = [fr[0][1]];
  const at = (p: number) => Math.max(0, Math.min(1, (delay + p * dur) / total));
  for (let i = 0; i < fr.length; i++) {
    const [p, v] = fr[i];
    const prev = fr[i - 1];
    if (prev) {
      const e = prev[2] ?? ((x: number) => x);
      for (let k = 1; k < 8; k++) {
        const x = at(prev[0] + ((p - prev[0]) * k) / 8);
        if (x > inR[inR.length - 1]) {
          inR.push(x);
          out.push(prev[1] + (v - prev[1]) * e(k / 8));
        }
      }
    }
    const x = at(p);
    if (x > inR[inR.length - 1]) {
      inR.push(x);
      out.push(v);
    }
  }
  if (inR[inR.length - 1] < 1) {
    inR.push(1);
    out.push(out[out.length - 1]);
  }
  return t.interpolate({ inputRange: inR, outputRange: out, extrapolate: 'clamp' });
}
const deg = (x: Animated.AnimatedInterpolation<number>) => x.interpolate({ inputRange: [-3600, 3600], outputRange: ['-3600deg', '3600deg'] });
/** rotazione attorno a un punto (dx, dy dal centro della vista) */
const around = (r: Animated.AnimatedInterpolation<number>, dx: number, dy: number) => [{ translateX: dx }, { translateY: dy }, { rotate: deg(r) }, { translateX: -dx }, { translateY: -dy }];

const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

/** paesaggio di sfondo */
function Scene() {
  return (
    <>
      <Svg style={StyleSheet.absoluteFill} width={W} height={H}>
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#7FC3EA" />
            <Stop offset=".34" stopColor="#B9DDF0" />
            <Stop offset=".52" stopColor="#F7DDB0" />
            <Stop offset=".58" stopColor="#F6C98A" />
          </LinearGradient>
          <RadialGradient id="sun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF7D6" stopOpacity=".95" />
            <Stop offset=".57" stopColor="#FFE296" stopOpacity=".4" />
            <Stop offset="1" stopColor="#FFE296" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#74B05F" />
            <Stop offset=".4" stopColor="#5C9A4B" />
            <Stop offset="1" stopColor="#4A8640" />
          </LinearGradient>
          <RadialGradient id="glow" cx="50%" cy="40%" r="50%">
            <Stop offset="0" stopColor="#FFF0BE" stopOpacity=".35" />
            <Stop offset="1" stopColor="#FFF0BE" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={W} height={H} fill="url(#sky)" />
        <SCircle cx={310} cy={230} r={80} fill="url(#sun)" />
        <Path d="M0 370C60 330 110 350 160 362s110-40 170-30 60 30 60 30v80H0z" fill="#A9C9A0" />
        <Path d="M0 400c50-24 120-30 190-12s140 0 200-14v66H0z" fill="#86B777" />
        <Rect x="0" y="410" width={W} height={H - 410} fill="url(#grass)" />
        <Rect x="-20" y="440" width={W + 40} height="90" rx="200" fill="url(#glow)" />
      </Svg>
    </>
  );
}

/** la sfera: icona dell'oggetto in due metà, la superiore si apre sul cardine a sinistra */
function Ball({ img, top }: { img: number | undefined; top?: { transform: object[] } }) {
  return (
    <View style={{ width: BS, height: BS }}>
      <View style={{ position: 'absolute', left: 0, top: BS / 2, width: BS, height: BS / 2, overflow: 'hidden' }}>
        <Image source={img} style={{ position: 'absolute', left: 0, top: -BS / 2, width: BS, height: BS }} contentFit="contain" />
      </View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: BS, height: BS / 2, overflow: 'hidden' }, top]}>
        <Image source={img} style={{ position: 'absolute', left: 0, top: 0, width: BS, height: BS }} contentFit="contain" />
      </Animated.View>
    </View>
  );
}
/** cardine della metà superiore (5,32 su 64 → in basso a sinistra della metà) */
const HINGE = { dx: (5 / 64) * BS - BS / 2, dy: BS / 4 };

function Star({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 1.5l3 7 7.5.7-5.7 5 1.7 7.3L12 17.6 5.5 21.5l1.7-7.3-5.7-5 7.5-.7z" fill="#FFE27A" stroke="#FFFFFF" strokeWidth={1.2} />
    </Svg>
  );
}

const PARTS: [number, number, number, number, number][] = [
  [150, 340, 45, -48, 900], [240, 350, -45, -58, 950], [175, 410, 20, -118, 990], [220, 420, -25, -128, 1040], [130, 390, 65, -98, 1080],
  [260, 395, -65, -103, 1120], [195, 330, 0, -38, 1170], [160, 450, 35, -158, 1220], [230, 455, -35, -163, 1260], [200, 380, -5, -88, 1300],
  [145, 430, 50, -138, 1350], [250, 430, -55, -138, 1400], [185, 460, 10, -168, 1440], [210, 345, -15, -53, 1480],
];
const STARS: [number, number][] = [[-92, -30], [-56, -84], [0, -108], [56, -84], [92, -30]];
const FRAGS: [number, number, number, string][] = [[-70, -60, -140, '#E3350D'], [60, -80, 160, '#E3350D'], [-40, 40, 90, '#C9D3DA'], [70, 30, -120, '#FFFFFF'], [0, -100, 200, '#13202A'], [-90, 10, -60, '#C9D3DA']];

/** tempi per esito (s, dalla bozza): fine dell'animazione, timbro, zoom indietro, scheda, apertura (si libera) */
const OUT_T: Record<CapOut, { wob: number; stamp: number; zoom: number; card: number; open?: number; total: number }> = {
  ok: { wob: 2.41, stamp: 3.0, zoom: 3.05, card: 3.65, total: 4.2 },
  e0: { wob: 0.46, stamp: 1.06, zoom: 1.11, card: 1.71, open: 0.91, total: 2.3 },
  e1: { wob: 1.26, stamp: 1.86, zoom: 1.91, card: 2.51, open: 1.71, total: 3.1 },
  e2: { wob: 2.06, stamp: 2.66, zoom: 2.71, card: 3.31, open: 2.51, total: 3.9 },
  e3: { wob: 2.86, stamp: 3.46, zoom: 3.51, card: 4.11, open: 3.31, total: 4.7 },
  cr: { wob: 0.01, stamp: 1.7, zoom: 1.75, card: 2.35, total: 3.0 },
};
/** rotazioni dello scossone (wob*): [percentuale, gradi, scala] */
const WOB: Record<CapOut, [number, number, number][]> = {
  ok: [[0, 0, 1], [0.0498, -22, 1], [0.1079, 14, 1], [0.1577, 0, 1], [0.332, 0, 1], [0.3817, -26, 1], [0.4398, 16, 1], [0.4896, 0, 1], [0.6639, 0, 1], [0.7137, -30, 1], [0.7718, 19, 1], [0.8216, 0, 1], [1, 0, 1]],
  e0: [[0, 0, 1], [0.1739, -34, 1], [0.3478, 30, 1], [0.5217, -36, 1.05], [0.6957, 30, 1.1], [0.913, 0, 1.15], [1, 0, 1.15]],
  e1: [[0, 0, 1], [0.0952, -22, 1], [0.2063, 14, 1], [0.3016, 0, 1], [0.6349, 0, 1], [0.6984, -34, 1], [0.7619, 30, 1], [0.8254, -36, 1.05], [0.8889, 30, 1.1], [0.9683, 0, 1.15], [1, 0, 1.15]],
  e2: [[0, 0, 1], [0.0583, -22, 1], [0.1262, 14, 1], [0.1845, 0, 1], [0.3883, 0, 1], [0.4466, -26, 1], [0.5146, 16, 1], [0.5728, 0, 1], [0.7767, 0, 1], [0.8155, -34, 1], [0.8544, 30, 1], [0.8932, -36, 1.05], [0.932, 30, 1.1], [0.9806, 0, 1.15], [1, 0, 1.15]],
  e3: [[0, 0, 1], [0.042, -22, 1], [0.0909, 14, 1], [0.1329, 0, 1], [0.2797, 0, 1], [0.3217, -26, 1], [0.3706, 16, 1], [0.4126, 0, 1], [0.5594, 0, 1], [0.6014, -30, 1], [0.6503, 19, 1], [0.6923, 0, 1], [0.8392, 0, 1], [0.8671, -34, 1], [0.8951, 30, 1], [0.9231, -36, 1.05], [0.951, 30, 1.1], [0.986, 0, 1.15], [1, 0, 1.15]],
  cr: [[0, 0, 1], [1, 0, 1]],
};
/** suoni (s dalla bozza) */
const SND_A: [number, keyof typeof SOUNDS][] = [[0.6, 'throw'], [1.3, 'drop'], [2.6, 'drop']];
const SND_B: Record<CapOut, [number, keyof typeof SOUNDS][]> = {
  ok: [[0.45, 'shake'], [1.25, 'shake'], [2.05, 'shake'], [2.85, 'confirmed'], [2.85, 'success']],
  e0: [[0.51, 'shake']],
  e1: [[0.45, 'shake'], [1.31, 'shake']],
  e2: [[0.45, 'shake'], [1.25, 'shake'], [2.11, 'shake']],
  e3: [[0.45, 'shake'], [1.25, 'shake'], [2.05, 'shake'], [2.91, 'shake']],
  cr: [[0.55, 'shake'], [0.8, 'shake'], [1.55, 'hit']],
};
/** spie in alto: [secondo, gialla o rossa] */
const LIGHTS: Record<CapOut, [number, 'y' | 'r'][]> = {
  ok: [[0.85, 'y'], [1.65, 'y'], [2.45, 'y']],
  e0: [[0.91, 'r']],
  e1: [[0.85, 'y'], [1.71, 'r']],
  e2: [[0.85, 'y'], [1.65, 'y'], [2.51, 'r']],
  e3: [[0.85, 'y'], [1.65, 'y'], [2.45, 'y']],
  cr: [[1.55, 'r']],
};

export interface CaptureInfo {
  ball: string;
  ballImg: number | undefined;
  sk: string;
  /** cromatico */
  sh?: boolean;
  name: string;
  /** riga sotto il nome nella scheda «preso» */
  sub?: string;
  /** quante sfere di quel tipo restano (fallimento critico) */
  left?: number;
}

export function CaptureAnim({ phase, info, onClose, onRetry }: { phase: CapPhase | null; info: CaptureInfo; onClose: () => void; onRetry?: () => void }) {
  const win = useWindowDimensions();
  const sc = Math.min(win.width / W, win.height / H);
  return (
    <Modal visible={!!phase} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#F6C98A', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: W, height: H, transform: [{ scale: sc }], overflow: 'hidden' }}>
          {phase === 'A' ? <Throw key="A" info={info} /> : phase ? <Outcome key={phase} out={phase} info={info} onClose={onClose} onRetry={onRetry} /> : null}
        </View>
      </View>
    </Modal>
  );
}

/** suoni della bozza ([s, suono]); `cry` è il verso del Pokémon (secondi in cui suona), `after` la musica in ripetizione dopo la cattura */
function useSounds(list: [number, keyof typeof SOUNDS][], dex?: number, cry: number[] = [], after?: number) {
  useEffect(() => {
    const live: Sound[] = [];
    if (cry.length) prefetchCries([dex]);
    const ts = list.map(([s, k]) => setTimeout(() => live.push(play(SOUNDS[k], { volume: 0.85 })), s * 1000 * SLOW));
    cry.forEach((s) => ts.push(setTimeout(() => live.push(playCry(dex)), s * 1000 * SLOW)));
    if (after != null) ts.push(setTimeout(() => live.push(play(SOUNDS.after, { volume: 0.85, loop: true })), after * 1000 * SLOW));
    return () => {
      ts.forEach(clearTimeout);
      live.forEach((x) => x.stop(300));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, dex]);
}
/** quando si sente il verso del Pokémon (s della bozza V3) */
const CRY_A = [0.1];
const CRY_B: Record<CapOut, number[]> = { ok: [], e0: [1.01], e1: [1.81], e2: [2.61], e3: [3.41], cr: [1.65] };

function Chip({ ball, lights }: { ball: string; lights?: React.ReactNode }) {
  return (
    <View style={st.chip}>
      <Text style={st.chipT}>{'CATTURA · ' + ball.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', gap: 7 }}>{lights ?? [0, 1, 2].map((k) => <View key={k} style={st.light} />)}</View>
    </View>
  );
}

/* ---------- lancio e attesa ---------- */
function Throw({ info }: { info: CaptureInfo }) {
  const T = 3300;
  const t = useRef(new Animated.Value(0)).current;
  const loop = useRef(new Animated.Value(0)).current;
  useSounds(SND_A, dexOf(info.sk), CRY_A);
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: T * SLOW, easing: Easing.linear, useNativeDriver: true }).start();
    const l = Animated.loop(Animated.timing(loop, { toValue: 1, duration: 1600 * SLOW, easing: Easing.linear, useNativeDriver: true }));
    const k = setTimeout(() => l.start(), T * SLOW);
    return () => {
      clearTimeout(k);
      l.stop();
    };
  }, [t, loop]);
  const a = useMemo(() => {
    const bY = seg(t, T, 600, 2600, [
      [0, 430, Easing.bezier(0.2, 0.6, 0.4, 1)],
      [0.17, -200, Easing.bezier(0.6, 0, 0.8, 0.5)],
      [0.27, -100, EASE_OUT],
      [0.35, -150],
      [0.62, -150, Easing.bezier(0.5, 0, 1, 0.6)],
      [0.77, 0, EASE_OUT],
      [0.85, -40, EASE_IN],
      [0.92, 0, EASE_OUT],
      [0.96, -9, EASE_IN],
      [1, 0],
    ]);
    return {
      retO: kf(t, T, [[0, 0], [0.45, 1], [0.75, 1], [1, 0]], { dur: 900 }),
      retS: kf(t, T, [[0, 1.7], [0.45, 1], [0.75, 0.96], [1, 0.9]], { dur: 900 }),
      retR: kf(t, T, [[0, 25], [0.45, 0], [1, 0]], { dur: 900 }),
      bY,
      bS: kf(t, T, [[0, 2.1], [1, 1]], { dur: 700, delay: 600, ease: bz(0.3, 0.6, 0.4, 1) }),
      bR: kf(t, T, [[0, -900], [1, 0]], { dur: 700, delay: 600 }),
      top: kf(t, T, [[0, 0], [0.12, -105], [0.86, -105], [1, 0]], { dur: 1000, delay: 1300 }),
      beamO: kf(t, T, [[0, 0], [0.2, 1], [0.75, 0.9], [1, 0]], { dur: 850, delay: 1400 }),
      beamS: kf(t, T, [[0, 0.2], [0.2, 1], [0.75, 1], [1, 0.4]], { dur: 850, delay: 1400 }),
      red: kf(t, T, [[0, 0], [1, 1]], { dur: 250, delay: 1350 }),
      monY: kf(t, T, [[0, 0], [1, -110]], { dur: 600, delay: 1550, ease: bz(0.6, 0, 0.9, 0.5) }),
      monS: kf(t, T, [[0, 1], [1, 0.001]], { dur: 600, delay: 1550, ease: bz(0.6, 0, 0.9, 0.5) }),
      monO: kf(t, T, [[0, 1], [1, 0.2]], { dur: 600, delay: 1550 }),
      mshO: kf(t, T, [[0, 1], [1, 0]], { dur: 400, delay: 1600 }),
      mshS: kf(t, T, [[0, 1], [1, 0.3]], { dur: 400, delay: 1600 }),
      snapO: kf(t, T, [[0, 0], [0.25, 1], [1, 0]], { dur: 450, delay: 2220, ease: EASE_OUT }),
      snapS: kf(t, T, [[0, 0.3], [1, 1.5]], { dur: 450, delay: 2220, ease: EASE_OUT }),
      bshO: kf(t, T, [[0, 0], [0.6, 0.4], [0.75, 1], [1, 1]], { dur: 1200, delay: 1500 }),
      bshS: kf(t, T, [[0, 0.4], [0.6, 0.7], [0.75, 1.1], [1, 1]], { dur: 1200, delay: 1500 }),
      dustO: kf(t, T, [[0, 0], [0.2, 1], [1, 0]], { dur: 600, delay: 2600, ease: EASE_OUT }),
      dustP: kf(t, T, [[0, 0], [1, 1]], { dur: 600, delay: 2600, ease: EASE_OUT }),
      waitO: kf(t, T + 500, [[0, 0], [1, 1]], { dur: 500, delay: T, ease: bz(0.2, 1.2, 0.4, 1) }),
      puO: loop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.8, 0] }),
      puS: loop.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.9] }),
      dot: loop.interpolate({ inputRange: [0, 0.375, 0.75, 1], outputRange: [1, 0.25, 1, 1] }),
    };
  }, [t, loop]);
  // il riquadro d'attesa sale dopo 3,3 s: valore a parte che parte insieme
  const w = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: 1, duration: 500 * SLOW, delay: T * SLOW, easing: bz(0.2, 1.2, 0.4, 1), useNativeDriver: true }).start();
  }, [w]);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Scene />
      <Animated.View style={[st.ab, { left: 125, top: 468, width: 140, height: 22, borderRadius: 70, backgroundColor: 'rgba(20,40,20,.32)', opacity: a.mshO, transform: [{ scale: a.mshS }] }]} />
      <Animated.View style={[st.ab, { left: 98, top: 324, width: 194, height: 156, alignItems: 'center', justifyContent: 'flex-end', opacity: a.monO, transform: [{ translateY: a.monY }, { scale: a.monS }] }]}>
        <G5Img idx={spByKey[info.sk]} sh={info.sh} still={156} />
        <Animated.View style={[st.ab, { left: 0, right: 0, bottom: 0, alignItems: 'center', opacity: a.red }]}>
          <G5Img idx={spByKey[info.sk]} sh={info.sh} still={156} tint="#FF6B4A" />
        </Animated.View>
      </Animated.View>
      <Animated.View style={[st.ab, { left: 95, top: 290, width: 200, height: 200, opacity: a.beamO, transform: [{ translateY: a.beamS.interpolate({ inputRange: [0, 1], outputRange: [-100, 0] }) }, { scaleY: a.beamS }] }]}>
        <Svg width={200} height={200}>
          <Defs>
            <LinearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset=".6" stopColor="#FF8C78" stopOpacity=".55" />
              <Stop offset="1" stopColor="#FF7864" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Path d="M92 0H108L200 200H0Z" fill="url(#beam)" />
        </Svg>
      </Animated.View>
      {PARTS.map(([x, y, dx, dy, dl], i) => (
        <Part key={i} t={t} T={T} x={x} y={y} dx={dx} dy={dy} delay={dl} />
      ))}
      <Animated.View style={[st.ab, { left: 160, top: 470, width: 70, height: 16, borderRadius: 35, backgroundColor: 'rgba(20,40,20,.35)', opacity: a.bshO, transform: [{ scale: a.bshS }] }]} />
      {[-46, -22, 22, 46].map((dx, i) => (
        <Animated.View
          key={i}
          style={[
            st.ab,
            {
              left: 170 + i * 16 + (i > 1 ? 2 : 0),
              top: 466,
              width: 22,
              height: 14,
              borderRadius: 11,
              backgroundColor: 'rgba(245,235,210,.9)',
              opacity: a.dustO,
              transform: [{ translateX: a.dustP.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) }, { translateY: a.dustP.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }, { scale: a.dustP.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
            },
          ]}
        />
      ))}
      <Animated.View style={[st.ab, { left: 155, top: 400, width: 80, height: 80, borderRadius: 40, borderWidth: 3, borderColor: 'rgba(255,255,255,.8)', opacity: a.puO, transform: [{ scale: a.puS }] }]} />
      <Animated.View style={[st.ab, { left: BX, top: BY, width: BS, height: BS, transform: [{ translateY: a.bY }, { scale: a.bS }, { rotate: deg(a.bR) }] }]}>
        <Ball img={info.ballImg} top={{ transform: around(a.top, HINGE.dx, HINGE.dy) }} />
      </Animated.View>
      <Animated.View style={[st.ab, { left: 125, top: 220, width: 140, height: 140, opacity: a.snapO, transform: [{ scale: a.snapS }] }]}>
        <Glow color="#FFFFFF" />
      </Animated.View>
      <Animated.View style={[st.ab, { left: 88, top: 300, width: 214, height: 200, opacity: a.retO, transform: [{ scale: a.retS }, { rotate: deg(a.retR) }] }]}>
        {[
          { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 6 },
          { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 6 },
          { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 6 },
          { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 6 },
        ].map((b, i) => (
          <View key={i} style={[st.ab, { width: 30, height: 30, borderColor: '#FFFFFF' }, b]} />
        ))}
        <Text style={st.lock}>BERSAGLIO AGGANCIATO</Text>
      </Animated.View>
      <Chip ball={info.ball} />
      <Animated.View style={[st.ab, { left: 16, right: 16, bottom: 16, opacity: w, transform: [{ translateY: w.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
        <View style={st.wait}>
          <Animated.View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#F2C81E', opacity: a.dot }} />
          <View style={{ flex: 1 }}>
            <Text style={st.waitT}>In attesa del Master…</Text>
            <Text style={st.waitS}>Tirate i dadi al tavolo: l’esito lo decide il Master.</Text>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

/** il Pokémon che diventa rosso entrando nella sfera (sagoma colorata dello stesso sprite) */
function Glow({ color }: { color: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={'g' + color.slice(1)} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} />
          <Stop offset=".65" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <SCircle cx="50" cy="50" r="50" fill={'url(#g' + color.slice(1) + ')'} />
    </Svg>
  );
}

function Part({ t, T, x, y, dx, dy, delay }: { t: Animated.Value; T: number; x: number; y: number; dx: number; dy: number; delay: number }) {
  const p = kf(t, T, [[0, 0], [1, 1]], { dur: 600, delay, ease: EASE_IN });
  const o = kf(t, T, [[0, 0], [0.2, 1], [1, 0]], { dur: 600, delay, ease: EASE_IN });
  return (
    <Animated.View
      style={[
        st.ab,
        {
          left: x,
          top: y,
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: '#FFE1D8',
          shadowColor: '#FF6B4A',
          shadowOpacity: 1,
          shadowRadius: 5,
          shadowOffset: { width: 0, height: 0 },
          opacity: o,
          transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) }, { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) }, { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) }],
        },
      ]}
    />
  );
}

/* ---------- esito ---------- */
function Outcome({ out, info, onClose, onRetry }: { out: CapOut; info: CaptureInfo; onClose: () => void; onRetry?: () => void }) {
  const o = OUT_T[out];
  const T = o.total * 1000;
  const t = useRef(new Animated.Value(0)).current;
  useSounds(SND_B[out], dexOf(info.sk), CRY_B[out], out === 'ok' ? 7.05 : undefined);
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: T * SLOW, easing: Easing.linear, useNativeDriver: true }).start();
  }, [t, T]);
  const a = useMemo(() => {
    // camera: zoom sulla sfera (.45 s), poi indietro (.6 s); la vignetta segue (si spegne .2 s prima)
    const zf: [number, number][] = [[0, 1], [450 / T, 1.32], [(o.zoom * 1000) / T, 1.32], [Math.min(1, (o.zoom * 1000 + 600) / T), 1]];
    const cam = kf(t, T, zf, { ease: bz(0.3, 0, 0.3, 1) });
    const camY = kf(t, T, zf.map(([p, v]) => [p, (v - 1) * -18] as [number, number]), { ease: bz(0.3, 0, 0.3, 1) });
    const wob = WOB[out];
    const wd = o.wob * 1000;
    const r = kf(t, T, wob.map(([p, d]) => [p, d] as [number, number]), { dur: wd, delay: 450 });
    const ws = kf(t, T, wob.map(([p, , s]) => [p, s] as [number, number]), { dur: wd, delay: 450 });
    const op = o.open ?? 0;
    return {
      cam,
      camY,
      vig: kf(t, T, [[0, 0], [450 / T, 1], [((o.zoom - 0.2) * 1000) / T, 1], [Math.min(1, ((o.zoom + 0.3) * 1000) / T), 0]]),
      r,
      ws,
      top: o.open ? kf(t, T, [[0, 0], [1, -125]], { dur: 350, delay: op * 1000, ease: bz(0.2, 1.4, 0.4, 1) }) : null,
      topT: o.open ? kf(t, T, [[0, 0], [1, 1]], { dur: 350, delay: op * 1000, ease: bz(0.2, 1.4, 0.4, 1) }) : null,
      hopX: o.open ? kf(t, T, [[0, 0], [0.4, -40], [1, -70]], { dur: 500, delay: op * 1000, ease: EASE_OUT }) : null,
      hopY: o.open ? kf(t, T, [[0, 0], [0.4, -50], [1, 6]], { dur: 500, delay: op * 1000, ease: EASE_OUT }) : null,
      hopR: o.open ? kf(t, T, [[0, 0], [0.4, -30], [1, -60]], { dur: 500, delay: op * 1000, ease: EASE_OUT }) : null,
      burstO: kf(t, T, [[0, 0], [0.12, 1], [1, 0]], { dur: 700, delay: ((o.open ?? 1.55) - 0.02) * 1000, ease: EASE_OUT }),
      burstS: kf(t, T, [[0, 0.3], [1, 2.6]], { dur: 700, delay: ((o.open ?? 1.55) - 0.02) * 1000, ease: EASE_OUT }),
      popO: kf(t, T, [[0, 0], [0.6, 1], [1, 1]], { dur: 600, delay: ((o.open ?? 1.55) + 0.05) * 1000 }),
      popY: kf(t, T, [[0, -40], [1, 0]], { dur: 600, delay: ((o.open ?? 1.55) + 0.05) * 1000, ease: bz(0.2, 1.5, 0.4, 1) }),
      popS: kf(t, T, [[0, 0.1], [1, 1]], { dur: 600, delay: ((o.open ?? 1.55) + 0.05) * 1000, ease: bz(0.2, 1.5, 0.4, 1) }),
      clickO: kf(t, T, [[0, 0], [0.2, 1], [1, 0]], { dur: 600, delay: 2850, ease: EASE_OUT }),
      clickS: kf(t, T, [[0, 0.4], [1, 1.8]], { dur: 600, delay: 2850, ease: EASE_OUT }),
      starP: kf(t, T, [[0, 0], [1, 1]], { dur: 900, delay: 2900, ease: bz(0.2, 1, 0.4, 1) }),
      starO: kf(t, T, [[0, 0], [0.3, 1], [1, 0]], { dur: 900, delay: 2900 }),
      stampO: kf(t, T, [[0, 0], [1, 1]], { dur: 500, delay: o.stamp * 1000, ease: bz(0.2, 1.6, 0.4, 1) }),
      stampS: kf(t, T, [[0, 2.4], [1, 1]], { dur: 500, delay: o.stamp * 1000, ease: bz(0.2, 1.6, 0.4, 1) }),
      cardO: kf(t, T, [[0, 0], [1, 1]], { dur: 550, delay: o.card * 1000, ease: bz(0.2, 1.2, 0.4, 1) }),
      shX: kf(t, T, [[0, 0], [0.2, -4], [0.4, 4], [0.6, -3], [0.8, 3], [1, 0]], { dur: 500, delay: 550 }),
      shR: kf(t, T, [[0, 0], [0.2, -6], [0.4, 6], [0.6, -4], [0.8, 0], [1, 0]], { dur: 500, delay: 550 }),
      crO: kf(t, T, [[0, 1], [1, 0]], { dur: 100, delay: 1550 }),
      crS: kf(t, T, [[0, 1], [1, 1.3]], { dur: 100, delay: 1550 }),
      frP: kf(t, T, [[0, 0], [1, 1]], { dur: 800, delay: 1550, ease: bz(0.2, 0.8, 0.4, 1) }),
      frO: kf(t, T, [[0, 0], [0.01, 1], [1, 0]], { dur: 800, delay: 1550, ease: bz(0.2, 0.8, 0.4, 1) }),
    };
  }, [t, T, o, out]);
  const ok = out === 'ok';
  const cr = out === 'cr';
  const freed = !ok;
  const stamp = ok ? ['PRESO!', '#2E9E62', 34] : cr ? ['LA SFERA SI È ROTTA!', '#13202A', 25] : [out === 'e0' ? 'SI È LIBERATO!' : out === 'e3' ? 'QUASI PRESO!' : 'CI È MANCATO POCO!', '#D8402B', 27];
  const why: Record<CapOut, string> = {
    ok: '',
    e0: 'Si è liberato appena toccato terra.',
    e1: 'Ha resistito a un solo scossone.',
    e2: 'Due scossoni: ci è mancato poco.',
    e3: 'Si è liberato all’ultimo scossone: quasi preso!',
    cr: '',
  };
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: a.camY }, { scale: a.cam }] }]}>
        <Scene />
        <View style={[st.ab, { left: 160, top: 470, width: 70, height: 16, borderRadius: 35, backgroundColor: 'rgba(20,40,20,.35)' }]} />
        <Animated.View style={[st.ab, { left: BX, top: BY, width: BS, height: BS }, cr ? { opacity: a.crO, transform: [{ scale: a.crS }] } : null]}>
          <Animated.View style={a.hopX ? { transform: [{ translateX: a.hopX }, { translateY: a.hopY! }, { rotate: deg(a.hopR!) }] } : null}>
            <Animated.View style={{ transform: cr ? [{ translateX: a.shX }, { rotate: deg(a.shR) }] : [...around(a.r, 0, BS * 0.42), { scale: a.ws }] }}>
              <Ball
                img={info.ballImg}
                top={
                  a.top
                    ? {
                        transform: [
                          ...around(a.top, HINGE.dx, HINGE.dy),
                          { translateX: a.topT!.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
                          { translateY: a.topT!.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
                        ],
                      }
                    : undefined
                }
              />
            </Animated.View>
          </Animated.View>
        </Animated.View>
        {cr
          ? FRAGS.map(([x, y, r, col], i) => (
              <Animated.View
                key={i}
                style={[
                  st.ab,
                  {
                    left: BX + 34,
                    top: BY + 34,
                    width: 16,
                    height: 10,
                    borderRadius: 3,
                    backgroundColor: col,
                    borderWidth: 2,
                    borderColor: '#13202A',
                    opacity: a.frO,
                    transform: [{ translateX: a.frP.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) }, { translateY: a.frP.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) }, { rotate: a.frP.interpolate({ inputRange: [0, 1], outputRange: ['0deg', r + 'deg'] }) }],
                  },
                ]}
              />
            ))
          : null}
        {ok ? (
          <>
            <Animated.View style={[st.ab, { left: 145, top: 390, width: 100, height: 100, borderRadius: 50, borderWidth: 4, borderColor: '#FFFFFF', opacity: a.clickO, transform: [{ scale: a.clickS }] }]} />
            {STARS.map(([x, y], i) => (
              <Animated.View
                key={i}
                style={[
                  st.ab,
                  {
                    left: 181,
                    top: 430,
                    opacity: a.starO,
                    transform: [
                      { translateX: a.starP.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
                      { translateY: a.starP.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) },
                      { scale: a.starP.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.15] }) },
                      { rotate: a.starP.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '120deg'] }) },
                    ],
                  },
                ]}
              >
                <Star />
              </Animated.View>
            ))}
          </>
        ) : null}
        {freed ? (
          <>
            <Animated.View style={[st.ab, { left: 115, top: 210, width: 160, height: 160, opacity: a.burstO, transform: [{ scale: a.burstS }] }]}>
              <Glow color="#FF785A" />
            </Animated.View>
            <Animated.View style={[st.ab, { left: 98, top: 324, width: 194, height: 156, alignItems: 'center', justifyContent: 'flex-end', opacity: a.popO, transform: [{ translateY: a.popY }, { scale: a.popS }] }]}>
              <G5Img idx={spByKey[info.sk]} sh={info.sh} still={156} />
            </Animated.View>
          </>
        ) : null}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: a.vig }]}>
        <Svg width={W} height={H}>
          <Defs>
            <RadialGradient id="vig" cx="50%" cy="56%" r="70%">
              <Stop offset=".22" stopColor="#0A141E" stopOpacity="0" />
              <Stop offset="1" stopColor="#0A141E" stopOpacity=".78" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={W} height={H} fill="url(#vig)" />
        </Svg>
      </Animated.View>
      <Chip ball={info.ball} lights={<Lights t={t} T={T} list={LIGHTS[out]} />} />
      <Animated.View style={[st.ab, { left: 0, right: 0, top: 196, alignItems: 'center', opacity: a.stampO, transform: [{ scale: a.stampS }] }]}>
        <Text style={[st.stamp, { backgroundColor: stamp[1] as string, fontSize: stamp[2] as number }]}>{stamp[0] as string}</Text>
      </Animated.View>
      <Animated.View style={[st.card, { opacity: a.cardO, transform: [{ translateY: a.cardO.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
        <Text style={st.cardH}>{ok ? 'Preso! ' + info.name + ' è tuo.' : cr ? 'Fallimento critico!' : info.name + ' si è liberato!'}</Text>
        {ok ? (
          <>
            <View style={st.cardMon}>
              <MonImg sk={info.sk} size={44} sh={info.sh} />
              <View style={{ flex: 1 }}>
                <Text style={st.cardMonN}>{info.name}</Text>
                {info.sub ? <Text style={st.cardMonS}>{info.sub}</Text> : null}
              </View>
            </View>
            <Text style={st.cardP}>{'Registrato nel Pokédex come catturato. La ' + info.ball + ' resta con lui: arriva tra i tuoi Pokémon.'}</Text>
          </>
        ) : (
          <Text style={st.cardP}>
            {cr
              ? 'La ' + info.ball + ' si è rotta e ' + info.name + ' è libero. Tolta dallo Zaino' + (info.left != null ? ': ne restano ' + info.left + '.' : '.')
              : why[out] + ' La ' + info.ball + ' è tornata nello Zaino: puoi riprovare, il lancio costa un’azione.'}
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          {freed && onRetry ? (
            <Pressable onPress={onRetry} style={[st.btn, { flex: 1, backgroundColor: 'rgba(19,32,42,.08)' }]} accessibilityRole="button">
              <Text style={[st.btnT, { color: '#13202A' }]}>Riprova</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={onClose} style={({ pressed }) => [st.btn, { flex: 1.4, backgroundColor: '#13202A', transform: [{ scale: pressed ? 0.97 : 1 }] }]} accessibilityRole="button">
            <Text style={[st.btnT, { color: '#FFFFFF' }]}>{ok ? 'Continua' : 'Torna alla lotta'}</Text>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

function Lights({ t, T, list }: { t: Animated.Value; T: number; list: [number, 'y' | 'r'][] }) {
  return (
    <>
      {[0, 1, 2].map((k) => {
        const l = list[k];
        if (!l) return <View key={k} style={st.light} />;
        const p = kf(t, T, [[0, 0], [1, 1]], { dur: 400, delay: l[0] * 1000 });
        return (
          <View key={k} style={st.light}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  borderRadius: 7,
                  backgroundColor: l[1] === 'y' ? '#F2C81E' : '#D8402B',
                  opacity: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
                  transform: [{ scale: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.6, 1] }) }],
                },
              ]}
            />
          </View>
        );
      })}
    </>
  );
}

const st = StyleSheet.create({
  ab: { position: 'absolute' },
  chip: { position: 'absolute', left: 16, top: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 13, borderRadius: 18, backgroundColor: 'rgba(19,32,42,.82)', zIndex: 6 },
  chipT: { fontFamily: F.mono, fontSize: 9.5, letterSpacing: 1.1, color: '#FFFFFF' },
  light: { width: 14, height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,.16)', borderWidth: 2, borderColor: 'rgba(255,255,255,.35)' },
  lock: { position: 'absolute', left: 0, right: 0, top: -26, textAlign: 'center', fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1.4, color: '#FFFFFF' },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(19,32,42,.88)' },
  waitT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  waitS: { fontFamily: F.body, fontSize: 12.5, color: '#C9D6DD' },
  stamp: { paddingVertical: 6, paddingHorizontal: 16, borderRadius: 14, overflow: 'hidden', color: '#FFFFFF', fontFamily: F.display, transform: [{ rotate: '-4deg' }] },
  card: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: '#FFFFFF', borderRadius: 26, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, zIndex: 7, gap: 6 },
  cardH: { fontFamily: F.display, fontSize: 22, lineHeight: 26, color: '#13202A' },
  cardMon: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 16, backgroundColor: '#EEF5F8' },
  cardMonN: { fontFamily: F.bodyBold, fontSize: 14, color: '#13202A' },
  cardMonS: { fontFamily: F.mono, fontSize: 9.5, color: '#4D5C67' },
  cardP: { fontFamily: F.body, fontSize: 13, lineHeight: 19, color: '#4D5C67' },
  btn: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 14.5 },
});
void IN_OUT;
