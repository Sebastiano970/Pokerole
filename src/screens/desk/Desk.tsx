// Versione per PC (schermi larghi): barra laterale a sinistra, elenco al centro, pagina aperta nel pannello a destra.
// Sul telefono non si usa: lì resta Home con la barra in basso e le pagine che si aprono sopra.
import { NetScreen } from '../system/NetScreen';
import { NoticesScreen } from '../lobby/NoticesScreen';
import { RollLogScreen } from '../lobby/RollLogScreen';
import { type ComponentRef, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, type PressableStateCallbackType, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useColors, useSettings, useSheets } from '../../state/store';
import { PopScope, type Route, type Tab, useNav } from '../../state/nav';
import { ContextMenuProvider } from '../../ui/contextMenu';
import { alpha, F } from '../../ui/theme';
import { Area, SPLIT_MIN } from '../../ui/area';
import { EASE_OUT } from '../../ui/motion';
import { IconBack, IconClose, IconPlus, IconSearch, IconWild } from '../../ui/icons';
import MineList from '../home/MineList';
import DexList from '../home/DexList';
import WildPanel from '../wild/WildPanel';
import TrainerPanel from '../trainer/TrainerPanel';
import ChatScreen from '../lobby/ChatScreen';
import SettingsScreen from '../settings/SettingsScreen';
import { Plancia } from '../master/Plancia';
import { Tavolo } from '../master/Tavolo';
import { EncRoute as Incontri } from '../master/PlayerEnc';
import { NpcApp } from '../master/Npc';
import { Studio } from '../trainer/Studio';
import SheetScreen from '../sheet/SheetScreen';
import { AbilityScreen, MoveScreen, PokeScreen } from '../dex';
import AddPokemon from '../../modals/AddPokemon';
import { BackupMenu } from '../home/BackupMenu';
import LobbyScreen from '../lobby/LobbyScreen';
import PlayerLobbyScreen from '../lobby/PlayerLobbyScreen';
import { RemoteSheet, RemoteTrainer } from '../lobby/RemoteScreens';
import { hv, useKeys, Sidebar } from './DeskSidebar';






/** cambio di sezione: il contenuto sale e si dissolve dentro */
function TabIn({ children }: { children: ReactNode }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 300, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [a]);
  return (
    <Animated.View style={{ flex: 1, flexDirection: 'row', opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** la pagina aperta nel pannello di destra */
function PaneBody({ r, far }: { r: Route; far?: boolean }) {
  // entra da destra: sul tablet scorre per tutta la larghezza, sul PC solo un tratto con dissolvenza
  const a = useRef(new Animated.Value(0)).current;
  const { width } = useWindowDimensions();
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: far ? 340 : 280, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [a, far]);
  return (
    <Animated.View
      style={{
        flex: 1,
        opacity: far ? 1 : a,
        transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [far ? width : 48, 0] }) }],
      }}
    >
      {r.name === 'sheet' ? <SheetScreen id={r.id} /> : r.name === 'poke' ? <PokeScreen i={r.i} mine={r.mine} /> : r.name === 'move' ? <MoveScreen i={r.i} /> : r.name === 'lobby' ? <LobbyScreen id={r.id} /> : r.name === 'plobby' ? <PlayerLobbyScreen id={r.id} /> : r.name === 'rsheet' ? <RemoteSheet {...r} /> : r.name === 'rtrainer' ? <RemoteTrainer {...r} /> : r.name === 'studio' ? <Studio /> : r.name === 'chat' ? <ChatScreen id={r.id} /> : r.name === 'settings' ? <SettingsScreen /> : r.name === 'plancia' ? <Plancia /> : r.name === 'tavolo' ? <Tavolo /> : r.name === 'incontri' ? <Incontri /> : r.name === 'npc' ? <NpcApp /> : r.name === 'rolls' ? <RollLogScreen id={r.id} /> : r.name === 'net' ? <NetScreen /> : r.name === 'notices' ? <NoticesScreen id={r.id} /> : <AbilityScreen i={r.i} />}
    </Animated.View>
  );
}

function Empty({ title, sub }: { title: string; sub: string }) {
  const c = useColors();
  return (
    <View style={st.empty}>
      <Text style={[st.emptyT, { color: c.ink }]}>{title}</Text>
      <Text style={[st.emptyS, { color: c.muted }]}>{sub}</Text>
    </View>
  );
}

function SearchBox({ value, onChange, placeholder, inputRef }: { value: string; onChange: (v: string) => void; placeholder: string; inputRef: React.RefObject<ComponentRef<typeof TextInput> | null> }) {
  const c = useColors();
  return (
    <View style={[st.search, { backgroundColor: c.surface, borderColor: c.line }]}>
      <IconSearch color={c.muted} size={18} />
      <TextInput ref={inputRef} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.muted} style={[st.searchIn, { color: c.ink }]} />
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityLabel="Cancella la ricerca">
          <IconClose color={c.muted} size={16} />
        </Pressable>
      ) : (
        <Text style={[st.key, { color: c.muted }]}>/</Text>
      )}
    </View>
  );
}

export default function Desk() {
  const c = useColors();
  const nav = useNav();
  const { master } = useSettings();
  const [qs, setQs] = useState({ mine: '', pokedex: '' });
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const [box, setBox] = useState(false);
  const quick = useMemo(() => ({ onMenu: () => setMenu(true), onWild: master ? () => nav.setTab('wild') : undefined, box, setBox }), [master, nav.setTab, box]);
  const [genTick, setGenTick] = useState(0);
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const tab = nav.tab;
  const { width: WW } = useWindowDimensions();
  // schermi sotto i 1600 px: barra laterale stretta (solo icone), così la scheda ha spazio per due colonne
  const slim = WW < 1600;
  const listW = WW < 1280 ? 380 : 420;
  // tablet (700–1199 px): un pannello alla volta, la pagina scorre sopra l'elenco
  const split = WW >= SPLIT_MIN;

  useEffect(() => {
    if (!master && tab === 'wild') nav.setTab('mine');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [master, tab]);

  // il sito ricorda le schede aperte (principale e affiancate) anche dopo aver chiuso il browser
  const ls = (globalThis as { localStorage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void } }).localStorage;
  const restored = useRef(false);
  const allSheets = useSheets();
  useEffect(() => {
    if (restored.current || !ls || !allSheets.length) return;
    restored.current = true;
    try {
      const o = JSON.parse(ls.getItem('pokerole-pannelli') || 'null') as { main?: string; side?: string[] } | null;
      if (!o?.main || nav.pane || !allSheets.some((x) => x.id === o.main)) return;
      nav.push({ name: 'sheet', id: o.main });
      setTimeout(() => (o.side || []).filter((id) => allSheets.some((x) => x.id === id)).forEach((id) => nav.openBeside({ name: 'sheet', id })), 0);
    } catch {
      // niente da ripristinare
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSheets.length]);
  useEffect(() => {
    if (!ls || !restored.current || tab !== 'mine') return;
    try {
      const main = nav.pane?.name === 'sheet' ? nav.pane.id : undefined;
      const side = nav.side.filter((r) => r.name === 'sheet').map((r) => (r as { id: string }).id);
      ls.setItem('pokerole-pannelli', JSON.stringify({ main, side }));
    } catch {
      // memoria del browser non disponibile
    }
  }, [nav.pane, nav.side, tab, ls]);

  useKeys((k, typing) => {
    if (k === 'Escape') {
      if (typing) return false;
      if (nav.pane) {
        nav.pop();
        return true;
      }
      return false;
    }
    if (typing) return false;
    if (k === '/' && (tab === 'mine' || tab === 'pokedex')) {
      searchRef.current?.focus();
      return true;
    }
    const order: Tab[] = ['mine', 'trainer', 'pokedex', ...(master ? (['wild'] as Tab[]) : [])];
    const n = Number(k);
    if (n >= 1 && n <= order.length) {
      nav.setTab(order[n - 1]);
      return true;
    }
    return false;
  });

  const listCol = (head: ReactNode, body: ReactNode) => (
    <View style={[st.list, split ? { width: listW, borderRightColor: c.line } : { flex: 1, borderRightWidth: 0 }]} onTouchStart={() => nav.markFrom(false)}>
      <View style={st.listHead}>{head}</View>
      <Area style={{ flex: 1 }}>{body}</Area>
    </View>
  );
  // schede affiancate: quante ne stanno (almeno 420 px l'una)
  const sideW = slim ? 84 : 248;
  const fit = Math.max(0, Math.floor((WW - sideW - listW) / 420) - 1);
  const sides = nav.side.slice(-fit);
  const pane = (empty: ReactNode) =>
    split ? (
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <Area style={[st.card, { backgroundColor: c.surface }]}>
          <View style={{ flex: 1 }} onTouchStart={() => nav.markFrom(true)}>
            {nav.pane ? <PaneBody key={nav.pane.key} r={nav.pane} /> : empty}
          </View>
        </Area>
        {nav.pane
          ? sides.map((r) => (
              <View key={r.key} style={[st.card, { backgroundColor: c.surface }]}>
                <View style={[st.sideBar, { borderBottomColor: c.line, backgroundColor: c.surface }]}>
                  <Text style={[st.sideBarT, { color: c.muted }]}>Scheda affiancata</Text>
                  <Pressable onPress={() => nav.promote(r.key)} style={(ps: PressableStateCallbackType) => [st.sideBtn, { backgroundColor: hv(ps) ? alpha(c.ink, 0.08) : 'transparent' }]} accessibilityLabel="Porta questa scheda al posto della principale">
                    <Text style={[st.sideBtnT, { color: c.ink }]}>Allarga</Text>
                  </Pressable>
                  <Pressable onPress={() => nav.closeSide(r.key)} style={(ps: PressableStateCallbackType) => [st.sideBtn, { backgroundColor: hv(ps) ? alpha(c.ink, 0.08) : 'transparent' }]} accessibilityLabel="Chiudi questa scheda">
                    <IconClose color={c.ink} size={16} />
                  </Pressable>
                </View>
                <Area style={{ flex: 1 }}>
                  <PopScope pop={() => nav.closeSide(r.key)}>
                    <PaneBody r={r} />
                  </PopScope>
                </Area>
              </View>
            ))
          : null}
      </View>
    ) : nav.pane ? (
      <Area style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
        <View style={{ flex: 1 }} onTouchStart={() => nav.markFrom(true)}>
          <PaneBody key={nav.pane.key} r={nav.pane} far />
        </View>
      </Area>
    ) : null;

  return (
    <ContextMenuProvider>
    <View style={[st.root, { backgroundColor: c.bg }]}>
      <Sidebar onMenu={() => setMenu(true)} slim={slim} />
      <TabIn key={tab}>
        {nav.pane?.name === 'settings' || nav.pane?.name === 'plancia' || nav.pane?.name === 'tavolo' || nav.pane?.name === 'incontri' || nav.pane?.name === 'npc' ? (
          // le Impostazioni prendono tutta la pagina, in qualsiasi sezione
          <Area style={{ flex: 1 }}>
            <PaneBody key={nav.pane.key} r={nav.pane} />
          </Area>
        ) : tab === 'mine' ? (
          <>
            {listCol(
              <>
                <View style={st.row}>
                  {box ? (
                    <Pressable onPress={() => setBox(false)} style={[st.backB, { backgroundColor: c.surface }]} accessibilityLabel="Torna alla squadra">
                      <IconBack color={c.ink} />
                    </Pressable>
                  ) : null}
                  <Text style={[st.h1, { color: c.ink, flex: 1 }]}>{box ? 'Box' : 'Squadra'}</Text>
                  <Pressable onPress={() => setAdding(true)} style={(ps: PressableStateCallbackType) => [st.add, { backgroundColor: c.ink, opacity: hv(ps) ? 0.88 : 1 }]} accessibilityLabel="Aggiungi un Pokémon">
                    <IconPlus color={c.bg} size={16} />
                    <Text style={[st.addT, { color: c.bg }]}>Aggiungi</Text>
                  </Pressable>
                </View>
                <View style={st.row}>
                  <SearchBox value={qs.mine} onChange={(v) => setQs((o) => ({ ...o, mine: v }))} placeholder="Cerca tra le tue schede" inputRef={searchRef} />
                </View>
              </>,
              <MineList q={qs.mine} quick={quick} />,
            )}
            {pane(<Empty title="Scegli un Pokémon" sub="Clicca una scheda a sinistra per aprirla qui. Tieni premuto e trascina per spostarla tra Squadra e Box." />)}
          </>
        ) : tab === 'pokedex' ? (
          <>
            {listCol(
              <>
                <Text style={[st.h1, { color: c.ink }]}>Pokédex</Text>
                <SearchBox value={qs.pokedex} onChange={(v) => setQs((o) => ({ ...o, pokedex: v }))} placeholder="Cerca nel Pokédex (nome o numero)" inputRef={searchRef} />
              </>,
              <DexList q={qs.pokedex} sortInHead onSuggest={(v) => setQs((o) => ({ ...o, pokedex: v }))} />,
            )}
            {pane(<Empty title="Scegli un Pokémon" sub="Clicca un Pokémon a sinistra per vedere statistiche, mosse ed evoluzioni." />)}
          </>
        ) : tab === 'trainer' && nav.pane?.name === 'studio' ? (
          // lo Studio prende tutta la pagina dell'allenatore, come sul telefono
          <Area style={{ flex: 1 }}>
            <PaneBody key={nav.pane.key} r={nav.pane} />
          </Area>
        ) : tab === 'trainer' ? (
          <Area style={{ flex: 1 }}>
            <View style={st.pageHead}>
              <Text style={[st.h1, { color: c.ink }]}>Allenatore</Text>
            </View>
            <View style={{ flex: 1 }}>
              <TrainerPanel />
            </View>
          </Area>
        ) : (
          <Area style={{ flex: 1 }}>
            <View style={[st.pageHead, st.row]}>
              <Text style={[st.h1, { color: c.ink, flex: 1 }]}>Selvatici</Text>
              <Pressable onPress={() => setGenTick((x) => x + 1)} style={(ps: PressableStateCallbackType) => [st.add, { backgroundColor: c.ink, opacity: hv(ps) ? 0.88 : 1 }]} accessibilityLabel="Genera i Pokémon selvatici">
                <IconWild color={c.bg} size={16} />
                <Text style={[st.addT, { color: c.bg }]}>Genera</Text>
              </Pressable>
            </View>
            <View style={{ flex: 1 }}>
              <WildPanel genTick={genTick} />
            </View>
          </Area>
        )}
      </TabIn>
      <AddPokemon visible={adding} onClose={() => setAdding(false)} />
      <BackupMenu visible={menu} onClose={() => setMenu(false)} />
    </View>
    </ContextMenuProvider>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  sideBar: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 14, paddingRight: 6, borderBottomWidth: 1 },
  sideBarT: { flex: 1, fontFamily: F.bodySemi, fontSize: 13 },
  sideBtn: { height: 30, minWidth: 30, borderRadius: 8, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  sideBtnT: { fontFamily: F.bodyBold, fontSize: 13 },
  key: { fontFamily: F.bodySemi, fontSize: 12 },
  backB: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  list: { borderRightWidth: 0 },
  listHead: { paddingHorizontal: 16, paddingTop: 22, paddingBottom: 12, gap: 12 },
  pageHead: { paddingHorizontal: 24, paddingTop: 22, paddingBottom: 8 },
  h1: { fontFamily: F.displayBold, fontSize: 34, lineHeight: 40 },
  card: { flex: 1, margin: 16, marginLeft: 0, borderRadius: 32, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  search: { flex: 1, height: 44, borderRadius: 22, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
  searchIn: { flex: 1, minWidth: 0, fontFamily: F.bodySemi, fontSize: 15, paddingVertical: 0, backgroundColor: 'transparent' },
  add: { height: 44, borderRadius: 22, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8 },
  addT: { fontFamily: F.bodyBold, fontSize: 15 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 8 },
  emptyT: { fontFamily: F.display, fontSize: 24 },
  emptyS: { fontFamily: F.body, fontSize: 15, textAlign: 'center', maxWidth: 380, lineHeight: 22 },
});
