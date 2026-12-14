// Animazione dello scambio (bozza V4), tutta ×1,7 e solo Animated con il driver nativo.
// «Scambio con …»: il tuo Pokémon si scompone in pixel che salgono nel raggio, le due sagome si incrociano,
// arrivano i pixel dell'altro e il nuovo Pokémon si ricompone dall'alto, poi la scheda «Hai ricevuto …».
// Suoni: verso del tuo Pokémon, musica dell'evoluzione, verso del nuovo, trombe e tema in ripetizione.
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { RANKS, TYPE_IT } from '../../core/constants';
import { P, spByKey } from '../../core/db';
import { G5Img } from '../g5';
import { F } from '../theme';
import { bz, kf, SLOW } from './kf';
import { PIX_IN, PIX_OUT } from './eventData';
import { Glow } from './EvoAnim';
import { CardBtns, EventCard, EventFrame, ek, H, monTints, rep, useEventAudio, useTimeline, W } from './eventKit';

const T = 6000;
const LINEAR = (x: number) => x;
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
const SIL = bz(0.4, 0, 0.6, 1);

export interface TradeMon {
  name?: string | null;
  species?: string | null;
  sk?: string | null;
  types?: string[] | null;
  rank?: number | null;
  gender?: string | null;
}

export interface TradeFxProps {
  give: TradeMon;
  get: TradeMon;
  /** nome dell'altro giocatore */
  other: string;
  onDone: () => void;
  /** «Apri la scheda» del Pokémon ricevuto (se manca il pulsante non c'è) */
  onOpen?: () => void;
}

const monName = (m: TradeMon) => (m.name || m.species || 'Pokémon') as string;
const monIdx = (m: TradeMon) => (m.sk != null ? spByKey[m.sk] : undefined);

export function TradeFx(p: TradeFxProps) {
  return (
    <EventFrame visible bg="#0E0B26" onClose={p.onDone}>
      <Scene {...p} />
    </EventFrame>
  );
}

function Scene({ give, get, other, onDone, onOpen }: TradeFxProps) {
  const { t } = useTimeline(T, true);
  const gi = monIdx(give);
  const ri = monIdx(get);
  const gDex = gi != null ? P[gi]?.d : undefined;
  const rDex = ri != null ? P[ri]?.d : undefined;
  useEventAudio(
    {
      sfx: [...(gDex ? ([[0.3, gDex]] as [number, number][]) : []), ...(rDex ? ([[5.0, rDex]] as [number, number][]) : [])],
      music: { from: 1.1, stop: 5.0 },
      fanfare: { at: 5.85 },
    },
    true,
  );
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const k = setTimeout(() => setReady(true), 5400 * SLOW);
    return () => clearTimeout(k);
  }, []);
  const gT = monTints(give.types?.[0] ?? (gi != null ? P[gi]?.t[0] : undefined));
  const rT = monTints(get.types?.[0] ?? (ri != null ? P[ri]?.t[0] : undefined));

  const a = useMemo(
    () => ({
      grid: kf(t, T, [[0, 0], [1, 120]], { dur: 6000, ease: LINEAR }),
      okO: kf(t, T, [[0, 0], [0.7, 1], [1, 1]], { dur: 400, delay: 200 }),
      okS: kf(t, T, [[0, 0.4], [0.7, 1.08], [1, 1]], { dur: 400, delay: 200 }),
      // il tuo Pokémon sparisce dal basso verso l'alto (clip-path), più chiaro
      give: kf(t, T, [[0, 0], [1, 1]], { dur: 900, delay: 700, ease: LINEAR }),
      giveL: kf(t, T, [[0, 0], [0.2, 0.45], [1, 0.75]], { dur: 900, delay: 700, ease: LINEAR }),
      scan1Y: kf(t, T, [[0, 220], [1, 0]], { dur: 900, delay: 700, ease: LINEAR }),
      scan1O: kf(t, T, [[0, 0], [0.03, 1], [0.95, 1], [1, 0]], { dur: 900, delay: 700, ease: LINEAR }),
      lbl: Animated.multiply(kf(t, T, [[0, 0], [1, 1]], { dur: 300 }), kf(t, T, [[0, 1], [1, 0]], { dur: 300, delay: 1200 })),
      beamO: kf(t, T, [[0, 0], [0.12, 1], [0.88, 1], [1, 0]], { dur: 3200, delay: 1100 }),
      beamSY: kf(t, T, [[0, 0], [0.12, 1], [1, 1]], { dur: 3200, delay: 1100 }),
      beamSX: kf(t, T, [[0, 1], [0.88, 1], [1, 0.2]], { dur: 3200, delay: 1100 }),
      crossO: kf(t, T, [[0, 0], [0.3, 1], [1, 0]], { dur: 600, delay: 2100, ease: EASE_OUT }),
      crossS: kf(t, T, [[0, 0.3], [1, 2.2]], { dur: 600, delay: 2100, ease: EASE_OUT }),
      s1O: kf(t, T, [[0, 0], [0.2, 1], [0.8, 1], [1, 0]], { dur: 1400, delay: 1600, ease: SIL }),
      s1X: kf(t, T, [[0, 0], [0.5, -26], [1, 0]], { dur: 1400, delay: 1600, ease: SIL }),
      s1Y: kf(t, T, [[0, 160], [0.5, 0], [1, -200]], { dur: 1400, delay: 1600, ease: SIL }),
      s1S: kf(t, T, [[0, 0.6], [0.5, 1], [1, 0.5]], { dur: 1400, delay: 1600, ease: SIL }),
      s2X: kf(t, T, [[0, 0], [0.5, 26], [1, 0]], { dur: 1400, delay: 1600, ease: SIL }),
      s2Y: kf(t, T, [[0, -200], [0.5, 0], [1, 160]], { dur: 1400, delay: 1600, ease: SIL }),
      s2S: kf(t, T, [[0, 0.5], [0.5, 1], [1, 0.6]], { dur: 1400, delay: 1600, ease: SIL }),
      // il nuovo si ricompone dall'alto in basso
      get: kf(t, T, [[0, 0], [1, 1]], { dur: 1000, delay: 4000, ease: LINEAR }),
      getL: kf(t, T, [[0, 0.75], [0.8, 0.45], [1, 0]], { dur: 1000, delay: 4000, ease: LINEAR }),
      getS: kf(t, T, [[0, 0.92], [1, 1]], { dur: 500, delay: 5000, ease: bz(0.2, 1.6, 0.4, 1) }),
      scan2Y: kf(t, T, [[0, 0], [1, 230]], { dur: 1000, delay: 4000, ease: LINEAR }),
      scan2O: kf(t, T, [[0, 0], [0.03, 1], [0.95, 1], [1, 0]], { dur: 1000, delay: 4000, ease: LINEAR }),
      card: kf(t, T, [[0, 0], [1, 1]], { dur: 550, delay: 5400, ease: bz(0.2, 1.2, 0.4, 1) }),
    }),
    [t],
  );
  const rTypes = (get.types ?? (ri != null ? P[ri]?.t : []) ?? []).map((x) => (TYPE_IT[x] ?? x).toUpperCase()).join(' / ');
  const rRank = get.rank != null ? RANKS[get.rank] : undefined;
  const sex = get.gender === 'm' ? ' ♂' : get.gender === 'f' ? ' ♀' : '';

  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg style={StyleSheet.absoluteFill} width={W} height={H}>
        <Defs>
          <RadialGradient id="txbg" cx="50%" cy="45%" r="75%">
            <Stop offset="0" stopColor="#2A2160" />
            <Stop offset=".75" stopColor="#0E0B26" />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="url(#txbg)" />
      </Svg>
      {/* griglia che scorre */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <Svg style={StyleSheet.absoluteFill} width={W} height={H}>
          {Array.from({ length: Math.ceil(W / 24) + 1 }, (_, k) => (
            <Rect key={k} x={k * 24} y={0} width={1} height={H} fill="#A08CFF" fillOpacity={0.07} />
          ))}
        </Svg>
        <Animated.View style={[ek.ab, { left: 0, top: -120, transform: [{ translateY: a.grid }] }]}>
          <Svg width={W} height={H + 120}>
            {Array.from({ length: Math.ceil((H + 120) / 24) + 1 }, (_, k) => (
              <Rect key={k} x={0} y={k * 24} width={W} height={1} fill="#A08CFF" fillOpacity={0.07} />
            ))}
          </Svg>
        </Animated.View>
      </View>
      {/* con chi */}
      <View style={[ek.ab, { left: 16, right: 16, top: 52, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <View style={st.av}>
          <Text style={st.avT}>{(other.trim()[0] || '?').toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.with}>SCAMBIO CON</Text>
          <Text style={st.other} numberOfLines={1}>
            {other}
          </Text>
        </View>
        <Animated.View style={[st.ok, { opacity: a.okO, transform: [{ scale: a.okS }] }]}>
          <Text style={st.okT}>✓ CONFERMATO DA ENTRAMBI</Text>
        </Animated.View>
      </View>
      {/* raggio */}
      <Animated.View style={[ek.ab, { left: 192, top: 100, width: 6, height: 420, opacity: a.beamO, transform: [{ scaleY: a.beamSY }, { scaleX: a.beamSX }] }]}>
        <Svg width={6} height={420}>
          <Defs>
            <LinearGradient id="txbeam" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#8C7BFF" />
              <Stop offset=".5" stopColor="#F2C81E" />
              <Stop offset="1" stopColor="#8C7BFF" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={6} height={420} rx={3} fill="url(#txbeam)" />
        </Svg>
      </Animated.View>
      <Animated.Text style={[ek.ab, st.lbl, { opacity: a.lbl }]}>{'INVII ' + monName(give).toUpperCase()}</Animated.Text>
      {/* il tuo Pokémon: la parte visibile si stringe dal basso */}
      <Clip p={a.give} h={220} from="bottom" style={{ left: 75, top: 230, width: 240, height: 220 }}>
        <View style={st.mon}>
          <G5Img idx={gi} still={170} max={230} />
          <Animated.View style={[StyleSheet.absoluteFill, st.mon, { opacity: a.giveL }]}>
            <G5Img idx={gi} still={170} max={230} tint="#FFFFFF" />
          </Animated.View>
        </View>
      </Clip>
      <Animated.View style={[ek.ab, st.scan, { top: 230, backgroundColor: '#B9AEFF', shadowColor: '#B9AEFF', opacity: a.scan1O, transform: [{ translateY: a.scan1Y }] }]} />
      {PIX_OUT.map(([x, y, w, h, c, d, dx], i) => (
        <PixOut key={i} t={t} x={x} y={y} w={w} h={h} color={gT[c]} delay={d} dx={dx} />
      ))}
      {Array.from({ length: 10 }, (_, k) => (
        <Bit key={'u' + k} t={t} y={430} delay={1300 + k * 90} up color={gT[2]} glow={gT[1]} />
      ))}
      {Array.from({ length: 10 }, (_, k) => (
        <Bit key={'d' + k} t={t} y={110} delay={2400 + k * 90} color={rT[3]} glow={rT[2]} />
      ))}
      <Animated.View style={[ek.ab, { left: 120, top: 230, width: 150, height: 150, opacity: a.crossO, transform: [{ scale: a.crossS }] }]}>
        <Glow id="txcross" stops={[['0', '#FFFFFF', 1], ['.4', '#F2C81E', 0.6], ['.7', '#F2C81E', 0]]} />
      </Animated.View>
      {/* le due sagome che si incrociano */}
      <Animated.View style={[ek.ab, { left: 145, top: 280, width: 100, height: 100, opacity: a.s1O, transform: [{ translateX: a.s1X }, { translateY: a.s1Y }, { scale: a.s1S }] }]}>
        <G5Img idx={gi} box={100} tint="#FFFFFF" />
      </Animated.View>
      <Animated.View style={[ek.ab, { left: 145, top: 280, width: 100, height: 100, opacity: a.s1O, transform: [{ translateX: a.s2X }, { translateY: a.s2Y }, { scale: a.s2S }] }]}>
        <G5Img idx={ri} box={100} tint="#FFFFFF" />
      </Animated.View>
      {PIX_IN.map(([x, y, w, h, c, d, dx], i) => (
        <PixIn key={i} t={t} x={x} y={y} w={w} h={h} color={rT[c]} delay={d} dx={dx} />
      ))}
      {/* il nuovo Pokémon: si ricompone dall'alto */}
      <Animated.View style={[ek.ab, { left: 75, top: 202, width: 240, height: 230, transform: [{ scale: a.getS }] }]}>
        <Clip p={a.get} h={230} from="top" style={{ left: 0, top: 0, width: 240, height: 230 }}>
          <View style={st.mon}>
            <G5Img idx={ri} still={170} max={230} />
            <Animated.View style={[StyleSheet.absoluteFill, st.mon, { opacity: a.getL }]}>
              <G5Img idx={ri} still={170} max={230} tint="#FFFFFF" />
            </Animated.View>
          </View>
        </Clip>
      </Animated.View>
      <Animated.View style={[ek.ab, st.scan, { top: 202, backgroundColor: '#F2C81E', shadowColor: '#F2C81E', opacity: a.scan2O, transform: [{ translateY: a.scan2Y }] }]} />
      {/* scheda */}
      <EventCard v={a.card}>
        <View pointerEvents={ready ? 'auto' : 'none'}>
          <Text style={ek.h}>{'Hai ricevuto ' + monName(get) + ' da ' + other + '!'}</Text>
          <View style={st.row}>
            <G5Img idx={ri} box={44} />
            <View style={{ flex: 1 }}>
              <Text style={st.rowN}>{monName(get) + sex}</Text>
              <Text style={st.rowS} numberOfLines={1}>
                {[rRank?.toUpperCase(), rTypes].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
          <Text style={[ek.p, { marginBottom: 6 }]}>{monName(give) + ' ora è di ' + other + ', ' + monName(get) + ' ti aspetta nel Box. Strumento e PA viaggiano con il Pokémon.'}</Text>
          <CardBtns second={onOpen ? 'Apri la scheda' : undefined} onSecond={onOpen} onMain={onDone} />
        </View>
      </EventCard>
    </View>
  );
}

/**
 * Taglio come clip-path inset: con p da 0 a 1 la parte visibile
 * «bottom»: si stringe dal basso (resta in alto) · «top»: si apre dall'alto verso il basso.
 */
function Clip({ p, h, from, style, children }: { p: Animated.AnimatedInterpolation<number>; h: number; from: 'top' | 'bottom'; style: object; children: React.ReactNode }) {
  // finestra che si sposta e contenuto che si sposta al contrario: il contenuto resta fermo
  const win = from === 'bottom' ? p.interpolate({ inputRange: [0, 1], outputRange: [0, -h] }) : p.interpolate({ inputRange: [0, 1], outputRange: [-h, 0] });
  const back = from === 'bottom' ? p.interpolate({ inputRange: [0, 1], outputRange: [0, h] }) : p.interpolate({ inputRange: [0, 1], outputRange: [h, 0] });
  return (
    <View style={[ek.ab, style, { overflow: 'hidden' }]}>
      <Animated.View style={{ flex: 1, overflow: 'hidden', transform: [{ translateY: win }] }}>
        <Animated.View style={{ flex: 1, transform: [{ translateY: back }] }}>{children}</Animated.View>
      </Animated.View>
    </View>
  );
}

function PixOut({ t, x, y, w, h, color, delay, dx }: { t: Animated.Value; x: number; y: number; w: number; h: number; color: string; delay: number; dx: number }) {
  const o = kf(t, T, [[0, 0], [0.03, 1], [0.4, 1], [1, 0]], { dur: 1000, delay });
  const tx = kf(t, T, [[0, 0], [0.4, dx], [1, dx]], { dur: 1000, delay });
  const ty = kf(t, T, [[0, 0], [0.4, 0], [1, -340]], { dur: 1000, delay });
  return <Animated.View style={[ek.ab, { left: x, top: y, width: w, height: h, backgroundColor: color, opacity: o, transform: [{ translateX: tx }, { translateY: ty }] }]} />;
}

function PixIn({ t, x, y, w, h, color, delay, dx }: { t: Animated.Value; x: number; y: number; w: number; h: number; color: string; delay: number; dx: number }) {
  const o = kf(t, T, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]], { dur: 900, delay });
  const tx = kf(t, T, [[0, dx], [0.7, dx], [1, 0]], { dur: 900, delay });
  const ty = kf(t, T, [[0, -340], [0.7, 0], [1, 0]], { dur: 900, delay });
  return <Animated.View style={[ek.ab, { left: x, top: y, width: w, height: h, backgroundColor: color, opacity: o, transform: [{ translateX: tx }, { translateY: ty }] }]} />;
}

/** quadratini che corrono nel raggio (su o giù), due giri ciascuno */
function Bit({ t, y, delay, up, color, glow }: { t: Animated.Value; y: number; delay: number; up?: boolean; color: string; glow: string }) {
  const o = rep(t, T, [[0, 0], [0.15, 1], [1, 0]], { dur: 700, delay, n: 2, ease: LINEAR });
  const ty = rep(t, T, [[0, 0], [1, up ? -330 : 330]], { dur: 700, delay, n: 2, ease: LINEAR });
  return <Animated.View style={[ek.ab, { left: 191, top: y, width: 8, height: 8, borderRadius: 2, backgroundColor: color, shadowColor: glow, shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 0 }, opacity: o, transform: [{ translateY: ty }] }]} />;
}

const st = StyleSheet.create({
  av: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F2C81E', alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.bodyBold, fontSize: 15, color: '#13202A' },
  with: { fontFamily: F.mono, fontSize: 9.5, letterSpacing: 1.1, color: '#B9AEFF' },
  other: { fontFamily: F.bodyBold, fontSize: 16, color: '#FFFFFF' },
  ok: { height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: 'rgba(63,212,131,.18)', justifyContent: 'center' },
  okT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#3FD483' },
  lbl: { left: 0, right: 0, top: 470, textAlign: 'center', fontFamily: F.mono, fontSize: 10, letterSpacing: 1, color: '#B9AEFF' },
  mon: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  spr: { width: 175, height: 170 },
  scan: { left: 85, width: 220, height: 3, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, marginBottom: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 16, backgroundColor: '#EEF5F8' },
  rowN: { fontFamily: F.bodyBold, fontSize: 14, color: '#13202A' },
  rowS: { fontFamily: F.mono, fontSize: 9.5, color: '#4D5C67' },
});
