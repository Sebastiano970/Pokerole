// Legenda delle condizioni: si apre come gli effetti di natura e abilità; quelle attive vanno in cima
import { StyleSheet, Text, View } from 'react-native';
import { COND_GLOSS, CONDS } from '../../core/constants';
import { GLOSSARY } from '../../core/i18n';
import { useColors } from '../../state/store';
import { Expand } from '../../ui/kit';
import { alpha, F } from '../../ui/theme';

export function CondLegend({ active }: { active: Record<string, boolean | undefined> }) {
  const c = useColors();
  // una riga per voce del glossario (Burn 1/2/3 e Poison/Poison+ condividono la spiegazione)
  const rows: { keys: string[]; label: string; color: string; text: string; on: boolean }[] = [];
  CONDS.forEach(([k, label, bg]) => {
    const g = COND_GLOSS[k];
    const prev = rows.find((r) => COND_GLOSS[r.keys[0]] === g);
    if (prev) {
      prev.keys.push(k);
      prev.on = prev.on || !!active[k];
      return;
    }
    rows.push({ keys: [k], label: g === 'burn' ? 'Scottatura 1 · 2 · 3' : g === 'poison' ? 'Veleno · Iperveleno' : label, color: bg, text: GLOSSARY[g]?.[1] || '', on: !!active[k] });
  });
  rows.sort((a, b) => Number(b.on) - Number(a.on));
  return (
    <Expand title="Cosa fanno le condizioni">
      {rows.map((r) => (
        <View key={r.keys[0]} style={[st.row, { backgroundColor: r.on ? alpha(r.color, c.dark ? 0.18 : 0.12) : 'transparent' }]}>
          <View style={[st.dot, { backgroundColor: r.color }]} />
          <View style={{ flex: 1 }}>
            <Text style={[st.n, { color: c.ink }]}>
              {r.label}
              {r.on ? <Text style={{ color: c.muted, fontFamily: F.bodySemi }}>  · attiva</Text> : null}
            </Text>
            <Text style={[st.d, { color: c.muted }]}>{r.text}</Text>
          </View>
        </View>
      ))}
    </Expand>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, marginBottom: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  n: { fontFamily: F.bodyBold, fontSize: 14 },
  d: { fontFamily: F.body, fontSize: 13, lineHeight: 18, marginTop: 1 },
});
