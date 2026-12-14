// Recenti · «Ultimi posti»: un modo rapido per saltare da una scheda all'altra (Allenatore ↔ Charmander…)
// senza riaprire le app. Premi Recenti: l'app in cui sei resta lì sotto, si scurisce e arretra appena; dal basso
// sale una striscia di carte, una per app aperta, con il posto preciso dove l'hai lasciata (nome + pagina) e la
// sua foto. Tocca una carta: ci sei, esattamente dov'eri. Trascinala in alto (o ✕): la chiudi.
// Tocca fuori o di nuovo Recenti: torni dov'eri. La carta dell'app in cui sei è segnata «QUI».
// Animazioni ×1.7 con driver nativo; con «movimento ridotto» solo dissolvenze.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Image } from '../../ui/Img';
import { useColors, useSettings } from '../../state/store';
import { F } from '../../ui/theme';
import { appById, type AppId } from './apps';
import { AppIcon } from './AppFrame';
import { useShell } from './ShellCtx';
import { Roto } from '../../ui/Roto';

const K = 1.7;
const GAP = 12;

/** «Charmander\nScheda del Pokémon» → titolo e sottotitolo */
function split(place: string, id: AppId) {
  const [a, b] = (place || '').split('\n');
  const label = appById(id).label;
  if (!a) return { t: label, s: 'Schermata principale' };
  return b ? { t: a, s: b } : { t: a, s: a === label ? 'Schermata principale' : label };
}

/** anteprima disegnata quando non c'è la foto (sito, o app mai lasciata) */
function Drawn({ id }: { id: AppId }) {
  const c = useColors();
  const rows: number[] = id === 'team' || id === 'box' ? [34, 34, 34, 34, 34] : id === 'dex' ? [26, 80, 26, 26] : [24, 24, 24, 80];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: 9, gap: 6 }}>
      {rows.map((h, k) => (
        <View key={k} style={{ height: h, borderRadius: 9, backgroundColor: c.surface }} />
      ))}
    </View>
  );
}

function Card({ id, i, here, place, shot, w, h, show, onPick, onClose }: { id: AppId; i: number; here: boolean; place: string; shot?: string; w: number; h: number; show: Animated.Value; onPick: () => void; onClose: () => void }) {
  const a = appById(id);
  const { t, s } = split(place, id);
  const gone = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(gone, { toValue: 1, duration: 260 * K, easing: Easing.bezier(0.5, 0, 0.8, 0.4), useNativeDriver: true }).start(onClose);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  // trascina in alto per chiudere (solo verticale: lo scorrimento di lato resta alla striscia)
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.3,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => drag.setValue(Math.min(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy < -70 || g.vy < -0.8) closeRef.current();
          else Animated.spring(drag, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
        },
        onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [drag],
  );
  // entrata a cascata: ogni carta sale un attimo dopo la precedente
  const d = Math.min(i, 4) * 0.07;
  const inA = show.interpolate({ inputRange: [0, 0.35 + d, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' });
  const pressIn = () => Animated.timing(press, { toValue: 1, duration: 90 * K, useNativeDriver: true }).start();
  const pressOut = () => Animated.timing(press, { toValue: 0, duration: 160 * K, useNativeDriver: true }).start();
  return (
    <Animated.View
      style={{
        width: w,
        marginLeft: i ? GAP : 0,
        opacity: Animated.multiply(Animated.multiply(inA, gone.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })), drag.interpolate({ inputRange: [-h, 0], outputRange: [0.15, 1], extrapolate: 'clamp' })),
        transform: [
          { translateY: Animated.add(Animated.add(inA.interpolate({ inputRange: [0, 1], outputRange: [46, 0] }), gone.interpolate({ inputRange: [0, 1], outputRange: [0, -h] })), drag) },
          { scale: Animated.multiply(press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }), gone.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] })) },
        ],
      }}
    >
      <View {...pan.panHandlers} collapsable={false} style={[st.card, here && st.cardHere]}>
        <Pressable
          onPress={onPick}
          onPressIn={pressIn}
          onPressOut={pressOut}
          style={{ flex: 1 }}
          accessibilityRole="button"
          accessibilityLabel={(here ? 'Resta in ' : 'Vai a ') + a.label + ': ' + t + (s ? ', ' + s : '')}
        >
          <View style={[st.band, { backgroundColor: a.color }]}>
            <AppIcon id={id} size={16} />
            <Text style={st.bandT} numberOfLines={1}>
              {a.label}
            </Text>
          </View>
          <View style={st.where}>
            <Text style={st.t} numberOfLines={1}>
              {t}
            </Text>
            <Text style={st.s} numberOfLines={1}>
              {s.toUpperCase()}
            </Text>
          </View>
          <View style={[st.shot, { height: h }]}>
            {shot ? <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" /> : <Drawn id={id} />}
          </View>
          {here ? (
            <View style={st.here}>
              <Text style={st.hereT}>QUI</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable onPress={close} style={st.x} hitSlop={10} accessibilityRole="button" accessibilityLabel={'Chiudi ' + a.label}>
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round">
            <Path d="M6 6l12 12 M18 6L6 18" />
          </Svg>
        </Pressable>
      </View>
    </Animated.View>
  );
}

export function Recents({ places, shots }: { places: Record<string, string>; shots: Record<string, string> }) {
  const sh = useShell();
  const reduced = useSettings().motionNow !== 'full';
  const { width: W } = useWindowDimensions();
  const open = sh.recentsOpen;
  const list = sh.recents;
  const [shown, setShown] = useState(open);
  const show = useRef(new Animated.Value(0)).current;
  const scroller = useRef<{ scrollTo: (o: { x: number; animated?: boolean }) => void } | null>(null);
  const w = Math.round(Math.min(W * 0.4, 190));
  const h = Math.round(w * 1.18);
  // la carta dell'app in cui sei è sempre la prima: la striscia si apre già sulla seconda (dove torni di solito)
  const order = useMemo(() => (sh.cur ? [sh.cur, ...list.filter((x) => x !== sh.cur)] : list), [list, sh.cur]);
  useEffect(() => {
    if (open) {
      setShown(true);
      show.setValue(0);
      Animated.timing(show, { toValue: 1, duration: (reduced ? 160 : 360) * K, easing: Easing.bezier(0.2, 0.9, 0.3, 1), useNativeDriver: true }).start();
      requestAnimationFrame(() => scroller.current?.scrollTo({ x: 0, animated: false }));
    } else if (shown) {
      Animated.timing(show, { toValue: 0, duration: (reduced ? 120 : 200) * K, easing: Easing.bezier(0.5, 0, 0.75, 0.4), useNativeDriver: true }).start(() => setShown(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!shown) return null;
  const go = (id: AppId) => {
    if (id !== sh.cur) sh.resume(id);
    sh.setRecentsOpen(false);
  };
  const others = order.length - (sh.cur ? 1 : 0);
  return (
    <View style={[StyleSheet.absoluteFill, { bottom: sh.barH, zIndex: 30 }]} pointerEvents={open ? 'auto' : 'none'}>
      {/* l'app di sotto si scurisce: tocca fuori e torni dov'eri */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#060E14', opacity: show.interpolate({ inputRange: [0, 1], outputRange: [0, 0.62] }) }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => sh.setRecentsOpen(false)} accessibilityLabel="Chiudi i recenti" />
      </Animated.View>
      <Animated.View
        style={[
          st.panel,
          {
            opacity: show.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
            transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : 60, 0] }) }],
          },
        ]}
      >
        <View style={st.head}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.title}>Ultimi posti</Text>
            <Text style={st.sub} numberOfLines={1}>
              {others ? 'Tocca per tornarci · in alto per chiudere' : order.length ? 'Apri un’altra app e la ritrovi qui' : ' '}
            </Text>
          </View>
          {order.length > 1 ? (
            <Pressable onPress={() => sh.closeAll()} style={st.all} accessibilityRole="button" accessibilityLabel="Chiudi tutte le app">
              <Text style={st.allT}>Chiudi tutte</Text>
            </Pressable>
          ) : null}
        </View>
        {order.length ? (
          <Animated.ScrollView
            ref={scroller as never}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={w + GAP}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 34 }}
          >
            {order.map((id, i) => (
              <Card key={id} id={id} i={i} here={id === sh.cur} place={places[id] || ''} shot={shots[id]} w={w} h={h} show={show} onPick={() => go(id)} onClose={() => sh.close(id)} />
            ))}
          </Animated.ScrollView>
        ) : (
          <View style={st.none}>
            <Roto size={56} mood="sleep" />
            <View style={{ flex: 1 }}>
              <Text style={st.noneH}>Nessuna app aperta</Text>
              <Text style={st.noneT}>Le app che apri restano qui, pronte dove le hai lasciate.</Text>
            </View>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#0F1E29', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 16, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.08)', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: -8 }, elevation: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 4 },
  title: { fontFamily: F.display, fontSize: 20, color: '#FFFFFF' },
  sub: { fontFamily: F.body, fontSize: 12.5, color: '#8FA6B2', marginTop: 2 },
  all: { height: 32, paddingHorizontal: 13, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.09)', justifyContent: 'center' },
  allT: { fontFamily: F.bodyBold, fontSize: 12.5, color: '#E6F0F4' },
  card: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#EEF5F8', borderWidth: 2, borderColor: 'transparent' },
  cardHere: { borderColor: '#FFFFFF' },
  band: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 8, paddingRight: 34 },
  bandT: { flex: 1, fontFamily: F.bodyBold, fontSize: 12.5, color: '#FFFFFF' },
  where: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 7, backgroundColor: '#FFFFFF' },
  t: { fontFamily: F.display, fontSize: 16, color: '#13202A' },
  s: { fontFamily: F.mono, fontSize: 9.5, letterSpacing: 0.4, color: '#5B6B76', marginTop: 1 },
  shot: { overflow: 'hidden', borderTopWidth: 1, borderColor: 'rgba(19,32,42,0.08)' },
  here: { position: 'absolute', left: 8, bottom: 8, backgroundColor: '#13202A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  hereT: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.6, color: '#FFFFFF' },
  x: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.24)', alignItems: 'center', justifyContent: 'center' },
  none: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26 },
  noneH: { fontFamily: F.display, fontSize: 17, color: '#FFFFFF' },
  noneT: { fontFamily: F.body, fontSize: 13, color: '#8FA6B2', lineHeight: 19, marginTop: 2 },
});
