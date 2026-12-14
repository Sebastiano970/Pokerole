// Barra laterale della versione per PC: sezioni, lobby del Master, tasti rapidi
import { TallgrassLogo } from '../../ui/Brand';
import { SysChip } from '../shell/Capsule';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, type PressableStateCallbackType, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useCloud, useColors, useSettings, useSheetActions, useTrainer } from '../../state/store';
import { CreateLobby, JoinLobby } from '../lobby/LobbyParts';
import { useOverlay } from '../../ui/overlay';
import { type Tab, useNav } from '../../state/nav';
import { onRightClick, useContextMenu } from '../../ui/contextMenu';
import { alpha, F } from '../../ui/theme';
import { LOBBY_COLOR } from '../lobby/LobbyQuick';
import { IconCards, IconDex, IconMenu, IconPlus, IconTrainer, IconWild } from '../../ui/icons';
import { Avatar } from '../trainer/PhotoEditor';

const SIDE = 248;
const NAV_GAP = 4;

/** passaggio del mouse (solo nel browser) */
export const hv = (ps: PressableStateCallbackType) => !!(ps as { hovered?: boolean }).hovered;

/** tasti rapidi (solo nel browser): / cerca, Esc chiude il pannello, 1-4 cambiano sezione */
export function useKeys(on: (k: string, typing: boolean) => boolean) {
  const cb = useRef(on);
  cb.current = on;
  useEffect(() => {
    const doc = (globalThis as { document?: { addEventListener: Function; removeEventListener: Function; activeElement?: { tagName?: string } } }).document;
    if (!doc) return;
    const h = (e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; preventDefault: () => void }) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = doc.activeElement?.tagName;
      if (cb.current(e.key, tag === 'INPUT' || tag === 'TEXTAREA')) e.preventDefault();
    };
    doc.addEventListener('keydown', h);
    return () => doc.removeEventListener('keydown', h);
  }, []);
}

/** la barra laterale è sempre scura, come la barra in basso del telefono */
export function useRailColors() {
  const c = useColors();
  return { ...c, surface: c.dark ? '#24232B' : '#1B1A20', bg: '#1B1A20', ink: '#FFFFFF', muted: '#B8B6C2', line: 'rgba(255,255,255,0.16)', soft: 'rgba(255,255,255,0.1)' };
}

export function NavItem({ label, icon, on, onPress, keyHint, slim }: { label: string; icon: (col: string) => ReactNode; on: boolean; onPress: () => void; keyHint: string; slim: boolean }) {
  const c = useRailColors();
  return (
    <Pressable
      onPress={onPress}
      style={(ps: PressableStateCallbackType) => [
        slim ? st.navSlim : st.nav,
        { backgroundColor: on ? 'transparent' : ps.pressed || hv(ps) ? alpha(c.ink, 0.08) : 'transparent' },
      ]}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label + ' (tasto ' + keyHint + ')'}
    >
      {icon(on ? c.bg : c.ink)}
      {slim ? (
        <Text style={[st.navTs, { color: on ? c.bg : c.ink }]} numberOfLines={1}>{label}</Text>
      ) : (
        <>
          <Text style={[st.navT, { color: on ? c.bg : c.ink }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** lobby del Master nella barra a sinistra: un clic apre il pannello */
export function LobbySide({ slim, onMenu, onPick }: { slim: boolean; onMenu: () => void; onPick?: () => void }) {
  const c = useRailColors();
  const nav = useNav();
  const cloud = useCloud();
  const { master } = useSettings();
  const { list, select } = useTrainer();
  const [create, setCreate] = useState(false);
  const [join, setJoin] = useState(false);
  const mine = cloud.lobbies.filter((l) => l.role === 'gm');
  const playing = cloud.lobbies.filter((l) => l.role !== 'gm');
  const openId = nav.pane?.name === 'lobby' || nav.pane?.name === 'plobby' ? nav.pane.id : null;
  /** la sezione Allenatore non ha il pannello a destra: si passa a Pokémon e poi si apre la lobby */
  const open = (r: { name: 'lobby' | 'plobby'; id: string }) => {
    if (nav.tab === 'trainer') {
      nav.setTab('mine');
      setTimeout(() => nav.push(r), 60);
    } else nav.push(r);
  };
  const row = (ps: PressableStateCallbackType, on: boolean) => [st.tr, slim && st.trSlim, { backgroundColor: on ? alpha(c.ink, 0.1) : hv(ps) ? alpha(c.ink, 0.05) : 'transparent', borderColor: on ? c.ink : 'transparent' }];
  return (
    <>
      {slim ? <View style={[st.sep, { backgroundColor: c.line }]} /> : <Text style={[st.sideH, { color: c.muted }]}>Lobby</Text>}
      <View style={{ gap: 4 }}>
        {!cloud.user ? (
          <Pressable onPress={onMenu} style={(ps: PressableStateCallbackType) => row(ps, false)} accessibilityLabel="Accedi per usare le lobby">
            <View style={[st.lob, { backgroundColor: alpha(c.ink, 0.08) }]}>
              <Text style={[st.lobT, { color: c.ink }]}>?</Text>
            </View>
            {slim ? null : <Text style={[st.trT, { color: c.muted }]} numberOfLines={1}>Accedi per le lobby</Text>}
          </Pressable>
        ) : (
          <>
            {mine.map((l) => {
              const on = openId === l.id;
              const n = l.members.filter((m) => m.role !== 'gm').length;
              return (
                <Pressable
                  key={l.id}
                  onPress={() => {
                    if (!on) open({ name: 'lobby', id: l.id });
                    onPick?.();
                  }}
                  style={(ps: PressableStateCallbackType) => row(ps, on)}
                  accessibilityLabel={'Apri il pannello della lobby ' + l.name}
                >
                  <View style={[st.lob, { backgroundColor: LOBBY_COLOR }]}>
                    <Text style={[st.lobT, { color: '#fff' }]}>{(l.name.trim()[0] || 'L').toUpperCase()}</Text>
                  </View>
                  {slim ? null : (
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[st.trT, { color: c.ink }]} numberOfLines={1}>{l.name}</Text>
                      <Text style={[st.lobS, { color: c.muted }]} numberOfLines={1}>{(n === 1 ? '1 giocatore' : n + ' giocatori') + ' · ' + l.code}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
            {/* Master: Plancia e Tavolo (pagina completa) */}
            {mine.length ? (
              <Pressable
                onPress={() => {
                  if (nav.pane?.name !== 'plancia') nav.push({ name: 'plancia' });
                  onPick?.();
                }}
                style={(ps: PressableStateCallbackType) => row(ps, nav.pane?.name === 'plancia' || nav.pane?.name === 'tavolo' || nav.pane?.name === 'incontri' || nav.pane?.name === 'npc')}
                accessibilityLabel="Apri la Plancia del Master"
              >
                <View style={[st.lob, { backgroundColor: '#0B1620', borderWidth: 1, borderColor: '#2A3B48' }]}>
                  <Text style={[st.lobT, { color: '#3FD483' }]}>●</Text>
                </View>
                {slim ? null : (
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.trT, { color: c.ink }]} numberOfLines={1}>Plancia</Text>
                    <Text style={[st.lobS, { color: c.muted }]} numberOfLines={1}>Sessione, gruppo e Tavolo</Text>
                  </View>
                )}
              </Pressable>
            ) : null}
            {/* lobby dove giochi: un clic mette in gioco l'allenatore che porti lì */}
            {playing.map((l) => {
              const on = openId === l.id;
              const tr = list.find((x) => x.lobby === l.id);
              const gmName = l.members.find((m) => m.role === 'gm')?.name || '—';
              return (
                <Pressable
                  key={l.id}
                  onPress={() => {
                    if (tr) select(tr.id);
                    if (!on) open({ name: 'plobby', id: l.id });
                    onPick?.();
                  }}
                  style={(ps: PressableStateCallbackType) => row(ps, on)}
                  accessibilityLabel={'Lobby ' + l.name + (tr ? ': gioca con ' + (tr.name || 'il tuo allenatore') : '')}
                >
                  <View>
                    <Avatar photo={tr?.photo} avatar={tr?.avatar} size={34} />
                    <View style={[st.lobDot, { backgroundColor: LOBBY_COLOR, borderColor: c.surface }]}>
                      <Text style={st.lobDotT}>{(l.name.trim()[0] || 'L').toUpperCase()}</Text>
                    </View>
                  </View>
                  {slim ? null : (
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[st.trT, { color: c.ink }]} numberOfLines={1}>{l.name}</Text>
                      <Text style={[st.lobS, { color: c.muted }]} numberOfLines={1}>{(tr ? (tr.name || 'Senza nome') : 'Nessun allenatore') + ' · Master: ' + gmName}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
            {master ? (
              <Pressable onPress={() => setCreate(true)} accessibilityLabel="Crea una lobby" style={(ps: PressableStateCallbackType) => row(ps, false)}>
                <View style={[st.plus, { borderColor: c.line }]}>
                  <IconPlus color={c.muted} size={16} />
                </View>
                {slim ? null : <Text style={[st.trT, { color: c.muted }]}>Crea una lobby</Text>}
              </Pressable>
            ) : null}
            <Pressable onPress={() => setJoin(true)} accessibilityLabel="Entra con un codice" style={(ps: PressableStateCallbackType) => row(ps, false)}>
              <View style={[st.plus, { borderColor: c.line }]}>
                <Text style={[st.lobT, { color: c.muted, fontSize: 13 }]}>#</Text>
              </View>
              {slim ? null : <Text style={[st.trT, { color: c.muted }]}>Entra con un codice</Text>}
            </Pressable>
          </>
        )}
      </View>
      <CreateLobby visible={create} onClose={() => setCreate(false)} onCreated={(l) => open({ name: 'lobby', id: l.id })} />
      <JoinLobby visible={join} onClose={() => setJoin(false)} />
    </>
  );
}

export function Sidebar({ onMenu, slim, onPick }: { onMenu: () => void; slim: boolean; onPick?: () => void }) {
  const c = useRailColors();
  const nav = useNav();
  const cloud = useCloud();
  const { master } = useSettings();
  const { t, list, select, add, removeMany } = useTrainer();
  const menuCtx = useContextMenu();
  const ov = useOverlay();
  const { deleteOwned } = useSheetActions();
  const itemH = slim ? 58 : 44;
  const pillY = useRef(new Animated.Value(0)).current;
  const items: [Tab, string, (col: string) => ReactNode][] = [
    ['mine', 'Squadra', (col) => <IconCards color={col} />],
    ['trainer', 'Allenatore', (col) => <IconTrainer color={col} />],
    ['pokedex', 'Pokédex', (col) => <IconDex color={col} />],
    ...(master ? ([['wild', 'Selvatici', (col: string) => <IconWild color={col} />]] as [Tab, string, (col: string) => ReactNode][]) : []),
  ];
  const idx = Math.max(0, items.findIndex((x) => x[0] === nav.tab));
  useEffect(() => {
    Animated.spring(pillY, { toValue: idx * (itemH + NAV_GAP), useNativeDriver: true, speed: 18, bounciness: 7 }).start();
  }, [idx, itemH, pillY]);
  return (
    <View style={[st.side, slim && st.sideSlim, { backgroundColor: c.surface, borderRightColor: c.line }]}>
      <View style={[st.brand, slim && { height: 0, marginBottom: 0, overflow: 'hidden' }]}>
        {slim ? null : <TallgrassLogo height={26} color={c.dark ? '#DAFC22' : '#063F32'} />}
        {master && !slim ? (
          <Pressable onPress={onMenu} style={[st.gm, { backgroundColor: c.ink }]}>
            <Text style={[st.gmT, { color: c.bg }]}>Master</Text>
          </Pressable>
        ) : null}
      </View>
      <SysChip slim={slim} />
      <View style={{ gap: NAV_GAP }}>
        {/* la "pillola" della sezione attiva scorre fino alla voce scelta */}
        <Animated.View pointerEvents="none" style={[st.pill, { height: itemH, backgroundColor: '#FFFFFF', transform: [{ translateY: pillY }] }]} />
        {items.map(([k, l, ic], i) => (
          <NavItem key={k} label={l} icon={ic} on={nav.tab === k} onPress={() => {
            nav.setTab(k);
            onPick?.();
          }} keyHint={String(i + 1)} slim={slim} />
        ))}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 4 }}>
        {master || cloud.user ? <LobbySide slim={slim} onMenu={onMenu} onPick={onPick} /> : null}
        {slim ? <View style={[st.sep, { backgroundColor: c.line }]} /> : <Text style={[st.sideH, { color: c.muted }]}>Allenatore in gioco</Text>}
        {list.map((x) => {
          const on = x.id === t.id;
          return (
            <Pressable
              key={x.id}
              onPress={() => {
                select(x.id);
                onPick?.();
              }}
              style={(ps: PressableStateCallbackType) => [st.tr, slim && st.trSlim, { backgroundColor: on ? alpha(c.ink, 0.1) : hv(ps) ? alpha(c.ink, 0.05) : 'transparent', borderColor: on ? c.ink : 'transparent' }]}
              accessibilityLabel={'Allenatore in gioco: ' + (x.name || 'Senza nome')}
              {...(menuCtx
                ? onRightClick((e) =>
                    menuCtx(e, [
                      { label: 'Gioca con questo allenatore', onPress: () => select(x.id) },
                      ...(list.length > 1
                        ? [
                            {
                              label: 'Elimina allenatore',
                              danger: true,
                              sep: true,
                              onPress: () =>
                                ov.confirm('Eliminare ' + (x.name || 'questo allenatore') + '?', 'Verranno cancellati la sua scheda e tutti i suoi Pokémon (squadra, PC e incontri).', 'Elimina', () => {
                                  deleteOwned(x.id);
                                  removeMany([x.id]);
                                }, true),
                            },
                          ]
                        : []),
                    ]),
                  )
                : {})}
            >
              <Avatar photo={x.photo} avatar={x.avatar} size={34} />
              {slim ? null : <Text style={[st.trT, { color: c.ink }]} numberOfLines={1}>{x.name || 'Senza nome'}</Text>}
            </Pressable>
          );
        })}
        <Pressable onPress={add} accessibilityLabel="Nuovo allenatore" style={(ps: PressableStateCallbackType) => [st.tr, slim && st.trSlim, { backgroundColor: hv(ps) ? alpha(c.ink, 0.05) : 'transparent', borderColor: 'transparent' }]}>
          <View style={[st.plus, { borderColor: c.line }]}>
            <IconPlus color={c.muted} size={16} />
          </View>
          {slim ? null : <Text style={[st.trT, { color: c.muted }]}>Nuovo allenatore</Text>}
        </Pressable>
      </ScrollView>
      <View style={[st.sideFoot, slim && st.sideFootSlim, { borderTopColor: c.line }]}>
        <Pressable onPress={onMenu} hitSlop={8} style={[st.menuB, slim ? null : { flex: 1, flexDirection: 'row', gap: 10, justifyContent: 'flex-start', paddingHorizontal: 8 }]} accessibilityLabel="Menu">
          <IconMenu color={c.ink} size={20} />
          {slim ? null : <Text style={[st.navT, { color: c.ink }]}>Menu</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  side: { width: SIDE - 32, borderRightWidth: 0, borderRadius: 32, marginLeft: 16, marginVertical: 16, paddingHorizontal: 12, paddingTop: 22, paddingBottom: 12, gap: 6 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, marginBottom: 18 },
  gm: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  gmT: { fontFamily: F.bodyBold, fontSize: 12 },
  sideSlim: { width: 76, paddingHorizontal: 8, marginLeft: 8, marginRight: 0 },
  navSlim: { height: 58, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 3 },
  navTs: { fontFamily: F.bodySemi, fontSize: 10.5 },
  sep: { height: 1, marginVertical: 14, marginHorizontal: 8 },
  trSlim: { justifyContent: 'center', paddingHorizontal: 0, height: 48 },
  sideFootSlim: { flexDirection: 'column', paddingHorizontal: 0, gap: 10 },
  pill: { position: 'absolute', left: 0, right: 0, top: 0, borderRadius: 23 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, borderRadius: 23, paddingHorizontal: 14 },
  navT: { flex: 1, fontFamily: F.bodyBold, fontSize: 15 },
  sideH: { fontFamily: F.bodySemi, fontSize: 13, marginTop: 22, marginBottom: 6, paddingHorizontal: 8 },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, borderRadius: 12, paddingHorizontal: 6, borderWidth: 1.5 },
  trT: { flex: 1, fontFamily: F.bodySemi, fontSize: 14 },
  lob: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  lobT: { fontFamily: F.display, fontSize: 16 },
  lobS: { fontFamily: F.body, fontSize: 11.5 },
  lobDot: { position: 'absolute', right: -4, bottom: -4, width: 18, height: 18, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  lobDotT: { color: '#fff', fontFamily: F.display, fontSize: 10 },
  plus: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  sideFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, paddingTop: 12, paddingHorizontal: 4 },
  menuB: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
