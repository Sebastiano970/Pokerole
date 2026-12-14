// Interruttore giorno / notte «Capsula di stato» (fase 6.2, bozza N1 · B): capsula scura con sole → luna,
// scritta che scorre GIORNO → NOTTE e LED giallo o azzurro. Toccandola parte il cerchio dall'interruttore
// e l'«Automatico» si spegne. Cinque cambi di fila mostrano la modalità Master nelle Impostazioni.
import { type ComponentRef, useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSettings } from '../../state/store';
import { useOverlay } from '../../ui/overlay';
import { useThemeFlip } from '../../ui/ThemeFlip';
import { F } from '../../ui/theme';

const SUN = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4';
const MOON = 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z';
// rimbalzo della bozza: cubic-bezier(.4,1.5,.5,1)
const BOUNCE = Easing.bezier(0.4, 1.5, 0.5, 1);

export function ThemeSwitch() {
  const { c, masterShown, revealMaster } = useSettings();
  const ov = useOverlay();
  const flipTheme = useThemeFlip();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const taps = useRef({ n: 0, t: 0 });
  const a = useRef(new Animated.Value(c.dark ? 1 : 0)).current;
  const roll = useRef(new Animated.Value(c.dark ? 1 : 0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(a, { toValue: c.dark ? 1 : 0, duration: 500, easing: BOUNCE, useNativeDriver: true }),
      Animated.timing(roll, { toValue: c.dark ? 1 : 0, duration: 450, easing: BOUNCE, useNativeDriver: true }),
    ]).start();
  }, [c.dark, a, roll]);

  const flip = () => {
    const go = (o: { x: number; y: number } | null) => flipTheme(o);
    if (ref.current?.measureInWindow) ref.current.measureInWindow((x, y, w, h) => go(w ? { x: x + 22, y: y + h / 2 } : null));
    else go(null);
    // 5 cambi di tema di fila (al massimo 1,5 secondi tra uno e l'altro) mostrano la modalità Master
    const now = Date.now();
    taps.current = { n: now - taps.current.t < 1500 ? taps.current.n + 1 : 1, t: now };
    if (taps.current.n >= 5 && !masterShown) {
      taps.current.n = 0;
      revealMaster();
      ov.toast('Modalità Master sbloccata: la trovi nelle Impostazioni');
    }
  };
  const led = c.dark ? '#7FE3FF' : '#F2C81E';
  return (
    <View ref={ref} collapsable={false}>
    <Pressable
      onPress={flip}
      accessibilityRole="switch"
      accessibilityState={{ checked: c.dark }}
      accessibilityLabel={c.dark ? 'Notte attiva: passa al giorno' : 'Giorno attivo: passa alla notte'}
      style={({ pressed }) => [s.cap, pressed ? { transform: [{ scale: 0.96 }] } : null]}
    >
      <View style={s.icon}>
        <Animated.View
          style={[
            s.abs,
            {
              opacity: a.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0], extrapolate: 'clamp' }),
              transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }) }],
            },
          ]}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#F2C81E" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d={SUN} />
          </Svg>
        </Animated.View>
        <Animated.View
          style={[
            s.abs,
            {
              opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' }),
              transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
            },
          ]}
        >
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#7FE3FF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d={MOON} />
          </Svg>
        </Animated.View>
      </View>
      <View style={s.win}>
        <Animated.View style={{ transform: [{ translateY: roll.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) }] }}>
          <Animated.Text style={s.word}>GIORNO</Animated.Text>
          <Animated.Text style={s.word}>NOTTE</Animated.Text>
        </Animated.View>
      </View>
      <View style={[s.dot, { backgroundColor: led, shadowColor: led }]} />
    </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  cap: { height: 44, paddingLeft: 12, paddingRight: 14, borderRadius: 22, backgroundColor: '#13202A', flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: '#2A3B48' },
  icon: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  abs: { position: 'absolute' },
  win: { height: 18, overflow: 'hidden', width: 52 },
  word: { fontFamily: F.monoBold, fontSize: 12, lineHeight: 18, height: 18, letterSpacing: 1.2, color: '#FFFFFF' },
  dot: { width: 7, height: 7, borderRadius: 4, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
});
