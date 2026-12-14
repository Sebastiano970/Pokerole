// Movimento: curve di animazione e piccoli effetti riutilizzabili
import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

/** curva principale: morbida ma reattiva fin dal primo frame */
export const EASE = Easing.bezier(0.4, 0, 0.2, 1);
/** curva di arrivo: parte veloce e frena dolcemente */
export const EASE_OUT = Easing.bezier(0.22, 0.9, 0.25, 1);

/** durate standard (ms), per avere un ritmo uguale in tutta l'app */
export const DUR = { fast: 200, base: 320, slow: 480 } as const;

/**
 * Restituisce un valore che "rimbalza" ogni volta che `dep` cambia (non al primo render).
 * from: da dove parte il rimbalzo (es. 0.55 = si rimpicciolisce e torna a 1).
 */
export function usePopOnChange(dep: unknown, from: number | ((dep: unknown) => number) = 0.8) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    v.setValue(typeof from === 'function' ? from(dep) : from);
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 14 }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);
  return v;
}

/** valore da 0 a 1 che parte ogni volta che `dep` cambia (non al primo render) */
export function useRunOnChange(dep: unknown, duration: number, easing = EASE_OUT) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);
  return v;
}

/** il Pokémon "respira": sale e scende piano, all'infinito */
export function Float({ children, dy = 6, ms = 1900 }: { children: React.ReactNode; dy?: number; ms?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, ms]);
  return (
    <Animated.View style={{ flex: 1, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -dy] }) }] }}>
      {children}
    </Animated.View>
  );
}
