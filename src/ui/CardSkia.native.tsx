// Effetti della tessera disegnati con Skia (solo nell'app; il sito usa la versione normale, che nel browser è già fluida).
// Skia è il motore grafico di Chrome: qui la tessera si disegna come nel browser, sulla scheda grafica, con le vere
// fusioni delle lamine (soft-light, overlay) e il bordo Neon con il colore che scorre. Le animazioni girano sul
// thread grafico (Reanimated), non toccano il resto dell'app. Tempi delle bozze ×1.7, come prima.
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Group, LinearGradient, Path, Rect, Skia, SweepGradient, vec } from '@shopify/react-native-skia';
import { cancelAnimation, Easing, useDerivedValue, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';

export const SKIA = true;

const SLOW = 1.7;
const IO = Easing.bezier(0.42, 0, 0.58, 1);

/** da 0 a 1 e ricomincia (loop) oppure avanti e indietro (back), fermo quando run è falso */
function useCycle(ms: number, run: boolean, mode: 'loop' | 'back'): SharedValue<number> {
  const v = useSharedValue(0);
  useEffect(() => {
    if (!run) {
      cancelAnimation(v);
      return;
    }
    v.value = 0;
    v.value =
      mode === 'loop'
        ? withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false)
        : withRepeat(withTiming(1, { duration: ms / 2, easing: IO }), -1, true);
    return () => cancelAnimation(v);
  }, [ms, run, mode, v]);
  return v;
}

/** riflesso (bozza .tc-shine: ogni 7 s, passa tra il 72% e il 92% del ciclo) */
function useShine(run: boolean): SharedValue<number> {
  const v = useSharedValue(0);
  useEffect(() => {
    if (!run) {
      cancelAnimation(v);
      return;
    }
    const T = 7000 * SLOW;
    v.value = 0;
    v.value = withRepeat(withSequence(withDelay(T * 0.72, withTiming(1, { duration: T * 0.2, easing: IO })), withDelay(T * 0.08, withTiming(0, { duration: 0 }))), -1, false);
    return () => cancelAnimation(v);
  }, [run, v]);
  return v;
}

export type SkiaBg = { kind: 'solid'; c: string } | { kind: 'grad'; colors: string[]; start: { x: number; y: number }; end: { x: number; y: number } } | null;

const RAINBOW = ['255,80,80', '255,220,80', '80,255,160', '80,180,255', '200,90,255', '255,80,80'].map((c) => 'rgba(' + c + ',0.28)');

/**
 * Sfondo (tinta o sfumatura) + lamina + riflesso in un'unica tela: così le fusioni si mescolano davvero con lo sfondo,
 * come nel browser. Con la foto di sfondo (bg null) la lamina resta sopra la foto, senza fusione.
 */
export function SkiaFoil({ i, run, w, h, bg, dots }: { i: number; run: boolean; w: number; h: number; bg: SkiaBg; dots: string }) {
  const slide = useCycle((i === 2 ? 6000 : 7000) * SLOW, run && (i === 1 || i === 2), 'back');
  const tw = useCycle(2400 * SLOW, run && i === 4, 'back');
  const spin = useCycle(14000 * SLOW, run && i === 3, 'loop');
  const shine = useShine(run);
  const blend = !!bg;
  // lamine Olografica (1) e Oro (2): sfumatura larga 2,6 / 2,5 tessere che scorre di lato
  const k = i === 1 ? 2.6 : 2.5;
  const W = w * k;
  const a = ((i === 1 ? 115 : 125) - 90) * (Math.PI / 180);
  const dy = (Math.tan(a) * h) / 2;
  const slideT = useDerivedValue(() => [{ translateX: -(W - w) + slide.value * (W - w) }]);
  const spinT = useDerivedValue(() => [{ rotate: spin.value * Math.PI * 2 }]);
  const twO = useDerivedValue(() => (run ? 0.245 + tw.value * 0.35 : 0.5));
  const sw = w * 0.38;
  const shineT = useDerivedValue(() => [{ translateX: -w * 0.6 + shine.value * w * 2 }, { skewX: (-18 * Math.PI) / 180 }]);
  const dotPath = useMemo(() => (i === 4 ? Skia.Path.MakeFromSVGString(dots) : null), [i, dots]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { width: w, height: h }]}>
      <Canvas style={{ width: w, height: h }}>
        {bg?.kind === 'solid' ? <Rect x={0} y={0} width={w} height={h} color={bg.c} /> : null}
        {bg?.kind === 'grad' ? (
          <Rect x={0} y={0} width={w} height={h}>
            <LinearGradient start={vec(bg.start.x * w, bg.start.y * h)} end={vec(bg.end.x * w, bg.end.y * h)} colors={bg.colors} />
          </Rect>
        ) : null}
        {i === 1 || i === 2 ? (
          <Group transform={slideT}>
            <Rect x={0} y={0} width={W} height={h} blendMode={blend ? (i === 1 ? 'softLight' : 'overlay') : 'srcOver'} opacity={blend ? 1 : 0.7}>
              <LinearGradient
                start={vec(0, h / 2 - dy)}
                end={vec(W, h / 2 + dy)}
                colors={
                  i === 1
                    ? ['rgba(255,255,255,0)', 'rgba(255,255,255,0)', 'rgba(255,120,200,0.3)', 'rgba(120,230,255,0.32)', 'rgba(255,240,140,0.3)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0)']
                    : ['rgba(255,236,170,0)', 'rgba(255,236,170,0)', 'rgba(255,215,120,0.55)', 'rgba(255,250,220,0.7)', 'rgba(200,150,40,0.45)', 'rgba(255,236,170,0)', 'rgba(255,236,170,0)']
                }
                positions={i === 1 ? [0, 0.18, 0.32, 0.42, 0.52, 0.66, 1] : [0, 0.2, 0.45, 0.5, 0.58, 0.8, 1]}
              />
            </Rect>
          </Group>
        ) : null}
        {i === 3 ? (
          // arcobaleno: un vero gradiente circolare dal punto (30%, 40%) che gira
          <Rect x={0} y={0} width={w} height={h} blendMode={blend ? 'softLight' : 'srcOver'} opacity={blend ? 1 : 0.7}>
            <SweepGradient c={vec(w * 0.3, h * 0.4)} colors={RAINBOW} origin={vec(w * 0.3, h * 0.4)} transform={spinT} />
          </Rect>
        ) : null}
        {i === 4 && dotPath ? <Path path={dotPath} color="#FFFFFF" opacity={twO} blendMode={blend ? 'overlay' : 'srcOver'} /> : null}
        {i ? (
          <Group transform={shineT}>
            <Rect x={0} y={-h * 0.3} width={sw} height={h * 1.6}>
              <LinearGradient start={vec(0, 0)} end={vec(sw, 0)} colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)']} />
            </Rect>
          </Group>
        ) : null}
      </Canvas>
    </View>
  );
}

const NEON_C = ['#FF2BD6', '#7A5CFF', '#1FD1FF', '#2BFF9E', '#FFE45C', '#FF8A3D', '#FF2BD6'];

/** bordo Neon: un solo bordo con i colori che girano attorno, più l'alone che respira */
export function SkiaNeon({ run, w, h }: { run: boolean; w: number; h: number }) {
  const t = useCycle(6000 * SLOW, run, 'loop');
  const g = useCycle(2400 * SLOW, run, 'back');
  const path = useMemo(
    () => Skia.Path.MakeFromSVGString(`M22 2.5H${w - 22}A19.5 19.5 0 0 1 ${w - 2.5} 22V${h - 22}A19.5 19.5 0 0 1 ${w - 22} ${h - 2.5}H22A19.5 19.5 0 0 1 2.5 ${h - 22}V22A19.5 19.5 0 0 1 22 2.5Z`),
    [w, h],
  );
  const rot = useDerivedValue(() => [{ rotate: t.value * Math.PI * 2 }]);
  const glow = useDerivedValue(() => 0.16 * (run ? 0.4 + g.value * 0.6 : 0.7));
  if (!path) return null;
  const c = vec(w / 2, h / 2);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { width: w, height: h }]}>
      <Canvas style={{ width: w, height: h }}>
        <Path path={path} style="stroke" strokeWidth={12} color="#B07CFF" opacity={glow} />
        <Path path={path} style="stroke" strokeWidth={5} opacity={0.45}>
          <SweepGradient c={c} colors={NEON_C} origin={c} transform={rot} />
        </Path>
        <Path path={path} style="stroke" strokeWidth={2.6}>
          <SweepGradient c={c} colors={NEON_C} origin={c} transform={rot} />
        </Path>
        <Path path={path} style="stroke" strokeWidth={0.8} color="rgba(255,255,255,0.65)" />
      </Canvas>
    </View>
  );
}
