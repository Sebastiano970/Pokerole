// Accensione C5 «Punto-tipi» (Concept, Tappa 4): il dispositivo si accende, le sfere dei 18 tipi girano attorno a «Pokérole»,
// zoom dentro lo schermo, tutto si raccoglie in un punto di luce e da lì si accende l'Hub come un vecchio televisore.
// A ogni avvio (non al ritorno dal background); «1 al giorno» o «Mai» in Impostazioni. Un tocco su «Salta» va allo zoom.
import { TallgrassLogo } from '../../ui/Brand';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useScocca, useSettings } from '../../state/store';
import { KEYS, write } from '../../state/storage';
import { F, SHELL } from '../../ui/theme';
import { bz, CSS_EASE, EASE_IN, EASE_OUT_CSS, type Frames } from '../../ui/fx/kf';

const TOTAL = 7150;
const ZOOM = 4000;
const OS = 5850;
const TC = [
  '#A8A77A',
  '#EE8130',
  '#6390F0',
  '#F7D02C',
  '#7AC74C',
  '#96D9D6',
  '#C22E28',
  '#A33EA1',
  '#E2BF65',
  '#A98FF3',
  '#F95587',
  '#A6B91A',
  '#B6A136',
  '#735797',
  '#6F35FC',
  '#705746',
  '#B7B7CE',
  '#D685AD',
];

/** dove si raccoglie il punto di luce (frazione dell'altezza): lo stesso punto da cui si riaccende l'Hub, così il fascio è uno solo.
 *  Il dispositivo ha le proporzioni 390×844; lo zoom avviene attorno al punto, che resta fermo al 42% dello schermo */
export function dotFrac(W: number, H: number) {
  const tall = W / H < 390 / 844;
  const DH = tall ? (W * 844) / 390 : H;
  return (H / 2 - 0.08 * DH) / H;
}

const today = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

/** fotogrammi in millisecondi assoluti dell'accensione */
function ms(t: Animated.Value, fr: Frames, ease?: (x: number) => number, deg?: boolean) {
  const inR: number[] = [];
  const out: number[] = [];
  const push = (x: number, v: number) => {
    if (inR.length && x < inR[inR.length - 1]) return;
    inR.push(x);
    out.push(v);
  };
  push(0, fr[0][1]);
  fr.forEach(([m, v], i) => {
    const p = fr[i - 1];
    if (p && ease && p[1] !== v) for (let k = 1; k < 8; k++) push((p[0] + ((m - p[0]) * k) / 8) / TOTAL, p[1] + (v - p[1]) * ease(k / 8));
    push(m / TOTAL, v);
  });
  push(1, out[out.length - 1]);
  if (deg) return t.interpolate({ inputRange: inR, outputRange: out.map((v) => v + 'deg'), extrapolate: 'clamp' });
  return t.interpolate({ inputRange: inR, outputRange: out, extrapolate: 'clamp' });
}

export function useBoot() {
  const { boot, bootDay, motionNow } = useSettings();
  const win = useWindowDimensions();
  const frac = dotFrac(win.width, win.height);
  const [active, setActive] = useState(() => motionNow === 'full' && boot !== 'never' && !(boot === 'daily' && bootDay === today()));
  const t = useRef(new Animated.Value(active ? 0 : 1)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const cur = useRef(0);
  useEffect(() => {
    const id = t.addListener(({ value }) => (cur.current = value));
    return () => t.removeListener(id);
  }, [t]);
  const finish = () => {
    write(KEYS.bootDay, today());
    setActive(false);
  };
  const go = (from: number) => {
    anim.current?.stop();
    t.setValue(from);
    anim.current = Animated.timing(t, { toValue: 1, duration: TOTAL * (1 - from), easing: Easing.linear, useNativeDriver: true });
    anim.current.start(({ finished }) => finished && finish());
  };
  useEffect(() => {
    if (active) go(0);
    return () => anim.current?.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // l'Hub si accende come un televisore: si apre da una riga e rimbalza un poco
  const root = useMemo(() => {
    const e = bz(0.2, 0.8, 0.2, 1);
    return {
      transformOrigin: '50% ' + (frac * 100).toFixed(2) + '%',
      transform: [
        {
          scaleX: ms(
            t,
            [
              [0, 0.01],
              [OS, 0.01],
              [OS + 220, 1],
              [TOTAL, 1],
            ],
            e,
          ),
        },
        {
          scaleY: ms(
            t,
            [
              [0, 0.004],
              [OS, 0.004],
              [OS + 220, 0.006],
              [OS + 550, 1.05],
              [OS + 720, 0.98],
              [OS + 1000, 1],
              [TOTAL, 1],
            ],
            e,
          ),
        },
      ],
    };
  }, [t, frac]);
  return {
    active,
    t,
    root,
    skip: () => go(Math.max(ZOOM / TOTAL, cur.current)),
    white: ms(t, [
      [0, 1],
      [OS, 0.9],
      [OS + 220, 0.75],
      [OS + 550, 0.3],
      [OS + 720, 0.08],
      [OS + 1000, 0],
    ]),
  };
}

export function BootLayer({ t, onSkip }: { t: Animated.Value; onSkip: () => void }) {
  const scocca = useScocca();
  // misure reali del livello (su Android la finestra può escludere le barre di sistema)
  const win = useWindowDimensions();
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const W = box?.w ?? win.width;
  const H = box?.h ?? win.height;
  const [phase, setPhase] = useState<'off' | 'boot' | 'zoom' | 'end'>('off');
  useEffect(() => {
    const id = t.addListener(({ value }) => {
      const m = value * TOTAL;
      setPhase(m < 700 ? 'off' : m < ZOOM ? 'boot' : m < OS ? 'zoom' : 'end');
    });
    return () => t.removeListener(id);
  }, [t]);
  // il dispositivo ha sempre le proporzioni di un telefono (390×844): sul telefono occupa la finestra, sul PC sta al centro
  const tall = W / H < 390 / 844;
  const DW = tall ? W : (H * 390) / 844;
  const DH = tall ? (W * 844) / 390 : H;
  const DX = (W - DW) / 2;
  const DY = (H - DH) / 2;
  // a fine zoom lo schermo copre tutta la finestra
  const Z = Math.max(W / DW, H / DH);
  // lo zoom avviene attorno al punto di luce: il punto resta fermo (al 42% dello schermo) e da lì si riaccende l'Hub
  const DOTY = H * dotFrac(W, H);
  const ZO = ((DH / 2 - 0.08 * DH) / DH) * 100;
  // tutto ciò che sta sullo schermo è centrato nello schermo interno (il guscio ha un bordo di 9 px), al 50% / 42% come nella bozza
  const SW = DW - 18;
  const SH = DH - 18;
  const cx = SW / 2;
  const cy = SH * 0.42;
  const r = Math.min(DW, DH) * 0.4;
  const zoomE = bz(0.65, 0, 0.25, 1);
  const shellCol = scocca.main;
  return (
    <View
      style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 50 }]}
      pointerEvents={phase === 'end' ? 'none' : 'auto'}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (w > 0 && h > 0 && (w !== box?.w || h !== box?.h)) setBox({ w, h });
      }}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: ms(t, [
              [0, 1],
              [OS, 1],
              [OS + 1, 0],
            ]),
          },
        ]}
      >
        <LinearGradient colors={['#2A3A45', '#0B141B']} start={{ x: 0.5, y: 0.2 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        {/* il dispositivo: guscio colorato, poi lo zoom dentro lo schermo */}
        <Animated.View
          style={{
            position: 'absolute',
            left: DX,
            top: DY,
            width: DW,
            height: DH,
            transformOrigin: '50% ' + ZO.toFixed(2) + '%',
            transform: [
              {
                scale: ms(
                  t,
                  [
                    [0, 0.78],
                    [ZOOM, 0.78],
                    [ZOOM + 1100, Z],
                  ],
                  zoomE,
                ),
              },
            ],
          }}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: 50,
                backgroundColor: shellCol,
                opacity: ms(
                  t,
                  [
                    [0, 1],
                    [ZOOM, 1],
                    [ZOOM + 1100, 0],
                  ],
                  zoomE,
                ),
              },
            ]}
          />
          {[
            { side: 'r', top: 150, h: 70 },
            { side: 'l', top: 130, h: 44 },
            { side: 'l', top: 186, h: 44 },
          ].map((b, i) => (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                top: (b.top / 844) * DH,
                height: b.h,
                width: 5,
                [b.side === 'r' ? 'right' : 'left']: -5,
                borderRadius: 4,
                backgroundColor: '#A92D1B',
                opacity: ms(
                  t,
                  [
                    [0, 1],
                    [ZOOM, 1],
                    [ZOOM + 350, 0],
                  ],
                  CSS_EASE,
                ),
              }}
            />
          ))}
          <Animated.View
            style={{
              position: 'absolute',
              left: 9,
              right: 9,
              top: 9,
              bottom: 9,
              borderRadius: 34,
              overflow: 'hidden',
              backgroundColor: '#000000',
              transform: [
                {
                  scaleX: ms(
                    t,
                    [
                      [0, 1],
                      [ZOOM, 1],
                      [ZOOM + 1100, DW / (DW - 18)],
                    ],
                    zoomE,
                  ),
                },
                {
                  scaleY: ms(
                    t,
                    [
                      [0, 1],
                      [ZOOM, 1],
                      [ZOOM + 1100, DH / (DH - 18)],
                    ],
                    zoomE,
                  ),
                },
              ],
            }}
          >
            <LinearGradient colors={['#1A2C38', '#0B141B']} start={{ x: 0.5, y: 0.3 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
            {/* le 18 sfere dei tipi entrano una alla volta, poi girano e si stringono al centro */}
            <Animated.View
              style={{
                position: 'absolute',
                left: cx,
                top: cy,
                width: 0,
                height: 0,
                transform: [
                  {
                    rotate: ms(
                      t,
                      [
                        [0, 0],
                        [2100, 0],
                        [5150, 240],
                        [5850, 720],
                      ],
                      bz(0.5, 0, 0.3, 1),
                      true,
                    ),
                  },
                  {
                    scale: ms(
                      t,
                      [
                        [0, 1],
                        [2100, 1],
                        [5150, 0.82],
                        [5850, 0],
                      ],
                      bz(0.6, 0, 0.9, 0.4),
                    ),
                  },
                ],
              }}
            >
              {TC.map((col, i) => {
                const ang = (i / 18) * Math.PI * 2 - Math.PI / 2;
                const d0 = 700 + i * 70;
                return (
                  <Animated.View
                    key={col}
                    style={{
                      position: 'absolute',
                      left: Math.cos(ang) * r - 13,
                      top: Math.sin(ang) * r - 13,
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: col,
                      shadowColor: col,
                      shadowOpacity: 1,
                      shadowRadius: 7,
                      opacity: ms(
                        t,
                        [
                          [0, 0],
                          [d0, 0],
                          [d0 + 450, 1],
                        ],
                        bz(0.2, 1.6, 0.4, 1),
                      ),
                      transform: [
                        {
                          scale: ms(
                            t,
                            [
                              [0, 0],
                              [d0, 0],
                              [d0 + 450, 1],
                            ],
                            bz(0.2, 1.6, 0.4, 1),
                          ),
                        },
                      ],
                    }}
                  />
                );
              })}
            </Animated.View>
            <Animated.View
              style={{
                position: 'absolute',
                left: cx - 75,
                top: cy - 75,
                width: 150,
                height: 150,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: ms(
                  t,
                  [
                    [0, 0],
                    [2600, 0],
                    [3100, 1],
                    [3600, 0.35],
                    [5150, 0.35],
                    [5570, 1],
                    [OS, 1],
                  ],
                  EASE_OUT_CSS,
                ),
                transform: [
                  {
                    scale: ms(
                      t,
                      [
                        [0, 0.2],
                        [2600, 0.2],
                        [3600, 1.3],
                        [5150, 1.3],
                        [5570, 0.4],
                        [OS, 0.12],
                      ],
                      EASE_IN,
                    ),
                  },
                ],
              }}
            >
              {/* una sola luce morbida (bozza: radial-gradient bianco → 35% a metà → trasparente al 70%) */}
              <Svg width={150} height={150}>
                <Defs>
                  <RadialGradient id="bootCore" cx="75" cy="75" r="75" gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
                    <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity="0.35" />
                    <Stop offset="0.7" stopColor="#FFFFFF" stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Circle cx={75} cy={75} r={75} fill="url(#bootCore)" />
              </Svg>
            </Animated.View>
            <Animated.View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: cy - 30,
                alignItems: 'center',
                opacity: ms(
                  t,
                  [
                    [0, 0],
                    [2800, 0],
                    [3500, 1],
                    [5150, 1],
                    [5450, 0],
                  ],
                  bz(0.2, 0.9, 0.3, 1),
                ),
                transform: [
                  {
                    translateY: ms(
                      t,
                      [
                        [0, 18],
                        [2800, 18],
                        [3500, 0],
                      ],
                      bz(0.2, 0.9, 0.3, 1),
                    ),
                  },
                  {
                    scale: ms(t, [
                      [0, 1],
                      [5150, 1],
                      [5450, 0.9],
                    ]),
                  },
                ],
              }}
            >
              <TallgrassLogo height={50} color="#DAFC22" />
            </Animated.View>
          </Animated.View>
        </Animated.View>
        {/* spento: nero, poi si accende */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: '#000000',
              opacity: ms(t, [
                [0, 1],
                [700, 1],
                [1050, 0],
              ]),
            },
          ]}
        />
      </Animated.View>
      {/* il punto di luce si allarga in una riga e la riga diventa lo schermo */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: W / 2 - 7,
          top: DOTY - 7,
          width: 14,
          height: 14,
          borderRadius: 7,
          backgroundColor: '#FFFFFF',
          shadowColor: '#BEF0FF',
          shadowOpacity: 0.9,
          shadowRadius: 18,
          opacity: ms(
            t,
            [
              [0, 0],
              [OS - 1, 0],
              [OS, 1],
              [OS + 350, 0],
            ],
            EASE_IN,
          ),
          transform: [
            {
              scaleX: ms(
                t,
                [
                  [0, 1],
                  [OS, 1],
                  [OS + 350, 14],
                ],
                EASE_IN,
              ),
            },
            {
              scaleY: ms(
                t,
                [
                  [0, 1],
                  [OS, 1],
                  [OS + 350, 0.3],
                ],
                EASE_IN,
              ),
            },
          ],
        }}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          width: W,
          top: DOTY - W / 2,
          height: W,
          opacity: ms(
            t,
            [
              [0, 0],
              [OS - 1, 0],
              [OS, 1],
              [OS + 275, 1],
              [OS + 660, 0.6],
              [OS + 1100, 0],
            ],
            EASE_OUT_CSS,
          ),
          transform: [
            {
              scaleX: ms(
                t,
                [
                  [0, 0.05],
                  [OS, 0.05],
                  [OS + 275, 1.3],
                  [TOTAL, 1.3],
                ],
                EASE_OUT_CSS,
              ),
            },
            {
              scaleY: ms(
                t,
                [
                  [0, 0.02],
                  [OS, 0.02],
                  [OS + 275, 0.03],
                  [OS + 660, 1.2 * (H / W)],
                  [TOTAL, 1.2 * (H / W)],
                ],
                EASE_OUT_CSS,
              ),
            },
          ],
        }}
      >
        {/* bagliore della bozza: radial-gradient(closest-side, bianco .95 → azzurrino .5 al 40% → trasparente al 75%) */}
        <Svg width={W} height={W}>
          <Defs>
            <RadialGradient id="bootGlow" cx={W / 2} cy={W / 2} r={W / 2} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
              <Stop offset="0.4" stopColor="#BEF0FF" stopOpacity="0.5" />
              <Stop offset="0.75" stopColor="#BEF0FF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={W / 2} cy={W / 2} r={W / 2} fill="url(#bootGlow)" />
        </Svg>
      </Animated.View>
      {phase === 'off' || phase === 'boot' ? (
        <Pressable onPress={onSkip} style={st.skip} accessibilityRole="button" accessibilityLabel="Salta l'accensione">
          <Text style={st.skipT}>{phase === 'off' ? 'ACCENSIONE…' : 'SALTA'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  core: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF' },
  skip: { position: 'absolute', alignSelf: 'center', bottom: 34, width: 140, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  skipT: { fontFamily: F.mono, fontSize: 11, letterSpacing: 1, color: '#E8F3F7' },
});
