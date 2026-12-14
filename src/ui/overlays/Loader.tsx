// Schermata di caricamento con la Poké Ball
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, View } from 'react-native';
import { F } from '../theme';
import { PokeBall } from '../icons';
import { EASE } from '../motion';

/* ---------- caricamento con Poké Ball ---------- */
export function Loader({ until }: { until: number }) {
  const a = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const prog = useRef(new Animated.Value(0)).current;
  const [pct, setPct] = useState(0);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!until) return;
    const ms = Math.max(500, until - Date.now());
    setOn(true);
    a.setValue(0);
    prog.setValue(0);
    spin.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true })).start();
    Animated.timing(prog, { toValue: 1, duration: ms - 150, easing: EASE, useNativeDriver: true }).start();
    const id = prog.addListener(({ value }) => setPct(Math.round(value * 100)));
    const t = setTimeout(() => {
      Animated.timing(a, { toValue: 0, duration: 380, useNativeDriver: true }).start(() => setOn(false));
    }, ms);
    return () => {
      clearTimeout(t);
      prog.removeListener(id);
    };
  }, [until, a, prog, spin]);
  if (!on) return null;
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
    <Animated.View style={[StyleSheet.absoluteFill, st.center, { backgroundColor: '#1B1A20', opacity: a, zIndex: 100 }]} pointerEvents="auto">
      <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        <PokeBall size={86} />
      </Animated.View>
      <Text style={st.loadPct}>
        {pct}
        <Text style={{ fontSize: 22 }}>%</Text>
      </Text>
      <View style={st.loadBar}>
        <Animated.View style={[st.loadFill, { transform: [{ scaleX: prog }] }]} />
      </View>
    </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  loadPct: { fontFamily: F.display, fontSize: 54, color: '#fff', marginTop: 18 },
  loadBar: { width: 180, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden', marginTop: 8 },
  loadFill: { width: 180, height: 6, backgroundColor: '#fff', transformOrigin: 'left' },
});
