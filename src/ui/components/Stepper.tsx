// Contatore con − e +
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { Press } from './Press';

/* ---------- + / − ---------- */
export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label?: string }) {
  const c = useColors();
  const b = (d: number) => (
    <Press
      onPress={() => onChange(Math.max(min, Math.min(max, value + d)))}
      style={[st.stepB, { backgroundColor: c.soft }]}
      accessibilityLabel={(d < 0 ? 'Meno ' : 'Più ') + (label || '')}
    >
      <Text style={[st.stepT, { color: c.ink }]}>{d < 0 ? '−' : '+'}</Text>
    </Press>
  );
  return (
    <View style={st.step}>
      {b(-1)}
      <Text style={[st.stepV, { color: c.ink }]}>{value}</Text>
      {b(1)}
    </View>
  );
}

const st = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepB: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  stepT: { fontFamily: F.bodyBold, fontSize: 22, marginTop: -2 },
  stepV: { fontFamily: F.display, fontSize: 20, minWidth: 28, textAlign: 'center' },
});
