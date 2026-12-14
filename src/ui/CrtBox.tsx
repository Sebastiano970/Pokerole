import { useScocca } from '../state/settings';
// Schermo CRT azzurro delle bozze (P2 «VOCE», T1/Z1 «ROTO»): righe, bagliore che scorre, cursore, targhetta rossa.
// Animazioni della bozza ×1,7: accensione 0,55 s, bagliore 3,2 s in ciclo, cursore 1 s.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { F } from './theme';
import { SLOW } from './fx/kf';

/** riquadro delle bozze (VOCE del Pokédex, ROTO): schermo CRT azzurro con righe, bagliore che scorre, cursore e targhetta rossa */
export function CrtBox({ text, tag = 'ROTO', style }: { text: string; tag?: string; style?: StyleProp<ViewStyle> }) {
  const sc = useScocca();
  const on = useRef(new Animated.Value(0)).current;
  const scan = useRef(new Animated.Value(0)).current;
  const cur = useRef(new Animated.Value(1)).current;
  const [h, setH] = useState(120);
  useEffect(() => {
    on.setValue(0);
    // crtOn 0,55 s, crtScan 3,2 s in ciclo, cursore 1 s (×1,7)
    Animated.timing(on, { toValue: 1, duration: 550 * SLOW, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
    const a = Animated.loop(Animated.timing(scan, { toValue: 1, duration: 3200 * SLOW, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(Animated.sequence([Animated.timing(cur, { toValue: 0, duration: 0, delay: 500 * SLOW, useNativeDriver: true }), Animated.timing(cur, { toValue: 1, duration: 0, delay: 500 * SLOW, useNativeDriver: true })]));
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [text, on, scan, cur]);
  return (
    <View style={style}>
      <Animated.View
        onLayout={(e) => setH(e.nativeEvent.layout.height)}
        style={[
          st.crt,
          {
            transform: [
              { scaleX: on.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [0.02, 1, 1, 1] }) },
              { scaleY: on.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [0.01, 0.02, 1.04, 1] }) },
            ],
          },
        ]}
      >
        <LinearGradient colors={['#0E7EA1', '#0A5F7B']} style={StyleSheet.absoluteFill} />
        <View style={st.crtClip} pointerEvents="none">
          {Array.from({ length: Math.ceil(h / 3) }, (_, k) => (
            <View key={k} style={[st.crtLine, { top: k * 3 }]} />
          ))}
          <Animated.View style={[st.crtScan, { height: h * 0.38, transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [-h * 0.4, h * 1.1] }) }] }]}>
            <LinearGradient colors={['rgba(170,240,255,0)', 'rgba(170,240,255,0.16)', 'rgba(170,240,255,0)']} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
        <Text style={st.crtT}>{text}</Text>
        <Animated.View style={[st.crtCur, { opacity: cur }]} />
        <View style={st.crtRing} pointerEvents="none" />
      </Animated.View>
      <View style={[st.voceTag, { backgroundColor: sc.main }]}>
        <View style={st.voceDot} />
        <Text style={st.voceT}>{tag}</Text>
      </View>
    </View>
  );
}


const st = StyleSheet.create({
  crt: { borderRadius: 18, paddingTop: 16, paddingHorizontal: 14, paddingBottom: 12, overflow: 'hidden', shadowColor: '#0A5F7B', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  crtClip: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
  crtLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(0,0,0,0.16)' },
  crtScan: { position: 'absolute', left: 0, right: 0, top: 0 },
  crtCur: { position: 'relative', zIndex: 1, width: 8, height: 15, marginTop: 4, backgroundColor: '#FFFFFF', shadowColor: '#A0EBFF', shadowOpacity: 0.8, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } },
  crtRing: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 18, borderWidth: 2, borderColor: '#1BA6CF' },
  crtT: { position: 'relative', zIndex: 1, fontFamily: F.body, fontSize: 14, lineHeight: 20, color: '#FFFFFF', textShadowColor: 'rgba(160,235,255,0.55)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } },
  voceTag: { position: 'absolute', left: 14, top: -11, height: 22, paddingHorizontal: 10, borderRadius: 11, backgroundColor: '#D8402B', flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2, borderColor: '#0A5F7B' },
  voceDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  voceT: { fontFamily: F.monoBold, fontSize: 10.5, letterSpacing: 0.8, color: '#FFFFFF' },
});
