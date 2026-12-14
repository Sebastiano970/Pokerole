// Passaggio giorno ↔ notte a cerchio (fase 6.3, bozza N1): il cerchio parte dall'interruttore e copre lo schermo.
//  giorno → notte: la notte entra dentro un cerchio che cresce (0,9 s, cubic-bezier(.6,0,.25,1))
//  notte → giorno: la notte si ritira nel cerchio che torna all'interruttore (0,8 s)
// Sul telefono: foto dello schermo prima e dopo (react-native-view-shot) e un cerchio che ne mostra una sopra l'altra;
// tutto sul thread nativo (Animated, native driver). Le animazioni ridotte o saltate cambiano il tema e basta.
import { type ComponentRef, createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import * as ViewShot from 'react-native-view-shot';
import { useSettings } from '../state/store';
import { DARK, LIGHT } from './theme';

type Origin = { x: number; y: number };
const Ctx = createContext<((o: Origin | null) => void) | null>(null);

const EASE_FLIP = Easing.bezier(0.6, 0, 0.25, 1);
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** cambia tema con il cerchio (o senza, se non c'è dove agganciarsi) */
export function useThemeFlip() {
  const f = useContext(Ctx);
  const { c, setMode } = useSettings();
  return (o: Origin | null) => (f ? f(o) : setMode(c.dark ? 'light' : 'dark'));
}

interface Run {
  o: Origin;
  /** foto sotto (tutta), foto nel cerchio */
  under: string | null;
  inside: string | null;
  /** cerchio di solo colore (senza foto: nel browser) */
  fill: string | null;
  grow: boolean;
}

export function ThemeFlipHost({ children }: { children: ReactNode }) {
  const { c, setMode, motionNow } = useSettings();
  const { width: W, height: H } = useWindowDimensions();
  const root = useRef<ComponentRef<typeof View>>(null);
  const s = useRef(new Animated.Value(1)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [run, setRun] = useState<Run | null>(null);
  const busy = useRef(false);
  const C = useRef(c);
  C.current = c;

  const flip = useCallback(
    async (o0: Origin | null) => {
      const toDark = !C.current.dark;
      const mode = toDark ? 'dark' : 'light';
      if (busy.current) return;
      if (motionNow !== 'full' || !o0) return setMode(mode);
      busy.current = true;
      const o = o0;
      const snap = async () => {
        try {
          if (!ViewShot.captureRef || !root.current) return null;
          return await ViewShot.captureRef(root as Parameters<typeof ViewShot.captureRef>[0], { format: 'jpg', quality: 0.9, result: 'tmpfile' });
        } catch {
          return null;
        }
      };
      try {
        const before = await snap();
        if (before) {
          // la foto di prima copre lo schermo mentre sotto cambia il tema
          setRun({ o, under: before, inside: null, fill: null, grow: toDark });
          await nextFrame();
          setMode(mode);
          await nextFrame();
          await nextFrame();
          if (toDark) {
            const after = await snap();
            if (!after) throw new Error('foto');
            s.setValue(0.001);
            setRun({ o, under: before, inside: after, fill: null, grow: true });
            await nextFrame();
            await new Promise<void>((r) => Animated.timing(s, { toValue: 1, duration: 900, easing: EASE_FLIP, useNativeDriver: true }).start(() => r()));
          } else {
            // la notte (foto di prima) si ritira nel cerchio sopra il giorno vero
            s.setValue(1);
            setRun({ o, under: null, inside: before, fill: null, grow: false });
            await nextFrame();
            await new Promise<void>((r) => Animated.timing(s, { toValue: 0.001, duration: 800, easing: EASE_FLIP, useNativeDriver: true }).start(() => r()));
          }
        } else {
          // senza foto dello schermo (nel browser): cerchio del colore nuovo che copre, cambio, dissolvenza
          s.setValue(0.001);
          fade.setValue(1);
          setRun({ o, under: null, inside: null, fill: (toDark ? DARK : LIGHT).bg, grow: true });
          await nextFrame();
          await new Promise<void>((r) => Animated.timing(s, { toValue: 1, duration: toDark ? 900 : 800, easing: EASE_FLIP, useNativeDriver: true }).start(() => r()));
          setMode(mode);
          await nextFrame();
          await new Promise<void>((r) => Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => r()));
        }
      } catch {
        setMode(mode);
      } finally {
        setRun(null);
        fade.setValue(1);
        busy.current = false;
      }
    },
    [motionNow, setMode, s, fade],
  );

  // cerchio grande abbastanza da coprire lo schermo da qualsiasi punto
  const R = run ? Math.ceil(Math.hypot(Math.max(run.o.x, W - run.o.x), Math.max(run.o.y, H - run.o.y))) + 2 : 0;
  const inv = Animated.divide(1, s);
  // la foto dentro il cerchio resta ferma mentre il cerchio si scala (vedi la nota sotto)
  const dx = run ? W / 2 - run.o.x : 0;
  const dy = run ? H / 2 - run.o.y : 0;
  return (
    <Ctx.Provider value={flip}>
      <View ref={root} collapsable={false} style={{ flex: 1 }}>
        {children}
      </View>
      {run ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="auto">
          {run.under ? <Animated.Image source={{ uri: run.under }} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} /> : null}
          {run.inside || run.fill ? (
            <Animated.View
              style={{
                position: 'absolute',
                left: run.o.x - R,
                top: run.o.y - R,
                width: R * 2,
                height: R * 2,
                borderRadius: R,
                overflow: 'hidden',
                backgroundColor: run.fill ?? 'transparent',
                opacity: fade,
                transform: [{ scale: s }],
              }}
            >
              {run.inside ? (
                // Il cerchio si scala di s attorno al suo centro (l'interruttore); la foto dentro si scala di 1/s
                // attorno al suo centro e si sposta di d·(1/s − 1), con d = centro schermo − interruttore:
                // così ogni punto della foto resta dov'è sullo schermo e si vede solo il bordo del cerchio muoversi.
                <Animated.Image
                  source={{ uri: run.inside }}
                  style={{
                    position: 'absolute',
                    left: R - run.o.x,
                    top: R - run.o.y,
                    width: W,
                    height: H,
                    transform: [{ translateX: Animated.add(Animated.multiply(inv, dx), -dx) }, { translateY: Animated.add(Animated.multiply(inv, dy), -dy) }, { scale: inv }],
                  }}
                />
              ) : null}
            </Animated.View>
          ) : null}
        </View>
      ) : null}
    </Ctx.Provider>
  );
}
