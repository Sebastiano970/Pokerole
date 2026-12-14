// Barra in basso: Pokémon / Allenatore / Pokédex / Selvatici, con la pillola che scivola
import React, { useEffect, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud, useColors, useSettings } from '../../state/store';
import { type Tab, useNav } from '../../state/nav';
import { F, SHADOW } from '../../ui/theme';
import { useOverlay } from '../../ui/overlay';
import { EASE } from '../../ui/motion';
import { IconCards, IconDex, IconLobby, IconTrainer } from '../../ui/icons';
import { LOBBY_COLOR, LobbyQuick } from '../lobby/LobbyQuick';

export function TabBar() {
  const c = useColors();
  const nav = useNav();
  const { master } = useSettings();
  const ins = useSafeAreaInsets();
  const cloud = useCloud();
  const [lob, setLob] = useState(false);
  const lay = useRef<Record<string, { x: number; w: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  const sq = useRef(new Animated.Value(1)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    const L = lay.current[nav.tab];
    if (!L) return;
    Animated.parallel([
      Animated.timing(x, { toValue: L.x, duration: 380, easing: EASE, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(sq, { toValue: 0.86, duration: 230, useNativeDriver: true }),
        Animated.timing(sq, { toValue: 1, duration: 290, useNativeDriver: true }),
      ]),
    ]).start();
  }, [nav.tab, x, sq, master]);
  const onL = (k: Tab) => (e: LayoutChangeEvent) => {
    lay.current[k] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
    if (k === nav.tab) {
      x.setValue(e.nativeEvent.layout.x);
      setW(e.nativeEvent.layout.width);
    }
  };
  const items: [Tab, string, (col: string) => React.ReactNode][] = [
    ['mine', 'Squadra', (col) => <IconCards color={col} />],
    ['trainer', 'Allenatore', (col) => <IconTrainer color={col} />],
    ['pokedex', 'Pokédex', (col) => <IconDex color={col} />],
  ];
  const shown = items;
  const ov = useOverlay();
  return (
    <View style={[s.footWrap, { paddingBottom: ins.bottom + 8 }]} pointerEvents="box-none">
      <View style={[s.foot, { backgroundColor: c.dark ? '#26252E' : '#17181C', shadowColor: '#000' }]}>
        {w && nav.tab !== 'wild' ? <Animated.View style={[s.ftPill, { width: w, backgroundColor: '#FFFFFF', transform: [{ translateX: x }, { scaleY: sq }] }]} /> : null}
        {shown.map(([k, label, ic]) => {
          const on = nav.tab === k;
          const col = on ? '#17181C' : '#C9CBD3';
          return (
            <Pressable key={k} onLayout={onL(k)} onPress={() => nav.setTab(k)} style={s.ftB} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              {ic(col)}
              <Text style={[s.ftT, { color: col }]}>{label}</Text>
            </Pressable>
          );
        })}
        {/* le lobby: un tocco apre l'elenco (non è una pagina, la pillola resta dov'è) */}
        {(
          <Pressable onPress={() => (cloud.user ? setLob(true) : ov.toast('Per le lobby serve un account: accedi dal Menu'))} style={s.ftB} accessibilityRole="button" accessibilityLabel="Le tue lobby">
            <View>
              <IconLobby color="#C9CBD3" />
              {cloud.lobbies.length ? (
                <View style={[s.badge, { backgroundColor: LOBBY_COLOR, borderColor: c.dark ? '#26252E' : '#17181C' }]}>
                  <Text style={s.badgeT}>{cloud.lobbies.length}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[s.ftT, { color: '#C9CBD3' }]}>Lobby</Text>
          </Pressable>
        )}
      </View>
      <LobbyQuick visible={lob} onClose={() => setLob(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  footWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  foot: { flexDirection: 'row', borderRadius: 30, padding: 6, ...SHADOW.high },
  ftPill: { position: 'absolute', top: 6, bottom: 6, left: 0, borderRadius: 24 },
  ftB: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, gap: 2 },
  ftT: { fontFamily: F.bodyBold, fontSize: 12 },
  badge: { position: 'absolute', top: -5, right: -10, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: '#fff', fontFamily: F.bodyBold, fontSize: 10, lineHeight: 12 },
});
