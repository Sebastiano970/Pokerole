// Animazione della salita di Rank (bozza V1), tutta ×1,7 e solo Animated con il driver nativo.
// Sessione di allenamento: il Pokémon (illustrazione) salta, schiva e colpisce il bersaglio mentre i PA spesi salgono,
// poi lampo, aloni, la sfera del vecchio Rank si rompe, arriva quella nuova con le frecce e la scheda con i punti.
// Suoni: musica dell'evoluzione sotto (piano), colpi e schivata, verso del Pokémon, trombe e tema.
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle as SCircle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { MAX_TARGETS, RANK_POINTS, RANKS, SKILL_LIMIT } from '../../core/constants';
import { P } from '../../core/db';
import { ART, SPRITES } from '../../data/images';
import { RankBall } from '../components/RankBall';
import { Image } from '../Img';
import { F } from '../theme';
import { bz, kf, SLOW } from './kf';
import { CHEVS } from './eventData';
import { CardBtns, Chip, deg, EventCard, EventFrame, ek, H, rep, steps, useEventAudio, useTimeline, W } from './eventKit';

const T = 8600;
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
const EASE_IO = Easing.bezier(0.42, 0, 0.58, 1);
const LINEAR = (x: number) => x;
/** colpi e parole sul bersaglio: [ms, parola] (il colpo è 50 ms prima della parola, la schivata non ha stella) */
const HITS = [1200, 2420, 3500];
const WORDS: [number, string][] = [[1250, 'COLPO!'], [1500, 'SCHIVATA'], [2470, 'COLPO!'], [3550, 'COLPO CRITICO']];

export interface TrainAnimProps {
  visible: boolean;
  name: string;
  /** indice della specie (P): illustrazione e verso */
  idx: number | null | undefined;
  /** indice del Rank prima della salita */
  from: number;
  /** PA spesi e quelli che restano */
  cost: number;
  left: number;
  /** chiamata una sola volta, quando arriva il nuovo Rank */
  onRankUp: () => void;
  onClose: () => void;
  /** «Distribuisci i punti» (se manca il pulsante non c'è) */
  onStats?: () => void;
}

export function TrainAnim(p: TrainAnimProps) {
  return (
    <EventFrame visible={p.visible} bg="#0C1E26" onClose={p.onClose}>
      {p.visible ? <Scene {...p} /> : null}
    </EventFrame>
  );
}

function Scene({ name, idx, from, cost, left, onRankUp, onClose, onStats }: TrainAnimProps) {
  const to = Math.min(RANKS.length - 1, from + 1);
  const { t } = useTimeline(T, true);
  const dex = idx != null ? P[idx]?.d : undefined;
  useEventAudio(
    {
      sfx: [[1.2, 'hit'], [1.5, 'dodge'], [2.42, 'hit'], [3.5, 'hit'], ...(dex ? ([[5.05, dex]] as [number, number][]) : [])],
      music: { from: 0.7, stop: 5.05, vol: 0.32 },
      fanfare: { at: 5.7, vol: 0.32 },
    },
    true,
  );
  // il Rank sale quando arriva la sfera nuova; i pulsanti si toccano quando c'è la scheda
  const [ready, setReady] = useState(false);
  const [pa, setPa] = useState(0);
  useEffect(() => {
    const k1 = setTimeout(onRankUp, 5050 * SLOW);
    const k2 = setTimeout(() => setReady(true), 6100 * SLOW);
    // contatore dei PA spesi (trPa: 3,4 s dopo 0,4 s, curva .4,0,.6,1)
    const ease = Easing.bezier(0.4, 0, 0.6, 1);
    const t0 = Date.now() + 400 * SLOW;
    const id = setInterval(() => {
      const x = Math.max(0, Math.min(1, (Date.now() - t0) / (3400 * SLOW)));
      setPa(Math.round(ease(x) * cost));
      if (x >= 1) clearInterval(id);
    }, 50);
    return () => {
      clearTimeout(k1);
      clearTimeout(k2);
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const a = useMemo(() => {
    // trTrain (3,6 s dopo 0,3 s): salti, schivate e affondi
    const TR = { dur: 3600, delay: 300 };
    return {
      hud: kf(t, T, [[0, 0], [1, 1]], { dur: 400 }),
      fill: steps(
        t,
        T,
        Array.from({ length: Math.max(1, cost) + 1 }, (_, k) => [k / Math.max(1, cost), k / Math.max(1, cost)] as [number, number]),
        { dur: 3400, delay: 400 },
      ),
      floor: rep(t, T, [[0, 0], [1, 46]], { dur: 500, n: 8 }),
      ecg: rep(t, T, [[0, 0], [1, 1]], { dur: 1100, n: 4 }),
      monX: kf(t, T, [[0, 0], [0.08, 0], [0.16, 0], [0.22, 70], [0.26, 30], [0.34, -60], [0.42, 0], [0.48, 0], [0.56, 74], [0.6, 20], [0.7, 0], [0.76, 0], [0.86, 78], [0.92, 10], [1, 0]], { ...TR, ease: CSS }),
      monY: kf(t, T, [[0, 0], [0.08, -60], [0.16, 0], [0.22, 0], [0.42, 0], [0.48, -70], [0.56, 0], [0.6, 0], [0.7, -40], [0.76, 0], [1, 0]], { ...TR, ease: CSS }),
      monR: kf(t, T, [[0, 0], [0.26, 0], [0.34, -6], [0.42, 0], [0.48, 8], [0.56, 0], [1, 0]], { ...TR, ease: CSS }),
      monSX: kf(t, T, [[0, 1], [0.16, 1], [0.22, 1.12], [0.26, 1], [0.48, 1], [0.56, 1.12], [0.6, 1], [0.76, 1], [0.86, 1.14], [0.92, 1], [1, 1]], { ...TR, ease: CSS }),
      monSY: kf(t, T, [[0, 1], [0.76, 1], [0.86, 1.14], [0.92, 1], [1, 1]], { ...TR, ease: CSS }),
      // trCenter (0,5 s dopo 3,9 s, resta)
      cenS: kf(t, T, [[0, 1], [1e-4, 0.96], [1, 1.04]], { dur: 500, delay: 3900, ease: bz(0.2, 1.2, 0.4, 1) }),
      cenY: kf(t, T, [[0, 0], [1, -6]], { dur: 500, delay: 3900, ease: bz(0.2, 1.2, 0.4, 1) }),
      glow: kf(t, T, [[0, 0], [0.25, 0.45], [1, 0]], { dur: 1800, delay: 4000, ease: EASE_IO }),
      shS: kf(t, T, [[0, 1], [0.08, 0.6], [0.16, 1], [0.4, 1], [0.48, 0.6], [0.56, 1], [1, 1]], { ...TR, ease: CSS }),
      shO: kf(t, T, [[0, 1], [0.08, 0.5], [0.16, 1], [0.4, 1], [0.48, 0.5], [0.56, 1], [1, 1]], { ...TR, ease: CSS }),
      dumR: kf(t, T, [[0, 0], [0.23, 0], [0.25, 14], [0.3, 0], [0.57, 0], [0.59, 14], [0.62, 0], [0.87, 0], [0.89, 14], [0.95, 0], [1, 0]], { ...TR, ease: CSS }),
      dumX: kf(t, T, [[0, 0], [0.23, 0], [0.25, 8], [0.3, 0], [0.57, 0], [0.59, 8], [0.62, 0], [0.87, 0], [0.89, 8], [0.95, 0], [1, 0]], { ...TR, ease: CSS }),
      dumO: kf(t, T, [[0, 1], [1, 0]], { dur: 400, delay: 3950, ease: CSS }),
      dumOX: kf(t, T, [[0, 0], [1, 60]], { dur: 400, delay: 3950, ease: CSS }),
      flash: kf(t, T, [[0, 0], [0.2, 0.85], [1, 0]], { dur: 500, delay: 3850, ease: CSS }),
      haloO: kf(t, T, [[0, 0], [1, 1]], { dur: 1200, delay: 3950, ease: EASE_OUT }),
      haloS: kf(t, T, [[0, 0.4], [1, 1]], { dur: 1200, delay: 3950, ease: EASE_OUT }),
      ringO: rep(t, T, [[0, 0], [0.05, 0.9], [1, 0]], { dur: 1100, delay: 4100, n: 3, ease: EASE_OUT }),
      ringS: rep(t, T, [[0, 0.6], [1, 1.8]], { dur: 1100, delay: 4100, n: 3, ease: EASE_OUT }),
      oldO: kf(t, T, [[0, 0], [0.35, 1], [0.78, 1], [1, 0]], { dur: 1100, delay: 4050, ease: CSS }),
      oldY: kf(t, T, [[0, -90], [0.35, 0], [1, 0]], { dur: 1100, delay: 4050, ease: CSS }),
      oldS: kf(t, T, [[0, 0.5], [0.35, 1], [0.7, 1], [0.78, 1.05], [1, 1.6]], { dur: 1100, delay: 4050, ease: CSS }),
      oldR: kf(t, T, [[0, 0], [0.35, 0], [0.7, -8], [0.78, 10], [1, 0]], { dur: 1100, delay: 4050, ease: CSS }),
      newO: kf(t, T, [[0, 0], [1, 1]], { dur: 550, delay: 5050, ease: bz(0.2, 1.5, 0.4, 1) }),
      newS: kf(t, T, [[0, 2.6], [1, 1]], { dur: 550, delay: 5050, ease: bz(0.2, 1.5, 0.4, 1) }),
      newR: kf(t, T, [[0, -30], [1, 0]], { dur: 550, delay: 5050, ease: bz(0.2, 1.5, 0.4, 1) }),
      waveO: kf(t, T, [[0, 0], [0.05, 1], [1, 0]], { dur: 800, delay: 5200, ease: EASE_OUT }),
      waveS: kf(t, T, [[0, 0.5], [1, 2.2]], { dur: 800, delay: 5200, ease: EASE_OUT }),
      shakeX: kf(t, T, [[0, 0], [0.2, -6], [0.4, 5], [0.6, -4], [0.8, 3], [1, 0]], { dur: 350, delay: 5200, ease: CSS }),
      shakeY: kf(t, T, [[0, 0], [0.2, 3], [0.4, -4], [0.6, -2], [0.8, 4], [1, 0]], { dur: 350, delay: 5200, ease: CSS }),
      card: kf(t, T, [[0, 0], [1, 1]], { dur: 550, delay: 6100, ease: bz(0.2, 1.2, 0.4, 1) }),
    };
  }, [t, cost]);

  const art = idx != null ? ART[idx] || SPRITES[idx] : undefined;
  const [a0, s0, k0] = RANK_POINTS[from] ?? [0, 0, 0];
  const [a1, s1, k1] = RANK_POINTS[to] ?? [0, 0, 0];
  const lim = SKILL_LIMIT[to];
  const tg = MAX_TARGETS[to];

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: a.shakeX }, { translateY: a.shakeY }] }]}>
      <Svg style={StyleSheet.absoluteFill} width={W} height={H}>
        <Defs>
          <RadialGradient id="trbg" cx="50%" cy="38%" r="62%">
            <Stop offset="0" stopColor="#1F4A55" />
            <Stop offset=".7" stopColor="#0C1E26" />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="url(#trbg)" />
      </Svg>
      {/* pavimento a griglia in prospettiva che scorre */}
      <View style={[ek.ab, { left: -200, width: W + 400, top: 440, height: 360, overflow: 'hidden', transformOrigin: 'bottom', transform: [{ perspective: 300 }, { rotateX: '62deg' }] }]}>
        <Svg style={StyleSheet.absoluteFill} width={W + 400} height={360}>
          {Array.from({ length: Math.ceil((W + 400) / 46) }, (_, k) => (
            <Rect key={k} x={k * 46} y={0} width={2} height={360} fill="#7FE3C4" fillOpacity={0.22} />
          ))}
        </Svg>
        <Animated.View style={[ek.ab, { left: 0, top: -46, transform: [{ translateY: a.floor }] }]}>
          <Svg width={W + 400} height={360 + 46}>
            {Array.from({ length: Math.ceil(406 / 46) + 1 }, (_, k) => (
              <Rect key={k} x={0} y={k * 46} width={W + 400} height={2} fill="#7FE3C4" fillOpacity={0.22} />
            ))}
          </Svg>
        </Animated.View>
      </View>
      {/* righe dello schermo */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={W} height={H}>
          {Array.from({ length: Math.ceil(H / 3) }, (_, k) => (
            <Rect key={k} x={0} y={k * 3} width={W} height={1} fill="#FFFFFF" fillOpacity={0.035} />
          ))}
        </Svg>
      </View>
      {/* PA spesi, barra a scatti, battito */}
      <Animated.View style={[ek.ab, { left: 16, right: 16, top: 52, opacity: a.hud }]}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View>
            <Text style={st.kick}>SESSIONE DI ALLENAMENTO</Text>
            <Text style={st.name}>{name}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={st.paL}>PA SPESI</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <Text style={st.paN}>{pa}</Text>
              <Text style={st.paOf}>{' / ' + cost}</Text>
            </View>
          </View>
        </View>
        <View style={st.bar}>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: 'left', transform: [{ scaleX: a.fill }] }]}>
            <Svg width="100%" height={12} preserveAspectRatio="none" viewBox="0 0 100 12">
              <Defs>
                <LinearGradient id="trfill" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#3FD483" />
                  <Stop offset=".7" stopColor="#F2C81E" />
                  <Stop offset="1" stopColor="#FF8A3D" />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={100} height={12} rx={6} fill="url(#trfill)" />
            </Svg>
          </Animated.View>
          {[1, 2, 3, 4].map((k) => (
            <View key={k} style={[ek.ab, { top: 0, bottom: 0, width: 2, left: `${k * 20}%`, marginLeft: -2, backgroundColor: '#0C1E26' }]} />
          ))}
        </View>
        {/* il tratto si disegna da sinistra, quattro volte */}
        <Animated.View style={{ marginTop: 8, width: 358, height: 34, overflow: 'hidden', transform: [{ translateX: a.ecg.interpolate({ inputRange: [0, 1], outputRange: [-358, 0] }) }] }}>
          <Animated.View style={{ transform: [{ translateX: a.ecg.interpolate({ inputRange: [0, 1], outputRange: [358, 0] }) }] }}>
            <Svg width={358} height={34} viewBox="0 0 358 34">
              <Path d="M0 20h40l6-12 8 22 6-10h40l6-14 8 26 6-12h40l6-12 8 22 6-10h40l6-14 8 26 6-12h40l6-12 8 22 6-10h38" fill="none" stroke="#7FE3C4" strokeWidth={2} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </Animated.View>
      </Animated.View>
      {/* bersaglio */}
      <Animated.View style={[ek.ab, { left: 262, top: 318, alignItems: 'center', opacity: a.dumO, transform: [{ translateX: a.dumOX }, { translateX: a.dumX }, { rotate: deg(a.dumR) }] }]}>
        <Svg width={60} height={60} style={{ margin: -3 }}>
          <SCircle cx={30} cy={30} r={28.5} fill="#3B2A20" />
          <SCircle cx={30} cy={30} r={27} fill="#D8402B" />
          <SCircle cx={30} cy={30} r={15.7} fill="#FFFFFF" />
          <SCircle cx={30} cy={30} r={10.3} fill="#D8402B" />
          <SCircle cx={30} cy={30} r={4.9} fill="#FFFFFF" />
        </Svg>
        <Svg width={10} height={120}>
          <Defs>
            <LinearGradient id="post" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#6B4A33" />
              <Stop offset="1" stopColor="#8A6448" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={10} height={120} fill="url(#post)" />
        </Svg>
      </Animated.View>
      {/* alone e anelli */}
      <Animated.View style={[ek.ab, { left: 45, top: 230, width: 300, height: 300, opacity: a.haloO, transform: [{ scale: a.haloS }] }]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="trhalo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#FFA05A" stopOpacity={0.75} />
              <Stop offset=".4" stopColor="#FF783C" stopOpacity={0.25} />
              <Stop offset=".68" stopColor="#FF783C" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <SCircle cx={50} cy={50} r={50} fill="url(#trhalo)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[ek.ab, { left: 95, top: 280, width: 200, height: 200, borderRadius: 100, borderWidth: 3, borderColor: '#FFD27A', opacity: a.ringO, transform: [{ scale: a.ringS }] }]} />
      {/* ombra e Pokémon */}
      <Animated.View style={[ek.ab, { left: 110, top: 498, width: 150, height: 22, borderRadius: 75, backgroundColor: 'rgba(0,0,0,.45)', opacity: a.shO, transform: [{ scale: a.shS }] }]} />
      <Animated.View style={[ek.ab, { left: 92, top: 300, width: 190, height: 200, transform: [{ translateX: a.monX }, { translateY: a.monY }, { rotate: deg(a.monR) }, { scaleX: a.monSX }, { scaleY: a.monSY }] }]}>
        <Animated.View style={{ flex: 1, transform: [{ translateY: a.cenY }, { scale: a.cenS }] }}>
          <View style={st.art}>
            <Image source={art} style={st.artI} contentFit="contain" />
          </View>
          <Animated.View style={[st.art, { opacity: a.glow }]}>
            <Image source={art} style={st.artI} contentFit="contain" tintColor="#FFFFFF" />
          </Animated.View>
        </Animated.View>
      </Animated.View>
      {/* frecce che salgono */}
      {CHEVS.map(([x, d, white], i) => (
        <Chev key={i} t={t} x={x} delay={d} color={white ? '#FFFFFF' : '#FFB27A'} />
      ))}
      {/* colpi e parole */}
      {HITS.map((d) => (
        <Hit key={d} t={t} delay={d} />
      ))}
      {WORDS.map(([d, w], i) => (
        <Word key={i} t={t} delay={d} word={w} />
      ))}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: a.flash }]} />
      {/* vecchio Rank che si rompe, nuovo che arriva */}
      <Animated.View style={[ek.ab, { left: 151, top: 200, alignItems: 'center', opacity: a.oldO, transform: [{ translateY: a.oldY }, { rotate: deg(a.oldR) }, { scale: a.oldS }] }]}>
        <RankBall rank={RANKS[from]} size={88} />
        <Text style={st.oldL}>{RANKS[from].toUpperCase()}</Text>
      </Animated.View>
      <Animated.View style={[ek.ab, { left: 139, top: 186, opacity: a.newO, transform: [{ scale: a.newS }, { rotate: deg(a.newR) }] }]}>
        <RankBall rank={RANKS[to]} size={112} />
      </Animated.View>
      <Animated.View style={[ek.ab, { left: 125, top: 172, width: 140, height: 140, borderRadius: 70, borderWidth: 4, borderColor: '#F2C81E', opacity: a.waveO, transform: [{ scale: a.waveS }] }]} />
      {/* scheda */}
      <EventCard v={a.card}>
        <View pointerEvents={ready ? 'auto' : 'none'}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[ek.mono, { color: '#C0561E', fontFamily: F.monoBold }]}>{RANKS[from].toUpperCase() + ' → ' + RANKS[to].toUpperCase()}</Text>
            <View style={{ flex: 1 }} />
            <Text style={[ek.mono, { color: '#4D5C67', letterSpacing: 0 }]}>{'−' + cost + ' PA · NE RESTANO ' + left}</Text>
          </View>
          <Text style={[ek.h, { marginTop: 4, marginBottom: 10 }]}>{name + ' è salito al Rank ' + RANKS[to] + '!'}</Text>
          <View style={ek.chips}>
            {a1 - a0 > 0 ? <Chip dark label={'+' + (a1 - a0) + ' Attributi'} /> : null}
            {s1 - s0 > 0 ? <Chip dark label={'+' + (s1 - s0) + ' Sociali'} /> : null}
            {k1 - k0 > 0 ? <Chip dark label={'+' + (k1 - k0) + ' Abilità'} /> : null}
            {lim !== SKILL_LIMIT[from] ? <Chip label={'Limite abilità ' + lim} /> : null}
            {tg !== MAX_TARGETS[from] ? <Chip label={'Fino a ' + tg + ' bersagli'} /> : null}
          </View>
          <Text style={[ek.p, { marginTop: 2, marginBottom: 8 }]}>{'Nuove mosse del Rank ' + RANKS[to] + ': le impara gratis finché ha posto (Percezione + 3).'}</Text>
          <CardBtns second={onStats ? 'Distribuisci i punti' : undefined} onSecond={onStats} onMain={onClose} />
        </View>
      </EventCard>
    </Animated.View>
  );
}

/** curva predefinita dei CSS («ease») */
const CSS = Easing.bezier(0.25, 0.1, 0.25, 1);

function Chev({ t, x, delay, color }: { t: Animated.Value; x: number; delay: number; color: string }) {
  const o = rep(t, T, [[0, 0], [0.25, 1], [1, 0]], { dur: 1000, delay, n: 3, ease: EASE_OUT });
  const y = rep(t, T, [[0, 40], [1, -190]], { dur: 1000, delay, n: 3, ease: EASE_OUT });
  return (
    <Animated.View style={[ek.ab, { left: x, top: 420, opacity: o, transform: [{ translateY: y }] }]}>
      <Svg width={34} height={30} viewBox="0 0 34 30">
        <Path d="M3 20L17 6l14 14" fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

function Hit({ t, delay }: { t: Animated.Value; delay: number }) {
  const o = kf(t, T, [[0, 0], [0.05, 1], [0.6, 1], [1, 0]], { dur: 450, delay, ease: CSS });
  const s = kf(t, T, [[0, 0.2], [0.6, 1.15], [1, 1.3]], { dur: 450, delay, ease: CSS });
  const r = kf(t, T, [[0, 0], [0.6, 20], [1, 30]], { dur: 450, delay, ease: CSS });
  return (
    <Animated.View style={[ek.ab, { left: 252, top: 300, opacity: o, transform: [{ scale: s }, { rotate: deg(r) }] }]}>
      <Svg width={70} height={70} viewBox="0 0 70 70">
        <Path d="M35 2l6 22 22-8-14 18 19 12-23 1 3 22-13-18-13 18 3-22-23-1 19-12L7 16l22 8z" fill="#FFE27A" stroke="#FFFFFF" strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
}

function Word({ t, delay, word }: { t: Animated.Value; delay: number; word: string }) {
  const o = kf(t, T, [[0, 0], [0.2, 1], [1, 0]], { dur: 800, delay, ease: CSS });
  const y = kf(t, T, [[0, 10], [0.2, 0], [1, -26]], { dur: 800, delay, ease: CSS });
  return (
    <Animated.View style={[ek.ab, { left: 214, top: 262, opacity: o, transform: [{ translateY: y }] }]}>
      <Text style={st.word}>{word}</Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  kick: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.4, color: '#7FE3C4' },
  name: { fontFamily: F.display, fontSize: 24, lineHeight: 27, color: '#FFFFFF' },
  paL: { fontFamily: F.mono, fontSize: 9.5, color: '#93A7B2' },
  paN: { fontFamily: F.display, fontSize: 34, lineHeight: 36, color: '#FFFFFF' },
  paOf: { fontFamily: F.mono, fontSize: 12, color: '#93A7B2' },
  bar: { height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,.12)', marginTop: 10, overflow: 'hidden' },
  art: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'flex-end' },
  artI: { width: 160, height: 170 },
  oldL: { fontFamily: F.mono, fontSize: 10, color: '#FFFFFF', marginTop: 4 },
  word: { fontFamily: F.monoBold, fontSize: 12, letterSpacing: 1, color: '#FFE27A', textShadowColor: '#0C1E26', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
});
void LINEAR;
