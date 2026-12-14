// Avviso «Cosa? … si sta evolvendo!» (come nei giochi): arriva sul dispositivo del giocatore quando il Master approva.
// La scena parte solo quando il giocatore apre l'avviso.
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { SPRITES } from '../../data/images';
import { Image } from '../../ui/Img';
import { F } from '../../ui/theme';

const K = 1.7; // tempi delle animazioni ×1.7

export function EvoNotice({ name, fromIdx, onOpen, title }: { name: string; fromIdx?: number; onOpen: () => void; title?: string }) {
  const text = title ?? 'Cosa? ' + name + ' si sta evolvendo!';
  const c = useColors();
  const ins = useSafeAreaInsets();
  const enter = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 360 * K, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
    // lo sprite lampeggia di bianco, come quando un Pokémon sta per evolversi
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 420 * K, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 420 * K, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enter, glow]);
  const ty = enter.interpolate({ inputRange: [0, 1], outputRange: [-160, 0] });
  const sc = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
      <Animated.View style={{ position: 'absolute', top: ins.top + 12, left: 12, right: 12, alignItems: 'center', transform: [{ translateY: ty }], opacity: enter }}>
        <Pressable onPress={onOpen} style={({ pressed }) => [st.card, { backgroundColor: c.dark ? '#16232E' : '#FFFFFF', opacity: pressed ? 0.9 : 1 }]} accessibilityRole="button" accessibilityLabel={text + ' Apri per guardare'}>
          <Animated.View style={[st.mon, { transform: [{ scale: sc }] }]}>
            {fromIdx != null && SPRITES[fromIdx] ? <Image source={SPRITES[fromIdx]} style={{ width: 52, height: 52 }} contentFit="contain" /> : null}
            <Animated.View pointerEvents="none" style={[st.flash, { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0, 0.7] }) }]} />
          </Animated.View>
          <View style={{ flex: 1 }}>
            <Text style={[st.k, { color: '#1BA6CF' }]}>STA SUCCEDENDO QUALCOSA…</Text>
            <Text style={[st.t, { color: c.ink }]}>{text}</Text>
          </View>
          <View style={st.go}>
            <Text style={st.goT}>Guarda</Text>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#1BA6CF',
    shadowColor: '#13202A',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  mon: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(27,166,207,0.15)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  flash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF', borderRadius: 30 },
  k: { fontFamily: F.mono, fontSize: 10.5, letterSpacing: 0.6 },
  t: { fontFamily: F.display, fontSize: 17, marginTop: 2 },
  go: { backgroundColor: '#1BA6CF', borderRadius: 18, paddingHorizontal: 14, height: 38, alignItems: 'center', justifyContent: 'center' },
  goT: { fontFamily: F.bodyBold, fontSize: 14.5, color: '#FFFFFF' },
});
