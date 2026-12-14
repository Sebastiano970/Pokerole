// Pezzi comuni delle animazioni degli eventi (bozze V1 allenamento, V2 evoluzione, V4 scambio):
// cornice 390×844 scalata sullo schermo, fotogrammi ripetuti, scheda finale e suoni con la musica dell'evoluzione.
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { EVOLUTION_CUE, play, playCry, prefetchCries, type Sound, SOUNDS } from '../../audio/sound';
import { TYPE_COLORS, TYPE_IT } from '../../core/constants';
import { F } from '../theme';
import { kf, SLOW, type Ease, type Frames } from './kf';

export const W = 390;
export const H = 844;

/** cornice a tutto schermo: la scena della bozza (390×844) scalata per stare nello schermo */
export function EventFrame({ visible, bg, onClose, children }: { visible: boolean; bg: string; onClose: () => void; children: React.ReactNode }) {
  const win = useWindowDimensions();
  const sc = Math.min(win.width / W, win.height / H);
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: W, height: H, transform: [{ scale: sc }], overflow: 'hidden' }}>{children}</View>
      </View>
    </Modal>
  );
}

/**
 * Un'animazione CSS ripetuta (`n` volte, ognuna di `dur` ms, dopo `delay`) come fotogrammi di un solo valore `t`.
 * `ease` è la curva di ogni tratto (come animation-timing-function).
 */
export function rep(t: Animated.Value, total: number, frames: Frames, o: { dur: number; delay?: number; n: number; ease?: Ease }) {
  const all: Frames = [];
  const span = o.dur * o.n;
  for (let i = 0; i < o.n; i++) {
    const fr = [...frames].sort((a, b) => a[0] - b[0]);
    // ogni giro riparte dal primo fotogramma: un attimo prima si tiene l'ultimo
    fr.forEach(([p, v], k) => {
      let x = (i + p) / o.n;
      if (k === 0 && i > 0) x += 1e-4 / o.n;
      all.push([x, v]);
    });
  }
  return kf(t, total, all, { dur: span, delay: o.delay ?? 0, ease: o.ease });
}

/** fotogrammi a scatti (steps/step-end): ogni valore tiene fino al fotogramma dopo */
export function steps(t: Animated.Value, total: number, frames: Frames, o: { dur: number; delay?: number }) {
  const all: Frames = [];
  frames.forEach(([p, v], k) => {
    if (k > 0) all.push([p - 1e-4, frames[k - 1][1]]);
    all.push([p, v]);
  });
  return kf(t, total, all, { dur: o.dur, delay: o.delay ?? 0 });
}

/** rotazione: da numero a gradi */
export const deg = (x: Animated.AnimatedInterpolation<number>) => x.interpolate({ inputRange: [-3600, 3600], outputRange: ['-3600deg', '3600deg'] });

/** fa partire il valore `t` (0→1) in total×1,7 ms */
export function useTimeline(total: number, on: boolean) {
  const t = useRef(new Animated.Value(0)).current;
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    if (!on) return;
    t.setValue(0);
    anim.current = Animated.timing(t, { toValue: 1, duration: total * SLOW, useNativeDriver: true, easing: (x) => x });
    anim.current.start();
    return () => anim.current?.stop();
  }, [t, total, on]);
  /** salta alla fine */
  const end = () => {
    anim.current?.stop();
    t.setValue(1);
  };
  return { t, end };
}

/**
 * Suoni di un evento, coi tempi delle bozze (s, ×1,7):
 * - `sfx`: effetti e versi (numero del Pokédex) nel momento giusto;
 * - musica dell'evoluzione da `musicFrom` fino a `stop`: parte in modo da arrivare a `stop` col tratto della bozza;
 * - trombe da `fanfare`, poi il tema in ripetizione finché la scena resta aperta.
 */
export interface EventAudio {
  sfx?: [number, keyof typeof SOUNDS | number][];
  music?: { from: number; stop: number; vol?: number };
  fanfare?: { at: number; vol?: number };
}
export function useEventAudio(plan: EventAudio, on: boolean) {
  const live = useRef<Sound[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ended = useRef(false);
  const api = useMemo(() => {
    const add = (s: Sound) => live.current.push(s);
    const at = (ms: number, f: () => void) => timers.current.push(setTimeout(f, Math.max(0, ms)));
    const clear = () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    const stopAll = (fade = 300) => {
      clear();
      live.current.forEach((s) => s.stop(fade));
      live.current = [];
    };
    const fanfareNow = (vol: number) => {
      const f = play(SOUNDS.evolution, { startAt: EVOLUTION_CUE.fanfare, volume: vol });
      add(f);
      // finite le trombe riparte il tema, senza stacchi, finché si chiude
      at((EVOLUTION_CUE.end - EVOLUTION_CUE.fanfare) * 1000, () => {
        f.stop(120);
        add(play(SOUNDS.evolutionLoop, { loop: true, volume: vol }));
      });
    };
    return {
      start: () => {
        stopAll(0);
        ended.current = false;
        prefetchCries((plan.sfx ?? []).map(([, k]) => (typeof k === 'number' ? k : null)));
        (plan.sfx ?? []).forEach(([s, k]) => at(s * 1000 * SLOW, () => add(typeof k === 'number' ? playCry(k) : play(SOUNDS[k], { volume: 0.85 }))));
        const m = plan.music;
        if (m) {
          // la bozza suona il brano da `from` per `stop` secondi: qui il tratto è lo stesso, allineato alla fine
          const stopMs = m.stop * 1000 * SLOW;
          let mus: Sound | null = null;
          at(stopMs - m.stop * 1000, () => {
            mus = play(SOUNDS.evolution, { startAt: m.from, volume: m.vol ?? 0.85 });
            add(mus);
          });
          at(stopMs, () => mus?.stop(80));
        }
        const fa = plan.fanfare;
        if (fa) at(fa.at * 1000 * SLOW, () => fanfareNow(fa.vol ?? 0.85));
      },
      /** salta alla fine: niente più effetti, solo le trombe (se non sono già partite) e il tema */
      skip: () => {
        if (ended.current) return;
        ended.current = true;
        stopAll(150);
        if (plan.fanfare) fanfareNow(plan.fanfare.vol ?? 0.85);
      },
      stopAll,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!on) return;
    api.start();
    return () => api.stopAll(250);
  }, [on, api]);
  return api;
}

/* ---------- scheda finale (bianca, in basso) ---------- */

export function EventCard({ v, children }: { v: Animated.AnimatedInterpolation<number>; children: React.ReactNode }) {
  return <Animated.View style={[ek.card, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>{children}</Animated.View>;
}

export function Chip({ label, dark, bg, fg }: { label: string; dark?: boolean; bg?: string; fg?: string }) {
  return (
    <View style={[ek.chip, { backgroundColor: bg ?? (dark ? '#13202A' : '#EEF5F8') }]}>
      <Text style={[ek.chipT, { color: fg ?? (dark ? '#FFFFFF' : '#13202A') }]}>{label}</Text>
    </View>
  );
}

export function TypeChip({ t }: { t: string }) {
  const tc = TYPE_COLORS[t] ?? ['#8A99A3', '#FFFFFF'];
  return <Chip label={TYPE_IT[t] ?? t} bg={tc[0]} fg={tc[1]} />;
}

/** i due pulsanti della scheda: secondario (se c'è) e «Continua» */
export function CardBtns({ second, onSecond, onMain, main = 'Continua' }: { second?: string; onSecond?: () => void; onMain: () => void; main?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
      {second && onSecond ? (
        <Pressable onPress={onSecond} style={({ pressed }) => [ek.btn, { flex: 1, backgroundColor: 'rgba(19,32,42,.08)', transform: [{ scale: pressed ? 0.97 : 1 }] }]} accessibilityRole="button">
          <Text style={[ek.btnT, { color: '#13202A', fontSize: 14 }]}>{second}</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={onMain} style={({ pressed }) => [ek.btn, { flex: 1.4, backgroundColor: '#13202A', transform: [{ scale: pressed ? 0.97 : 1 }] }]} accessibilityRole="button">
        <Text style={[ek.btnT, { color: '#FFFFFF' }]}>{main}</Text>
      </Pressable>
    </View>
  );
}

/** quattro tinte del Pokémon (scura → chiara) per i pixel dello scambio, dal colore del tipo */
export function monTints(type: string | undefined): [string, string, string, string] {
  const base = (type && TYPE_COLORS[type]?.[0]) || '#8A99A3';
  return [mixHex(base, '#000000', 0.22), base, mixHex(base, '#FFFFFF', 0.6), mixHex(base, '#FFFFFF', 0.85)];
}
function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => {
    const x = parseInt(h.replace('#', ''), 16);
    return [(x >> 16) & 255, (x >> 8) & 255, x & 255];
  };
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

export const ek = StyleSheet.create({
  ab: { position: 'absolute' },
  card: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: '#FFFFFF', borderRadius: 26, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, zIndex: 9 },
  h: { fontFamily: F.display, fontSize: 22, lineHeight: 25, color: '#13202A' },
  mono: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.2 },
  p: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17.5, color: '#4D5C67' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { height: 30, paddingHorizontal: 11, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginRight: 6, marginBottom: 6 },
  chipT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  btn: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 15 },
});
