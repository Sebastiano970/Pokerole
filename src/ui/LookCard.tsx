// Tessera allenatore disegnata dall'aspetto dello Studio (core/look.ts). Base 358×214, scalata alla larghezza data.
import { FxHiddenCtx, useFxPaused } from './fxkit';
import { SKIA, SkiaFoil, SkiaNeon, type SkiaBg } from './CardSkia';
import { useContext, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, ClipPath, Defs, G, Image as SvgImage, LinearGradient as LinearGradientSvg, Path, Rect, Stop } from 'react-native-svg';
import { FONTS, GRADS, NCOL, RINGS, SPOTS, STICKERS, lookDark, type Look } from '../core/look';
import { useColors, useSettings } from '../state/settings';
import { AGES, type Trainer } from '../core/trainer';
import type { Sheet } from '../core/types';
import { RANKS } from '../core/constants';
import { spByKey } from '../core/db';
import { SPRITES } from '../data/images';
import { usePhotoSrc } from '../core/photos';
import { TypeGlyph } from './components/TypeGlyph';
import { RankBall } from './components/RankBall';
import { AVATAR_LOOK } from './DrawnAvatar';
import { F } from './theme';
import { Image } from './Img';
import { photoFrame } from '../core/photoFrame';
import { RING_FX, RingFx } from './RingFx';
import { CH, CW, DecoBack, DecoBanner, DecoFront, MT, MX, TH, TW } from './CardDeco';

export const CARD_W = CW;
export const CARD_H = CH;
/** altezza del banner in alto (sfondo pieno), sotto c'è il pannello del profilo */
const BH = 158;
/** la tessera è alta così rispetto alla larghezza data (compreso lo spazio delle decorazioni) */
export const CARD_RATIO = TH / TW;

/** forme del ritratto in un riquadro 100×100 */
const SHAPE_D = [
  'M50 0a50 50 0 1 0 0.01 0z',
  'M25 3L75 3L100 50L75 97L25 97L0 50Z',
  'M50 0L100 14L93 68L50 100L7 68L0 14Z',
  'M23 0H77A23 23 0 0 1 100 23V77A23 23 0 0 1 77 100H23A23 23 0 0 1 0 77V23A23 23 0 0 1 23 0Z',
  'M50 0L62 33L98 35L70 57L80 92L50 72L20 92L30 57L2 35L38 33Z',
  'M50 0A50 50 0 0 1 100 50A50 50 0 0 1 50 100H12A12 12 0 0 1 0 88V50A50 50 0 0 1 50 0Z',
];

/** angolo CSS (0 = verso l'alto, in senso orario) → inizio e fine della sfumatura */
function angleToPoints(deg: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  const dx = Math.cos(a) / 2;
  const dy = Math.sin(a) / 2;
  return {
    start: { x: 0.5 - dx, y: 0.5 - dy },
    end: { x: 0.5 + dx, y: 0.5 + dy },
  };
}

function Pattern({ i }: { i: number }) {
  const W = CARD_W;
  const H = CARD_H;
  const w = 'rgba(255,255,255,';
  let d = '';
  let stroke = w + '0.2)';
  let sw = 6;
  let fill: string | undefined;
  if (i === 1) {
    for (let x = -H; x < W + H; x += 16) d += `M${x} ${H}L${x + H} 0`;
  } else if (i === 2) {
    for (let y = 7; y < H; y += 14) for (let x = 7; x < W; x += 14) d += `M${x - 2} ${y}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`;
    fill = w + '0.32)';
    sw = 0;
  } else if (i === 3) {
    for (let x = 0; x < W; x += 18) d += `M${x + 0.5} 0V${H}`;
    for (let y = 0; y < H; y += 18) d += `M0 ${y + 0.5}H${W}`;
    stroke = w + '0.17)';
    sw = 1;
  } else if (i === 4) {
    for (let r = 15; r < 460; r += 16) d += `M${r} ${H}A${r} ${r} 0 0 0 0 ${H - r}`;
    stroke = w + '0.18)';
    sw = 2;
  } else if (i === 5) {
    const cx = W * 0.85;
    const cy = H * 0.15;
    for (let a = 0; a < 360; a += 18) {
      const r1 = (a * Math.PI) / 180;
      const r2 = ((a + 7) * Math.PI) / 180;
      d += `M${cx} ${cy}L${cx + Math.cos(r1) * 600} ${cy + Math.sin(r1) * 600}L${cx + Math.cos(r2) * 600} ${cy + Math.sin(r2) * 600}Z`;
    }
    fill = w + '0.17)';
    sw = 0;
  } else if (i === 6) {
    for (let y = 0; y < H; y += 3) d += `M0 ${y + 0.5}H${W}`;
    stroke = w + '0.13)';
    sw = 1;
  } else if (i === 7) {
    for (let y = 0; y < H; y += 22) for (let x = 0; x < W; x += 22) d += `M${x} ${y}h11v11h-11z M${x + 11} ${y + 11}h11v11h-11z`;
    fill = w + '0.14)';
    sw = 0;
  }
  if (!d) return null;
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={d} stroke={sw ? stroke : undefined} strokeWidth={sw || undefined} fill={fill ?? 'none'} />
    </Svg>
  );
}

/** lamina: riflesso che scorre piano (olografica, oro, arcobaleno) o brillantini */
const SLOW = 1.7;

/*
 * Prestazioni su Android (anche sui telefoni potenti la tessera rallentava tutta l'app):
 * - AND: niente «mixBlendMode» (su Android ogni livello con fusione si ridisegna fuori schermo a ogni fotogramma):
 *   al suo posto lo stesso livello un po' più tenue;
 * - HW: i livelli che si muovono diventano una «texture» della scheda grafica: si disegnano una volta sola e poi
 *   la GPU li sposta, li ruota o li dissolve senza ridisegnarli.
 */
const AND = Platform.OS === 'android';
const HW = AND ? ({ renderToHardwareTextureAndroid: true } as const) : {};

/** ciclo avanti e indietro come i keyframes «0%,100% → 50%» della bozza (ease-in-out per metà) */
function useBack(dur: number, on: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  const off = useFxPaused();
  useEffect(() => {
    if (!on || off) return;
    const e = Easing.bezier(0.42, 0, 0.58, 1);
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: 1,
          duration: dur / 2,
          easing: e,
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: dur / 2,
          easing: e,
          useNativeDriver: true,
        }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [dur, on, v, off]);
  return v;
}

/** riflesso bianco obliquo che attraversa la tessera (bozza .tc-shine: 7 s, passa tra il 72% e il 92% del ciclo) */
function Shine({ live }: { live?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  const off = useFxPaused();
  useEffect(() => {
    if (!live || off) return;
    const T = 7000 * SLOW;
    const a = Animated.loop(
      Animated.sequence([
        Animated.delay(T * 0.72),
        Animated.timing(v, {
          toValue: 1,
          duration: T * 0.2,
          easing: Easing.bezier(0.42, 0, 0.58, 1),
          useNativeDriver: true,
        }),
        Animated.delay(T * 0.08),
        Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [live, v, off]);
  const w = CARD_W * 0.38;
  return (
    <Animated.View
      {...HW}
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -CARD_H * 0.3,
        height: CARD_H * 1.6,
        left: 0,
        width: w,
        transform: [
          {
            translateX: v.interpolate({
              inputRange: [0, 1],
              outputRange: [-CARD_W * 0.6, CARD_W * 1.4],
            }),
          },
          { skewX: '-18deg' },
        ],
      }}
    >
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** lamine della bozza T3: Olografica e Oro (riflesso che scorre di lato), Arcobaleno (ruota), Brillantini (scintillano) */
/** brillantini della lamina «Brillantini»: due griglie di puntini (un solo tracciato) */
const DOTS = (() => {
  const out: string[] = [];
  const grid = (dx: number, dy: number, ox: number, oy: number, r: number) => {
    for (let y = oy; y < CARD_H; y += dy) for (let x = ox; x < CARD_W; x += dx) out.push(`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`);
  };
  grid(23, 19, 0, 0, 1);
  grid(31, 27, 11, 7, 0.8);
  return out.join('');
})();

function Foil({ i, live }: { i: number; live?: boolean }) {
  const slide = useBack((i === 2 ? 6000 : 7000) * SLOW, !!live && (i === 1 || i === 2));
  const tw = useBack(2400 * SLOW, !!live && i === 4);
  const spin = useRef(new Animated.Value(0)).current;
  const off = useFxPaused();
  useEffect(() => {
    if (!live || i !== 3 || off) return;
    const a = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 14000 * SLOW,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    a.start();
    return () => a.stop();
  }, [live, i, spin, off]);
  const dots = DOTS;
  if (!i) return null;
  const blend = (m: string) => (AND ? { opacity: m === 'overlay' ? 0.75 : 0.7 } : ({ mixBlendMode: m } as object));
  let layer: React.ReactNode = null;
  if (i === 1 || i === 2) {
    // background-size 260% (250% l'oro): la sfumatura è larga 2,6 tessere e scorre da destra a sinistra e ritorno
    const k = i === 1 ? 2.6 : 2.5;
    const W = CARD_W * k;
    const cols: [string, string, ...string[]] =
      i === 1
        ? ['rgba(255,255,255,0)', 'rgba(255,255,255,0)', 'rgba(255,120,200,0.3)', 'rgba(120,230,255,0.32)', 'rgba(255,240,140,0.3)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0)']
        : ['rgba(255,236,170,0)', 'rgba(255,236,170,0)', 'rgba(255,215,120,0.55)', 'rgba(255,250,220,0.7)', 'rgba(200,150,40,0.45)', 'rgba(255,236,170,0)', 'rgba(255,236,170,0)'];
    const locs = i === 1 ? [0, 0.18, 0.32, 0.42, 0.52, 0.66, 1] : [0, 0.2, 0.45, 0.5, 0.58, 0.8, 1];
    // angolo del gradiente (115° / 125°) come punti di inizio e fine
    const a = ((i === 1 ? 115 : 125) - 90) * (Math.PI / 180);
    const dy = (Math.tan(a) * CARD_H) / W / 2;
    layer = (
      <Animated.View
        {...HW}
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: W,
            transform: [
              {
                translateX: slide.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-(W - CARD_W), 0],
                }),
              },
            ],
          },
          blend(i === 1 ? 'soft-light' : 'overlay'),
        ]}
      >
        <LinearGradient colors={cols} locations={locs as [number, number, ...number[]]} start={{ x: 0, y: 0.5 - dy }} end={{ x: 1, y: 0.5 + dy }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    );
  } else if (i === 3) {
    // conic-gradient dal punto (30%, 40%) che gira: 36 spicchi con i colori della bozza
    const R = Math.hypot(CARD_W, CARD_H) * 1.3;
    const C = ['255,80,80', '255,220,80', '80,255,160', '80,180,255', '200,90,255', '255,80,80'];
    const mix = (f: number) => {
      const x = f * 5;
      const k = Math.min(4, Math.floor(x));
      const t = x - k;
      const a1 = C[k].split(',').map(Number);
      const b1 = C[k + 1].split(',').map(Number);
      return 'rgba(' + a1.map((v, n) => Math.round(v + (b1[n] - v) * t)).join(',') + ',0.28)';
    };
    const N = 36;
    const wedges = Array.from({ length: N }, (_, k) => {
      const a0 = (k / N) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((k + 1.05) / N) * Math.PI * 2 - Math.PI / 2;
      return {
        d: `M${R} ${R}L${R + Math.cos(a0) * R} ${R + Math.sin(a0) * R}L${R + Math.cos(a1) * R} ${R + Math.sin(a1) * R}Z`,
        c: mix(k / N),
      };
    });
    layer = (
      <Animated.View
        {...HW}
        style={[
          {
            position: 'absolute',
            left: CARD_W * 0.3 - R,
            top: CARD_H * 0.4 - R,
            width: 2 * R,
            height: 2 * R,
            transform: [
              {
                rotate: spin.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '360deg'],
                }),
              },
            ],
          },
          blend('soft-light'),
        ]}
      >
        <Svg width={2 * R} height={2 * R}>
          {wedges.map((w, k) => (
            <Path key={k} d={w.d} fill={w.c} />
          ))}
        </Svg>
      </Animated.View>
    );
  } else if (i === 4) {
    layer = (
      <Animated.View
        {...HW}
        style={[
          StyleSheet.absoluteFill,
          AND ? null : blend('overlay'),
          {
            opacity: live
              ? tw.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.35 * 0.7, 0.85 * 0.7],
                })
              : 0.5,
          },
        ]}
      >
        <Svg width={CARD_W} height={CARD_H}>
          <Path d={dots} fill="#FFFFFF" />
        </Svg>
      </Animated.View>
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      {layer}
      <Shine live={live} />
    </View>
  );
}

/** bordo Neon come il Neon del ritratto: i colori scorrono lungo il bordo (12 sfumature ruotate che si danno il cambio) */
const NEON_C = ['#FF2BD6', '#7A5CFF', '#1FD1FF', '#2BFF9E', '#FFE45C', '#FF8A3D', '#FF2BD6'];
const NK = 12;
function NeonFrame() {
  const t = useRef(new Animated.Value(0)).current;
  const g = useRef(new Animated.Value(0)).current;
  const off = useFxPaused();
  useEffect(() => {
    if (off) return;
    const a = Animated.loop(
      Animated.timing(t, {
        toValue: 1,
        duration: 6000 * SLOW,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(g, {
          toValue: 1,
          duration: 1200 * SLOW,
          easing: Easing.bezier(0.42, 0, 0.58, 1),
          useNativeDriver: true,
        }),
        Animated.timing(g, {
          toValue: 0,
          duration: 1200 * SLOW,
          easing: Easing.bezier(0.42, 0, 0.58, 1),
          useNativeDriver: true,
        }),
      ]),
    );
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [t, g, off]);
  const W = CARD_W;
  const H = CARD_H;
  const d = `M${22} 2.5H${W - 22}A19.5 19.5 0 0 1 ${W - 2.5} 22V${H - 22}A19.5 19.5 0 0 1 ${W - 22} ${H - 2.5}H22A19.5 19.5 0 0 1 2.5 ${H - 22}V22A19.5 19.5 0 0 1 22 2.5Z`;
  const ops = useMemo(
    () =>
      Array.from({ length: NK + 1 }, (_, m) => {
        if (m === 0)
          return t.interpolate({
            inputRange: [0, 1 / NK, 1 / NK + 1e-4, 1],
            outputRange: [1, 1, 0, 0],
          });
        if (m === NK)
          return t.interpolate({
            inputRange: [0, (NK - 1) / NK, 1],
            outputRange: [0, 0, 1],
          });
        if (m === NK - 1)
          return t.interpolate({
            inputRange: [0, (m - 1) / NK, m / NK, 1],
            outputRange: [0, 0, 1, 1],
          });
        return t.interpolate({
          inputRange: [0, (m - 1) / NK, m / NK, (m + 1) / NK, (m + 1) / NK + 1e-4, 1],
          outputRange: [0, 0, 1, 1, 0, 0],
        });
      }),
    [t],
  );
  const layer = (m: number) => {
    const ang = ((m % NK) / NK) * Math.PI * 2;
    const dx = Math.cos(ang) * W * 0.7;
    const dy = Math.sin(ang) * H * 0.7;
    const id = 'nf' + m;
    return (
      <Animated.View key={m} {...HW} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: ops[m] }]}>
        <Svg width={W} height={H}>
          <Defs>
            <LinearGradientSvg id={id} gradientUnits="userSpaceOnUse" x1={W / 2 - dx} y1={H / 2 - dy} x2={W / 2 + dx} y2={H / 2 + dy}>
              {NEON_C.map((c, k) => (
                <Stop key={k} offset={k / (NEON_C.length - 1)} stopColor={c} />
              ))}
            </LinearGradientSvg>
          </Defs>
          <Path d={d} fill="none" stroke={'url(#' + id + ')'} strokeWidth={5} strokeOpacity={0.45} />
          <Path d={d} fill="none" stroke={'url(#' + id + ')'} strokeWidth={2.6} />
        </Svg>
      </Animated.View>
    );
  };
  return (
    <>
      <Animated.View
        {...HW}
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: g.interpolate({
              inputRange: [0, 1],
              outputRange: [0.4, 1],
            }),
          },
        ]}
      >
        <Svg width={W} height={H}>
          <Path d={d} fill="none" stroke="#B07CFF" strokeWidth={12} strokeOpacity={0.16} />
        </Svg>
      </Animated.View>
      {Array.from({ length: NK + 1 }, (_, m) => layer(m))}
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path d={d} fill="none" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={0.8} />
      </Svg>
    </>
  );
}

function Frame({ i, run }: { i: number; run: boolean }) {
  const r = 22;
  if (i === 0)
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: r,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.35)',
          },
        ]}
      />
    );
  if (i === 1)
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: r,
            borderWidth: 3,
            borderColor: 'rgba(255,255,255,0.9)',
          },
        ]}
      />
    );
  if (i === 2)
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: 4, borderColor: '#E5C46B' }]}>
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: r - 4,
              borderWidth: 2,
              borderColor: 'rgba(0,0,0,0.18)',
            },
          ]}
        />
      </View>
    );
  if (i === 3)
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: r,
            borderWidth: 2,
            borderColor: 'rgba(255,255,255,0.9)',
          },
        ]}
      >
        <View
          style={{
            position: 'absolute',
            left: 5,
            top: 5,
            right: 5,
            bottom: 5,
            borderRadius: r - 6,
            borderWidth: 1.5,
            borderColor: 'rgba(255,255,255,0.75)',
          }}
        />
      </View>
    );
  if (i === 4)
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: r,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.35)',
          },
        ]}
      >
        <View
          style={{
            position: 'absolute',
            left: 6,
            top: 6,
            right: 6,
            bottom: 6,
            borderRadius: r - 6,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: 'rgba(255,255,255,0.85)',
          }}
        />
      </View>
    );
  // app: bordo Neon con Skia (un solo bordo, colori che girano); sito: i livelli che si danno il cambio
  if (SKIA) return <SkiaNeon run={run} w={CARD_W} h={CARD_H} />;
  return <NeonFrame />;
}

/** silhouette, avatar disegnato o foto del compagno/allenatore, ritagliati nella forma scelta */
function Portrait({ L, t, comp, size, onPress }: { L: Look; t: Trainer; comp: Sheet | null; size: number; onPress?: () => void }) {
  const photo = usePhotoSrc(L.avMode === 'foto' ? t.photo?.uri : undefined);
  // ritratto sempre tondo; la decorazione animata (RING_FX) gli sta attorno, i contorni semplici sono un tratto
  const fx = RING_FX[L.ring] ?? null;
  const id = useMemo(() => 'pc' + Math.random().toString(36).slice(2, 8), []);
  const d = SHAPE_D[0];
  const ringCol = RINGS[L.ring][1];
  const z = L.avZoom / 100;
  // zoom e rotazione dei cursori valgono per avatar e compagno; la foto ha la sua inquadratura (editor)
  const inner = L.avMode === 'foto' && t.photo ? '' : `translate(50 50) rotate(${L.avRot}) scale(${z}) translate(-50 -50)`;
  const si = comp ? spByKey[comp.sk] : undefined;
  let face: React.ReactNode;
  if (L.avMode === 'compagno' && si != null) face = <SvgImage href={SPRITES[si] as never} x={8} y={8} width={84} height={84} preserveAspectRatio="xMidYMid meet" />;
  else if (L.avMode === 'foto' && photo && t.photo) {
    // l'inquadratura scelta nell'editor della foto (posizione, zoom e rotazione), nel quadrato 100×100 del ritratto
    const p = t.photo;
    const f = photoFrame(p, 100, 100);
    face = (
      <G transform={`translate(${50 + p.x * 100} ${50 + p.y * 100}) rotate(${p.r}) scale(${p.z}) translate(${-f.w / 2} ${-f.h / 2})`}>
        <SvgImage href={{ uri: photo }} x={0} y={0} width={f.w} height={f.h} preserveAspectRatio="none" />
      </G>
    );
  } else if (L.avMode === 'foto' && t.avatar != null) {
    const a = AVATAR_LOOK[t.avatar] ?? AVATAR_LOOK[0];
    face = (
      <G transform="scale(1.5625)">
        <Circle cx={32} cy={25.6} r={11.52} fill={a.skin} />
        <Path d="M8.96 78.08V62.72a23.04 23.04 0 0 1 46.08 0V78.08Z" fill={a.skin} />
        <Path d="M16.64 21.76V20.48a11.52 11.52 0 0 1 11.52-11.52h7.68a11.52 11.52 0 0 1 11.52 11.52v1.28Z" fill={a.cap} />
        <Rect x={12.8} y={17.92} width={23.04} height={4.48} rx={2.24} fill={a.cap} />
      </G>
    );
  } else
    face = (
      <G fill="#93A7B2">
        <Circle cx={50} cy={38} r={18} />
        <Path d="M14 100c0-20 16-33 36-33s36 13 36 33z" />
      </G>
    );
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ width: size, height: size }} accessibilityRole={onPress ? 'button' : 'image'} accessibilityLabel="Ritratto dell'allenatore">
      <Svg width={size} height={size} viewBox="-6 -6 112 112">
        <Defs>
          <ClipPath id={id}>
            <Path d={d} />
          </ClipPath>
        </Defs>
        {ringCol ? <Path d={d} fill="none" stroke={ringCol} strokeWidth={8} strokeLinejoin="round" /> : null}
        <G clipPath={`url(#${id})`}>
          <Rect x={0} y={0} width={100} height={100} fill={L.avBg} />
          <G transform={inner}>{face}</G>
        </G>
      </Svg>
      {fx ? <RingFx kind={fx} size={size} ink={lookDark(L) ? '#FFFFFF' : '#13202A'} /> : null}
    </Pressable>
  );
}

/** adesivo: entra con un piccolo scatto (bozza stkIn 0,35 s ×1,7) */
function Sticker({ i, s, live }: { i: number; s: number; live?: boolean }) {
  const v = useRef(new Animated.Value(live ? 0 : 1)).current;
  useEffect(() => {
    if (live)
      Animated.timing(v, {
        toValue: 1,
        duration: 350 * SLOW,
        easing: Easing.bezier(0.3, 1.6, 0.5, 1),
        useNativeDriver: true,
      }).start();
  }, [live, v]);
  const sp = SPOTS[i];
  const [, col, dd] = STICKERS[s];
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: sp.x - sp.s / 2,
        top: sp.y,
        opacity: v,
        transform: [
          { rotate: sp.r + 'deg' },
          {
            scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }),
          },
          {
            rotate: v.interpolate({
              inputRange: [0, 1],
              outputRange: ['-30deg', '0deg'],
            }),
          },
        ],
      }}
      pointerEvents="none"
    >
      <Svg width={sp.s} height={sp.s} viewBox="-2 -2 28 28">
        <Path d={dd} fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={4} strokeLinejoin="round" />
        <Path d={dd} fill={col} />
      </Svg>
    </Animated.View>
  );
}

/** il compagno che sbuca dall'angolo e dondola (bozza peek 4 s ×1,7) */
function Peek({ si, live }: { si: number; live?: boolean }) {
  const v = useBack(4000 * SLOW, !!live);
  return (
    <Animated.View
      {...HW}
      style={{
        position: 'absolute',
        right: -4,
        top: BH - 92,
        width: 104,
        height: 104,
        transformOrigin: '50% 100%',
        transform: [
          {
            translateY: v.interpolate({
              inputRange: [0, 1],
              outputRange: [0, -4],
            }),
          },
          {
            rotate: v.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '-3deg'],
            }),
          },
        ],
      }}
      pointerEvents="none"
    >
      <Image source={SPRITES[si]} style={{ width: 104, height: 104 }} contentFit="contain" />
    </Animated.View>
  );
}

/** noTeam: tessera di un altro giocatore vista da un giocatore: niente Pokémon (né squadra, né ritratto o sbirciata col Pokémon) */
export function LookCard({ L, t, comps: comps0, width, live: live0, onPortrait, noTeam }: { L: Look; t: Trainer; comps: Sheet[]; width: number; live?: boolean; onPortrait?: () => void; noTeam?: boolean }) {
  const comps = noTeam ? [] : comps0;
  const c = useColors();
  // con «movimento ridotto» o spento la tessera resta ferma (stesso aspetto, niente cicli)
  const motion = useSettings().motionNow;
  const live = !!live0 && motion === 'full';
  const hiddenUp = useContext(FxHiddenCtx);
  const paused = useFxPaused();
  const run = live && !paused;
  const k = width / TW;
  const dark = lookDark(L);
  const bgPhoto = usePhotoSrc(L.bgMode === 'photo' ? t.card?.bg?.uri : undefined);
  const comp = comps.find((s) => s.id === L.comp) ?? comps[0] ?? null;
  const peek = L.peek ? (comps.find((s) => s.id === L.peekComp) ?? comps[0] ?? null) : null;
  const peekSi = peek ? spByKey[peek.sk] : undefined;
  const g = GRADS[L.grad];
  const pts = angleToPoints(L.angle);
  // app con Skia: la lamina si disegna con Skia; con tinta o sfumatura anche lo sfondo, nella stessa tela
  const skiaFoil = SKIA && L.foil > 0;
  const skiaBg: SkiaBg =
    !skiaFoil || L.bgMode === 'photo' ? null : L.bgMode === 'solid' ? { kind: 'solid', c: L.c1 } : { kind: 'grad', colors: L.bgMode === 'grad' ? [g[1], g[2]] : [L.c1, L.c2], start: pts.start, end: pts.end };
  // motivo e adesivi erano pensati per la vecchia tessera 358×214: li mettiamo nel banner con la stessa proporzione
  const old = CW / 358;
  const sizes = [150, 230, 320];
  const ms = sizes[L.mSize];
  const mx = L.mPos === 1 ? 179 - ms / 2 : L.mPos === 0 ? 358 - ms * 0.78 : -ms * 0.25;
  const my = L.mPos === 1 ? 107 - ms / 2 : L.mPos === 0 ? -ms * 0.22 : 214 - ms * 0.72;
  const fnt = FONTS[L.font];
  const medals = t.badges.filter(Boolean).length;
  const name = t.name || 'Senza nome';
  // pannello del profilo: scuro se la tessera è scura, chiaro se è chiara
  const panel = dark ? 'rgba(9,14,22,0.74)' : 'rgba(255,255,255,0.84)';
  const ink = NCOL[L.ncol][1] || (dark ? '#FFFFFF' : '#13202A');
  const sub = dark ? 'rgba(255,255,255,0.72)' : 'rgba(19,32,42,0.66)';
  const box = dark ? 'rgba(255,255,255,0.08)' : 'rgba(19,32,42,0.06)';
  const center = L.layout === 1;
  const ps = 104;
  const team = comps.filter((s) => s.team && !s.wild).slice(0, 6);
  const shown = team.length ? team : comps.filter((s) => !s.wild).slice(0, 6);
  // l'inchiostro del Sumi-e si legge sullo sfondo della pagina (fuori dalla tessera)
  const pageInk = c.dark ? '#EDE7DC' : '#16181C';
  // tessera ferma (non «live», o movimento ridotto): si fermano anche decorazioni e anelli animati dentro
  return (
    <FxHiddenCtx.Provider value={!live || hiddenUp}>
      <View style={{ width, height: TH * k }}>
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: TW,
            height: TH,
            transformOrigin: '0% 0%',
            transform: [{ scale: k }],
          }}
        >
          <DecoBack i={L.deco} />
          <View style={[st.card, { left: MX, top: MT }]}>
            {skiaBg ? (
              // app: sfondo + lamina + riflesso nella stessa tela Skia (fusioni vere, come nel browser)
              <SkiaFoil i={L.foil} run={run} w={CARD_W} h={CARD_H} bg={skiaBg} dots={DOTS} />
            ) : L.bgMode === 'solid' ? (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: L.c1 }]} />
            ) : L.bgMode === 'photo' ? (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: '#2B3A45', overflow: 'hidden' }]}>
                {bgPhoto && t.card?.bg
                  ? (() => {
                      // l'inquadratura scelta nell'editor «Foto di sfondo» (stesso rettangolo della tessera)
                      const p = t.card.bg;
                      const f = photoFrame(p, CARD_W, CARD_H);
                      return (
                        <Image
                          source={{ uri: bgPhoto }}
                          contentFit="fill"
                          style={{
                            position: 'absolute',
                            left: (CARD_W - f.w) / 2,
                            top: (CARD_H - f.h) / 2,
                            width: f.w,
                            height: f.h,
                            transform: [{ translateX: p.x * CARD_W }, { translateY: p.y * CARD_W }, { rotate: p.r + 'deg' }, { scale: p.z }],
                          }}
                        />
                      );
                    })()
                  : null}
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: 'rgba(0,0,0,' + (L.phDark / 100).toFixed(2) + ')',
                    },
                  ]}
                />
              </View>
            ) : (
              <LinearGradient colors={L.bgMode === 'grad' ? [g[1], g[2]] : [L.c1, L.c2]} start={pts.start} end={pts.end} style={StyleSheet.absoluteFill} />
            )}
            {/* app, foto di sfondo: la lamina Skia sta sopra la foto e sotto motivo e disegno */}
            {skiaFoil && !skiaBg ? <SkiaFoil i={L.foil} run={run} w={CARD_W} h={CARD_H} bg={null} dots={DOTS} /> : null}
            {/* parti ferme (motivo e disegno): su Android un'unica immagine pronta della GPU, che non si ridisegna */}
            <View {...HW} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Pattern i={L.pat} />
              {L.motif !== 'none' ? (
                <View style={{ position: 'absolute', left: mx * old, top: my * old }} pointerEvents="none">
                  <TypeGlyph t={L.motif} size={ms * old} color="#FFFFFF" opacity={L.mOp / 100} />
                </View>
              ) : null}
            </View>
            {skiaFoil ? null : <Foil i={L.foil} live={live} />}
            <DecoBanner i={L.deco} />
            {/* parti ferme (scritta, adesivi, pannello con testi e squadra): un'altra immagine pronta della GPU */}
            <View {...HW} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
              <Text
                style={[
                  st.lic,
                  {
                    color: dark ? 'rgba(255,255,255,0.85)' : 'rgba(19,32,42,0.7)',
                  },
                ]}
              >
                LICENZA ALLENATORE
              </Text>
              {/* adesivi nel banner, con le proporzioni della vecchia tessera */}
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: 358,
                  height: 214,
                  transformOrigin: '0% 0%',
                  transform: [{ scale: old }],
                }}
              >
                {L.stickers.map((s, i) => (
                  <Sticker key={i + '-' + s} i={i} s={s} live={live} />
                ))}
              </View>
              {/* pannello del profilo */}
              <View style={[st.panel, { backgroundColor: panel }]}>
                <View style={[st.badgeRow, center && { justifyContent: 'center', paddingLeft: 0 }, !center && { paddingLeft: 126 }]}>
                  {center ? null : (
                    <>
                      <View style={[st.pill, { backgroundColor: box }]}>
                        <RankBall rank={RANKS[t.rank]} size={14} />
                        <Text style={[st.pillT, { color: ink }]}>{RANKS[t.rank]}</Text>
                      </View>
                      <View style={[st.pill, { backgroundColor: box }]}>
                        <Text style={[st.pillT, { color: ink }]}>{t.money.toLocaleString('it-IT') + ' ₽'}</Text>
                      </View>
                    </>
                  )}
                </View>
                <View style={[st.who, center && { alignItems: 'center', marginTop: 52 }]}>
                  <Text
                    style={[
                      st.name,
                      {
                        color: ink,
                        fontFamily: fnt[1],
                        fontSize: Math.min(fnt[2], 32),
                      },
                      center && { textAlign: 'center' },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.55}
                  >
                    {name}
                  </Text>
                  {L.title ? (
                    <Text style={[st.title, { color: sub }]} numberOfLines={1}>
                      {L.title}
                    </Text>
                  ) : null}
                  <Text style={[st.player, { color: sub }]} numberOfLines={1}>
                    {'GIOCATORE · ' + (t.player || '—').toUpperCase()}
                  </Text>
                </View>
                {center ? (
                  <View style={[st.badgeRow, { justifyContent: 'center', paddingLeft: 0, marginTop: 8 }]}>
                    <View style={[st.pill, { backgroundColor: box }]}>
                      <RankBall rank={RANKS[t.rank]} size={14} />
                      <Text style={[st.pillT, { color: ink }]}>{RANKS[t.rank]}</Text>
                    </View>
                    <View style={[st.pill, { backgroundColor: box }]}>
                      <Text style={[st.pillT, { color: ink }]}>{t.money.toLocaleString('it-IT') + ' ₽'}</Text>
                    </View>
                  </View>
                ) : null}
                <View style={[st.sec, { backgroundColor: box }]}>
                  <View style={st.secHead}>
                    <Text style={[st.secT, { color: sub }]}>MEDAGLIE</Text>
                    <Text style={[st.secN, { color: sub }]}>{medals + ' / 8'}</Text>
                  </View>
                  <View style={st.medals}>
                    {Array.from({ length: 8 }, (_, i) => (
                      <View
                        key={i}
                        style={[
                          st.medal,
                          {
                            backgroundColor: i < medals ? '#E5B53A' : 'transparent',
                            borderColor: i < medals ? '#FFE9A8' : sub,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  {noTeam ? null : (
                    <>
                      <View style={[st.secHead, { marginTop: 10 }]}>
                        <Text style={[st.secT, { color: sub }]}>{team.length ? 'SQUADRA' : 'COMPAGNI'}</Text>
                        <Text style={[st.secN, { color: sub }]}>{shown.length ? shown.length + (team.length ? ' / 6' : '') : '—'}</Text>
                      </View>
                      <View style={st.team}>
                        {shown.length ? (
                          shown.map((m) => {
                            const si = spByKey[m.sk];
                            return (
                              <View key={m.id} style={[st.mon, { backgroundColor: box }]}>
                                {si != null ? <Image source={SPRITES[si]} style={{ width: 32, height: 32 }} contentFit="contain" /> : null}
                              </View>
                            );
                          })
                        ) : (
                          <Text style={[st.empty, { color: sub }]}>Nessun Pokémon ancora</Text>
                        )}
                      </View>
                    </>
                  )}
                </View>
                <Text style={[st.foot, { color: sub }]}>
                  {'N. ' +
                    t.id
                      .replace(/[^a-z0-9]/gi, '')
                      .slice(0, 6)
                      .toUpperCase() +
                    ' · ' +
                    (AGES.find((a) => a[0] === t.age)?.[1] ?? 'Allenatore').toUpperCase() +
                    ' · POKÉROLE'}
                </Text>
              </View>
            </View>
            {peek && peekSi != null ? <Peek si={peekSi} live={live} /> : null}
            <Frame i={L.frame} run={run} />
          </View>
          {/* il ritratto sta a cavallo tra banner e pannello */}
          <View
            style={{
              position: 'absolute',
              left: center ? MX + CW / 2 - ps / 2 : MX + 20,
              top: MT + BH - ps * 0.58,
            }}
          >
            <Portrait L={L} t={t} comp={comp} size={ps} onPress={onPortrait} />
          </View>
          <DecoFront i={L.deco} ink={pageInk} dark={c.dark} />
        </View>
      </View>
    </FxHiddenCtx.Provider>
  );
}

const st = StyleSheet.create({
  card: {
    position: 'absolute',
    width: CARD_W,
    height: CARD_H,
    borderRadius: 22,
    overflow: 'hidden',
  },
  lic: {
    position: 'absolute',
    left: 18,
    top: 14,
    fontFamily: F.mono,
    fontSize: 9.5,
    letterSpacing: 1.2,
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: BH,
    bottom: 0,
    paddingHorizontal: 16,
    paddingBottom: 30,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 4,
    paddingTop: 10,
    minHeight: 34,
    overflow: 'hidden',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 12,
    flexShrink: 0,
  },
  pillT: { fontFamily: F.bodyBold, fontSize: 10.5 },
  who: { marginTop: 18 },
  name: { lineHeight: undefined },
  title: { fontFamily: F.bodySemi, fontSize: 12.5, marginTop: 1 },
  player: {
    fontFamily: F.mono,
    fontSize: 9.5,
    marginTop: 5,
    letterSpacing: 0.5,
  },
  sec: { borderRadius: 16, padding: 11, marginTop: 'auto' },
  secHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secT: { fontFamily: F.mono, fontSize: 9, letterSpacing: 1 },
  secN: { fontFamily: F.mono, fontSize: 9 },
  medals: { flexDirection: 'row', gap: 6, marginTop: 7 },
  medal: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5 },
  team: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 7,
    minHeight: 34,
    overflow: 'hidden',
  },
  mon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { fontFamily: F.body, fontSize: 12, alignSelf: 'center' },
  foot: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
    fontFamily: F.mono,
    fontSize: 8.5,
    letterSpacing: 1,
  },
});
