// Pagina principale: intestazione, elenco schede, Pokédex o generatore di selvatici, barra in basso
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useMySheets, useSettings } from '../../state/store';
import { RANKS } from '../../core/constants';
import { useNav } from '../../state/nav';
import { alpha, F, SHADOW } from '../../ui/theme';
import { EASE } from '../../ui/motion';
import { Press, RankBall } from '../../ui/kit';
import { IconBack, IconClose, IconPlus, IconSearch, IconWild } from '../../ui/icons';
import MineList from './MineList';
import DexList from './DexList';
import WildPanel from '../wild/WildPanel';
import TrainerPanel from '../trainer/TrainerPanel';
import AddPokemon from '../../modals/AddPokemon';
import { BackupMenu } from './BackupMenu';
import { TabBar } from './TabBar';
import { isSwipe, swipeDone } from '../../ui/swipeGuard';

export default function Home() {
  const c = useColors();
  const nav = useNav();
  const ins = useSafeAreaInsets();
  const { master } = useSettings();
  const isDex = nav.tab === 'pokedex';
  const isWild = nav.tab === 'wild';
  const isTrainer = nav.tab === 'trainer';
  const TAB_POS = { mine: 0, trainer: 1, pokedex: 2, wild: 3 } as const;
  // il generatore parte dal pulsante in alto
  const [genTick, setGenTick] = useState(0);
  // ricerca separata per le due schede: cambiando scheda non si ricarica nulla
  const [qs, setQs] = useState<{ mine: string; pokedex: string }>({ mine: '', pokedex: '' });
  const qKey = nav.tab === 'pokedex' ? 'pokedex' : 'mine';
  const q = qs[qKey];
  const setQ = (v: string) => setQs((o) => ({ ...o, [qKey]: v }));
  const [search, setSearch] = useState(false);
  const [adding, setAdding] = useState(false);
  const { width: W } = useWindowDimensions();
  // 0 = Le mie schede, 1 = Pokédex, 2 = Selvatici: restano montate e scorrono come pagine
  const pos = useRef(new Animated.Value(TAB_POS[nav.tab])).current;
  const barFade = useRef(new Animated.Value(1)).current;
  const [dexReady, setDexReady] = useState(isDex);
  const prevTab = useRef(nav.tab);

  // prepara il Pokédex in sottofondo, così il primo passaggio è già fluido
  useEffect(() => {
    if (dexReady) return;
    const t = setTimeout(() => setDexReady(true), 900);
    return () => clearTimeout(t);
  }, [dexReady]);

  useEffect(() => {
    if (prevTab.current === nav.tab) return;
    prevTab.current = nav.tab;
    setDexReady(true);
    if (!qs.mine) setSearch(false);
    Animated.timing(pos, { toValue: TAB_POS[nav.tab], duration: 380, easing: EASE, useNativeDriver: true }).start();
    barFade.setValue(0);
    Animated.timing(barFade, { toValue: 1, duration: 260, delay: 40, easing: EASE, useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav.tab]);


  const [backup, setBackup] = useState(false);
  const team = useMySheets().filter((x) => x.team).slice(0, 6);
  const [box, setBox] = useState(false);
  const quick = useMemo(() => ({ onMenu: () => setBackup(true), onSearch: () => setSearch(true), onWild: master ? () => nav.setTab('wild') : undefined, box, setBox }), [master, nav.setTab, box]);

  // il giocatore non vede i Selvatici: se il Master esce dalla sua modalità lì, si torna ai Pokémon
  useEffect(() => {
    if (!master && nav.tab === 'wild') nav.setTab('mine');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [master, nav.tab]);

  // scorri a destra o a sinistra per passare alla pagina accanto
  const swipeRef = useRef({ tab: nav.tab, master, setTab: nav.setTab, w: W });
  swipeRef.current = { tab: nav.tab, master, setTab: nav.setTab, w: W };
  const swipe = useMemo(
    () =>
      PanResponder.create({
        // fase di "cattura": il gesto orizzontale si prende anche se il dito è partito su una scheda o un pulsante,
        // così basta scorrere senza tenere premuto
        onMoveShouldSetPanResponderCapture: (_, g) => isSwipe(g.dx, g.dy),
        onMoveShouldSetPanResponder: (_, g) => isSwipe(g.dx, g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          if (!swipeDone(g.dx, g.dy, g.vx, swipeRef.current.w)) return;
          const { tab, master: m, setTab } = swipeRef.current;
          const order = (['mine', 'trainer', 'pokedex', 'wild'] as const).filter((k) => m || k !== 'wild');
          const i = order.indexOf(tab as (typeof order)[number]);
          const to = order[i + (g.dx < 0 ? 1 : -1)];
          if (to) setTab(to);
        },
      }),
    [],
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} />
      <View style={[s.top, { paddingTop: ins.top + 14 }]}>
        <View style={s.brand}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {nav.tab === 'mine' && box ? (
              <Press onPress={() => setBox(false)} style={[s.back, { backgroundColor: c.surface }]} accessibilityLabel="Torna alla squadra">
                <IconBack color={c.ink} />
              </Press>
            ) : null}
            <Text style={[s.h1, { flexShrink: 1 }, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{isDex ? 'Pokédex' : isWild ? 'Selvatici' : isTrainer ? 'Allenatore' : box ? 'Box' : 'Squadra'}</Text>
            {master ? (
              <Pressable onPress={() => setBackup(true)} style={[s.gm, { backgroundColor: c.ink }]} accessibilityLabel="Modalità Master attiva: apri il menu per cambiarla">
                <Text style={[s.gmT, { color: c.bg }]}>Master</Text>
              </Pressable>
            ) : null}
          </View>
          {nav.tab === 'mine' && box ? null : nav.tab === 'mine' ? (
            <View style={s.slots} accessibilityLabel={team.length + ' Pokémon in squadra su 6'}>
              {team.map((x) => <RankBall key={x.id} rank={RANKS[x.rank]} size={22} />)}
              <Press onPress={() => setAdding(true)} style={[s.plus, { borderColor: c.muted }]} accessibilityLabel="Aggiungi un Pokémon">
                <IconPlus color={c.ink} size={14} />
              </Press>
            </View>
          ) : nav.tab === 'wild' ? (
            <Press onPress={() => nav.setTab('mine')} style={[s.plus, { borderColor: c.muted, borderStyle: 'solid' }]} accessibilityLabel="Torna alla squadra">
              <IconClose color={c.ink} size={14} />
            </Press>
          ) : null}
        </View>
        <Animated.View style={[s.bar, !(isWild || isDex || search) && { marginTop: 0 }, { opacity: barFade, transform: [{ translateY: barFade.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>
          {isWild ? (
            <Press onPress={() => setGenTick((n) => n + 1)} style={[s.add, { backgroundColor: c.ink }]} accessibilityLabel="Genera i Pokémon selvatici">
              <IconWild color={c.bg} size={18} />
              <Text style={[s.addT, { color: c.bg }]}>Genera</Text>
            </Press>
          ) : isDex || search ? (
            <View style={[s.searchBox, { backgroundColor: c.surface, shadowColor: c.shadow }]}>
              <IconSearch color={c.muted} size={18} />
              <TextInput
                value={q}
                onChangeText={setQ}
                autoFocus={search && !isDex}
                placeholder={isDex ? 'Cerca nel Pokédex (nome o numero)' : 'Cerca tra le tue schede'}
                placeholderTextColor={c.muted}
                style={[s.searchIn, { color: c.ink }]}
                returnKeyType="search"
              />
              {q || (!isDex && search) ? (
                <Pressable
                  hitSlop={8}
                  onPress={() => {
                    setQ('');
                    if (!isDex) setSearch(false);
                  }}
                  accessibilityLabel="Chiudi la ricerca"
                >
                  <IconClose color={c.muted} size={18} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </Animated.View>
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }} {...swipe.panHandlers}>
        {(
          [
            ['mine', <MineList key="m" q={qs.mine} quick={quick} />],
            ['trainer', <TrainerPanel key="t" />],
            ['pokedex', dexReady ? <DexList key="d" q={qs.pokedex} /> : null],
            ['wild', <WildPanel key="w" genTick={genTick} />],
          ] as const
        ).map(([k, body]) => {
          // ogni pagina entra da destra e se ne va verso sinistra rimpicciolendosi un po'
          const i = TAB_POS[k];
          return (
            <Animated.View
              key={k}
              pointerEvents={nav.tab === k ? 'auto' : 'none'}
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: pos.interpolate({ inputRange: [i - 1, i - 0.6, i, i + 0.6, i + 1], outputRange: [0, 1, 1, 0.25, 0], extrapolate: 'clamp' }),
                  transform: [
                    { translateX: pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [W, 0, -W * 0.45], extrapolate: 'clamp' }) },
                    { scale: pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [1, 1, 0.94], extrapolate: 'clamp' }) },
                  ],
                },
              ]}
            >
              <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} />
              {body}
            </Animated.View>
          );
        })}
      </View>
      {/* sfumatura sotto la barra in basso: la lista scompare dolcemente invece di finirci sotto */}
      <LinearGradient
        pointerEvents="none"
        colors={[alpha(c.bg, 0), alpha(c.bg, 0.95)]}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: ins.bottom + 120 }}
      />
      <TabBar />
      <AddPokemon visible={adding} onClose={() => setAdding(false)} />
      <BackupMenu visible={backup} onClose={() => setBackup(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  top: { paddingHorizontal: 18, paddingBottom: 10, zIndex: 2 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  h1: { fontFamily: F.displayBold, fontSize: 34, lineHeight: 40 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  slots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  plus: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginLeft: 2 },
  gm: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  gmT: { fontFamily: F.bodyBold, fontSize: 12 },
  menuB: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  bar: { flexDirection: 'row', gap: 10, marginTop: 14 },
  qbtn: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', ...SHADOW.float },
  add: { flex: 1, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  addT: { fontFamily: F.bodyBold, fontSize: 16 },
  searchBox: { flex: 1, height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 10, ...SHADOW.float },
  searchIn: { flex: 1, fontFamily: F.bodySemi, fontSize: 16, paddingVertical: 0, backgroundColor: 'transparent' },
});
