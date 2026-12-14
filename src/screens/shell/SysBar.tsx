// Barra di sistema: Indietro · Strumenti · Hub · Recenti · Roto. Il tasto Hub è una Poké Ball con lo scanner
import { useRole } from '../../state/lobbyRows';
import { useFxPaused } from '../../ui/fxkit';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useScocca } from '../../state/store';
import { alpha, F, SHELL } from '../../ui/theme';
import { Roto } from '../../ui/Roto';
import { useEdges } from '../../ui/scroll';
import { useShell } from './ShellCtx';

export const BAR_H = 84;

function Icon({ d, color }: { d: string; color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={d} />
    </Svg>
  );
}

function Key({ label, d, onPress, off, badge, children }: { label: string; d?: string; onPress: () => void; off?: boolean; badge?: number; children?: React.ReactNode }) {
  const c = useColors();
  const col = off ? (c.dark ? '#4A5B66' : '#B7C9D2') : c.ink;
  return (
    <Pressable onPress={off ? undefined : onPress} style={st.key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }}>
      {children ?? (d ? <Icon d={d} color={col} /> : null)}
      <Text style={[st.keyT, { color: col }]}>{label}</Text>
      {badge ? (
        <View style={[st.badge, { backgroundColor: c.ink, borderColor: c.surface }]}>
          <Text style={[st.badgeT, { color: c.surface }]}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** tasto Hub: guscio rosso, anello dello scanner che gira (9 s), ogni 4,5 s scansione, onda e oscillazione della sfera */
export function HubKey({ onPress, bounce }: { onPress: () => void; bounce: number }) {
  const c = useColors();
  const sc = useScocca();
  const spin = useRef(new Animated.Value(0)).current;
  const cyc = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const off = useFxPaused();
  useEffect(() => {
    if (off) return;
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(Animated.timing(cyc, { toValue: 1, duration: 4500, easing: Easing.linear, useNativeDriver: true }));
    const g = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1125, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1125, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    a.start();
    b.start();
    g.start();
    return () => {
      a.stop();
      b.stop();
      g.stop();
    };
  }, [spin, cyc, glow, off]);
  // già nell'Hub: un piccolo salto
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    hop.setValue(0);
    Animated.timing(hop, { toValue: 1, duration: 520, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }).start();
  }, [bounce, hop]);

  const wob = cyc.interpolate({ inputRange: [0, 0.66, 0.72, 0.78, 0.84, 0.9, 1], outputRange: ['0deg', '0deg', '-14deg', '11deg', '-6deg', '3deg', '0deg'] });
  const sweep = cyc.interpolate({ inputRange: [0, 0.62, 0.86, 1], outputRange: [-60, -60, 90, 90] });
  const pingO = cyc.interpolate({ inputRange: [0, 0.64, 0.68, 1], outputRange: [0, 0, 0.85, 0] });
  const pingS = cyc.interpolate({ inputRange: [0, 0.68, 1], outputRange: [1, 1, 1.55] });
  const S = 64;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.timing(press, { toValue: 1, duration: 120, useNativeDriver: true }).start()}
      onPressOut={() => Animated.timing(press, { toValue: 0, duration: 120, useNativeDriver: true }).start()}
      accessibilityRole="button"
      accessibilityLabel="Hub"
      style={{ width: S, height: S, marginTop: -22 }}
    >
      <Animated.View
        style={{
          width: S,
          height: S,
          transform: [{ translateY: hop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -8, 0] }) }, { scale: hop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 1.06, 1] }) }],
        }}
      >
        {/* anello: tratteggio azzurro e un punto che gira */}
        <Animated.View style={[st.ring, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} pointerEvents="none">
          <Svg width={S * 1.28} height={S * 1.28} viewBox="0 0 82 82">
            <Circle cx={41} cy={41} r={38.5} fill="none" stroke={SHELL.cyan} strokeWidth={1.8} strokeDasharray="4 6" strokeLinecap="round" opacity={0.85} />
            <Circle cx={41} cy={2.5} r={2.2} fill={SHELL.cyan} />
          </Svg>
        </Animated.View>
        <View style={[st.shell, { borderColor: c.bg, shadowColor: sc.main }]}>
          <LinearGradient colors={[sc.hi, sc.main, sc.lo]} locations={[0, 0.52, 1]} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
          {/* righe dello scanner e lampo che passa */}
          <Svg width={S} height={S} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path d={Array.from({ length: 22 }, (_, i) => `M0 ${i * 3 + 0.5}H${S}`).join(' ')} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />
          </Svg>
          <Animated.View pointerEvents="none" style={[st.sweep, { transform: [{ translateX: sweep }, { skewX: '-18deg' }] }]}>
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
        <Animated.View pointerEvents="none" style={[st.ping, { opacity: pingO, transform: [{ scale: pingS }] }]} />
        <Animated.View
          style={[st.ball, { transform: [{ rotate: wob }, { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }) }, { rotate: press.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-28deg'] }) }] }]}
          pointerEvents="none"
        >
          <Svg width={40} height={40} viewBox="0 0 24 24">
            <Circle cx={12} cy={12} r={10.5} fill="#fff" stroke="#1b2433" strokeWidth={1.6} />
            <Path d="M1.5 12a10.5 10.5 0 0 1 21 0z" fill="#e3350d" stroke="#1b2433" strokeWidth={1.6} />
            <Path d="M5.2 7.2a8 8 0 0 1 4.3-3.1" fill="none" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.55} />
            <Path d="M1.5 12h21" stroke="#1b2433" strokeWidth={2} />
            <Circle cx={12} cy={12} r={3.4} fill="#fff" stroke="#1b2433" strokeWidth={1.8} />
          </Svg>
          {/* alone azzurro del LED che si accende piano (2,25 s), sotto il LED bianco */}
          <Animated.View style={[st.led, { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.9] }) }]} />
          <Svg width={40} height={40} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}>
            <Circle cx={12} cy={12} r={3.4} fill="#fff" stroke="#1b2433" strokeWidth={1.8} />
          </Svg>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

export function SysBar() {
  const c = useColors();
  const edge = useEdges();
  const ins = useSafeAreaInsets();
  const sh = useShell();
  const inHub = sh.cur == null;
  const H = BAR_H + ins.bottom;
  // la sfumatura prende il colore dello schermo sotto: la Plancia del Master è sempre scura
  const role = useRole();
  const under = inHub && role.master ? '#0B1620' : c.bg;
  return (
    <View style={[st.bar, { height: H, paddingBottom: ins.bottom, backgroundColor: c.surface, borderTopColor: c.line }]}>
      {/* sfumatura di 34 px sopra la barra: il contenuto sparisce dolcemente */}
      {edge.bottom ? <LinearGradient pointerEvents="none" colors={[alpha(under, 0), under]} locations={[0, 0.85]} style={st.fade} /> : null}
      <Key label="Indietro" d="M15 5 L8 12 L15 19" onPress={sh.back} off={inHub} />
      <Key label="Strumenti" d="M4 3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M6.5 6.5h.01 M10.5 10.5h.01 M19 13.5l2.5 2.5-5.5 5.5H13.5V19z" onPress={() => sh.setTools(true)} />
      <View style={{ width: 64, alignItems: 'center' }}>
        <HubKey onPress={sh.toHub} bounce={sh.bounce} />
      </View>
      <Key label="Recenti" d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z" onPress={() => sh.setRecentsOpen(!sh.recentsOpen)} badge={sh.recents.length || undefined} />
      <RotoKey />
    </View>
  );
}

function RotoKey() {
  const sh = useShell();
  const c = useColors();
  return (
    <Pressable onPress={() => sh.setRoto(true)} style={st.key} accessibilityRole="button" accessibilityLabel="Roto, l'assistente">
      <Roto size={34} mood={sh.rotoMood} />
      <Text style={[st.keyT, { color: c.ink }]}>Roto</Text>
      {sh.rotoNews ? <View style={st.dot} /> : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, flexDirection: 'row', alignItems: 'flex-start', paddingTop: 8, paddingHorizontal: 10, zIndex: 40, elevation: 20 },
  // sopra la barra: «top» fisso (con «bottom: 100%» su Android finiva dentro la barra come una striscia scura)
  fade: { position: 'absolute', left: 0, right: 0, top: -35, height: 34 },
  key: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  keyT: { fontFamily: F.bodyBold, fontSize: 10 },
  badge: { position: 'absolute', top: 2, right: '22%', minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  badgeT: { fontFamily: F.monoBold, fontSize: 9.5 },
  ring: { position: 'absolute', left: -64 * 0.14, top: -64 * 0.14, width: 64 * 1.28, height: 64 * 1.28 },
  shell: { position: 'absolute', left: -5, top: -5, right: -5, bottom: -5, borderRadius: 37, borderWidth: 5, overflow: 'hidden', shadowColor: SHELL.red, shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  sweep: { position: 'absolute', top: -12, bottom: -12, left: 0, width: 29 },
  ping: { position: 'absolute', left: 0, top: 0, width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: SHELL.cyan },
  ball: { position: 'absolute', left: 12, top: 12, width: 40, height: 40, transformOrigin: '50% 60%' },
  led: { position: 'absolute', left: 20 - 5.6 * (40 / 24), top: 20 - 5.6 * (40 / 24), width: 11.2 * (40 / 24), height: 11.2 * (40 / 24), borderRadius: 999, backgroundColor: '#7FE3FF' },
  dot: { position: 'absolute', top: 6, right: '30%', width: 9, height: 9, borderRadius: 5, backgroundColor: '#D93A4A' },
});
