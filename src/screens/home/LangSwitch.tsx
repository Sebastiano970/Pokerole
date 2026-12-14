// Scelta della lingua di mosse e abilità (IT / EN)
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSettings } from '../../state/store';
import { F } from '../../ui/theme';
import { useOverlay } from '../../ui/overlay';

export function LangSwitch() {
  const { lang, setLang, c } = useSettings();
  const ov = useOverlay();
  return (
    <View style={[s.lang, { backgroundColor: c.soft }]} accessibilityRole="radiogroup" accessibilityLabel="Lingua di mosse e abilità">
      {(['it', 'en'] as const).map((l) => (
        <Pressable
          key={l}
          onPress={() => {
            if (l === lang) return;
            setLang(l);
            ov.toast(l === 'it' ? 'Mosse e abilità in italiano' : 'Moves and abilities in English');
          }}
          style={[s.langB, l === lang && [s.langOn, { backgroundColor: c.surface }]]}
          accessibilityState={{ selected: l === lang }}
        >
          <Text style={[s.langT, { color: l === lang ? c.ink : c.muted }]}>{l.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  lang: { flexDirection: 'row', padding: 3, borderRadius: 999 },
  langB: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999 },
  langOn: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  langT: { fontFamily: F.bodyBold, fontSize: 12 },
});
