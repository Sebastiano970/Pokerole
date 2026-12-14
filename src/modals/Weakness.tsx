// Debolezze, resistenze, immunità e danno neutrale in base ai tipi
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '../state/store';
import { TYPES } from '../core/constants';
import { matchups } from '../core/rules';
import { BottomSheet } from '../ui/overlay';
import { FadeIn, Muted, TypeTag } from '../ui/kit';
import { F } from '../ui/theme';

// solo i tipi che cambiano qualcosa, divisi in gruppi; quelli a danno neutro non compaiono
const GROUPS: [number, string, string, string, string][] = [
  [2, 'Super efficace', '+1', '1 dado di danno in più', '#C0353F'],
  [4, 'Estremamente efficace', '+2', '2 dadi di danno in più', '#8E1620'],
  [0.5, 'Non molto efficace', '−1', '1 danno in meno (almeno 1)', '#1F8A52'],
  [0.25, 'Quasi per niente efficace', '−2', '2 danni in meno (almeno 1)', '#17663B'],
  [0, 'Immune', '0', 'nessun danno', '#6B6A75'],
];

export function WeaknessView({ types }: { types: string[] }) {
  const c = useColors();
  const mu = matchups(types.filter(Boolean));
  return (
    <View>
      {GROUPS.map(([k, title, badge, note, tone], gi) => {
        const list = TYPES.filter((t) => mu[t] === k);
        if (!list.length) return null;
        return (
          <FadeIn key={title} delay={gi * 60} dy={16} style={[st.sec, { backgroundColor: c.soft }]}>
            <View style={st.head}>
              <View style={[st.badge, { backgroundColor: tone }]}>
                <Text style={st.badgeT}>{badge}</Text>
              </View>
              <Text style={[st.h, { color: c.ink }]}>{title}</Text>
              <Text style={[st.n, { color: c.muted }]}>{note}</Text>
            </View>
            <View style={st.tags}>
              {list.map((t) => (
                <TypeTag key={t} t={t} />
              ))}
            </View>
          </FadeIn>
        );
      })}
      <Muted style={{ marginTop: 4 }}>Solo in base ai tipi (tabella del manuale, p. 53). Abilità come Levitate possono cambiare il risultato.</Muted>
    </View>
  );
}

export default function WeaknessSheet({ types, visible, onClose }: { types: string[]; visible: boolean; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Difese">
      <View style={st.top}>
        {types.filter(Boolean).map((t) => (
          <TypeTag key={t} t={t} />
        ))}
      </View>
      <WeaknessView types={types} />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  sec: { borderRadius: 20, padding: 14, marginBottom: 10, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { minWidth: 32, height: 24, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
  h: { fontFamily: F.bodyBold, fontSize: 15 },
  n: { fontFamily: F.body, fontSize: 12, flex: 1, textAlign: 'right' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
