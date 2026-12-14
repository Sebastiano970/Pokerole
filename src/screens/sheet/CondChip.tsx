// Pillola di una condizione: il colore si "versa" dentro quando la attivi e svanisce quando la togli
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useColors } from '../../state/store';
import { F } from '../../ui/theme';
import { inkOn } from '../../ui/components/accent';
import { EASE_OUT, usePopOnChange } from '../../ui/motion';

export function CondChip({ label, bg, on, onPress }: { label: string; bg: string; fg?: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  // il testo prende sempre il colore leggibile sul fondo (di notte l'accento è chiaro)
  const fg = inkOn(bg);
  const a = useRef(new Animated.Value(on ? 1 : 0)).current;
  const pop = usePopOnChange(on, (v) => (v ? 0.86 : 1.08));
  useEffect(() => {
    Animated.timing(a, { toValue: on ? 1 : 0, duration: on ? 320 : 240, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [on, a]);
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label}>
      <Animated.View style={[st.chip, { borderColor: c.line, backgroundColor: c.surface, transform: [{ scale: pop }] }]}>
        {/* colore che cresce dal centro */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, st.fill, { backgroundColor: bg, opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}
        />
        <View>
          <Animated.Text style={[st.t, { color: c.muted, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>{label}</Animated.Text>
          <Animated.Text style={[st.t, st.over, { color: fg, opacity: a }]}>{label}</Animated.Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, overflow: 'hidden' },
  fill: { borderRadius: 999 },
  t: { fontFamily: F.bodyBold, fontSize: 14 },
  over: { position: 'absolute', left: 0, top: 0 },
});
