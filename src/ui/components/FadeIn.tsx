// Entrata a cascata
import React, { useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';
import { EASE_OUT } from '../motion';

/* ---------- entrata a cascata ---------- */
export function FadeIn({ delay = 0, children, style, dy = 22 }: { delay?: number; children: React.ReactNode; style?: StyleProp<ViewStyle>; dy?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 380, delay, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [a, delay]);
  return (
    <Animated.View style={[style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
