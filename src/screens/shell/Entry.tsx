// Ingressi delle app (Concept, Tappe 12–13): ogni app copre lo schermo con il suo oggetto, poi si apre.
// Tempi e fotogrammi presi dalle bozze E3, rallentati ×1,7. Si disegnano sopra l'app (che appare a metà effetto).
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, ClipPath, Defs, Path, Polygon, Rect as SvgRect } from 'react-native-svg';
import { F } from '../../ui/theme';
import { bz, IN_OUT, kf, EASE_OUT_CSS, CSS_EASE, EASE_IN } from '../../ui/fx/kf';
import type { EntryFx } from './apps';
import type { Rect } from './ShellCtx';
import { Avatar } from '../trainer/PhotoEditor';
import type { Photo } from '../../core/trainer';

/** durata di ogni ingresso (ms della bozza) e quando compare l'app sotto (--ap) */
export const FX_TIME: Record<EntryFx, { total: number; ap: number; ad: number }> = {
  ball: { total: 1300, ap: 300, ad: 820 },
  crt: { total: 1300, ap: 60, ad: 1060 },
  // l'app compare quando lo sfondo comincia a ritirarsi (52%), non dopo: prima si vedeva l'Hub in mezzo
  dex: { total: 1750, ap: 900, ad: 1270 },
  battle: { total: 1460, ap: 520, ad: 880 },
  trainer: { total: 1750, ap: 900, ad: 1270 },
  zip: { total: 1300, ap: 60, ad: 800 },
  radio: { total: 1300, ap: 60, ad: 920 },
  page: { total: 1300, ap: 300, ad: 1080 },
  fade: { total: 260, ap: 0, ad: 0 },
  // bozza NC1 (Note di campo): copertina che si alza, matita che scrive, il foglio vola via
  notebook: { total: 1300, ap: 900, ad: 1000 },
  // bozza E6 (Master): il tavolo sale, i dadi rotolano, il tavolo si apre in due
  table: { total: 1700, ap: 1400, ad: 1450 },
  // bozza E6 (Master): il mazzo di ritratti entra a ventaglio, si richiude, si allarga a coprire, si apre
  cards: { total: 1700, ap: 1430, ad: 1450 },
};

export interface EntryInfo {
  boxCount: number;
  trainerName: string;
  trainerPhoto?: Photo;
  trainerAvatar?: number;
  lobby: string;
  ruleTitles: string[];
  /** sotto-titolo del Tavolo: «SESSIONE 8 · 5 GIOCATORI» */
  table?: string;
  /** le prime carte del mazzo degli NPC (nome e colore del ruolo; ??? se segreti) */
  npcs?: () => { n: string; c: string }[] | undefined;
}

/** valore attuale di `t` per i pezzi che non si possono animare sul thread nativo (tratti SVG, testo a macchina) */
function useTick(t: Animated.Value) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const id = t.addListener(({ value }) => {
      last = value;
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          setV(last);
        });
    });
    return () => {
      t.removeListener(id);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [t]);
  return v;
}
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const prog = (v: number, a: number, b: number, e?: (x: number) => number) => {
  const p = clamp01((v - a) / (b - a));
  return e ? e(p) : p;
};

/** righe orizzontali (scanline) in un solo tracciato: leggero anche su telefoni lenti */
function Lines({ w, h, gap, color, width = 1 }: { w: number; h: number; gap: number; color: string; width?: number }) {
  const n = Math.ceil(h / gap);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={Array.from({ length: n }, (_, i) => `M0 ${i * gap + width / 2}H${w}`).join(' ')} stroke={color} strokeWidth={width} />
    </Svg>
  );
}
function Grid({ w, h, gap, color }: { w: number; h: number; gap: number; color: string }) {
  const d = [...Array.from({ length: Math.ceil(h / gap) }, (_, i) => `M0 ${i * gap + 0.5}H${w}`), ...Array.from({ length: Math.ceil(w / gap) }, (_, i) => `M${i * gap + 0.5} 0V${h}`)].join(' ');
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={d} stroke={color} strokeWidth={1} />
    </Svg>
  );
}

type P = { t: Animated.Value; W: number; A: number; from: Rect; color: string; info: EntryInfo };
const T = (fx: EntryFx) => FX_TIME[fx].total;

/* ---------- Squadra · la Poké Ball cattura ---------- */
function Ball({ t, W, A }: P) {
  const N = T('ball');
  const h = A / 2;
  const cx = W / 2;
  const cy = A / 2;
  const k = Math.hypot(W, A) / 860;
  const halfE = bz(0.6, 0, 0.3, 1);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.18 }, { rotate: kf(t, N, [[0, 0], [0.26, 0], [0.33, -6], [0.41, 6], [0.48, -3], [0.54, 0], [1, 0]], { ease: IN_OUT, deg: true }) }] }]}>
        <Animated.View style={[st.half, { top: 0, height: h, borderBottomWidth: 7, transform: [{ translateY: kf(t, N, [[0, -h], [0.2, 0], [0.6, 0], [1, -1.1 * h]], { ease: halfE }) }] }]}>
          <LinearGradient colors={['#F2735A', '#D8402B', '#A92D1B']} locations={[0, 0.55, 1]} start={{ x: 0.25, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[st.half, { bottom: 0, height: h, borderTopWidth: 7, transform: [{ translateY: kf(t, N, [[0, h], [0.2, 0], [0.6, 0], [1, 1.1 * h]], { ease: halfE }) }] }]}>
          <LinearGradient colors={['#FFFFFF', '#D5E2E8']} locations={[0.4, 1]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        {/* pulsante che lampeggia giallo tre volte: catturato */}
        <Animated.View
          style={[
            st.ballK,
            {
              left: cx - 38,
              top: cy - 38,
              opacity: kf(t, N, [[0, 1], [0.58, 1], [0.64, 0], [1, 0]]),
              transform: [{ scale: kf(t, N, [[0, 0], [0.16, 0], [0.24, 1.18], [0.28, 1], [0.58, 1], [0.64, 1.4], [1, 1.4]], { ease: CSS_EASE }) }],
            },
          ]}
        >
          <Animated.View style={[st.fill, { borderRadius: 38, backgroundColor: '#FFE58A', opacity: kf(t, N, [[0.28, 0], [0.36, 1], [0.4, 0], [0.44, 1], [0.48, 0], [0.53, 1], [0.58, 1], [0.64, 0]]) }]} />
        </Animated.View>
        <Animated.View
          style={{
            position: 'absolute',
            left: cx - 70,
            top: cy - 70,
            width: 140,
            height: 140,
            borderRadius: 70,
            backgroundColor: 'rgba(255,229,138,0.45)',
            opacity: kf(t, N, [[0.28, 0], [0.36, 1], [0.4, 0], [0.44, 1], [0.48, 0], [0.53, 1], [0.58, 1], [0.64, 0]]),
          }}
        />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          left: cx - 20,
          top: cy - 20,
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: '#FFFFFF',
          opacity: kf(t, N, [[0, 0], [0.57, 0], [0.6, 1], [0.76, 0.95], [1, 0]], { ease: EASE_OUT_CSS }),
          transform: [{ scale: kf(t, N, [[0, 0], [0.57, 0], [0.6, 1], [0.76, 22 * k], [1, 24 * k]], { ease: EASE_OUT_CSS }) }],
        }}
      />
    </View>
  );
}

/* ---------- Box · il PC di Bill si accende ---------- */
function Crt({ t, W, A, info }: P) {
  const N = T('crt');
  const sx = W / 390;
  const e = bz(0.2, 0.8, 0.2, 1);
  const lines = ['PC DI BILL · SISTEMA BOX', '> Apro il Box…', '> ' + (info.boxCount === 1 ? '1 Pokémon nel Box' : info.boxCount + ' Pokémon nel Box')];
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#05090C', opacity: kf(t, N, [[0, 1], [0.72, 1], [0.74, 0.45], [0.76, 1], [0.79, 0.7], [0.82, 1], [1, 0]]) }]} pointerEvents="none">
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [{ scaleX: kf(t, N, [[0, 0], [0.16, 1], [1, 1]], { ease: e }) }, { scaleY: kf(t, N, [[0, 0.004], [0.16, 0.004], [0.32, 1], [1, 1]], { ease: e }) }],
          },
        ]}
      >
        <LinearGradient colors={['#2E3A82', '#121A3A']} start={{ x: 0.5, y: 0.3 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ position: 'absolute', left: 36 * sx, right: 36 * sx, top: A * (270 / 760) }}>
          {lines.map((l, i) => (
            <Animated.Text key={i} style={[st.crtT, { opacity: kf(t, N, [[0, 0], [(470 + i * 120) / N, 0], [(471 + i * 120) / N, 1], [1, 1]]) }]}>
              {l}
            </Animated.Text>
          ))}
          <View style={st.crtBar}>
            <Animated.View style={[st.crtFill, { transform: [{ scaleX: kf(t, N, [[0, 0], [760 / N, 0], [1060 / N, 1], [1, 1]], { ease: IN_OUT }) }] }]} />
          </View>
        </View>
        {/* lampo dello schermo che si accende */}
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: kf(t, N, [[0, 0.75], [0.16, 0.75], [0.32, 0.3], [0.4, 0], [1, 0]], { ease: e }) }]} />
      </Animated.View>
      <Lines w={W} h={A} gap={3} color="rgba(0,0,0,0.25)" />
    </Animated.View>
  );
}

/* ---------- Pokédex e Allenatore · avvio app con stemma, griglia e scansione ---------- */
function Spot({ t, W, A, from, color, info, kind }: P & { kind: 'dex' | 'trainer' }) {
  const N = T(kind);
  const v = useTick(t);
  const sy = A / 760;
  const ex = W / 2;
  const ey = 320 * sy;
  const fx = from.x + from.w / 2;
  const fy = from.y + from.h / 2;
  const R = Math.hypot(Math.max(fx, W - fx), Math.max(fy, A - fy)) * 1.05;
  const emE = bz(0.5, 0, 0.25, 1);
  const name = info.trainerName || 'Allenatore';
  const typed = name.slice(0, Math.round(name.length * prog(v, 0.22, 0.4)));
  const c1 = prog(v, 0.14, 0.42, bz(0.5, 0, 0.3, 1));
  const em = (
    <Svg width={140} height={140} viewBox="0 0 140 140">
      {kind === 'dex' ? (
        <>
          <Circle cx={70} cy={70} r={58} fill="none" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" strokeDasharray={`${364.4} ${364.4}`} strokeDashoffset={364.4 * (1 - c1)} transform="rotate(-90 70 70)" />
          <Path d={`M12 70 H${12 + 38 * prog(v, 0.3, 0.42, EASE_OUT_CSS)} M128 70 H${128 - 38 * prog(v, 0.3, 0.42, EASE_OUT_CSS)}`} stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" />
          <Circle cx={70} cy={70} r={18} fill="none" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" strokeDasharray="113.1 113.1" strokeDashoffset={113.1 * (1 - prog(v, 0.34, 0.44, EASE_OUT_CSS))} transform="rotate(-90 70 70)" />
          <Circle cx={70} cy={70} r={7 * Math.min(1.15, bz(0.3, 1.8, 0.5, 1)(prog(v, 0.42, 0.48)))} fill="#FFFFFF" />
        </>
      ) : (
        <>
          <Circle cx={70} cy={70} r={62} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth={7} />
          <Circle cx={70} cy={70} r={62} fill="none" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" strokeDasharray="389.6 389.6" strokeDashoffset={389.6 * (1 - c1)} transform="rotate(-90 70 70)" />
        </>
      )}
    </Svg>
  );
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: kf(t, N, [[0, 1], [0.6, 1], [0.7, 0], [1, 0]]) }]} pointerEvents="none">
      {/* lo sfondo nasce dalla tessera come un cerchio, poi si ritira tutto verso l'alto: nell'app non c'è la
          fascia colorata della pagina di prova della bozza, quindi non ne resta un pezzo in cima */}
      <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden', transform: [{ translateY: kf(t, N, [[0, 0], [0.52, 0], [0.68, -(A + 40 * sy)], [1, -(A + 40 * sy)]], { ease: bz(0.55, 0, 0.25, 1) }) }] }]}>
        <Animated.View
          style={{ position: 'absolute', left: fx - R, top: fy - R, width: R * 2, height: R * 2, borderRadius: R, backgroundColor: color, transform: [{ scale: kf(t, N, [[0, 0], [0.16, 1], [1, 1]], { ease: bz(0.55, 0, 0.25, 1) }) }] }}
        />
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: kf(t, N, [[0, 0], [0.16, 0], [0.17, 1]]) }]}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
          <LinearGradient colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']} start={{ x: 0.5, y: 0.25 }} end={{ x: 0.5, y: 0.75 }} style={StyleSheet.absoluteFill} />
          <Lines w={W} h={A} gap={4} color="rgba(0,0,0,0.06)" />
        </Animated.View>
        {kind === 'dex' ? (
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: kf(t, N, [[0, 0], [0.12, 0], [0.26, 1], [0.52, 1], [0.62, 0], [1, 0]]), transform: [{ scale: kf(t, N, [[0, 1.2], [0.12, 1.2], [0.26, 1], [1, 1]]) }] }]}>
            <Grid w={W} h={A} gap={38} color="rgba(255,255,255,0.14)" />
          </Animated.View>
        ) : null}
      </Animated.View>
      {[
        { a: 0.16, b: 0.17, c: 0.3, s: 2.8, o: 0.9 },
        { a: 0.5, b: 0.51, c: 0.66, s: 3.4, o: 1 },
      ].map((p, i) => (
        <Animated.View
          key={i}
          style={[
            st.ping,
            {
              left: ex - 70,
              top: ey - 70,
              opacity: kf(t, N, [[0, 0], [p.a, 0], [p.b, p.o], [p.c, 0], [1, 0]], { ease: EASE_OUT_CSS }),
              transform: [{ scale: kf(t, N, [[0, 1], [p.a, 1], [p.c, p.s], [1, p.s]], { ease: EASE_OUT_CSS }) }],
            },
          ]}
        />
      ))}
      {/* lo stemma arriva dalla tessera, pulsa e vola nella testata */}
      <Animated.View
        style={{
          position: 'absolute',
          left: ex - 70,
          top: ey - 70,
          width: 140,
          height: 140,
          // lo stemma sale insieme allo sfondo e sparisce (nell'app non c'è una testata dove posarlo)
          opacity: kf(t, N, [[0, 0], [0.03, 1], [0.6, 1], [0.66, 0], [1, 0]]),
          transform: [
            { translateX: kf(t, N, [[0, fx - ex], [0.18, 0], [1, 0]], { ease: emE }) },
            { translateY: kf(t, N, [[0, fy - ey], [0.18, 0], [0.52, 0], [0.68, -(A * 0.75)], [1, -(A * 0.75)]], { ease: bz(0.55, 0, 0.25, 1) }) },
            { scale: kf(t, N, [[0, 0.3], [0.18, 1], [0.48, 1], [0.51, 1.12], [0.54, 1], [0.68, 0.6], [1, 0.6]], { ease: emE }) },
          ],
        }}
      >
        {kind === 'trainer' ? (
          <Animated.View style={{ position: 'absolute', left: 14, top: 14, opacity: kf(t, N, [[0, 0], [0.16, 0], [0.24, 1], [1, 1]], { ease: EASE_OUT_CSS }) }}>
            <Avatar photo={info.trainerPhoto} avatar={info.trainerAvatar} size={112} />
            <Animated.View style={[st.fill, { borderRadius: 56, backgroundColor: '#FFFFFF', opacity: kf(t, N, [[0, 0.8], [0.16, 0.8], [0.42, 0], [0.45, 0.7], [0.5, 0], [1, 0]]) }]} />
          </Animated.View>
        ) : null}
        {em}
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 418 * sy,
          alignItems: 'center',
          gap: 8,
          opacity: kf(t, N, [[0, 0], [0.22, 0], [0.3, 1], [0.46, 1], [0.54, 0], [1, 0]], { ease: CSS_EASE }),
          transform: [{ translateY: kf(t, N, [[0, 14], [0.22, 14], [0.3, 0], [0.46, 0], [0.54, -10], [1, -10]], { ease: CSS_EASE }) }],
        }}
      >
        <Text style={st.spTitle} numberOfLines={1}>
          {kind === 'dex' ? 'Pokédex' : typed || ' '}
        </Text>
        <Text style={st.spSub}>{kind === 'dex' ? 'SINCRONIZZAZIONE DATI' : 'CARICAMENTO PROFILO'}</Text>
        <View style={st.spBar}>
          <Animated.View style={[st.spFill, { transform: [{ scaleX: kf(t, N, [[0, 0], [0.26, 0], [0.48, 1], [1, 1]], { ease: IN_OUT }) }] }]} />
        </View>
      </Animated.View>
      {kind === 'dex' ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: -60,
            height: 60,
            opacity: kf(t, N, [[0, 1], [0.48, 1], [0.5, 0], [1, 0]]),
            transform: [{ translateY: kf(t, N, [[0, 0], [0.18, 0], [0.48, A + 60], [1, A + 60]], { ease: bz(0.45, 0, 0.55, 1) }) }],
          }}
        >
          <LinearGradient colors={['rgba(223,247,255,0)', 'rgba(223,247,255,0.5)', '#FFFFFF']} locations={[0, 0.85, 1]} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : (
        <Animated.View
          style={{
            position: 'absolute',
            left: -260,
            top: -300,
            width: 220,
            height: A + 600,
            transform: [{ translateX: kf(t, N, [[0, 0], [0.46, 0], [0.62, W + 520], [1, W + 520]], { ease: IN_OUT }) }, { rotate: '25deg' }],
          }}
        >
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,150,210,0.4)', 'rgba(150,235,255,0.55)', 'rgba(255,240,150,0.4)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: kf(t, N, [[0, 0], [0.49, 0], [0.51, 0.45], [0.6, 0], [1, 0]]) }]} />
    </Animated.View>
  );
}

/* ---------- Incontri · la tendina della sfida ---------- */
function Battle({ t, W, A }: P) {
  const N = T('battle');
  const bh = A / 8;
  const e = bz(0.6, 0, 0.3, 1);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: kf(t, N, [[0, 0], [0.04, 0.95], [0.08, 0], [0.12, 0.95], [0.16, 0], [1, 0]], { dur: 1300 }) }]} />
      {Array.from({ length: 8 }, (_, i) => {
        const s = i % 2 ? -1 : 1;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: i * bh - (i ? 1 : 0),
              height: bh + 1,
              backgroundColor: '#13202A',
              transform: [{ translateX: kf(t, N, [[0, -1.01 * W * s], [0.16, -1.01 * W * s], [0.38, 0], [0.64, 0], [1, 1.01 * W * s]], { dur: 1300, delay: i * 22, ease: e }) }],
            }}
          />
        );
      })}
      <Animated.View
        style={{
          position: 'absolute',
          left: W / 2 - 55,
          top: A / 2 - 55,
          width: 110,
          height: 110,
          opacity: kf(t, N, [[0, 0], [0.36, 0], [0.44, 1], [0.6, 1], [0.68, 0], [1, 0]], { dur: 1300 }),
          transform: [
            { scale: kf(t, N, [[0, 0], [0.36, 0], [0.44, 1.1], [0.6, 1], [0.68, 1.6], [1, 1.6]], { dur: 1300, ease: bz(0.3, 0.7, 0.3, 1) }) },
            { rotate: kf(t, N, [[0, 0], [0.36, 0], [0.44, 90], [0.6, 400], [0.68, 420], [1, 420]], { dur: 1300, ease: bz(0.3, 0.7, 0.3, 1), deg: true }) },
          ],
        }}
      >
        <Svg width={110} height={110} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={1.6}>
          <Circle cx={12} cy={12} r={10} />
          <Path d="M2 12h7 M15 12h7" />
          <Circle cx={12} cy={12} r={3} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/* ---------- Zaino · la cerniera si apre ---------- */
function Zip({ t, W, A }: P) {
  const N = T('zip');
  const sy = A / 760;
  const v = useTick(t);
  // bozza E3 (zl/zr/zt): il cursore scende e dietro di lui la cerniera si apre a V (i due lembi restano
  // attaccati sotto il cursore); arrivato in fondo, i lembi scivolano via di lato. Come il clip-path della bozza.
  const p = prog(v, 0.12, 0.58, bz(0.42, 0, 0.58, 1));
  const ys = Math.min(A * 0.98, 730 * sy * p);
  const top = (W / 2) * (1 - 0.92 * p);
  const teeth = (x1: number, y1: number, x2: number, y2: number, side: 1 | -1) => {
    // dentini lungo il bordo aperto del lembo
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.floor(len / 10);
    const ux = (x2 - x1) / (len || 1);
    const uy = (y2 - y1) / (len || 1);
    let d = '';
    for (let i = 0; i < n; i++) {
      const cx = x1 + ux * (i * 10 + 5);
      const cy = y1 + uy * (i * 10 + 5);
      d += `M${cx} ${cy} L${cx - uy * 7 * side} ${cy + ux * 7 * side} `;
    }
    return d;
  };
  const flap = (side: 1 | -1, bg: string) => {
    // side 1 = sinistro (0..W/2), -1 = destro
    const edgeX = W / 2;
    const tx = side === 1 ? top : W - top;
    const pts = side === 1 ? `0,0 ${tx},0 ${edgeX},${ys} ${edgeX},${A} 0,${A}` : `${W},0 ${tx},0 ${edgeX},${ys} ${edgeX},${A} ${W},${A}`;
    const id = 'zf' + (side === 1 ? 'l' : 'r');
    return (
      <Animated.View
        key={id}
        style={[StyleSheet.absoluteFill, { transform: [{ translateX: kf(t, N, [[0, 0], [0.58, 0], [1, -1.02 * (W / 2 + 20) * side]], { ease: IN_OUT }) }] }]}
      >
        <Svg width={W} height={A} style={StyleSheet.absoluteFill}>
          <Defs>
            <ClipPath id={id}>
              <Polygon points={pts} />
            </ClipPath>
          </Defs>
          <Polygon points={pts} fill={bg} />
          <Path
            clipPath={`url(#${id})`}
            d={Array.from({ length: Math.ceil((W + A) / 12) }, (_, i) => (side === 1 ? `M${i * 12 - A} ${A} L${i * 12} 0` : `M${i * 12} ${A} L${i * 12 - A} 0`)).join(' ')}
            stroke="rgba(0,0,0,0.07)"
            strokeWidth={6}
          />
          {/* dentini: sul bordo aperto sopra il cursore, chiusi sotto */}
          <Path d={teeth(edgeX, ys, tx, 0, side)} stroke="#E9D7A8" strokeWidth={4} />
          <Path d={Array.from({ length: Math.max(0, Math.ceil((A - ys) / 10)) }, (_, i) => `M${edgeX} ${ys + i * 10 + 5} H${edgeX - 7 * side}`).join(' ')} stroke={side === 1 ? '#E9D7A8' : '#6B4A0A'} strokeWidth={5} />
        </Svg>
      </Animated.View>
    );
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {flap(1, '#B07A12')}
      {flap(-1, '#A36F0E')}
      <Animated.View
        style={{
          position: 'absolute',
          left: W / 2 - 14,
          top: -8,
          width: 28,
          height: 48,
          borderRadius: 12,
          borderBottomLeftRadius: 14,
          borderBottomRightRadius: 14,
          borderWidth: 3,
          borderColor: '#13202A',
          overflow: 'hidden',
          transformOrigin: '50% 0%',
          opacity: kf(t, N, [[0, 1], [0.58, 1], [0.66, 0], [1, 0]]),
          transform: [
            { translateY: kf(t, N, [[0, 0], [0.12, 0], [0.58, 730 * sy], [1, 730 * sy]], { ease: IN_OUT }) },
            { rotate: kf(t, N, [[0, 0], [0.04, 10], [0.08, -8], [0.12, 0], [1, 0]], { ease: IN_OUT, deg: true }) },
          ],
        }}
      >
        <LinearGradient colors={['#F5E7C2', '#CDB57A']} style={StyleSheet.absoluteFill} />
        <View style={{ position: 'absolute', left: 7, top: 22, width: 8, height: 12, borderRadius: 4, borderWidth: 2, borderColor: '#13202A' }} />
      </Animated.View>
    </View>
  );
}

/* ---------- Lobby · il segnale si aggancia ---------- */
function Radio({ t, W, A, info }: P) {
  const N = T('radio');
  const sy = A / 760;
  const ox = W / 2;
  const oy = 70 * sy;
  const R = Math.hypot(Math.max(ox, W - ox), Math.max(oy, A - oy)) * 1.05;
  const switched = kf(t, N, [[0, 0], [0.56, 0], [0.5601, 1], [1, 1]]);
  // bozza E3: clip-path circle che si stringe verso l'antenna; il contenuto resta fermo (scala inversa)
  const sc = kf(t, N, [[0, 1], [0.62, 1], [1, 0.002]], { ease: bz(0.6, 0, 0.4, 1) });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: ox - R,
        top: oy - R,
        width: R * 2,
        height: R * 2,
        borderRadius: R,
        overflow: 'hidden',
        // negli ultimi istanti si dissolve: dove il ritaglio tondo non tiene non resta un rettangolino
        opacity: kf(t, N, [[0, 1], [0.86, 1], [0.97, 0], [1, 0]]),
        transform: [{ scale: sc }],
      }}
    >
      <Animated.View style={{ position: 'absolute', left: R - ox, top: R - oy, width: W, height: A, transformOrigin: ox + 'px ' + oy + 'px', transform: [{ scale: Animated.divide(1, sc) }] }}>
        <LinearGradient colors={['#13A3C9', '#0B6F8F', '#08536B']} locations={[0, 0.6, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        {[0, 120, 240, 360, 480].map((d) => (
          <Animated.View
            key={d}
            style={[
              st.ring,
              {
                left: ox - 40,
                top: oy - 40,
                opacity: kf(t, N, [[0, 1], [1, 0]], { dur: 700, delay: d, ease: bz(0.2, 0.8, 0.2, 1) }),
                transform: [{ scale: kf(t, N, [[0, 0.2], [1, 10]], { dur: 700, delay: d, ease: bz(0.2, 0.8, 0.2, 1) }) }],
              },
            ]}
          />
        ))}
        <Svg width={40} height={70} viewBox="0 0 40 70" style={{ position: 'absolute', left: ox - 20, top: 62 * sy }}>
          <Path d="M20 10 V66 M8 66 H32 M20 30 L10 66 M20 30 L30 66" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" />
        </Svg>
        <Animated.View
          style={[
            st.led,
            { left: ox - 8, top: 62 * sy, opacity: kf(t, N, [[0, 1], ...Array.from({ length: 10 }, (_, i) => [((i + 1) * 120) / N, i % 2 ? 1 : 0.3] as [number, number]), [1, 1]]) },
          ]}
        />
        <View style={{ position: 'absolute', left: 0, right: 0, top: 400 * sy, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 6 }}>
          {[14, 22, 30, 38].map((h, i) => (
            <Animated.View
              key={h}
              style={{
                width: 12,
                height: h,
                borderRadius: 3,
                backgroundColor: '#FFFFFF',
                transformOrigin: '50% 100%',
                opacity: kf(t, N, [[0, 0.25], [1, 1]], { dur: 160, delay: 200 + i * 130, ease: EASE_OUT_CSS }),
                transform: [{ scaleY: kf(t, N, [[0, 0.6], [1, 1]], { dur: 160, delay: 200 + i * 130, ease: EASE_OUT_CSS }) }],
              }}
            />
          ))}
        </View>
        <Animated.Text style={[st.radioT, { top: 460 * sy, opacity: kf(t, N, [[0, 1], [0.56, 1], [0.5601, 0], [1, 0]]) }]}>CONNESSIONE ALLA LOBBY…</Animated.Text>
        <Animated.Text style={[st.radioT, st.radioOk, { top: 460 * sy, opacity: switched }]} numberOfLines={1}>
          {info.lobby}
        </Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

/* ---------- Regole · le pagine del manuale si sfogliano ---------- */
function Page({ t, W, A, info }: P) {
  const N = T('page');
  const sx = W / 390;
  const sy = A / 760;
  const pages = [
    { d: 640, bg: '#F1EBDD', k: 'INDICE', h: 'Regole', rows: info.ruleTitles.slice(0, 6) },
    { d: 470, bg: '#F6F1E6', k: 'CAPITOLO 2', h: 'La lotta', rows: info.ruleTitles.slice(6, 12) },
    { d: 320, bg: '#FBF8F1', k: 'MANUALE', h: 'Pokérole', rows: info.ruleTitles.slice(12, 18) },
  ];
  const turn = bz(0.5, 0, 0.4, 1);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: kf(t, N, [[0, W], [0.2, 0], [1, 0]], { ease: bz(0.2, 0.8, 0.2, 1) }) }] }]}>
      {pages.map((p) => (
        <Animated.View
          key={p.k}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: p.bg,
              backfaceVisibility: 'hidden',
              transformOrigin: '0% 50%',
              opacity: kf(t, N, [[0, 1], [0.85, 1], [1, 0]], { dur: 520, delay: p.d }),
              transform: [{ perspective: 1200 }, { rotateY: kf(t, N, [[0, 0], [0.85, -105], [1, -115]], { dur: 520, delay: p.d, ease: turn, deg: true }) }],
            },
          ]}
        >
          <Lines w={W} h={A} gap={28} color="#E3DCCB" />
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 14, backgroundColor: '#E3DCCB' }} />
          <View style={{ position: 'absolute', left: 34 * sx, right: 34 * sx, top: 46 * sy }}>
            <Text style={st.pgK}>{p.k}</Text>
            <Text style={st.pgH}>{p.h}</Text>
            {p.rows.map((r, i) => (
              <Text key={i} style={st.pgR} numberOfLines={1}>
                {r}
              </Text>
            ))}
          </View>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: kf(t, N, [[0, 0], [0.85, 1], [1, 1]], { dur: 520, delay: p.d }) }]}>
            <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </Animated.View>
      ))}
    </Animated.View>
  );
}

/* ---------- dissolvenza (animazioni ridotte, Note di campo) ---------- */
/* ---------- Tavolo (Master) · il tavolo sale, i dadi rotolano, si apre in due ---------- */
const DICE: { x: number; y: number; dl: number; r: number; dx: number }[] = [
  { x: 60, y: 330, dl: 260, r: 380, dx: 120 },
  { x: 180, y: 300, dl: 340, r: 420, dx: 60 },
  { x: 260, y: 380, dl: 420, r: 300, dx: -40 },
];
function Table({ t, W, A, info }: P) {
  const N = T('table');
  const sx = W / 390;
  const sy = A / 760;
  const top = bz(0.2, 0.8, 0.2, 1);
  const door = bz(0.6, 0, 0.3, 1);
  const die = bz(0.2, 0.9, 0.3, 1.1);
  // i numeri dei dadi cambiano a ogni apertura
  const faces = useRef(DICE.map(() => 1 + Math.floor(Math.random() * 6))).current;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: kf(t, N, [[0, 1], [0.74, 1], [0.82, 0], [1, 0]]),
            transform: [{ translateY: kf(t, N, [[0, A], [0.22, 0], [1, 0]], { ease: top }) }, { scale: kf(t, N, [[0, 1], [0.74, 1], [0.82, 1.06], [1, 1.06]], { ease: top }) }],
          },
        ]}
      >
        {/* legno con le venature e il panno verde */}
        <LinearGradient colors={['#8A5A30', '#5A3519']} start={{ x: 0.5, y: 0.3 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
          {Array.from({ length: Math.ceil(W / 22) }, (_, i) => (
            <View key={i} style={{ width: 3, marginRight: 19, backgroundColor: 'rgba(0,0,0,0.08)' }} />
          ))}
        </View>
        <View style={[st.felt, { left: 24 * sx, right: 24 * sx, top: 150 * sy, bottom: 150 * sy }]} />
        <Animated.Text style={[st.tvTitle, { top: 200 * sy, opacity: kf(t, N, [[0, 0], [420 / N, 0], [421 / N, 1], [1, 1]]) }]}>Tavolo</Animated.Text>
        <Animated.Text style={[st.tvSub, { top: 240 * sy, opacity: kf(t, N, [[0, 0], [420 / N, 0], [421 / N, 1], [1, 1]]) }]}>{info.table || 'IL GRUPPO'}</Animated.Text>
        {DICE.map((d, i) => {
          const o = { delay: d.dl, dur: 760, ease: die };
          return (
            <Animated.View
              key={i}
              style={[
                st.die,
                {
                  left: d.x * sx,
                  top: d.y * sy,
                  opacity: kf(t, N, [[0, 0], [0.2, 1], [1, 1]], { delay: d.dl, dur: 760 }),
                  transform: [
                    { translateX: kf(t, N, [[0, -2 * d.dx * sx], [0.7, 0], [1, 0]], o) },
                    { translateY: kf(t, N, [[0, -260 * sy], [0.7, 8], [1, 0]], o) },
                    { rotate: kf(t, N, [[0, -d.r], [0.7, 6], [1, 0]], { ...o, deg: true }) },
                    { scale: kf(t, N, [[0, 0.6], [0.7, 1], [1, 1]], o) },
                  ],
                },
              ]}
            >
              <Text style={st.dieT}>{faces[i]}</Text>
            </Animated.View>
          );
        })}
      </Animated.View>
      {/* le due metà del tavolo si chiudono e si riaprono sull'app */}
      <Animated.View style={[st.door, { left: 0, width: W / 2, transform: [{ translateX: kf(t, N, [[0, -W / 2 - 2], [0.66, -W / 2 - 2], [0.76, 0], [0.9, -W / 2 - 2], [1, -W / 2 - 2]], { ease: door }) }] }]} />
      <Animated.View style={[st.door, { right: 0, width: W / 2, transform: [{ translateX: kf(t, N, [[0, W / 2 + 2], [0.66, W / 2 + 2], [0.76, 0], [0.9, W / 2 + 2], [1, W / 2 + 2]], { ease: door }) }] }]} />
    </View>
  );
}

/* ---------- NPC (Master) · il mazzo di ritratti a ventaglio ---------- */
const FAN = [
  { r: -14, x: -39 },
  { r: -5, x: -13 },
  { r: 5, x: 13 },
  { r: 14, x: 39 },
];
const CARD0 = [
  { n: '???', c: '#2E7D4F' },
  { n: '???', c: '#D8402B' },
  { n: '???', c: '#B07A12' },
  { n: '???', c: '#13202A' },
];
function Cards({ t, W, A, info }: P) {
  const N = T('cards');
  const sx = W / 390;
  const sy = A / 760;
  const cw = 180 * sx;
  const ch = 250 * sx;
  const cx = (W - cw) / 2;
  const cy = 250 * sy;
  const got = info.npcs?.();
  const deck = (got?.length ? got : CARD0).slice(0, 4);
  while (deck.length < 4) deck.push(CARD0[deck.length]);
  const inE = bz(0.2, 0.9, 0.3, 1.1);
  const cvE = bz(0.6, 0, 0.3, 1);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: kf(t, N, [[0, 1], [0.8, 1], [0.92, 0], [1, 0]]) }]} pointerEvents="none">
      {/* sfondo viola che sale dal basso */}
      <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden', transform: [{ translateY: kf(t, N, [[0, A], [0.18, 0], [1, 0]], { ease: bz(0.55, 0, 0.25, 1) }) }] }]}>
        <LinearGradient colors={['#9A6FD6', '#7A4FB5', '#4F2F82']} locations={[0, 0.55, 1]} start={{ x: 0.5, y: 0.35 }} end={{ x: 0.5, y: 1.1 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {deck.map((d, i) => {
        const o = { delay: i * 110, dur: 1300, ease: inE };
        return (
          <Animated.View
            key={i}
            style={[
              st.npCard,
              {
                left: cx,
                top: cy,
                width: cw,
                height: ch,
                backgroundColor: d.c,
                opacity: kf(t, N, [[0, 0], [0.25, 1], [1, 1]], o),
                transform: [
                  // ruota attorno a un punto sotto la carta (transform-origin 50% 120%)
                  { translateY: ch * 0.7 },
                  { translateX: kf(t, N, [[0, 0], [0.25, FAN[i].x * sx], [0.55, FAN[i].x * sx], [0.7, 0], [1, 0]], o) },
                  { translateY: kf(t, N, [[0, 500 * sy], [0.25, 0], [1, 0]], o) },
                  { rotate: kf(t, N, [[0, 0], [0.25, FAN[i].r], [0.55, FAN[i].r], [0.7, 0], [1, 0]], { ...o, deg: true }) },
                  { translateY: -ch * 0.7 },
                ],
              },
            ]}
          >
            <View style={[st.npFace, { height: 170 * sx }]}>
              <DrawnFace />
            </View>
            <Text style={st.npTag}>NPC</Text>
            <Text style={st.npName} numberOfLines={1}>
              {d.n}
            </Text>
          </Animated.View>
        );
      })}
      {/* la carta si allarga a coprire tutto, poi si apre sull'app */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: W,
          height: A,
          backgroundColor: '#7A4FB5',
          // angoli della carta (24 px quando è piccola)
          borderRadius: (24 * W) / cw,
          opacity: kf(t, N, [[0, 0], [0.62, 0], [0.63, 1], [0.84, 1], [1, 0]]),
          transform: [
            { translateX: kf(t, N, [[0, cx + cw / 2 - W / 2], [0.63, cx + cw / 2 - W / 2], [0.76, 0], [1, 0]], { ease: cvE }) },
            { translateY: kf(t, N, [[0, cy + ch / 2 - A / 2], [0.63, cy + ch / 2 - A / 2], [0.76, 0], [1, 0]], { ease: cvE }) },
            { scaleX: kf(t, N, [[0, cw / W], [0.63, cw / W], [0.76, 1], [1, 1]], { ease: cvE }) },
            { scaleY: kf(t, N, [[0, ch / A], [0.63, ch / A], [0.76, 1], [1, 1]], { ease: cvE }) },
          ],
        }}
      />
    </Animated.View>
  );
}
/** sagoma bianca della persona sulla carta (testa e spalle) */
function DrawnFace() {
  return (
    <View style={{ width: 70, height: 80, alignItems: 'center', opacity: 0.9 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF' }} />
      <View style={{ width: 64, height: 38, marginTop: 6, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: '#FFFFFF' }} />
    </View>
  );
}

function Fade({ t, color }: P) {
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: kf(t, T('fade'), [[0, 0.9], [1, 0]], { ease: EASE_IN }) }]} />;
}

export function EntryLayer(p: P & { fx: EntryFx }) {
  switch (p.fx) {
    case 'ball':
      return <Ball {...p} />;
    case 'crt':
      return <Crt {...p} />;
    case 'dex':
      return <Spot {...p} kind="dex" />;
    case 'trainer':
      return <Spot {...p} kind="trainer" />;
    case 'battle':
      return <Battle {...p} />;
    case 'zip':
      return <Zip {...p} />;
    case 'radio':
      return <Radio {...p} />;
    case 'page':
      return <Page {...p} />;
    case 'table':
      return <Table {...p} />;
    case 'cards':
      return <Cards {...p} />;
    case 'notebook':
      return <Notebook {...p} />;
    default:
      return <Fade {...p} />;
  }
}

/* ---------- Note di campo · bozza NC1: il quaderno si apre, la matita firma, il foglio vola via ---------- */
const MESI = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
function Notebook({ t, W, A, info }: P) {
  const N = T('notebook');
  const v = useTick(t);
  const sx = W / 390;
  const sy = A / 760;
  const cx = 195 * sx;
  const cy = 395 * sy;
  const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, A - cy)) * 1.05;
  const d = new Date();
  // come la bozza («26 NOV · SESSIONE 8»): la sessione se sei Master, altrimenti la lobby a cui sei collegato
  const tag = info.table ? info.table.split(' · ')[0] : info.lobby.startsWith('COLLEGATO · ') ? info.lobby.slice(12) : '';
  const date = d.getDate() + ' ' + MESI[d.getMonth()] + (tag ? ' · ' + tag : '');
  // testo «a macchina» a scatti (steps), firma e sottolineatura con il tratto che si disegna
  const typed = date.slice(0, Math.round(date.length * prog(v, 0.36, 0.46)));
  const ink = 100 * (1 - prog(v, 0.4, 0.62, bz(0.4, 0, 0.6, 1)));
  const ul = 100 * (1 - prog(v, 0.62, 0.68, EASE_OUT_CSS));
  const penX = [[0, -10], [0.36, -10], [0.4, 0], [0.46, 60], [0.52, 120], [0.58, 190], [0.62, 256], [0.66, 200], [0.69, 262], [0.76, 330], [1, 330]] as [number, number][];
  const penY = [[0, -40], [0.36, -40], [0.4, 0], [0.46, -8], [0.52, 4], [0.58, -6], [0.62, 0], [0.66, 30], [0.69, 28], [0.76, -60], [1, -60]] as [number, number][];
  const pe = bz(0.4, 0, 0.6, 1);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* il quaderno nasce dal centro come un cerchio (ncW) */}
      <Animated.View
        style={{ position: 'absolute', left: cx - R, top: cy - R, width: R * 2, height: R * 2, borderRadius: R, backgroundColor: '#C9477A', opacity: kf(t, N, [[0, 1], [0.16, 1], [0.17, 0], [1, 0]]), transform: [{ scale: kf(t, N, [[0, 0], [0.16, 1], [1, 1]], { ease: bz(0.55, 0, 0.25, 1) }) }] }}
      />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: kf(t, N, [[0, 0], [0.16, 0], [0.17, 1], [1, 1]]) }]}>
        {/* il foglio a righe (sotto la copertina): alla fine si alza, ruota e vola via verso l'alto */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: '#FBF8F1',
              overflow: 'hidden',
              transformOrigin: '0px 0px',
              transform: [
                { translateY: kf(t, N, [[0, 0], [0.7, 0], [0.74, -6 * sy], [1, -1.12 * A]], { ease: bz(0.55, 0, 0.3, 1) }) },
                { rotate: kf(t, N, [[0, 0], [0.7, 0], [0.74, -1.5], [1, -6]], { ease: bz(0.55, 0, 0.3, 1), deg: true }) },
              ],
            },
          ]}
        >
          {Array.from({ length: 14 }, (_, k) => (
            <Animated.View
              key={k}
              style={{ position: 'absolute', left: 0, right: 0, top: (196 + 34 * k) * sy, height: 1.5, backgroundColor: '#DCD3BE', transformOrigin: '0% 50%', transform: [{ scaleX: kf(t, N, [[0, 0], [1, 1]], { dur: 260, delay: 520 + 25 * k, ease: EASE_OUT_CSS }) }] }}
            />
          ))}
          <View style={{ position: 'absolute', left: 52 * sx, top: 0, bottom: 0, width: 2, backgroundColor: '#EFB4B0' }} />
          <Text style={[st.ncDate, { left: 68 * sx, top: 150 * sy }]} numberOfLines={1}>
            {typed}
          </Text>
          <Svg width={300} height={80} viewBox="0 0 300 80" style={{ position: 'absolute', left: 62 * sx, top: 196 * sy, overflow: 'visible' }}>
            <Path
              d="M6 52 C14 20, 30 18, 26 48 C24 60, 40 58, 46 40 C50 30, 58 30, 58 44 C58 56, 70 56, 74 40 C78 26, 90 28, 88 46 C86 58, 100 58, 106 40 M112 22 L112 56 M104 34 L124 34 C140 34, 138 56, 152 50 C164 44, 160 30, 170 34 C180 38, 176 56, 190 52 C204 48, 200 28, 214 30 C226 32, 222 56, 236 52 C250 48, 248 34, 262 36"
              fill="none"
              stroke="#2B3F8E"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={[452, 452]}
              strokeDashoffset={(ink / 100) * 452}
            />
            <Path d="M4 70 C80 64, 180 66, 268 62" fill="none" stroke="#C9477A" strokeWidth={4} strokeLinecap="round" strokeDasharray={[267, 267]} strokeDashoffset={(ul / 100) * 267} />
          </Svg>
          {/* la matita che scrive */}
          <Animated.View
            style={{
              position: 'absolute',
              left: 62 * sx,
              top: 166 * sy,
              width: 30,
              height: 84,
              opacity: kf(t, N, [[0, 0], [0.36, 0], [0.4, 1], [0.69, 1], [0.76, 0], [1, 0]], { ease: pe }),
              transform: [{ translateX: kf(t, N, penX, { ease: pe }) }, { translateY: kf(t, N, penY, { ease: pe }) }],
            }}
          >
            <Svg width={30} height={84} viewBox="0 0 30 84" style={{ transform: [{ rotate: '28deg' }], transformOrigin: '4px 80px' }}>
              <Path d="M9 4 h12 v58 l-6 14 l-6 -14 z" fill="#F2C81E" stroke="#13202A" strokeWidth={2.5} strokeLinejoin="round" />
              <Path d="M9 62 h12 l-6 14 z" fill="#F1D9B5" stroke="#13202A" strokeWidth={2.5} strokeLinejoin="round" />
              <Path d="M13 71 h4 l-2 5 z" fill="#13202A" />
              <SvgRect x={9} y={4} width={12} height={9} fill="#E06A8F" stroke="#13202A" strokeWidth={2.5} />
            </Svg>
          </Animated.View>
        </Animated.View>
        {/* la copertina si alza verso l'alto (cerniera in cima) e sparisce */}
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: '#C9477A',
              transformOrigin: '50% 0%',
              backfaceVisibility: 'hidden',
              opacity: kf(t, N, [[0, 1], [0.42, 1], [0.43, 0], [1, 0]]),
              transform: [{ perspective: 1400 }, { rotateX: kf(t, N, [[0, 0], [0.28, 0], [0.42, 100], [1, 100]], { ease: bz(0.55, 0, 0.35, 1), deg: true }) }],
            },
          ]}
        >
          <View style={[StyleSheet.absoluteFill, { borderBottomWidth: 10, borderColor: 'rgba(0,0,0,0.08)' }]} />
          <Text style={[st.ncBrand, { left: 22 * sx, top: 22 * sy }]}>POKÉROLE</Text>
          <View style={[st.ncLabel, { left: 70 * sx, right: 70 * sx, top: 230 * sy }]}>
            <Text style={st.ncLabelK} numberOfLines={1}>
              {'N° 1 · ' + (info.trainerName || 'ALLENATORE').toUpperCase()}
            </Text>
            <Text style={st.ncLabelT} numberOfLines={1} adjustsFontSizeToFit>
              Note di campo
            </Text>
            <View style={{ height: 2, marginTop: 10, marginHorizontal: 18, backgroundColor: '#DCD3BE' }} />
            <View style={{ height: 2, marginTop: 9, marginHorizontal: 34, backgroundColor: '#DCD3BE' }} />
          </View>
          {/* l'elastico si sfila di lato */}
          <Animated.View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              right: 46 * sx,
              width: 16,
              backgroundColor: '#13202A',
              opacity: kf(t, N, [[0, 1], [0.18, 1], [0.28, 0], [1, 0]], { ease: bz(0.6, 0, 0.4, 1) }),
              transform: [{ translateX: kf(t, N, [[0, 0], [0.18, 0], [0.28, 90], [1, 90]], { ease: bz(0.6, 0, 0.4, 1) }) }, { skewX: kf(t, N, [[0, 0], [0.18, 0], [0.28, -8], [1, -8]], { ease: bz(0.6, 0, 0.4, 1), deg: true }) }],
            }}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** l'app sotto: compare a --ap, il contenuto entra a --ad (scivola su e si ingrandisce un poco) */
export function useAppReveal(t: Animated.Value, fx: EntryFx) {
  const ref = useRef<{ op: Animated.AnimatedInterpolation<number>; ty: Animated.AnimatedInterpolation<number>; sc: Animated.AnimatedInterpolation<number> } | null>(null);
  const key = fx;
  const k = useRef('');
  if (!ref.current || k.current !== key) {
    k.current = key;
    const { total: N, ap, ad } = FX_TIME[fx];
    const e = bz(0.2, 0.9, 0.3, 1.15);
    ref.current = {
      op: kf(t, N, [[0, 0], [ap / N, 0], [Math.min(1, (ap + 1) / N), 1], [1, 1]]),
      ty: kf(t, N, [[0, 18], [ad / N, 18], [Math.min(1, (ad + 380) / N), 0], [1, 0]], { ease: e }),
      sc: kf(t, N, [[0, 0.96], [ad / N, 0.96], [Math.min(1, (ad + 380) / N), 1], [1, 1]], { ease: e }),
    };
  }
  return ref.current;
}

const st = StyleSheet.create({
  ncDate: { position: 'absolute', fontFamily: F.mono, fontSize: 11, letterSpacing: 1.1, color: '#8A7F66' },
  ncBrand: { position: 'absolute', fontFamily: F.mono, fontSize: 10, letterSpacing: 1.4, color: 'rgba(255,255,255,0.75)' },
  ncLabel: { position: 'absolute', paddingVertical: 18, paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#FBF8F1', borderBottomWidth: 6, borderBottomColor: 'rgba(0,0,0,0.12)', alignItems: 'stretch' },
  ncLabelK: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.6, color: '#8A7F66', textAlign: 'center' },
  ncLabelT: { fontFamily: F.display, fontSize: 30, color: '#13202A', textAlign: 'center', marginTop: 4 },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  half: { position: 'absolute', left: 0, right: 0, overflow: 'hidden', borderColor: '#13202A' },
  ballK: { position: 'absolute', width: 76, height: 76, borderRadius: 38, backgroundColor: '#FFFFFF', borderWidth: 7, borderColor: '#13202A', overflow: 'hidden' },
  crtT: { fontFamily: F.mono, fontSize: 13, lineHeight: 25, color: '#C9CDFF', textShadowColor: 'rgba(184,188,255,0.7)', textShadowRadius: 8 },
  crtBar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)', marginTop: 14, overflow: 'hidden' },
  crtFill: { height: '100%', borderRadius: 4, backgroundColor: '#C9CDFF', transformOrigin: '0% 50%' },
  ping: { position: 'absolute', width: 140, height: 140, borderRadius: 70, borderWidth: 4, borderColor: '#FFFFFF' },
  spTitle: { fontFamily: F.display, fontSize: 28, color: '#FFFFFF' },
  spSub: { fontFamily: F.mono, fontSize: 10.5, letterSpacing: 1.2, color: 'rgba(255,255,255,0.9)' },
  spBar: { width: 150, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  spFill: { height: '100%', borderRadius: 3, backgroundColor: '#FFFFFF', transformOrigin: '0% 50%' },
  ring: { position: 'absolute', width: 80, height: 80, borderRadius: 40, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' },
  led: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: '#FFFFFF', shadowColor: '#7FE3FF', shadowOpacity: 1, shadowRadius: 7 },
  radioT: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: F.mono, fontSize: 12, letterSpacing: 1, color: '#FFFFFF' },
  radioOk: { color: '#3FD483', textShadowColor: '#3FD483', textShadowRadius: 8 },
  felt: { position: 'absolute', borderRadius: 26, backgroundColor: '#1F6B4E', borderWidth: 6, borderColor: '#18553E' },
  tvTitle: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: F.display, fontSize: 30, color: '#F6E7C8' },
  tvSub: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: F.mono, fontSize: 11, letterSpacing: 1.5, color: '#CFE8DA' },
  die: { position: 'absolute', width: 58, height: 58, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  dieT: { fontFamily: F.display, fontSize: 30, color: '#13202A' },
  npCard: { position: 'absolute', borderRadius: 24, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 15, shadowOffset: { width: 0, height: 14 }, elevation: 8 },
  npFace: { position: 'absolute', left: 14, right: 14, top: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  npTag: { position: 'absolute', left: 16, bottom: 44, fontFamily: F.mono, fontSize: 9, letterSpacing: 1.1, color: 'rgba(255,255,255,0.75)' },
  npName: { position: 'absolute', left: 16, right: 12, bottom: 18, fontFamily: F.display, fontSize: 20, color: '#FFFFFF' },
  door: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#5A3519' },
  pgK: { fontFamily: F.mono, fontSize: 10.5, color: '#8A7F66' },
  pgH: { fontFamily: F.display, fontSize: 30, color: '#4D5C67', marginTop: 4, marginBottom: 6 },
  pgR: { fontFamily: F.body, fontSize: 15, lineHeight: 28, color: '#6F6650' },
});
