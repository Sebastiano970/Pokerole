// Fila di valori che scorre di lato: occupa una sola riga anche con molti valori.
// Su PC (schermo largo) diventa una griglia: tutti i valori visibili, senza barra di scorrimento.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { guardTouch } from '../swipeGuard';
import { useColors } from '../../state/store';
import { useArea } from '../area';
import { F } from '../theme';

export interface Stat {
  k: string;
  v: string | number;
  s?: string;
}

const W = 112;
const GAP = 10;

export function StatCarousel({ items, bleed = 16 }: { items: Stat[]; bleed?: number }) {
  const c = useColors();
  const { width } = useArea();
  if (width >= 880)
    return (
      <View style={st.grid}>
        {Array.from({ length: Math.ceil(items.length / 3) }, (_, r) => (
          <View key={r} style={st.gRow}>
            {[0, 1, 2].map((j) => {
              const it = items[r * 3 + j];
              if (!it) return <View key={j} style={[st.card, st.cell]} />;
              return (
                <View key={it.k} style={[st.card, st.cell, { backgroundColor: c.soft }]} accessibilityLabel={it.k + ' ' + it.v}>
                  <Text style={[st.k, { color: c.muted }]} numberOfLines={1}>
                    {it.k}
                  </Text>
                  <Text style={[st.v, { color: c.ink }]}>{String(it.v)}</Text>
                  {it.s ? (
                    <Text style={[st.s, { color: c.muted }]} numberOfLines={2}>
                      {it.s}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    );
  return (
    <ScrollView
      {...guardTouch}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={W + GAP}
      decelerationRate="fast"
      style={{ marginHorizontal: -bleed, marginBottom: 14 }}
      contentContainerStyle={{ paddingHorizontal: bleed, paddingVertical: 4, gap: GAP }}
    >
      {items.map((it) => (
        <View key={it.k} style={[st.card, { backgroundColor: c.soft }]} accessibilityLabel={it.k + ' ' + it.v}>
          <Text style={[st.k, { color: c.muted }]} numberOfLines={1}>
            {it.k}
          </Text>
          <Text style={[st.v, { color: c.ink }]}>{String(it.v)}</Text>
          {it.s ? (
            <Text style={[st.s, { color: c.muted }]} numberOfLines={1}>
              {it.s}
            </Text>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  card: { width: W, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 16 },
  grid: { gap: GAP, marginTop: 12, marginBottom: 14 },
  gRow: { flexDirection: 'row', gap: GAP },
  cell: { width: undefined, flex: 1, minWidth: 0 },
  k: { fontFamily: F.bodySemi, fontSize: 12.5, paddingRight: 10 },
  v: { fontFamily: F.displayBold, fontSize: 30, lineHeight: 34, marginTop: 2 },
  s: { fontFamily: F.body, fontSize: 11.5 },
});
