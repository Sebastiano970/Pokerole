// Contenitore: la home sotto, le pagine aperte sopra con la loro animazione
import { EvoWatcher } from './sheet/EvoWatcher';
import { NetScreen } from './system/NetScreen';
import { NoticesScreen } from './lobby/NoticesScreen';
import { RollLogScreen } from './lobby/RollLogScreen';
import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SPLIT_MIN } from '../ui/area';
import { useColors, useMySheets } from '../state/store';
import { spByKey } from '../core/db';
import { ART } from '../data/images';
import { prefetchArt } from '../ui/Img';
import { type Route, useNav } from '../state/nav';
import { EASE, EASE_OUT } from '../ui/motion';
import { Welcome } from './Welcome';
import { LoginLoad } from './shell/LoginLoad';
import { Shell } from './shell/Shell';
import ChatScreen from './lobby/ChatScreen';
import SettingsScreen from './settings/SettingsScreen';
import { Studio } from './trainer/Studio';
import { CurtainProvider as BallWipeProvider } from '../ui/Curtain';
import PcShell from './desk/pc/PcShell';
import SheetScreen from './sheet/SheetScreen';
import { AbilityScreen, MoveScreen, PokeScreen } from './dex';
import LobbyScreen from './lobby/LobbyScreen';
import PlayerLobbyScreen from './lobby/PlayerLobbyScreen';
import { RemoteSheet, RemoteTrainer } from './lobby/RemoteScreens';
import { Plancia } from './master/Plancia';
import { EncRoute as Incontri } from './master/PlayerEnc';
import { Tavolo } from './master/Tavolo';
import { NpcApp } from './master/Npc';
import { TurnWindow } from './wild/TurnWindow';
import { RulesSheet } from './wild/RulesSheet';

export function Layer({ route, closing }: { route: Route; closing: boolean }) {
  const c = useColors();
  const nav = useNav();
  const { width: W, height: H } = Dimensions.get('window');
  const a = useRef(new Animated.Value(0)).current;
  const [moving, setMoving] = useState(true);

  useEffect(() => {
    // parte al frame dopo il montaggio: la pagina è già disegnata e l'animazione non salta i primi frame
    const id = requestAnimationFrame(() =>
      Animated.timing(a, { toValue: 1, duration: route.anim === 'up' ? 340 : 320, easing: EASE_OUT, useNativeDriver: true }).start(() => setMoving(false)),
    );
    return () => cancelAnimationFrame(id);
  }, [a, route.anim]);
  useEffect(() => {
    if (!closing) return;
    setMoving(true);
    Animated.timing(a, { toValue: 0, duration: 260, easing: EASE, useNativeDriver: true }).start(() => nav.removed(route.key));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  const tr =
    route.anim === 'up'
      ? [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [H, 0] }) }]
      : route.anim === 'left'
        ? [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [W, 0] }) }]
        : route.anim === 'right'
          ? [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [-W, 0] }) }]
          : [];
  const op = route.anim === 'fade' ? a : 1;

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { zIndex: 10, backgroundColor: c.bg, transform: tr, opacity: op }]}
      pointerEvents={closing ? 'none' : 'auto'}
      renderToHardwareTextureAndroid={moving}
    >
      {route.name === 'sheet' ? (
        <SheetScreen id={route.id} sec={route.sec} />
      ) : route.name === 'poke' ? (
        <PokeScreen i={route.i} mine={route.mine} />
      ) : route.name === 'move' ? (
        <MoveScreen i={route.i} />
      ) : route.name === 'lobby' ? (
        <LobbyScreen id={route.id} />
      ) : route.name === 'plobby' ? (
        <PlayerLobbyScreen id={route.id} />
      ) : route.name === 'rsheet' ? (
        <RemoteSheet {...route} />
      ) : route.name === 'rtrainer' ? (
        <RemoteTrainer {...route} />
      ) : route.name === 'studio' ? (
        <Studio />
      ) : route.name === 'chat' ? (
        <ChatScreen id={route.id} />
      ) : route.name === 'settings' ? (
        <SettingsScreen />
      ) : route.name === 'plancia' ? (
        <Plancia />
      ) : route.name === 'tavolo' ? (
        <Tavolo />
      ) : route.name === 'incontri' ? (
        <Incontri />
      ) : route.name === 'npc' ? (
        <NpcApp />
      ) : route.name === 'rolls' ? (
        <RollLogScreen id={route.id} />
      ) : route.name === 'net' ? (
        <NetScreen />
      ) : route.name === 'notices' ? (
        <NoticesScreen id={route.id} />
      ) : (
        <AbilityScreen i={route.i} />
      )}
    </Animated.View>
  );
}

/**
 * Quando la finestra cambia impaginazione (telefono, tablet, PC con barra stretta o larga)
 * la nuova si assesta con una breve dissolvenza e un leggero zoom, invece di scattare.
 */
function LayoutMorph({ mode, children }: { mode: string; children: React.ReactNode }) {
  const c = useColors();
  const a = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 420, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [mode, a]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.View
        style={{
          flex: 1,
          opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
          transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

export default function Root() {
  const { width } = useWindowDimensions();
  const nav = useNav();
  const mode = !nav.desk ? 'phone' : width < SPLIT_MIN ? 'tablet' : width < 1600 ? 'desk' : 'wide';
  return (
    <BallWipeProvider>
      <LayoutMorph mode={mode}>
        {nav.desk ? <PcShell /> : <Phone />}
      </LayoutMorph>
      <TurnWindow />
      <RulesSheet />
      {nav.desk ? <EvoWatcher /> : null}
      {nav.desk ? <Welcome /> : null}
      <ArtPrefetch />
      <LoginLoad />
    </BallWipeProvider>
  );
}

/** scarica subito le illustrazioni dei tuoi Pokémon: così ci sono anche al tavolo senza rete */
function ArtPrefetch() {
  const sheets = useMySheets();
  const key = sheets.map((s) => s.sk).join(',');
  useEffect(() => {
    prefetchArt(sheets.map((s) => (spByKey[s.sk] != null ? ART[spByKey[s.sk]] : null)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

/** telefono: il guscio con l'Hub e le nove app */
function Phone() {
  return <Shell />;
}
