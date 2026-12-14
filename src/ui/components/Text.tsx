// Testo base e testo secondario
import { type StyleProp, Text, type TextProps, type TextStyle } from 'react-native';
import { useColors } from '../../state/store';
import { F } from '../theme';

/* ---------- testo ---------- */
export function T({ style, children, ...p }: TextProps & { style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <Text {...p} style={[{ color: c.ink, fontFamily: F.body, fontSize: 16 }, style]}>
      {children}
    </Text>
  );
}

export function Muted({ style, children, ...p }: TextProps & { style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <Text {...p} style={[{ color: c.muted, fontFamily: F.body, fontSize: 14, lineHeight: 20 }, style]}>
      {children}
    </Text>
  );
}
