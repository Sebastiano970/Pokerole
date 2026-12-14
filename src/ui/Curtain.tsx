// Sipario di cambio vista (dalla 3.0.8). Due campiture piatte si chiudono sullo schermo: sopra il colore del tipo,
// sotto una tinta chiara. Entrando, nella pausa si accende il «filo» azzurro dello scanner con la lente al centro
// (punto di luce → linea → lente, come l'accensione); uscendo fa lo stesso al contrario, come un televisore che si
// spegne (lente → filo → punto) e il sipario si ritira. Prende il posto del vecchio passaggio a sfera.
// Con «Animazioni ridotte» (o il telefono che chiede meno movimento) è una dissolvenza; con «Salta» non c'è.
// Tutto con Animated e il driver nativo: solo transform e opacity.
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSettings } from '../state/settings';
import { alpha, mix } from './theme';
import { EASE_OUT } from './motion';
import { typePill } from './poster';

/** chiude il sipario col colore del tipo, esegue fn (di solito apre o chiude la scheda) e lo riapre.
 *  back: uscita dalla scheda, tutta l'animazione al contrario */
export type Curtain = (type: string | undefined, fn: () => void, back?: boolean) => void;
const Ctx = createContext<Curtain>((_t, fn) => fn());
export const useCurtain = () => useContext(Ctx);

/** durate (ms): chiusura, pausa col filo e la lente, apertura */
export const CURTAIN_MS = { close: 300, hold: 380, open: 520 } as const;

const PAPER = '#EEF5F8';
const INK = '#13202A';
const SCANNER = '#1BA6CF';
const SHUT = Easing.bezier(0.65, 0, 0.35, 1);
const SNAP = Easing.bezier(0.76, 0, 0.24, 1);
const POP = Easing.out(Easing.back(2));
/** misure: filo, lente, bordo curvo massimo */
const LINE = 2;
const LENS = 46;
const CURVE_MAX = 140;

export function CurtainProvider({ children }: { children: ReactNode }) {
  const { c, motionNow } = useSettings();
  const { width: W, height: H } = useWindowDimensions();
  const half = Math.ceil(H / 2) + 1;
  const curve = Math.min(H * 0.18, CURVE_MAX);

  // 0 = aperto, 1 = chiuso
  const p = useRef(new Animated.Value(0)).current;
  const line = useRef(new Animated.Value(0)).current;
  const node = useRef(new Animated.Value(0)).current;
  const core = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const flick = useRef(new Animated.Value(1)).current;
  const out = useRef(new Animated.Value(0)).current;
  // vista sotto il sipario: arretra quando si chiude, si assesta quando si riapre
  const vScale = useRef(new Animated.Value(1)).current;
  const vOp = useRef(new Animated.Value(1)).current;

  const [col, setCol] = useState<string | null>(null);
  const [rev, setRev] = useState(false);
  const [fade, setFade] = useState(false);
  const busy = useRef(false);

  const curtain = useCallback<Curtain>(
    (type, fn, back) => {
      if (motionNow === 'off') return fn();
      if (busy.current) return;
      busy.current = true;
      const reduced = motionNow === 'reduced';
      setFade(reduced);
      setRev(!!back);
      setCol(typePill(type || 'Normal')[0]);
      const done = () => {
        busy.current = false;
        setCol(null);
      };
      const t = (v: Animated.Value, toValue: number, duration: number, easing: (x: number) => number, delay = 0) =>
        Animated.timing(v, { toValue, duration, easing, delay, useNativeDriver: true });

      if (reduced) {
        p.setValue(0);
        Animated.timing(p, { toValue: 1, duration: 150, useNativeDriver: true }).start(() => {
          fn();
          Animated.timing(p, { toValue: 0, duration: 150, delay: 120, useNativeDriver: true }).start(done);
        });
        return;
      }

      const { close, hold, open } = CURTAIN_MS;
      if (back) {
        // USCITA: le metà arrivano già col filo e la lente accesi, poi lente → filo → punto e il sipario si ritira
        for (const v of [p, line, node, core, spin]) v.setValue(0);
        out.setValue(1);
        flick.setValue(1);
        node.setValue(1);
        core.setValue(1);
        spin.setValue(1);
        Animated.parallel([
          t(p, 1, open, SNAP),
          t(line, 1, 180, Easing.out(Easing.cubic), open - 180),
          t(out, 0, Math.round(open * 0.45), Easing.out(Easing.cubic), Math.round(open * 0.55)),
          t(vScale, 0.96, open, EASE_OUT),
          t(vOp, 0.5, Math.round(open * 0.6), EASE_OUT, Math.round(open * 0.4)),
        ]).start(() => {
          fn();
          vScale.setValue(0.97);
          vOp.setValue(1);
          Animated.parallel([
            Animated.sequence([
              Animated.delay(14),
              t(flick, 1, 30, Easing.linear),
              t(flick, 0.75, 30, Easing.linear),
              t(flick, 1, 40, Easing.linear),
              t(flick, 0.55, 30, Easing.linear),
              t(flick, 1, 30, Easing.linear),
            ]),
            t(spin, 0, hold - 60, Easing.in(Easing.cubic)),
            t(node, 0, 220, Easing.in(Easing.back(2)), 40),
            Animated.sequence([Animated.delay(40), t(core, 0.25, 220, Easing.in(Easing.back(2))), Animated.delay(60), t(core, 0, 60, Easing.linear)]),
            t(line, 0, 190, Easing.in(Easing.cubic), 150),
          ]).start(() => {
            Animated.parallel([t(p, 0, close, SHUT), t(vScale, 1, close, SHUT)]).start(done);
          });
        });
        return;
      }

      // ENTRATA: 1) chiusura
      for (const v of [p, line, node, core, spin, out]) v.setValue(0);
      flick.setValue(1);
      Animated.parallel([t(p, 1, close, SHUT), t(vScale, 0.97, close, SHUT)]).start(() => {
        // 2) a schermo coperto si cambia pagina; intanto punto → filo → lente
        fn();
        vScale.setValue(0.96);
        vOp.setValue(0.5);
        Animated.parallel([
          t(core, 0.25, 60, Easing.linear),
          t(line, 1, 190, Easing.out(Easing.cubic), 40),
          t(node, 1, 220, POP, 120),
          Animated.sequence([Animated.delay(120), t(core, 1, 220, POP)]),
          t(spin, 1, hold, Easing.out(Easing.cubic), 60),
          Animated.sequence([
            Animated.delay(Math.round(hold * 0.62)),
            t(flick, 0.55, 30, Easing.linear),
            t(flick, 1, 30, Easing.linear),
            t(flick, 0.75, 40, Easing.linear),
            t(flick, 1, 30, Easing.linear),
          ]),
        ]).start(() => {
          // 3) apertura netta; il filo si ritira e la lente si spegne espandendosi
          Animated.parallel([
            t(p, 0, open, SNAP),
            t(line, 0, 180, Easing.in(Easing.cubic)),
            t(out, 1, Math.round(open * 0.45), Easing.in(Easing.cubic)),
            t(vScale, 1, open, EASE_OUT),
            t(vOp, 1, Math.round(open * 0.6), EASE_OUT),
          ]).start(done);
        });
      });
    },
    [motionNow, p, line, node, core, spin, flick, out, vScale, vOp],
  );

  // tinta chiara della metà sotto: carta del dispositivo di giorno, superficie scura di notte
  const light = col ? (c.dark ? mix(c.bg2, col, 0.14) : mix(PAPER, col, 0.06)) : '#FFFFFF';
  const D = curve * 2;
  // bordo d'attacco curvo: un'ellisse sul bordo che si appiattisce quando le metà si toccano
  const bulge = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const lineScale = line.interpolate({ inputRange: [0, 1], outputRange: [0.001, 1] });
  const halfStyle = (top: boolean) => ({
    height: half,
    transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [top ? -half - curve : half + curve, 0] }) }],
  });

  return (
    <Ctx.Provider value={curtain}>
      <Animated.View style={{ flex: 1, opacity: vOp, transform: [{ scale: vScale }] }} renderToHardwareTextureAndroid={!!col}>
        {children}
      </Animated.View>
      {col ? (
        fade ? (
          <Animated.View style={[StyleSheet.absoluteFill, st.wrap, { backgroundColor: light, opacity: p }]} pointerEvents="auto" />
        ) : (
          <View style={[StyleSheet.absoluteFill, st.wrap]} pointerEvents="auto">
            {/* metà sopra: colore del tipo */}
            <Animated.View style={[st.half, { top: 0, backgroundColor: col }, halfStyle(true)]}>
              <Animated.View style={[st.bulge, { width: D, height: D, borderRadius: curve, left: W / 2 - curve, bottom: -curve, backgroundColor: col, transform: [{ scaleX: W / D }, { scaleY: bulge }] }]} />
              <Animated.View style={[st.glow, { bottom: 0, backgroundColor: alpha(SCANNER, 0.28), transform: [{ scaleX: lineScale }] }]} />
              <Animated.View style={[st.line, { bottom: 0, backgroundColor: SCANNER, transform: [{ scaleX: lineScale }] }]} />
            </Animated.View>
            {/* metà sotto: tinta chiara */}
            <Animated.View style={[st.half, { bottom: 0, backgroundColor: light }, halfStyle(false)]}>
              <Animated.View style={[st.bulge, { width: D, height: D, borderRadius: curve, left: W / 2 - curve, top: -curve, backgroundColor: light, transform: [{ scaleX: W / D }, { scaleY: bulge }] }]} />
              <Animated.View style={[st.glow, { top: 0, backgroundColor: alpha(SCANNER, 0.28), transform: [{ scaleX: lineScale }] }]} />
              <Animated.View style={[st.line, { top: 0, backgroundColor: SCANNER, transform: [{ scaleX: lineScale }] }]} />
            </Animated.View>
            {/* lente dello scanner al centro (sfarfallio e spegnimento su due livelli: niente moltiplicazioni animate) */}
            <Animated.View style={{ opacity: flick }}>
              <Animated.View
                style={[st.node, { opacity: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }]}
              >
                <Animated.View style={[st.halo, { transform: [{ scale: core }] }]} />
                <Animated.View style={[st.lens, { transform: [{ scale: node }] }]}>
                  <Animated.View style={[st.arc, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', rev ? '-300deg' : '300deg'] }) }] }]} />
                </Animated.View>
                <Animated.View style={[st.core, { transform: [{ scale: core }] }]}>
                  <Animated.View style={[st.glint, { opacity: node }]} />
                </Animated.View>
              </Animated.View>
            </Animated.View>
          </View>
        )
      ) : null}
    </Ctx.Provider>
  );
}

const st = StyleSheet.create({
  wrap: { zIndex: 100, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  half: { position: 'absolute', left: 0, right: 0 },
  bulge: { position: 'absolute' },
  line: { position: 'absolute', left: 0, right: 0, height: LINE },
  glow: { position: 'absolute', left: 0, right: 0, height: 10 },
  node: { width: LENS * 2, height: LENS * 2, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: LENS * 1.9, height: LENS * 1.9, borderRadius: LENS, backgroundColor: alpha(SCANNER, 0.22) },
  lens: { position: 'absolute', width: LENS, height: LENS, borderRadius: LENS / 2, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  arc: { width: LENS - 10, height: LENS - 10, borderRadius: (LENS - 10) / 2, borderWidth: 2, borderColor: SCANNER, borderTopColor: 'transparent', borderRightColor: alpha(SCANNER, 0.45) },
  core: { position: 'absolute', width: LENS * 0.42, height: LENS * 0.42, borderRadius: LENS * 0.21, backgroundColor: SCANNER },
  glint: { position: 'absolute', left: 3, top: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF' },
});
