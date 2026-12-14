// Roto-Rolè, l'assistente: il gadget rosso con gli occhi grandi. Galleggia e sbatte le palpebre (Animated, anche sul telefono)
import { useFxPaused } from './fxkit';
import { useEffect, useId, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, Path, Circle, Rect } from 'react-native-svg';
import { useScocca } from '../state/settings';

export type RotoMood = 'happy' | 'curious' | 'surprised' | 'warning' | 'sleep';

const BODY = 'M 84 42 L 116 42 Q 136 42 136 62 L 136 144 Q 136 164 116 164 L 84 164 Q 64 164 64 144 L 64 62 Q 64 42 84 42 Z';
const BOLT = 'M 94 46 L 101 29 L 95 29 L 106 10 L 104 24 L 111 24 L 103 46 Z';
const TAIL = 'M 90 160 Q 100 166 110 160 Q 105 170 100 180 Q 95 170 90 160 Z';
const MOUTH = 'M -6 -0.8 Q 0 1.6 6 -0.8 Q 5 5.4 0 5.6 Q -5 5.4 -6 -0.8 Z';

type Face = Exclude<RotoMood, 'sleep'>;
/** posizione e scala degli occhi come nella bozza P0 (stesso occhio 5,5×9,5 per tutte le espressioni) */
const EYES: Record<Face, { l: [number, number, number]; r: [number, number, number]; my: number }> = {
  happy: { l: [-21, 0, 1.5], r: [21, 0, 1.5], my: 17 },
  curious: { l: [-21, 0, 1.59], r: [21, 0, 1.5], my: 17 },
  surprised: { l: [-21, -2, 1.72], r: [21, -2, 1.72], my: 19 },
  warning: { l: [-21, 1, 1.5], r: [21, 1, 1.5], my: 17 },
};
/** palpebre (colore della scocca, tagliate sull'occhio): curioso socchiude il destro, avviso le inclina verso il centro */
function lid(m: Face, side: -1 | 1): { area: string; edge: string } | null {
  if (m === 'curious') return side === 1 ? { area: 'M -12 -14 L 12 -14 L 12 -1 L -12 -5.5 Z', edge: 'M -12 -5.5 L 12 -1' } : null;
  if (m === 'warning') return side === -1 ? { area: 'M -12 -14 L 12 -14 L 12 -2 L -12 -8 Z', edge: 'M -12 -8 L 12 -2' } : { area: 'M -12 -14 L 12 -14 L 12 -8 L -12 -2 Z', edge: 'M -12 -2 L 12 -8' };
  return null;
}

/** alone azzurro attorno agli occhi (nella bozza è un feDropShadow #4fe9ff: qui anelli sfumati, vanno ovunque) */
function Glow() {
  return (
    <>
      <Ellipse rx={5.5} ry={9.5} fill="none" stroke="#4fe9ff" strokeWidth={7.5} opacity={0.16} />
      <Ellipse rx={5.5} ry={9.5} fill="none" stroke="#4fe9ff" strokeWidth={5.6} opacity={0.3} />
    </>
  );
}

function Eye({ m, side, color, uid }: { m: Face; side: -1 | 1; color: string; uid: string }) {
  const l = lid(m, side);
  const id = uid + 'ec' + side;
  return (
    <G>
      <Glow />
      <Ellipse rx={5.5} ry={9.5} fill="#a8f4ff" />
      <Ellipse rx={5.5} ry={9.5} fill="none" stroke="#1c2630" strokeWidth={3.7} />
      <Ellipse rx={5.5} ry={9.5} fill="none" stroke="#fff" strokeWidth={2.6} />
      {l ? (
        <>
          <Defs>
            <ClipPath id={id}>
              <Ellipse rx={6.9} ry={10.9} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${id})`}>
            <Path d={l.area} fill={color} />
            <Path d={l.edge} fill="none" stroke="#1c2630" strokeWidth={3.7} strokeLinecap="round" />
            <Path d={l.edge} fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" />
          </G>
        </>
      ) : null}
    </G>
  );
}

/** bocca con un filo di luce bianca; felice ha i due dentini (fessure del colore della scocca) */
function Mouth({ m, color, uid }: { m: Face; color: string; uid: string }) {
  if (m === 'happy') {
    const id = uid + 'tm';
    return (
      <G>
        <Path d={MOUTH} fill="none" stroke="#fff" strokeWidth={2.6} strokeLinejoin="round" opacity={0.22} />
        <Defs>
          <ClipPath id={id}>
            <Path d={MOUTH} />
          </ClipPath>
        </Defs>
        <Path d={MOUTH} fill="#fff" stroke="#fff" strokeWidth={0.8} strokeLinejoin="round" />
        <G clipPath={`url(#${id})`}>
          <Rect x={-2.55} y={-2} width={1.1} height={10} rx={0.55} fill={color} />
          <Rect x={1.45} y={-2} width={1.1} height={10} rx={0.55} fill={color} />
        </G>
      </G>
    );
  }
  if (m === 'surprised')
    return (
      <G>
        <Ellipse rx={2.4} ry={3.2} fill="none" stroke="#fff" strokeWidth={1.8} opacity={0.22} />
        <Ellipse rx={2.4} ry={3.2} fill="#fff" />
      </G>
    );
  const d = m === 'curious' ? 'M -5 0.5 Q -2.5 4.2 0 1 Q 2.5 4.2 5 0.5' : 'M -4.5 3 Q 0 -1.2 4.5 3';
  return (
    <G>
      <Path d={d} fill="none" stroke="#fff" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" opacity={0.2} />
      <Path d={d} fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </G>
  );
}

/** corpo senza faccia: la faccia sta in un livello a parte, così le palpebre si animano */
function Body({ color, uid }: { color: string; uid: string }) {
  return (
    <G transform="rotate(-8 100 104)" strokeLinejoin="round" strokeLinecap="round">
      <Path d={BOLT} fill={color} />
      <Path d="M 106 10 L 104 24 L 111 24 L 103 46 L 99 46 L 104 30 L 100 30 Z" opacity={0.18} />
      <Path d="M 101 29 L 106 10" stroke="#fff" strokeWidth={1.4} opacity={0.7} />
      <Path d={BOLT} fill="none" stroke="#2b1418" strokeWidth={1.8} />
      <Path d={TAIL} fill={color} />
      <Path d="M 100 163 Q 105 166 108 161 Q 104 171 100 180 Z" opacity={0.18} />
      <Path d={TAIL} fill="none" stroke="#2b1418" strokeWidth={1.8} />
      <Path d={BODY} fill={color} />
      <Defs>
        <ClipPath id={uid + 'bc'}>
          <Path d={BODY} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${uid}bc)`}>
        <Path d="M 118 40 Q 125 100 118 170 L 140 170 L 140 40 Z" opacity={0.15} />
        <Path d="M 60 144 Q 100 156 140 136 L 140 170 L 60 170 Z" opacity={0.14} />
        <Path d="M 60 40 L 140 40 L 140 52 Q 100 62 60 56 Z" fill="#fff" opacity={0.18} />
      </G>
      <Path d="M 70 132 L 70 70 Q 70 50 86 47" fill="none" stroke="#fff" strokeWidth={3} opacity={0.75} />
      <Path d="M 70 142 L 70 138" fill="none" stroke="#fff" strokeWidth={3} opacity={0.75} />
      <Path d="M 131 120 L 131 136" fill="none" stroke="#fff" strokeWidth={1.6} opacity={0.4} />
      <Path d={BODY} fill="none" stroke="#2b1418" strokeWidth={1.8} />
      <Circle cx={77} cy={55} r={4.2} fill="#2f6bff" stroke="#2b1418" strokeWidth={1.5} />
      <Circle cx={77} cy={55} r={2} fill="#123a9c" />
      <Circle cx={75.8} cy={53.8} r={1} fill="#fff" />
      {/* cornice dello schermo attorno alla faccia */}
      <Circle cx={100} cy={96.6} r={12.75} fill="none" stroke="#fff" strokeOpacity={0.22} strokeWidth={0.7} />
      <Circle cx={100} cy={96} r={12.75} fill="none" stroke="#2b1418" strokeOpacity={0.32} strokeWidth={0.8} />
    </G>
  );
}

const VB = '36 4 128 192';

export function Roto({ size = 34, mood = 'happy', color: color0, still }: { size?: number; mood?: RotoMood; color?: string; still?: boolean }) {
  // il colore di Roto segue la scocca scelta in Impostazioni (si può forzare con color)
  const sc = useScocca();
  const color = color0 ?? sc.roto;
  // id unici: sul sito più Roto nella stessa pagina non devono condividere i ritagli
  const uid = 'rr' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const fl = useRef(new Animated.Value(0)).current;
  const bl = useRef(new Animated.Value(1)).current;
  // cambio di espressione: gli occhi «saltano» (come nell'avatar originale)
  const pop = useRef(new Animated.Value(1)).current;
  const firstMood = useRef(true);
  useEffect(() => {
    if (firstMood.current) {
      firstMood.current = false;
      return;
    }
    pop.setValue(0.55);
    Animated.timing(pop, { toValue: 1, duration: 320, easing: Easing.bezier(0.3, 1.7, 0.5, 1), useNativeDriver: true }).start();
  }, [mood, pop]);
  const off = useFxPaused();
  useEffect(() => {
    if (still || off) return;
    // galleggia (4,2 s) e sbatte le palpebre (ogni 4,6 s)
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(fl, { toValue: 1, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(fl, { toValue: 0, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const b = Animated.loop(
      Animated.sequence([
        Animated.delay(4140),
        Animated.timing(bl, { toValue: 0.08, duration: 92, useNativeDriver: true }),
        Animated.timing(bl, { toValue: 1, duration: 92, useNativeDriver: true }),
        Animated.delay(276),
      ]),
    );
    a.start();
    if (mood !== 'sleep') b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [fl, bl, still, mood, off]);
  const h = size;
  const w = (size * 128) / 192;
  // il centro degli occhi è a y=96 del disegno (4..196): da lì si chiudono le palpebre
  // perno del battito delle palpebre: la riga degli occhi, misurata dal centro del riquadro
  // (le trasformazioni girano attorno al centro: misurarla dall'alto faceva cadere la faccia in fondo)
  const eyeY = ((96 - 4) / 192) * h - h / 2;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }} accessibilityLabel="Roto-Rolè, l'assistente" accessibilityRole="image">
      <Animated.View style={{ width: w, height: h, transform: [{ translateY: fl.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.04] }) }] }}>
        <Svg width={w} height={h} viewBox={VB}>
          <Body color={color} uid={uid} />
        </Svg>
        <Animated.View
          style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, transform: [{ translateY: eyeY }, { scaleY: bl }, { scale: pop }, { translateY: -eyeY }] }}
        >
          <Svg width={w} height={h} viewBox={VB}>
            <G transform="rotate(-8 100 104)">
              <G transform="translate(100 96)">
                {mood === 'sleep' ? (
                  <>
                    {[-21, 21].map((x) => (
                      <G key={x} transform={`translate(${x} 0) scale(1.5)`}>
                        <Path d="M -6 1 Q 0 5 6 1" fill="none" stroke="#4fe9ff" strokeWidth={6} strokeLinecap="round" opacity={0.18} />
                        <Path d="M -6 1 Q 0 5 6 1" fill="none" stroke="#1c2630" strokeWidth={3.7} strokeLinecap="round" />
                        <Path d="M -6 1 Q 0 5 6 1" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" />
                      </G>
                    ))}
                    <G transform="translate(0 19) scale(1.5)">
                      <Ellipse rx={1.6} ry={1.9} fill="#fff" />
                    </G>
                  </>
                ) : (
                  <G>
                    <G transform={`translate(${EYES[mood].l[0]} ${EYES[mood].l[1]}) scale(${EYES[mood].l[2]})`}>
                      <Eye m={mood} side={-1} color={color} uid={uid} />
                    </G>
                    <G transform={`translate(${EYES[mood].r[0]} ${EYES[mood].r[1]}) scale(${EYES[mood].r[2]})`}>
                      <Eye m={mood} side={1} color={color} uid={uid} />
                    </G>
                    <G transform={`translate(0 ${EYES[mood].my}) scale(1.5)`}>
                      <Mouth m={mood} color={color} uid={uid} />
                    </G>
                  </G>
                )}
              </G>
            </G>
          </Svg>
        </Animated.View>
      </Animated.View>
      {/* ombra a terra (bozza: si stringe mentre Roto sale) */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: (size - w) / 2,
          top: 0,
          width: w,
          height: h,
          opacity: still ? 1 : fl.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }),
          transform: [{ scaleX: still ? 1 : fl.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] }) }],
        }}
      >
        <Svg width={w} height={h} viewBox={VB}>
          <Ellipse cx={100} cy={190} rx={30} ry={5} fill="#000" fillOpacity={0.12} />
          <Ellipse cx={100} cy={190} rx={22} ry={3.2} fill="#000" fillOpacity={0.08} />
        </Svg>
      </Animated.View>
    </View>
  );
}
