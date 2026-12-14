// Pezzi comuni delle schermate speciali (fase 7, bozzetti X1/X3/X5/X6): Roto grande con la sua espressione,
// entrata dal basso, pulsanti a pillola, rotellina, scheda bianca con l'etichetta mono.
// Tempi dei bozzetti ×1,7 e solo Animated con il driver nativo.
import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useColors } from '../../state/store';
import { Roto, type RotoMood } from '../../ui/Roto';
import { F } from '../../ui/theme';
import { bz, SLOW } from '../../ui/fx/kf';

const IN_EASE = bz(0.2, 0.9, 0.3, 1.1);
const POP_EASE = bz(0.3, 1.7, 0.5, 1);

/** entrata «sp-in»: sale di 12 px e compare (0,45 s ×1,7) */
export function SpIn({ children, style, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 450 * SLOW, delay, easing: IN_EASE, useNativeDriver: true }).start();
  }, [a, delay]);
  return <Animated.View style={[style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>{children}</Animated.View>;
}

/** entrata «sp-pop»: da piccolo a pieno con un rimbalzo (0,4 s ×1,7) */
export function SpPop({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 400 * SLOW, easing: POP_EASE, useNativeDriver: true }).start();
  }, [a]);
  return (
    <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** una «z» che sale e si allarga (2,4 s ×1,7, sfasate di 0,8 s) */
function Zed({ i, color }: { i: number; color: string }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const T = 2400 * SLOW;
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: T, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true }));
    const t = setTimeout(() => loop.start(), i * 800 * SLOW);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [a, i]);
  const size = 16 + i * 4;
  return (
    <Animated.Text
      style={{
        position: 'absolute',
        left: 110 + i * 6,
        top: 20 - i * 4,
        fontFamily: F.display,
        fontSize: size,
        color,
        opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] }),
        transform: [
          { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, 16] }) },
          { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, -34] }) },
          { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.2] }) },
        ],
      }}
    >
      z
    </Animated.Text>
  );
}

/** «sp-glitch»: Roto che sobbalza un attimo ogni 2,6 s ×1,7 (errore) */
function Glitch({ children }: { children: ReactNode }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 2600 * SLOW, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  // a scatti come steps(1): valori tenuti fermi tra un fotogramma e l'altro
  const step = (pts: [number, number][]) => {
    const inputRange: number[] = [];
    const outputRange: number[] = [];
    pts.forEach(([t, v], k) => {
      if (k > 0) {
        inputRange.push(t - 0.0001);
        outputRange.push(pts[k - 1][1]);
      }
      inputRange.push(t);
      outputRange.push(v);
    });
    return a.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  };
  const x = step([[0, 0], [0.08, -3], [0.1, 2], [0.12, 0], [0.52, 3], [0.54, 0], [1, 0]]);
  const y = step([[0, 0], [0.08, 1], [0.1, -1], [0.12, 0], [1, 0]]);
  return <Animated.View style={{ transform: [{ translateX: x }, { translateY: y }] }}>{children}</Animated.View>;
}

/** Roto grande al centro con l'espressione dello stato: dorme (offline, manutenzione), preoccupato (errore), contento */
export function RotoStage({ mood = 'happy', size = 150, zzz, glitch, pop }: { mood?: RotoMood; size?: number; zzz?: boolean; glitch?: boolean; pop?: boolean }) {
  const c = useColors();
  const roto = <Roto size={size} mood={mood} />;
  const body = glitch ? (
    <View style={[st.scanRing, { width: size + 10, height: size + 10, borderRadius: (size + 10) / 2 }]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: (size + 10) / 2, overflow: 'hidden' }]} pointerEvents="none">
        {Array.from({ length: Math.ceil((size + 10) / 4) }, (_, i) => (
          <View key={i} style={{ height: 2, marginBottom: 2, backgroundColor: c.dark ? 'rgba(230,240,244,0.06)' : 'rgba(19,32,42,0.06)' }} />
        ))}
      </View>
      <Glitch>{roto}</Glitch>
    </View>
  ) : (
    roto
  );
  const inner = (
    <View style={{ width: glitch ? size + 10 : size, height: glitch ? size + 10 : size, alignItems: 'center', justifyContent: 'center' }}>
      {body}
      {zzz ? [0, 1, 2].map((i) => <Zed key={i} i={i} color={c.muted} />) : null}
    </View>
  );
  return pop ? <SpPop style={{ alignSelf: 'center' }}>{inner}</SpPop> : <SpIn style={{ alignSelf: 'center' }}>{inner}</SpIn>;
}

/** rotellina «sp-spin» (0,8 s ×1,7 al giro) */
export function Spin({ color, size = 18 }: { color: string; size?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 800 * SLOW, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 3,
        borderColor: color + '4D',
        borderTopColor: color,
        transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
      }}
    />
  );
}

/** pulsante a pillola alto 52: pieno (scuro) o con il bordo; si stringe un po' quando lo premi */
export function Pill({ label, onPress, outline, busy, disabled, style }: { label: string; onPress?: () => void; outline?: boolean; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const bg = outline ? c.surface : c.ink;
  const fg = outline ? c.ink : c.bg;
  return (
    <Pressable
      onPress={busy || disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy, disabled: !!disabled }}
      style={({ pressed }) => [st.pill, { backgroundColor: bg, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed && !busy && !disabled ? 0.97 : 1 }] }, outline ? { borderWidth: 1.5, borderColor: c.ink } : null, style]}
    >
      {busy ? <Spin color={fg} /> : null}
      <Text style={[st.pillT, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** titolo grande e testo sotto, centrati */
export function Heading({ title, text, size = 28 }: { title: string; text?: string; size?: number }) {
  const c = useColors();
  return (
    <SpIn style={{ alignItems: 'center' }}>
      <Text style={[st.h1, { color: c.ink, fontSize: size }]} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={[st.p, { color: c.muted }]}>{text}</Text> : null}
    </SpIn>
  );
}

/** scheda bianca arrotondata con l'etichetta mono in alto (ed eventuale numero rosso a destra) */
export function InfoCard({ label, count, children }: { label: string; count?: number; children: ReactNode }) {
  const c = useColors();
  return (
    <SpIn style={[st.card, { backgroundColor: c.bg }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[st.mono, { color: c.muted }]}>{label}</Text>
        {count != null ? <Text style={[st.mono, { color: '#D8402B' }]}>{count}</Text> : null}
      </View>
      {children}
    </SpIn>
  );
}

export const sys = StyleSheet.create({
  page: { gap: 14, paddingTop: 4, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#F2C81E' },
  rowT: { flex: 1, fontFamily: F.body, fontSize: 13.5 },
  small: { fontFamily: F.body, fontSize: 12 },
  line: { fontFamily: F.body, fontSize: 13.5 },
  link: { alignSelf: 'center', fontFamily: F.bodyBold, fontSize: 13.5, paddingVertical: 6 },
  btns: { gap: 10 },
});

const st = StyleSheet.create({
  pill: { height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  pillT: { fontFamily: F.bodyBold, fontSize: 15 },
  h1: { fontFamily: F.display, textAlign: 'center' },
  p: { marginTop: 6, maxWidth: 310, fontFamily: F.body, fontSize: 14.5, lineHeight: 21, textAlign: 'center' },
  card: { borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  mono: { fontFamily: F.monoBold, fontSize: 10.5 },
  scanRing: { alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
});
