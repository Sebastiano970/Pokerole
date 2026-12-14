// Linea evolutiva con le miniature
import { StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { Image } from '../../ui/Img';
import { useColors } from '../../state/store';
import { useNav } from '../../state/nav';
import { DEXI, P } from '../../core/db';
import { SPRITES } from '../../data/images';
import { Press } from '../../ui/kit';
import { F } from '../../ui/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { typeGrad } from '../../ui/poster';
import { IconChevron } from '../../ui/icons';

/** linea evolutiva: riquadri morbidi, quello attuale con la sfumatura del suo tipo (come nel prototipo) */
export function EvoLine({ levels, current, tappable }: { levels: number[][]; current: number; tappable?: boolean }) {
  const c = useColors();
  const nav = useNav();
  // linea semplice (fino a 3 stadi, senza rami): i riquadri riempiono la riga
  const fill = levels.length <= 3 && levels.every((L) => L.length === 1);
  const card = (x: number) => {
    const pi = DEXI[x];
    const cur = x === current;
    const g = pi != null ? typeGrad(P[pi].t[0], c.dark) : null;
    return (
      <Press
        key={x}
        disabled={!tappable || pi == null}
        onPress={() => pi != null && nav.push({ name: 'poke', i: pi })}
        style={[st.evoP, fill ? { flex: 1 } : { width: 104 }, { backgroundColor: c.soft }]}
      >
        {cur && g ? <LinearGradient colors={[g[0], g[1]]} start={{ x: 0.37, y: 0 }} end={{ x: 0.63, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
        <View style={st.evoIn}>
          {pi != null ? <Image source={SPRITES[pi]} style={{ width: 48, height: 48 }} contentFit="contain" /> : null}
          <Text style={[st.evoN, { color: cur ? (c.dark ? '#FFFFFF' : '#1B1A20') : c.ink }]} numberOfLines={1}>{pi != null ? P[pi].n : '#' + x}</Text>
          {pi != null ? <Text style={[st.evoD, { color: c.muted }]}>N. {String(P[pi].d).padStart(3, '0')}</Text> : null}
        </View>
      </Press>
    );
  };
  const steps = levels.map((L, k) => (
    <View key={k} style={st.evoStep}>
      {k ? <View style={{ opacity: 0.5 }}><IconChevron dir="right" size={16} color={c.ink} /></View> : null}
      <View style={{ gap: 6 }}>{L.map(card)}</View>
    </View>
  ));
  // riquadri tutti uguali: frecce e riquadri allo stesso livello della riga
  if (fill)
    return (
      <View style={st.evoFill}>
        {levels.flatMap((L, k) => [
          k ? <View key={'a' + k} style={{ opacity: 0.5 }}><IconChevron dir="right" size={16} color={c.ink} /></View> : null,
          card(L[0]),
        ])}
      </View>
    );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.evo}>
      {steps}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  evo: { alignItems: 'center', paddingVertical: 4, gap: 4 },
  evoFill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  evoStep: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  evoP: { alignItems: 'center', borderRadius: 20, paddingVertical: 12, paddingHorizontal: 4, overflow: 'hidden' },
  evoIn: { position: 'relative', zIndex: 1, alignItems: 'center', gap: 4 },
  evoN: { fontFamily: F.bodyBold, fontSize: 14 },
  evoD: { fontFamily: F.body, fontSize: 11 },
});
