// Caricamento con schede «a vuoto» che luccicano (fase 7.3, bozzetto X6 «Caricamento») e squadra vuota (7.5, X3).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, type LayoutChangeEvent, StyleSheet, Text, View, type DimensionValue } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useColors } from '../../state/store';
import { Roto } from '../../ui/Roto';
import { alpha, F } from '../../ui/theme';
import { SLOW } from '../../ui/fx/kf';
import { Heading, Pill, RotoStage, SpIn } from './parts';

/** un solo orologio per tutti i blocchi: il luccichio scorre insieme (1,3 s ×1,7) */
function useShimClock() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1300 * SLOW, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return a;
}

function Shim({ t, w, h, r }: { t: Animated.Value; w: DimensionValue; h: number; r: number }) {
  const c = useColors();
  const [bw, setBw] = useState(0);
  const base = c.dark ? '#1B2F3C' : '#E3EDF2';
  const hi = c.dark ? '#24404F' : '#F4F8FA';
  return (
    <View onLayout={(e: LayoutChangeEvent) => setBw(e.nativeEvent.layout.width)} style={{ width: w, height: h, borderRadius: r, backgroundColor: base, overflow: 'hidden' }}>
      {bw ? (
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, width: bw * 2, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [bw, -bw * 2] }) }] }}>
          <LinearGradient colors={[base, hi, base]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** linea azzurra che scorre su e giù sopra Roto (scanner, 1,6 s ×1,7) */
function Scan() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1600 * SLOW, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        st.scan,
        {
          opacity: a.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-60, 60] }) }],
        },
      ]}
    />
  );
}

const ROWS: [DimensionValue, DimensionValue][] = [
  ['55%', '35%'],
  ['68%', '30%'],
  ['48%', '40%'],
  ['60%', '28%'],
];

/** schede vuote che luccicano mentre arrivano dal cloud: Squadra, Box e Pokédex usano questo stesso scheletro */
export function ListSkeleton({ title = 'Recupero la squadra…', sub = 'SINCRONIZZO CON IL CLOUD', foot = 'Le schede compaiono appena arrivano, una alla volta.', rows = 4 }: { title?: string; sub?: string; foot?: string; rows?: number }) {
  const c = useColors();
  const t = useShimClock();
  return (
    <View style={st.wrap} accessibilityLabel={title} accessibilityRole="progressbar">
      <View style={st.head}>
        <View style={st.roto}>
          <Roto size={70} mood="curious" />
          <Scan />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[st.hT, { color: c.ink }]}>{title}</Text>
          <Text style={[st.hS, { color: c.muted }]}>{sub}</Text>
        </View>
      </View>
      {ROWS.slice(0, rows).map(([a, b], i) => (
        <View key={i} style={[st.row, { backgroundColor: c.surface }]}>
          <Shim t={t} w={56} h={56} r={18} />
          <View style={{ flex: 1, gap: 8 }}>
            <Shim t={t} w={a} h={12} r={6} />
            <Shim t={t} w={b} h={8} r={4} />
            <Shim t={t} w="100%" h={7} r={4} />
          </View>
        </View>
      ))}
      {foot ? <Text style={[st.foot, { color: c.muted }]}>{foot}</Text> : null}
    </View>
  );
}

/** posto vuoto della squadra: cerchio a scacchi con il «+» */
function Slot() {
  const c = useColors();
  const ring = c.dark ? '#3A5566' : '#B7C9D2';
  return (
    <View style={[st.slot, { borderColor: ring, backgroundColor: c.dark ? c.soft : '#FFFFFF' }]}>
      {/* scacchi leggeri come nel bozzetto */}
      <View style={[StyleSheet.absoluteFill, st.check]} pointerEvents="none">
        {Array.from({ length: 16 }, (_, i) => (
          <View key={i} style={{ width: '25%', height: '25%', backgroundColor: (Math.floor(i / 4) + i) % 2 ? 'transparent' : c.dark ? alpha('#FFFFFF', 0.04) : '#EEF5F8' }} />
        ))}
      </View>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
        <Path d="M12 6v12 M6 12h12" stroke={ring} strokeWidth={2.4} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

/** squadra vuota (telefono): Roto, i sei posti liberi e dove trovare il primo Pokémon */
export function TeamEmpty({ onEnc, onBox, onAdd, boxCount }: { onEnc: () => void; onBox: () => void; onAdd: () => void; boxCount: number }) {
  return (
    <View style={{ gap: 14, paddingTop: 6 }}>
      <RotoStage mood="happy" />
      <Heading title="Squadra vuota" text="Nessun Pokémon al tuo fianco. Ognuno di questi posti aspetta un compagno." />
      <SpIn style={st.slots}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ flex: 1, aspectRatio: 1 }}>
            <Slot />
          </View>
        ))}
      </SpIn>
      <View style={{ gap: 10 }}>
        <Pill label="Cerca il primo negli Incontri" onPress={onEnc} />
        {boxCount ? <Pill label="Prendi un Pokémon dal Box" outline onPress={onBox} /> : <Pill label="Aggiungi un Pokémon" outline onPress={onAdd} />}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 12, paddingTop: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roto: { width: 70, height: 70, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  scan: { position: 'absolute', left: 6, right: 6, top: 30, height: 3, borderRadius: 2, backgroundColor: '#7FE3FF', shadowColor: '#7FE3FF', shadowOpacity: 1, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  hT: { fontFamily: F.bodyBold, fontSize: 15 },
  hS: { fontFamily: F.mono, fontSize: 10.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22 },
  foot: { fontFamily: F.body, fontSize: 12, textAlign: 'center' },
  slots: { flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  slot: { flex: 1, borderRadius: 999, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  check: { flexDirection: 'row', flexWrap: 'wrap' },
});
