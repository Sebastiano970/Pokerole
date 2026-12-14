// Linguette a testo con il trattino che scivola sotto quella scelta (stile Poster)
import { useEffect, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { EASE_OUT } from '../motion';
import { useAccent } from './accent';

const BASE = 100;

export function Tabs<K extends string>({ items, value, onChange, spread = true }: { items: [K, string][]; value: K; onChange: (k: K) => void; spread?: boolean }) {
  const c = useColors();
  const acc = useAccent();
  const lay = useRef<Record<string, { x: number; w: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  // larghezza come scala di un trattino largo BASE: si anima tutto sul processore grafico
  const w = useRef(new Animated.Value(1)).current;
  const [ready, setReady] = useState(false);
  const cur = useRef(value);
  cur.current = value;
  const place = (anim: boolean) => {
    const L = lay.current[cur.current];
    if (!L) return;
    if (!anim) {
      x.setValue(L.x);
      w.setValue(L.w / BASE);
      return;
    }
    Animated.parallel([
      Animated.timing(x, { toValue: L.x, duration: 350, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(w, { toValue: L.w / BASE, duration: 350, easing: EASE_OUT, useNativeDriver: true }),
    ]).start();
  };
  useEffect(() => {
    if (ready) place(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const onL = (k: string) => (e: LayoutChangeEvent) => {
    lay.current[k] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
    if (lay.current[cur.current]) {
      place(false);
      if (k === cur.current) setReady(true);
    }
  };
  return (
    <View style={[st.row, { borderBottomColor: c.line, justifyContent: spread ? 'space-between' : 'flex-start', gap: spread ? 0 : 22 }]}>
      {items.map(([k, label]) => {
        const on = k === value;
        return (
          <Pressable key={k} onLayout={onL(k)} onPress={() => onChange(k)} hitSlop={8} style={st.b} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[st.t, { color: on ? c.ink : c.muted, fontFamily: on ? F.bodyBold : F.bodySemi }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
      {ready ? <Animated.View style={[st.ul, { backgroundColor: acc, transform: [{ translateX: x }, { scaleX: w }] }]} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 1 },
  b: { paddingBottom: 10, paddingTop: 2 },
  t: { fontSize: 15 },
  ul: { position: 'absolute', left: 0, bottom: -1, width: BASE, height: 3, borderRadius: 2, transformOrigin: 'left' },
});
