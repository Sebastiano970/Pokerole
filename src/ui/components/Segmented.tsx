// Linguette con la pillola che scivola
import { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../state/store';
import { F, SHADOW } from '../theme';
import { EASE } from '../motion';
import { inkOn, useAccent } from './accent';

/** altezza della pillola (= altezza delle linguette) e larghezza base del pezzo centrale */
const PH = 40;
const BASE = 100;

/* ---------- linguette con pillola che scivola ---------- */
export function Segmented<K extends string>({ items, value, onChange, tint, tintInk }: { items: [K, string][]; value: K; onChange: (k: K) => void; tint?: string; tintInk?: string }) {
  const c = useColors();
  const lay = useRef<Record<string, { x: number; w: number }>>({});
  // pillola in tre pezzi (capo sinistro, centro, capo destro) mossi solo con transform:
  // così scivola sul processore grafico e le estremità restano tonde
  const lx = useRef(new Animated.Value(0)).current;
  const rx = useRef(new Animated.Value(0)).current;
  const mx = useRef(new Animated.Value(0)).current;
  const ms = useRef(new Animated.Value(0)).current;
  const sq = useRef(new Animated.Value(1)).current;
  const vals = (L: { x: number; w: number }) => [L.x, L.x + L.w - PH, L.x + PH / 2, Math.max(0, L.w - PH) / BASE];
  const [ready, setReady] = useState(false);
  const place = (k: string, anim: boolean) => {
    const L = lay.current[k];
    if (!L) return;
    if (!anim) {
      vals(L).forEach((v, i) => [lx, rx, mx, ms][i].setValue(v));
      return;
    }
    Animated.parallel([
      ...vals(L).map((v, i) => Animated.timing([lx, rx, mx, ms][i], { toValue: v, duration: 480, easing: EASE, useNativeDriver: true })),
      Animated.sequence([
        Animated.timing(sq, { toValue: 0.86, duration: 200, useNativeDriver: true }),
        Animated.timing(sq, { toValue: 1, duration: 280, useNativeDriver: true }),
      ]),
    ]).start();
  };
  useEffect(() => {
    if (ready) place(value, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  // valore attuale sempre aggiornato: una linguetta può cambiare larghezza (es. «Mosse 1» → «Mosse 2»)
  // e spostare le altre; in quel caso la pillola va rimessa sotto quella scelta, non sotto la prima
  const valueRef = useRef(value);
  valueRef.current = value;
  const onL = (k: string) => (e: LayoutChangeEvent) => {
    lay.current[k] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
    const cur = valueRef.current;
    if (lay.current[cur]) {
      place(cur, false);
      if (k === cur) setReady(true);
    }
  };
  const acc = useAccent();
  const pillColor = tint || acc;
  return (
    <View style={[st.seg, { backgroundColor: c.surface, borderColor: 'transparent', shadowColor: c.shadow }, st.raised]}>
      {ready ? (
        <Animated.View pointerEvents="none" style={[st.segPill, { transform: [{ scaleY: sq }] }]}>
          <Animated.View style={[st.cap, { backgroundColor: pillColor, transform: [{ translateX: lx }] }]} />
          <Animated.View style={[st.mid, { backgroundColor: pillColor, transform: [{ translateX: mx }, { scaleX: ms }] }]} />
          <Animated.View style={[st.cap, { backgroundColor: pillColor, transform: [{ translateX: rx }] }]} />
        </Animated.View>
      ) : null}
      {items.map(([k, label]) => {
        const on = k === value;
        return (
          <Pressable key={k} onLayout={onL(k)} onPress={() => onChange(k)} style={st.segB} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[st.segT, { color: on ? tintInk || inkOn(pillColor) : c.muted }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  // tema chiaro: superfici in rilievo morbido invece del bordo
  raised: { borderColor: 'transparent', ...SHADOW.soft },
  seg: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, padding: 4 },
  segPill: { position: 'absolute', top: 4, left: 0, right: 0, height: PH },
  cap: { position: 'absolute', left: 0, top: 0, width: PH, height: PH, borderRadius: PH / 2 },
  mid: { position: 'absolute', left: 0, top: 0, width: BASE, height: PH, transformOrigin: 'left' },
  segB: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', height: 40, paddingHorizontal: 10 },
  segT: { fontFamily: F.bodyBold, fontSize: 15 },
});
