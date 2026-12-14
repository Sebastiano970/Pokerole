// Riquadri: card con titolo, pillola di stato, tile con valore
import React, { createContext, useContext } from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useColors } from '../../state/store';
import { F, R, SHADOW } from '../theme';

/** true dentro un foglio bianco (corpo della scheda): lì i riquadri diventano sezioni piatte con il titolo */
export const OnSurface = createContext(false);

/* ---------- riquadro ---------- */
export function Card({ title, right, children, style }: { title?: string; right?: React.ReactNode; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const flat = useContext(OnSurface);
  return (
    <View style={[flat ? st.flat : [st.card, { backgroundColor: c.surface }], style]}>
      {title ? (
        <View style={st.cardHead}>
          <Text style={[st.cardTitle, flat && { fontSize: 20, fontFamily: F.displayBold }, { color: c.ink }]}>{title}</Text>
          <View style={{ flex: 1 }} />
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Pill({ text, tone = 'plain' }: { text: string; tone?: 'plain' | 'good' | 'warn' | 'bad' }) {
  const c = useColors();
  const [bg, fg] =
    // come le etichette del prototipo: pastello chiaro anche di notte
    tone === 'good' ? ['#DDF3E6', '#17663B'] : tone === 'warn' ? ['#FFF0CC', '#7A5600'] : tone === 'bad' ? ['#FBE1E3', '#9B1F2A'] : [c.soft, c.muted];
  return (
    <View style={[st.pill, { backgroundColor: bg }]}>
      <Text style={[st.pillTxt, { color: fg }]}>{text}</Text>
    </View>
  );
}

/* ---------- tile con valore ---------- */
export function Tile({ k, v, s, style }: { k: string; v: string | number; s?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[st.tile, { backgroundColor: c.surface }, style]}>
      <Text style={[st.tileK, { color: c.muted }]} numberOfLines={1}>{k}</Text>
      <Text style={[st.tileV, { color: c.ink, fontSize: String(v).length <= 7 ? 22 : 17 }]} numberOfLines={3}>{String(v)}</Text>
      {s ? <Text style={[st.tileS, { color: c.muted }]}>{s}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  // tema chiaro: superfici in rilievo morbido invece del bordo
  raised: { borderColor: 'transparent', ...SHADOW.soft },
  card: { borderRadius: R.lg, borderWidth: 0, padding: 18, marginBottom: 14 },
  flat: { marginBottom: 26 },
  cardHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  cardTitle: { fontFamily: F.display, fontSize: 18 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'center' },
  pillTxt: { fontFamily: F.bodyBold, fontSize: 12 },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 100, borderRadius: R.md, borderWidth: 0, padding: 14 },
  tileK: { fontFamily: F.bodySemi, fontSize: 13 },
  tileV: { fontFamily: F.display, fontSize: 22, marginTop: 2 },
  tileS: { fontFamily: F.body, fontSize: 13, marginTop: 2 },
});
