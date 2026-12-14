// Fila degli allenatori: tocca per scegliere chi è in gioco (ognuno ha i suoi Pokémon), + per crearne uno nuovo
import { Pressable, StyleSheet, Text } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useColors, useTrainer } from '../../state/store';
import { IconPlus } from '../../ui/icons';
import { F } from '../../ui/theme';
import { Avatar } from './PhotoEditor';
import { guardTouch } from '../../ui/swipeGuard';

/** edge: margine ai lati dentro la fila (per una fila a tutta larghezza che si scorre fino al bordo) */
export function TrainerSwitcher({ canAdd = true, edge }: { canAdd?: boolean; edge?: number }) {
  const c = useColors();
  const { t, list, select, add } = useTrainer();
  return (
    <ScrollView {...guardTouch} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.switcher, edge != null ? { paddingHorizontal: edge, paddingBottom: 0 } : null]} keyboardShouldPersistTaps="handled">
      {list.map((x) => {
        const on = x.id === t.id;
        return (
          <Pressable
            key={x.id}
            onPress={() => select(x.id)}
            style={[st.chip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.line }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={'Allenatore in gioco: ' + (x.name || 'Senza nome')}
          >
            <Avatar photo={x.photo} avatar={x.avatar} size={28} />
            <Text style={[st.chipT, { color: on ? c.bg : c.ink }]} numberOfLines={1}>{x.name || 'Senza nome'}</Text>
          </Pressable>
        );
      })}
      {canAdd ? (
        <Pressable onPress={add} style={[st.chip, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityLabel="Nuovo allenatore">
          <IconPlus color={c.ink} size={16} />
          <Text style={[st.chipT, { color: c.ink }]}>Nuovo</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  switcher: { gap: 8, paddingBottom: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 999, paddingLeft: 5, paddingRight: 14, height: 40, maxWidth: 200 },
  chipT: { fontFamily: F.bodyBold, fontSize: 14, flexShrink: 1 },
});
