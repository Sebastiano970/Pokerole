// Vita e Volontà sempre in vista sopra le linguette (stile Poster)
import { StyleSheet, Text, View } from 'react-native';
import type { Sheet } from '../../core/types';
import { clamp, hpMax, wpMax } from '../../core/rules';
import { useColors } from '../../state/store';
import { F } from '../../ui/theme';
import { hpColor } from '../../ui/poster';
import { Press, SegBar, useAccent } from '../../ui/kit';
import { usePopOnChange } from '../../ui/motion';
import { Animated } from 'react-native';

export function Vital({ label, value, max, color, onStep }: { label: string; value: number; max: number; color: string; onStep: (d: number) => void }) {
  const c = useColors();
  const pop = usePopOnChange(value, 0.75);
  const btn = (d: number) => (
    <Press onPress={() => onStep(d)} disabled={d < 0 ? value <= 0 : value >= max} style={[st.b, { backgroundColor: c.soft, opacity: (d < 0 ? value <= 0 : value >= max) ? 0.4 : 1 }]} accessibilityLabel={(d < 0 ? 'Meno ' : 'Più ') + label}>
      <Text style={[st.bt, { color: c.ink }]}>{d < 0 ? '−' : '+'}</Text>
    </Press>
  );
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={st.row}>
        <View>
          <Text style={[st.l, { color: c.muted }]}>{label}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Animated.Text style={[st.n, { color: c.ink, transform: [{ scale: pop }] }]}>{value}</Animated.Text>
            <Text style={[st.of, { color: c.muted }]}> di {max}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {btn(-1)}
          {btn(1)}
        </View>
      </View>
      <SegBar value={value} max={max} color={color} track={c.line} />
    </View>
  );
}

export function Vitals({ s, upd }: { s: Sheet; upd: (fn: (x: Sheet) => void) => void }) {
  const acc = useAccent();
  const hm = hpMax(s), wm = wpMax(s);
  return (
    <View style={st.wrap}>
      <Vital label="Vita" value={s.hp} max={hm} color={hpColor(s.hp, hm)} onStep={(d) => upd((x) => (x.hp = clamp(x.hp + d, 0, hpMax(x))))} />
      <Vital label="Volontà" value={s.wp} max={wm} color={acc} onStep={(d) => upd((x) => (x.wp = clamp(x.wp + d, 0, wpMax(x))))} />
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 20 },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  l: { fontFamily: F.body, fontSize: 13 },
  n: { fontFamily: F.displayBold, fontSize: 32, lineHeight: 34 },
  of: { fontFamily: F.bodySemi, fontSize: 16 },
  b: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bt: { fontFamily: F.bodyBold, fontSize: 18, marginTop: -2 },
});
