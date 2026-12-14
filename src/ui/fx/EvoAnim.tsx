// Animazione dell'evoluzione (bozza V2), tutta ×1,7 e solo Animated con il driver nativo.
// Mirino «ANALISI · MUTAZIONE IN CORSO», il Pokémon diventa una sagoma bianca, le sagome si alternano sempre più veloci,
// lampo, il nuovo Pokémon a colori coi raggi, scheda «Congratulazioni!». La scheda cambia davvero nel lampo (onEvolve).
// Suoni: verso del Pokémon, musica dell'evoluzione, verso del nuovo, trombe e tema in ripetizione.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop, Circle as SCircle } from 'react-native-svg';
import { P } from '../../core/db';
import { G5Img } from '../g5';
import { F } from '../theme';
import { bz, kf, SLOW } from './kf';
import { MOTES, SPARKS } from './eventData';
import { CardBtns, Chip, deg, EventCard, EventFrame, ek, H, rep, steps, TypeChip, useEventAudio, useTimeline, W } from './eventKit';

const T = 9400;
const EASE_IN = Easing.bezier(0.42, 0, 1, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
const LINEAR = (x: number) => x;
/** alternanza delle sagome (evOld): percentuali della bozza, a scatti */
const SWAP = [0, 15.12, 28.49, 40.12, 50, 58.43, 65.41, 71.22, 76.16, 80.23, 83.72, 86.63, 89.24, 91.57, 93.6, 95.35, 97.09, 98.55, 100];

export interface EvoAnimProps {
  visible: boolean;
  fromName: string;
  toName: string;
  /** indice della specie (P) prima e dopo */
  fromIdx: number | null | undefined;
  toIdx: number | null | undefined;
  /** PA spesi (0 = niente chip) */
  cost?: number;
  /** ci sono mosse nuove da imparare */
  newMoves?: boolean;
  /** la specie nuova entra ora nel Pokédex del personaggio */
  newEntry?: boolean;
  /** chiamata una sola volta, nel lampo */
  onEvolve: () => void;
  onClose: () => void;
  /** «Apri la scheda» (se manca il pulsante non c'è) */
  onOpen?: () => void;
}

export function EvoAnim(p: EvoAnimProps) {
  return (
    <EventFrame visible={p.visible} bg="#050D12" onClose={p.onClose}>
      {p.visible ? <Scene {...p} /> : null}
    </EventFrame>
  );
}

function Scene({ fromName, toName, fromIdx, toIdx, cost, newMoves, newEntry, onEvolve, onClose, onOpen }: EvoAnimProps) {
  const [skipped, setSkipped] = useState(false);
  const { t, end } = useTimeline(T, true);
  const spin = useRef(new Animated.Value(0)).current;
  const fromDex = fromIdx != null ? P[fromIdx]?.d : undefined;
  const toDex = toIdx != null ? P[toIdx]?.d : undefined;
  const audio = useEventAudio(
    {
      sfx: [
        ...(fromDex ? ([[0.5, fromDex]] as [number, number][]) : []),
        ...(toDex ? ([[5.79, toDex]] as [number, number][]) : []),
      ],
      music: { from: 0.21, stop: 5.79 },
      fanfare: { at: 6.84 },
    },
    true,
  );
  // la scheda cambia nel momento in cui appare il nuovo Pokémon
  const evolved = useRef(false);
  const evolveOnce = () => {
    if (evolved.current) return;
    evolved.current = true;
    onEvolve();
  };
  useEffect(() => {
    const k = setTimeout(evolveOnce, 5790 * SLOW);
    // raggi: un giro ogni 18 s (×1,7), senza fine
    const l = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 18000 * SLOW, easing: LINEAR, useNativeDriver: true }));
    const k2 = setTimeout(() => l.start(), 5790 * SLOW);
    return () => {
      clearTimeout(k);
      clearTimeout(k2);
      l.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const skip = () => {
    if (skipped) return;
    setSkipped(true);
    end();
    audio.skip();
    evolveOnce();
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 18000 * SLOW, easing: LINEAR, useNativeDriver: true })).start();
  };

  const a = useMemo(
    () => ({
      raysO: kf(t, T, [[0, 0], [1, 1]], { dur: 600, delay: 5790 }),
      glowO: Animated.multiply(kf(t, T, [[0, 0], [1, 1]], { dur: 3440, delay: 2000, ease: EASE_IN }), kf(t, T, [[0, 1], [1, 0.35]], { dur: 1000, delay: 5790 })),
      glowS: kf(t, T, [[0, 0.6], [1, 1.1]], { dur: 3440, delay: 2000, ease: EASE_IN }),
      vfO: kf(t, T, [[0, 0], [500 / 5890, 1], [5490 / 5890, 1], [1, 0]], { dur: 5890, delay: 300 }),
      vfS: kf(t, T, [[0, 1], [1, 1.15]], { dur: 400, delay: 5790 }),
      scanY: rep(t, T, [[0, 0], [1, 330]], { dur: 1100, delay: 2000, n: 4 }),
      scanO: rep(t, T, [[0, 0], [0.1, 1], [0.9, 1], [1, 0]], { dur: 1100, delay: 2000, n: 4 }),
      stageS: kf(t, T, [[0, 1], [0.6, 1.04], [0.9, 0.92], [1, 1.1]], { dur: 3440, delay: 2000 }),
      oldC: kf(t, T, [[0, 1], [1, 0]], { dur: 800, delay: 1200 }),
      // sagoma del vecchio: appare (0,8 s) poi si alterna a scatti; quella del nuovo fa il contrario
      oldS: Animated.multiply(
        kf(t, T, [[0, 0], [1, 1]], { dur: 800, delay: 1200 }),
        steps(
          t,
          T,
          SWAP.map((pc, k) => [pc / 100, k === SWAP.length - 1 ? 0 : k % 2 === 0 ? 1 : 0] as [number, number]),
          { dur: 3440, delay: 2000 },
        ),
      ),
      newS: (() => {
        const fr: [number, number][] = SWAP.map((pc, k) => [((pc / 100) * 3440) / 3790, k === SWAP.length - 1 ? 1 : k % 2 === 0 ? 0 : 1]);
        fr.push([3790 / 3790, 0]);
        return steps(t, T, fr, { dur: 3790, delay: 2000 });
      })(),
      newC: kf(t, T, [[0, 0], [1, 1]], { dur: 900, delay: 5790, ease: bz(0.2, 1.4, 0.4, 1) }),
      newCS: kf(t, T, [[0, 1.25], [1, 1]], { dur: 900, delay: 5790, ease: bz(0.2, 1.4, 0.4, 1) }),
      flash: kf(t, T, [[0, 0], [0.18, 1], [0.55, 1], [1, 0]], { dur: 1200, delay: 5390 }),
      dexO: kf(t, T, [[0, 0], [0.7, 1], [1, 1]], { dur: 500, delay: 6440 }),
      dexS: kf(t, T, [[0, 0.4], [0.7, 1.08], [1, 1]], { dur: 500, delay: 6440 }),
      t1O: kf(t, T, [[0, 1], [1, 0]], { dur: 200, delay: 5390 }),
      t1P: steps(
        t,
        T,
        Array.from({ length: 35 }, (_, k) => [k / 34, k / 34] as [number, number]),
        { dur: 1100, delay: 400 },
      ),
      t2O: kf(t, T, [[0, 0], [1, 1]], { dur: 400, delay: 6440 }),
    }),
    [t],
  );
  const spinR = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const types = toIdx != null ? P[toIdx]?.t ?? [] : [];
  const line1 = 'Cosa? ' + fromName + ' si sta evolvendo!';
  const [tw, setTw] = useState(0);

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* raggi che girano */}
      <Animated.View style={[ek.ab, { left: -205, top: -70, width: 800, height: 800, opacity: a.raysO, transform: [{ rotate: spinR }] }]}>
        <Rays />
      </Animated.View>
      {/* bagliore */}
      <Animated.View style={[ek.ab, { left: 15, top: 150, width: 360, height: 360, opacity: a.glowO, transform: [{ scale: a.glowS }] }]}>
        <Glow id="evg" stops={[['0', '#FFFFFF', 0.55], ['.45', '#8CC8FF', 0.18], ['.7', '#8CC8FF', 0]]} />
      </Animated.View>
      {/* anelli che si stringono */}
      {[2000, 2450, 2900, 3350].map((d) => (
        <Ring key={d} t={t} delay={d} />
      ))}
      {/* granelli che girano verso il centro */}
      {MOTES.map(([ang, r, d, w], i) => (
        <Mote key={i} t={t} ang={ang} r={r} delay={d} w={w} />
      ))}
      {/* righe dello schermo */}
      <Lines />
      {/* mirino */}
      <Animated.View style={[ek.ab, { left: 40, top: 150, width: 310, height: 330, opacity: a.vfO, transform: [{ scale: a.vfS }] }]}>
        <View style={[ek.ab, st.cn, { left: 0, top: 0, borderLeftWidth: 3, borderTopWidth: 3 }]} />
        <View style={[ek.ab, st.cn, { right: 0, top: 0, borderRightWidth: 3, borderTopWidth: 3 }]} />
        <View style={[ek.ab, st.cn, { left: 0, bottom: 0, borderLeftWidth: 3, borderBottomWidth: 3 }]} />
        <View style={[ek.ab, st.cn, { right: 0, bottom: 0, borderRightWidth: 3, borderBottomWidth: 3 }]} />
        <Text style={[ek.ab, st.vfT]}>ANALISI · MUTAZIONE IN CORSO</Text>
      </Animated.View>
      <Animated.View style={[ek.ab, st.scan, { opacity: a.scanO, transform: [{ translateY: a.scanY }] }]} />
      {/* il Pokémon */}
      <Animated.View style={[ek.ab, { left: 85, top: 200, width: 220, height: 230, transform: [{ scale: a.stageS }] }]}>
        <Animated.View style={[st.mon, { opacity: a.oldC }]}>
          <G5Img idx={fromIdx} still={170} />
        </Animated.View>
        <Animated.View style={[st.mon, { opacity: a.oldS }]}>
          <G5Img idx={fromIdx} still={170} tint="#FFFFFF" />
        </Animated.View>
        <Animated.View style={[st.mon, { opacity: a.newS }]}>
          <G5Img idx={toIdx} still={210} tint="#FFFFFF" />
        </Animated.View>
        <Animated.View style={[st.mon, { opacity: a.newC, transform: [{ scale: a.newCS }] }]}>
          <G5Img idx={toIdx} still={210} />
        </Animated.View>
      </Animated.View>
      {/* scintille */}
      {SPARKS.map(([x, y, d], i) => (
        <Spark key={i} t={t} x={x} y={y} delay={d} />
      ))}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: a.flash, zIndex: 8 }]} />
      {newEntry && toDex ? (
        <Animated.View style={[ek.ab, { left: 0, right: 0, top: 104, alignItems: 'center', zIndex: 9, opacity: a.dexO, transform: [{ scale: a.dexS }] }]}>
          <View style={st.dex}>
            <Text style={st.dexT}>{'N. ' + String(toDex).padStart(3, '0') + ' · NUOVA VOCE NEL POKÉDEX'}</Text>
          </View>
        </Animated.View>
      ) : null}
      {/* scheda in basso */}
      <View style={[ek.card, { minHeight: 150, opacity: 1 }]}>
        <Animated.View style={{ opacity: a.t1O }}>
          {/* il testo si scrive da sinistra (anType, a scatti) */}
          <Animated.View style={{ overflow: 'hidden', alignSelf: 'flex-start', transform: [{ translateX: a.t1P.interpolate({ inputRange: [0, 1], outputRange: [-tw, 0] }) }] }}>
            <Animated.View style={{ transform: [{ translateX: a.t1P.interpolate({ inputRange: [0, 1], outputRange: [tw, 0] }) }] }}>
              <Text onLayout={(e) => setTw(e.nativeEvent.layout.width)} numberOfLines={1} style={st.t1}>
                {line1}
              </Text>
            </Animated.View>
          </Animated.View>
        </Animated.View>
        <Animated.View pointerEvents="box-none" style={[{ opacity: a.t2O }, ek.ab, { left: 16, right: 16, top: 14 }]}>
          <Text style={st.t2}>{'Congratulazioni! ' + fromName + ' si è evoluto in ' + toName + '!'}</Text>
          <View style={[ek.chips, { marginTop: 8, marginBottom: 4 }]}>
            {types.map((x) => (
              <TypeChip key={x} t={x} />
            ))}
            {newMoves ? <Chip label="Nuove mosse da imparare" /> : null}
            {cost ? <Chip label={'−' + cost + ' PA'} /> : null}
          </View>
          <Done now={skipped} onOpen={onOpen} onClose={onClose} />
        </Animated.View>
        <Animated.View style={[ek.ab, { right: 16, bottom: 14, opacity: a.t1O }]}>
          <Pressable onPress={skip} hitSlop={10} accessibilityRole="button" accessibilityLabel="Salta l'animazione">
            <Text style={st.skip}>SALTA ›</Text>
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

/** i pulsanti si possono toccare solo quando la scheda è comparsa (o se si è saltato) */
function Done({ now, onOpen, onClose }: { now: boolean; onOpen?: () => void; onClose: () => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const k = setTimeout(() => setReady(true), 6440 * SLOW);
    return () => clearTimeout(k);
  }, []);
  return (
    <View pointerEvents={ready || now ? 'auto' : 'none'}>
      <CardBtns second={onOpen ? 'Apri la scheda' : undefined} onSecond={onOpen} onMain={onClose} />
    </View>
  );
}

function Rays() {
  // 20 spicchi da 9° ogni 18° (repeating-conic-gradient)
  const c = 400;
  const wedge = (a0: number, a1: number) => {
    const r = 400;
    const p = (a: number) => [c + r * Math.sin((a * Math.PI) / 180), c - r * Math.cos((a * Math.PI) / 180)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M${c} ${c}L${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}Z`;
  };
  return (
    <Svg width={800} height={800}>
      {Array.from({ length: 20 }, (_, k) => (
        <Path key={k} d={wedge(k * 18 + 9, k * 18 + 18)} fill="rgb(255,170,90)" fillOpacity={0.22} />
      ))}
    </Svg>
  );
}

export function Glow({ id, stops, size = 100 }: { id: string; stops: [string, string, number][]; size?: number }) {
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          {stops.map(([o, c, op]) => (
            <Stop key={o} offset={o} stopColor={c} stopOpacity={op} />
          ))}
        </RadialGradient>
      </Defs>
      <SCircle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

/** righe sottili dello schermo (rgba bianco 4%, ogni 3 px) */
function Lines() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 5 }]}>
      <Svg width={W} height={H}>
        {Array.from({ length: Math.ceil(H / 3) }, (_, k) => (
          <Rect key={k} x={0} y={k * 3} width={W} height={1} fill="#FFFFFF" fillOpacity={0.04} />
        ))}
      </Svg>
    </View>
  );
}

function Ring({ t, delay }: { t: Animated.Value; delay: number }) {
  const o = rep(t, T, [[0, 0], [0.3, 0.8], [1, 0]], { dur: 1300, delay, n: 3, ease: EASE_OUT });
  const s = rep(t, T, [[0, 1.9], [1, 0.4]], { dur: 1300, delay, n: 3, ease: EASE_OUT });
  return <Animated.View style={[ek.ab, { left: 95, top: 215, width: 200, height: 200, borderRadius: 100, borderWidth: 2, borderColor: 'rgba(127,227,196,.8)', opacity: o, transform: [{ scale: s }] }]} />;
}

function Mote({ t, ang, r, delay, w }: { t: Animated.Value; ang: number; r: number; delay: number; w: number }) {
  const p = kf(t, T, [[0, 0], [1, 1]], { dur: 1600, delay, ease: EASE_IN });
  const o = kf(t, T, [[0, 0], [0.2, 1], [1, 0]], { dur: 1600, delay, ease: EASE_IN });
  return (
    <Animated.View
      style={[
        ek.ab,
        {
          left: 195,
          top: 330,
          width: w,
          height: w,
          opacity: o,
          transform: [
            { rotate: deg(p.interpolate({ inputRange: [0, 1], outputRange: [ang, ang + 200] })) },
            { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [r, 0] }) },
            { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
          ],
        },
      ]}
    >
      <View style={{ flex: 1, borderRadius: w, backgroundColor: '#CFF6FF', shadowColor: '#8FE6FF', shadowOpacity: 1, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } }} />
    </Animated.View>
  );
}

function Spark({ t, x, y, delay }: { t: Animated.Value; x: number; y: number; delay: number }) {
  const o = rep(t, T, [[0, 0], [0.4, 1], [1, 0]], { dur: 1200, delay, n: 2, ease: EASE_OUT });
  const s = rep(t, T, [[0, 0.2], [0.4, 1], [1, 0.4]], { dur: 1200, delay, n: 2, ease: EASE_OUT });
  const r = rep(t, T, [[0, 0], [0.4, 45], [1, 90]], { dur: 1200, delay, n: 2, ease: EASE_OUT });
  return (
    <Animated.View style={[ek.ab, { left: x, top: y, opacity: o, transform: [{ scale: s }, { rotate: deg(r) }] }]}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path d="M12 0l2.4 9.6L24 12l-9.6 2.4L12 24l-2.4-9.6L0 12l9.6-2.4z" fill="#FFE9A8" />
      </Svg>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  cn: { width: 34, height: 34, borderColor: '#7FE3C4' },
  vfT: { left: 12, top: -22, fontFamily: F.mono, fontSize: 9.5, letterSpacing: 1.3, color: '#7FE3C4' },
  scan: { left: 40, width: 310, top: 150, height: 3, backgroundColor: '#7FE3C4', shadowColor: '#7FE3C4', shadowOpacity: 1, shadowRadius: 7, shadowOffset: { width: 0, height: 0 } },
  mon: { position: 'absolute', left: -20, right: -20, bottom: 0, top: -20, alignItems: 'center', justifyContent: 'flex-end' },
  dex: { height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#F2C81E', justifyContent: 'center' },
  dexT: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 0.8, color: '#13202A' },
  t1: { fontFamily: F.bodyBold, fontSize: 17, lineHeight: 23, color: '#13202A' },
  t2: { fontFamily: F.bodyBold, fontSize: 17, lineHeight: 23, color: '#13202A' },
  skip: { fontFamily: F.monoBold, fontSize: 10, color: '#4D5C67' },
});
