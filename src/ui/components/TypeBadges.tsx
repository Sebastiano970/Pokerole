// Targhette e icone dei tipi (stile Poster)
import { StyleSheet, Text, View } from 'react-native';
import { F } from '../theme';
import { TYPE_IT } from '../../core/constants';
import { typePill } from '../poster';
import { TypeGlyph } from './TypeGlyph';

/** cerchio colorato con il simbolo del tipo */
export function TypeIcon({ t, size = 22 }: { t: string; size?: number }) {
  const [bg, ink] = typePill(t);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={TYPE_IT[t] || t}>
      <TypeGlyph t={t} size={Math.round(size * 0.56)} color={ink} />
    </View>
  );
}

/** targhetta colorata con simbolo e nome */
export function TypeTag({ t, small }: { t: string; dark?: boolean; small?: boolean }) {
  const [bg, ink] = typePill(t);
  return (
    <View style={[st.pill, small && st.pillS, { backgroundColor: bg }]}>
      <TypeGlyph t={t} size={small ? 12 : 14} color={ink} />
      <Text style={[st.txt, small && { fontSize: 12 }, { color: ink }]}>{TYPE_IT[t] || t}</Text>
    </View>
  );
}

/** come TypeTag ma piccola: per elenchi e tabelle */
export function TypeChip({ t }: { t: string }) {
  return (
    <View style={{ marginRight: 4 }}>
      <TypeTag t={t} small />
    </View>
  );
}

const st = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 8, paddingRight: 12, height: 28, borderRadius: 999 },
  pillS: { paddingLeft: 6, paddingRight: 9, height: 22 },
  txt: { fontFamily: F.bodyBold, fontSize: 13 },
});
