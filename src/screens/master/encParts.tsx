// Pezzi della lotta guidata (bozze M4 e I3): sprite, alone del cromatico, turno attuale che pulsa, pallini delle azioni.
// Animazioni dalle bozze ×1,7, solo Animated con il driver nativo.
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from '../../ui/Img';
import { G5Img } from '../../ui/g5';
import { ART, SPRITES } from '../../data/images';
import { spByKey } from '../../core/db';
import { ACTIONS } from '../../core/fight';
import { bz, IN_OUT, SLOW } from '../../ui/fx/kf';
import { F } from '../../ui/theme';
import { cryOnce } from '../../state/fightCries';

export const monIdx = (sk: string) => spByKey[sk];

/** sprite di una specie (niente se la specie non c'è) */
/** il Pokémon negli incontri e nelle lotte: sprite animato Gen 5 (bozze I3, M4), cromatico se `sh` */
export function MonImg({ sk, idx, size, sh }: { sk?: string; idx?: number; size: number; hi?: boolean; sh?: boolean }) {
  const i = idx ?? (sk ? monIdx(sk) : undefined);
  if (i == null) return <View style={{ width: size, height: size }} />;
  return <G5Img idx={i} sh={sh} box={size} />;
}

/** tocchi il Pokémon e senti il suo verso (bozze I3 e M4) */
export function CryTap({ sk, children }: { sk: string; children: React.ReactNode }) {
  return (
    <Pressable onPress={() => cryOnce('tap:' + sk, sk)} accessibilityRole="button" accessibilityLabel="Senti il verso">
      {children}
    </Pressable>
  );
}

/** ic-in: sale di 12 px e appare (0,38 s ×1,7) */
export function PopIn({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: object }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 380 * SLOW, delay, easing: bz(0.2, 1.1, 0.35, 1), useNativeDriver: true }).start();
  }, [a, delay]);
  return <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>{children}</Animated.View>;
}

/** ic-turn: il turno attuale entra da 0,9 (0,5 s ×1,7); `k` lo fa ripartire */
export function TurnPop({ children, k, style }: { children: React.ReactNode; k: string; style?: object }) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 500 * SLOW, easing: bz(0.2, 1.3, 0.35, 1), useNativeDriver: true }).start();
  }, [a, k]);
  return <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>{children}</Animated.View>;
}

/** ic-now: alone giallo che pulsa attorno al turno attuale (1,6 s ×1,7, senza fine) */
export function NowGlow({ radius }: { radius: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 800 * SLOW, easing: IN_OUT, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0, duration: 800 * SLOW, easing: IN_OUT, useNativeDriver: true }),
      ]),
    );
    l.start();
    return () => l.stop();
  }, [a]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: -5,
        right: -5,
        top: -5,
        bottom: -5,
        borderRadius: radius + 5,
        borderWidth: 5,
        borderColor: 'rgba(242,200,30,.35)',
        opacity: a,
      }}
    />
  );
}

/** ic-pulse: lampeggio lento (1,2 s ×1,7) */
export function Pulse({ children, style }: { children: React.ReactNode; style?: object }) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 0.25, duration: 600 * SLOW, easing: IN_OUT, useNativeDriver: true }),
        Animated.timing(a, { toValue: 1, duration: 600 * SLOW, easing: IN_OUT, useNativeDriver: true }),
      ]),
    );
    l.start();
    return () => l.stop();
  }, [a]);
  return <Animated.View style={[style, { opacity: a }]}>{children}</Animated.View>;
}

/** ✦ che brilla (icTw: 1,6 s ×1,7) */
function Twinkle({ style, size, delay }: { style: object; size: number; delay: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 800 * SLOW, easing: IN_OUT, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0, duration: 800 * SLOW, easing: IN_OUT, useNativeDriver: true }),
      ]),
    );
    const t = setTimeout(() => l.start(), delay * SLOW);
    return () => {
      clearTimeout(t);
      l.stop();
    };
  }, [a, delay]);
  return (
    <Animated.Text
      style={[
        style,
        { position: 'absolute', color: '#FFE27A', fontSize: size, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) }] },
      ]}
    >
      ✦
    </Animated.Text>
  );
}

/** ic-shiny: bordo dorato e due ✦ che brillano attorno a uno sprite cromatico */
export function ShinyBox({ on, size, radius = 14, bg, children }: { on: boolean; size: number; radius?: number; bg?: string; children: React.ReactNode }) {
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: radius, alignItems: 'center', justifyContent: 'center', backgroundColor: bg },
        on ? { borderWidth: 2, borderColor: '#FFE27A', shadowColor: '#FFE27A', shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } } : null,
      ]}
    >
      {children}
      {on ? (
        <>
          <Twinkle style={{ left: 4, top: 1 }} size={14} delay={0} />
          <Twinkle style={{ right: 5, bottom: 2 }} size={11} delay={800} />
        </>
      ) : null}
    </View>
  );
}

/** pallini delle 5 azioni: usate (giallo sul turno attuale), reazioni viola, libere grigie */
export function Pips({ u, rx, dark, size = 7 }: { u: number; rx: number; dark: boolean; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={u + ' azioni su ' + ACTIONS + (rx ? ', di cui ' + rx + ' reazioni' : '')}>
      {Array.from({ length: ACTIONS }, (_, k) => (
        <View
          key={k}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: k < u ? (k >= u - rx ? '#7B61FF' : dark ? '#F2C81E' : '#13202A') : dark ? 'rgba(255,255,255,.18)' : '#D5E2E8',
          }}
        />
      ))}
    </View>
  );
}

/** pulsante a pillola */
export function Pill({ label, onPress, bg, fg, ring, h = 34, disabled, a11y, flex }: { label: string; onPress?: () => void; bg: string; fg: string; ring?: string; h?: number; disabled?: boolean; a11y?: string; flex?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        { height: h, paddingHorizontal: 12, borderRadius: h / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        ring ? { borderWidth: 1.5, borderColor: ring } : null,
        flex ? { flex: 1 } : null,
      ]}
    >
      <Text style={[ps.t, { color: fg, fontSize: h >= 44 ? 14.5 : 12.5 }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const ps = StyleSheet.create({ t: { fontFamily: F.bodyBold } });

/** esiti della cattura (bozza M4/V3) */
export const CAP_OUTS: [string, string, string][] = [
  ['ok', 'Preso', 'Tre scossoni e click: il Pokémon va al giocatore, la sfera resta con lui.'],
  ['e0', 'Scappa subito', 'La sfera si apre appena tocca terra. Torna nello Zaino.'],
  ['e1', 'Dopo 1 scossone', 'Un solo scossone, poi si libera. La sfera torna nello Zaino.'],
  ['e2', 'Dopo 2 scossoni', '«Ci è mancato poco!». La sfera torna nello Zaino.'],
  ['e3', 'Al 3° (quasi!)', '«Quasi preso!»: si libera all’ultimo. La sfera torna nello Zaino.'],
  ['cr', 'Fallimento critico', 'La sfera si crepa e si rompe: viene tolta dallo Zaino.'],
];
