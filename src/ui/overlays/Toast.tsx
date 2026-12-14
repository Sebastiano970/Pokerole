// Avviso a pillola che entra dal basso
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { EASE_OUT } from '../motion';

/* ---------- avviso in basso ---------- */
export function Toast({ msg, n }: { msg: string; n: number }) {
  const c = useColors();
  const ins = useSafeAreaInsets();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!n) return;
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 280, easing: EASE_OUT, useNativeDriver: true }).start();
    const t = setTimeout(() => Animated.timing(a, { toValue: 0, duration: 260, useNativeDriver: true }).start(), 2600);
    return () => clearTimeout(t);
  }, [n, a]);
  if (!n) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        st.toast,
        {
          bottom: ins.bottom + 96,
          backgroundColor: c.ink,
          opacity: a,
          transform: [
            { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) },
            { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
          ],
        },
      ]}
    >
      <Text style={[st.toastTxt, { color: c.bg }]}>{msg}</Text>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  toast: { position: 'absolute', alignSelf: 'center', maxWidth: '88%', paddingHorizontal: 20, paddingVertical: 13, borderRadius: 999, zIndex: 90, elevation: 12 },
  toastTxt: { fontFamily: F.bodySemi, fontSize: 15, textAlign: 'center' },
});
