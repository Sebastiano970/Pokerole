// Caricamento dopo l'accesso (bozza P0 «Prototipo completo», fase boot2): lo schermo si accende da una riga come un vecchio
// televisore, Roto-Rolè saluta «Bentornato, …», «SINCRONIZZO SQUADRA E LOBBY» con la barra che si riempie, poi tutto si
// allarga e svanisce sull'app. 2,6 s della bozza ×1,7. Solo dopo un accesso vero (non quando riapri l'app già collegato).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { onLogin } from '../../state/loginBus';
import { useCloud, useTrainer } from '../../state/store';
import { Roto } from '../../ui/Roto';
import { F } from '../../ui/theme';
import { bz } from '../../ui/fx/kf';

const T = 2600 * 1.7;

/** fotogrammi in frazioni (0..1) con la curva della bozza tra un fotogramma e l'altro */
function kf(t: Animated.Value, fr: [number, number][], ease: (x: number) => number = (x) => x) {
  const inR: number[] = [];
  const out: number[] = [];
  const push = (x: number, v: number) => {
    if (inR.length && x <= inR[inR.length - 1]) return;
    inR.push(x);
    out.push(v);
  };
  if (fr[0][0] > 0) push(0, fr[0][1]);
  fr.forEach(([x, v], i) => {
    const p = fr[i - 1];
    if (p && p[1] !== v) for (let k = 1; k < 10; k++) push(p[0] + ((x - p[0]) * k) / 10, p[1] + (v - p[1]) * ease(k / 10));
    push(x, v);
  });
  if (inR[inR.length - 1] < 1) push(1, out[out.length - 1]);
  return t.interpolate({ inputRange: inR, outputRange: out, extrapolate: 'clamp' });
}

export function LoginLoad() {
  const [kind, setKind] = useState<'in' | 'up' | null>(null);
  const t = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const cloud = useCloud();
  const { t: tr } = useTrainer();
  const { width: W, height: H } = useWindowDimensions();
  useEffect(
    () =>
      onLogin((k) => {
        anim.current?.stop();
        t.setValue(0);
        setKind(k);
        anim.current = Animated.timing(t, { toValue: 1, duration: T, easing: Easing.linear, useNativeDriver: true });
        anim.current.start(({ finished }) => finished && setKind(null));
      }),
    [t],
  );
  const skip = () => {
    anim.current?.stop();
    const from = (t as unknown as { _value: number })._value ?? 0;
    anim.current = Animated.timing(t, { toValue: 1, duration: Math.max(200, (1 - Math.max(from, 0.86)) * T), easing: Easing.linear, useNativeDriver: true });
    if (from < 0.86) t.setValue(0.86);
    anim.current.start(() => setKind(null));
  };
  const v = useMemo(() => {
    const e = bz(0.2, 0.8, 0.2, 1);
    return {
      sx: kf(
        t,
        [
          [0, 0],
          [0.14, 1],
          [0.86, 1],
          [1, 1.4],
        ],
        e,
      ),
      sy: kf(
        t,
        [
          [0, 0.004],
          [0.14, 0.004],
          [0.28, 1],
          [0.86, 1],
          [1, 1.4],
        ],
        e,
      ),
      op: kf(
        t,
        [
          [0, 1],
          [0.86, 1],
          [1, 0],
        ],
        e,
      ),
      // «brightness» della bozza: lo schermo nasce bianchissimo e torna normale
      glare: kf(
        t,
        [
          [0, 0.8],
          [0.14, 0.8],
          [0.28, 0.18],
          [0.36, 0],
        ],
        e,
      ),
      logo: kf(
        t,
        [
          [0, 0],
          [0.3, 0],
          [0.42, 1],
        ],
        bz(0.25, 0.1, 0.25, 1),
      ),
      logoY: kf(
        t,
        [
          [0, 10],
          [0.3, 10],
          [0.42, 0],
        ],
        bz(0.25, 0.1, 0.25, 1),
      ),
      bar: kf(
        t,
        [
          [0, 0],
          [0.36, 0],
          [0.82, 1],
        ],
        bz(0.42, 0, 0.58, 1),
      ),
      bg: kf(t, [
        [0, 1],
        [0.9, 1],
        [1, 0],
      ]),
    };
  }, [t]);
  // righe del vecchio schermo, una ogni 3 px
  const scan = useMemo(() => {
    let d = '';
    for (let y = 0.5; y < H; y += 3) d += 'M0 ' + y + 'H' + W;
    return d;
  }, [W, H]);
  if (!kind) return null;
  const name = cloud.nickname || tr.player || tr.name || 'Allenatore';
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 200, elevation: 60 }]} pointerEvents="auto">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#05090C', opacity: v.bg }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: v.op, transformOrigin: '50% 50%', transform: [{ scaleX: v.sx }, { scaleY: v.sy }] }]}>
        <LinearGradient colors={['#1E3A4A', '#0B1620']} start={{ x: 0.5, y: 0.4 }} end={{ x: 0.5, y: 1.1 }} style={StyleSheet.absoluteFill} />
        <Animated.View style={[st.mid, { opacity: v.logo, transform: [{ translateY: v.logoY }] }]}>
          <Roto size={130} mood="happy" />
          <Text style={st.hello}>{(kind === 'up' ? 'Benvenuto, ' : 'Bentornato, ') + name}</Text>
          <Text style={st.sync}>SINCRONIZZO SQUADRA E LOBBY</Text>
          <View style={st.track}>
            <Animated.View style={[st.bar, { transformOrigin: '0% 50%', transform: [{ scaleX: v.bar }] }]} />
          </View>
        </Animated.View>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path d={scan} stroke="#000000" strokeOpacity={0.25} strokeWidth={1} />
        </Svg>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: v.glare }]} />
      </Animated.View>
      <Pressable onPress={skip} style={st.skip} accessibilityRole="button" accessibilityLabel="Salta il caricamento">
        <Text style={st.skipT}>SALTA</Text>
      </Pressable>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  mid: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 12 },
  hello: { fontFamily: F.display, fontSize: 30, color: '#E6F0F4', textAlign: 'center', paddingHorizontal: 24 },
  sync: { fontFamily: F.mono, fontSize: 10.5, letterSpacing: 1.5, color: '#7FE3FF' },
  track: { width: 180, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  bar: { width: 180, height: 6, borderRadius: 3, backgroundColor: '#7FE3FF', shadowColor: '#7FE3FF', shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  skip: { position: 'absolute', alignSelf: 'center', bottom: 30, paddingHorizontal: 18, paddingVertical: 10 },
  skipT: { fontFamily: F.mono, fontSize: 10.5, color: '#93A7B2', letterSpacing: 1 },
});
