// Finestra dei turni (Master): resta sopra a tutte le pagine mentre passi da una scheda all'altra.
// Si sposta trascinandola dalla parte alta, si abbassa a una barretta o si chiude (la lotta resta salvata).
// Round e totali si correggono a mano.
import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { impact, ImpactStyle } from '../../ui/haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../../state/store';
import { useNav } from '../../state/nav';
import { setTurns, setTurnUi, useTurnUi, useTurns } from '../../state/turns';
import { nextTurn, setRound, setTotal, turnOrder } from '../../core/turns';
import { IconChevron, IconClose, IconSearch } from '../../ui/icons';
import { F, SHADOW } from '../../ui/theme';
import { TurnOrder, useFightSheets } from './TurnOrder';
import { openRules } from './RulesSheet';

const M = 10; // distanza minima dai bordi

/** totale modificabile: si salva quando esci dal campo o premi Invio (così la fila non salta mentre scrivi) */
function TotalField({ id, value, on, c }: { id: string; value: number; on: boolean; c: ReturnType<typeof useSettings>['c'] }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const commit = () => {
    const n = parseInt(v, 10);
    if (Number.isFinite(n) && n !== value) setTurns((t) => setTotal(t, id, n));
    else setV(String(value));
  };
  return (
    <TextInput
      value={v}
      onChangeText={(x) => setV(x.replace(/[^0-9]/g, '').slice(0, 2))}
      onEndEditing={commit}
      onSubmitEditing={commit}
      keyboardType="number-pad"
      selectTextOnFocus
      accessibilityLabel="Totale dell'iniziativa"
      style={[st.tot, { color: on ? c.bg : c.ink, backgroundColor: on ? 'rgba(255,255,255,0.16)' : c.surface }]}
    />
  );
}

export function TurnWindow() {
  const { c, master } = useSettings();
  const ui = useTurnUi();
  const turns = useTurns();
  const { out } = useFightSheets();
  const { width: SW, height: SH } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const nav = useNav();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<{ x: number; y: number } | null>(null);

  const W = Math.min(330, SW - 2 * M);
  // senza spostamenti sta in basso a destra (sul telefono sopra la barra delle schede)
  const bottom = nav.desk ? 20 : ins.bottom + 92;
  const clamp = (p: { x: number; y: number }, b = box) => ({
    x: Math.max(M, Math.min(SW - (b.w || W) - M, p.x)),
    y: Math.max(ins.top + M, Math.min(SH - (b.h || 60) - M, p.y)),
  });
  const here = () => ui.pos ?? { x: SW - (box.w || W) - 12, y: SH - (box.h || 60) - bottom };

  // valori sempre aggiornati per i gesti (il PanResponder si crea una volta sola)
  const r = useRef({ here, clamp, start: { x: 0, y: 0 }, last: null as { x: number; y: number } | null });
  r.current.here = here;
  r.current.clamp = clamp;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 5,
      onPanResponderGrant: () => {
        r.current.start = r.current.here();
        r.current.last = null;
      },
      onPanResponderMove: (_, g) => {
        const p = r.current.clamp({ x: r.current.start.x + g.dx, y: r.current.start.y + g.dy });
        r.current.last = p;
        setLive(p);
      },
      onPanResponderRelease: () => {
        if (r.current.last) setTurnUi({ pos: r.current.last });
        setLive(null);
      },
      onPanResponderTerminate: () => {
        if (r.current.last) setTurnUi({ pos: r.current.last });
        setLive(null);
      },
    }),
  ).current;

  // se la finestra del browser si stringe, la finestra dei turni rientra nello schermo
  const p = live ?? (ui.pos ? clamp(ui.pos) : null);
  const place = p ? { left: p.x, top: p.y } : { right: 12, bottom };

  const order = turnOrder(turns.list);
  const cur = order.find((f) => f.id === turns.current);
  const next = () => {
    impact(ImpactStyle.Light);
    setTurns((t) => nextTurn(t, out));
  };
  const round = (d: number) => setTurns((t) => setRound(t, t.round + d));

  if (!master) return null;
  return (
    <>
      {ui.open ? (
        <View
          style={[st.win, ui.min ? st.pill : { width: W }, place, { backgroundColor: c.surface, borderColor: c.line, shadowColor: c.shadow }]}
          onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          accessibilityLabel="Finestra dei turni"
        >
          {ui.min ? (
            // abbassata: round, chi agisce, avanti; si trascina tutta
            <View style={st.pillRow} {...pan.panHandlers}>
              <Text style={[st.pillR, { color: c.muted }]}>R{turns.round}</Text>
              <Text style={[st.pillN, { color: c.ink }]} numberOfLines={1}>{cur ? cur.name : 'Nessuno'}</Text>
              <Pressable onPress={next} style={[st.pillB, { backgroundColor: c.ink }]} accessibilityRole="button" accessibilityLabel="Prossimo turno" hitSlop={4}>
                <IconChevron dir="right" size={16} color={c.bg} />
              </Pressable>
              <Pressable onPress={() => setTurnUi({ min: false })} style={[st.pillB, { backgroundColor: c.soft }]} accessibilityRole="button" accessibilityLabel="Apri la finestra dei turni" hitSlop={4}>
                <IconChevron dir="up" size={16} color={c.ink} />
              </Pressable>
            </View>
          ) : (
            <>
              <View style={st.head} {...pan.panHandlers}>
                <View style={[st.grip, { backgroundColor: c.line }]} />
                <View style={st.headRow}>
                  <Text style={[st.title, { color: c.ink }]}>Round</Text>
                  <Pressable onPress={() => round(-1)} style={[st.rb, { backgroundColor: c.soft }]} accessibilityRole="button" accessibilityLabel="Round precedente" hitSlop={4}>
                    <Text style={[st.rbT, { color: c.ink }]}>−</Text>
                  </Pressable>
                  <Text style={[st.roundV, { color: c.ink }]}>{turns.round}</Text>
                  <Pressable onPress={() => round(1)} style={[st.rb, { backgroundColor: c.soft }]} accessibilityRole="button" accessibilityLabel="Round successivo" hitSlop={4}>
                    <Text style={[st.rbT, { color: c.ink }]}>+</Text>
                  </Pressable>
                  <View style={{ flex: 1 }} />
                  <Pressable onPress={openRules} style={st.ib} accessibilityRole="button" accessibilityLabel="Regole e ricerca" hitSlop={6}>
                    <IconSearch size={17} color={c.muted} />
                  </Pressable>
                  <Pressable onPress={() => setTurnUi({ min: true })} style={st.ib} accessibilityRole="button" accessibilityLabel="Abbassa la finestra dei turni" hitSlop={6}>
                    <IconChevron dir="down" size={18} color={c.muted} />
                  </Pressable>
                  <Pressable onPress={() => setTurnUi({ open: false })} style={st.ib} accessibilityRole="button" accessibilityLabel="Chiudi la finestra dei turni" hitSlop={6}>
                    <IconClose size={18} color={c.muted} />
                  </Pressable>
                </View>
              </View>
              <ScrollView style={{ maxHeight: Math.max(140, SH * 0.42) }} contentContainerStyle={{ gap: 6, paddingHorizontal: 10 }} keyboardShouldPersistTaps="handled">
                {order.length ? (
                  order.map((f, k) => {
                    const on = f.id === turns.current, ko = out(f.id);
                    return (
                      <View key={f.id} style={[st.row, { backgroundColor: on ? c.ink : c.soft, opacity: ko ? 0.45 : 1 }]}>
                        <Text style={[st.pos, { color: on ? c.bg : c.muted }]}>{k + 1}</Text>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[st.name, { color: on ? c.bg : c.ink }]} numberOfLines={1}>{f.name}</Text>
                          {ko ? <Text style={[st.sub, { color: on ? c.bg : c.muted }]}>Svenuto: salta il turno</Text> : on ? <Text style={[st.sub, { color: c.bg, opacity: 0.75 }]}>Tocca a lui</Text> : null}
                        </View>
                        <TotalField id={f.id} value={f.total} on={on} c={c} />
                      </View>
                    );
                  })
                ) : (
                  <Text style={[st.sub, { color: c.muted, paddingVertical: 8 }]}>Nessuno in lotta: tocca «Combattenti» per sceglierli.</Text>
                )}
              </ScrollView>
              <View style={st.foot}>
                <Pressable onPress={() => setTurnUi({ setup: true })} style={({ pressed }) => [st.fb, { backgroundColor: c.soft, opacity: pressed ? 0.7 : 1 }]} accessibilityRole="button">
                  <Text style={[st.fbT, { color: c.ink }]}>Combattenti</Text>
                </Pressable>
                <Pressable onPress={next} disabled={!order.length} style={({ pressed }) => [st.fb, { flex: 1, backgroundColor: c.ink, opacity: !order.length ? 0.4 : pressed ? 0.8 : 1 }]} accessibilityRole="button">
                  <Text style={[st.fbT, { color: c.bg }]}>Prossimo turno</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      ) : null}
      <TurnOrder />
    </>
  );
}

const st = StyleSheet.create({
  win: { position: 'absolute', zIndex: 40, borderRadius: 24, borderWidth: 1, ...SHADOW.high, elevation: 14, overflow: 'hidden' },
  pill: { borderRadius: 999 },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 6, height: 52, maxWidth: 300 },
  pillR: { fontFamily: F.displayBold, fontSize: 15 },
  pillN: { fontFamily: F.bodyBold, fontSize: 15, flexShrink: 1, marginRight: 4 },
  pillB: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  head: { paddingTop: 6, paddingBottom: 8, paddingHorizontal: 12 },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 6 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontFamily: F.displayBold, fontSize: 18, marginRight: 2 },
  rb: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rbT: { fontFamily: F.bodyBold, fontSize: 18, marginTop: -2 },
  roundV: { fontFamily: F.displayBold, fontSize: 20, minWidth: 26, textAlign: 'center' },
  ib: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingVertical: 6, paddingLeft: 12, paddingRight: 6, minHeight: 48 },
  pos: { fontFamily: F.bodyBold, fontSize: 13, width: 16, textAlign: 'center' },
  name: { fontFamily: F.bodyBold, fontSize: 15 },
  sub: { fontFamily: F.body, fontSize: 12 },
  tot: { width: 46, height: 36, borderRadius: 12, textAlign: 'center', fontFamily: F.displayBold, fontSize: 18, padding: 0 },
  foot: { flexDirection: 'row', gap: 8, padding: 10 },
  fb: { height: 44, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  fbT: { fontFamily: F.bodyBold, fontSize: 15 },
});
