// Barra a tacche: una tacca per punto (Vita, Volontà). I numeri del gioco sono piccoli, le tacche si contano a colpo d'occhio
import { View } from 'react-native';

export function SegBar({ value, max, color, track, height = 8 }: { value: number; max: number; color: string; track: string; height?: number }) {
  const n = Math.max(1, Math.min(max, 24));
  return (
    <View style={{ flexDirection: 'row', gap: n > 12 ? 2 : 4 }} accessibilityLabel={value + ' su ' + max}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: i < Math.round((value / max) * n) ? color : track }} />
      ))}
    </View>
  );
}
