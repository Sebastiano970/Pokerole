// Superficie toccabile che si rimpicciolisce quando premuta
import React, { useRef } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

/* ---------- pulsante che si rimpicciolisce quando premuto ---------- */
const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth', 'margin', 'marginTop', 'marginBottom',
  'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'left', 'right', 'top', 'bottom', 'zIndex',
]);

export function Press({ style, children, scale = 0.96, ...p }: PressableProps & { style?: StyleProp<ViewStyle>; scale?: number; children?: React.ReactNode }) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  // le misure vanno sul contenitore esterno, l'aspetto su quello che si rimpicciolisce
  const flat = (StyleSheet.flatten(style) || {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {}, inner: Record<string, unknown> = {};
  Object.keys(flat).forEach((k) => ((OUTER_KEYS.has(k) ? outer : inner)[k] = flat[k]));
  if (outer.width != null) inner.width = '100%';
  return (
    <Pressable
      {...p}
      style={outer as ViewStyle}
      onPressIn={(e) => {
        to(scale);
        p.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        p.onPressOut?.(e);
      }}
      android_ripple={undefined}
    >
      <Animated.View style={[inner as ViewStyle, { transform: [{ scale: s }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
