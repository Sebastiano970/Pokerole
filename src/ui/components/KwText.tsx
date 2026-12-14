// Effetto con parole chiave toccabili
import { type StyleProp, Text, type TextStyle } from 'react-native';
import { useColors } from '../../state/store';
import { alpha, F } from '../theme';
import { splitKeywords } from '../../core/i18n';
import { useOverlay } from '../overlay';

/* ---------- effetto con parole chiave toccabili ---------- */
export function KwText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  const ov = useOverlay();
  const parts = splitKeywords(text || '');
  return (
    <Text style={[{ color: c.ink, fontFamily: F.body, fontSize: 16, lineHeight: 24 }, style]}>
      {parts.map((p, i) =>
        p.kw ? (
          <Text
            key={i}
            onPress={() => ov.showKeyword(p.kw!)}
            suppressHighlighting
            style={{ backgroundColor: alpha(c.accent, c.dark ? 0.22 : 0.12), color: c.ink, textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: c.accent }}
          >
            {p.text}
          </Text>
        ) : (
          <Text key={i}>{p.text}</Text>
        ),
      )}
    </Text>
  );
}
