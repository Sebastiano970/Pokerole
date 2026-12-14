// Guscio del telefono: Hub come radice, ogni app con la sua pila, Recenti, Strumenti, Roto,
// ingressi per app (E3), uscita «Torna nella tessera» (E5) e accensione C5
import { FxHiddenCtx } from '../../ui/fxkit';
import { onOpenSheet } from '../../state/openSheet';
import { News } from '../News';
import { EvoWatcher } from '../sheet/EvoWatcher';
import { setHubJump } from '../../state/sysBus';
import { useMasterLobby } from '../../state/lobbyRows';
import { npcDeck } from '../../state/npcs';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud, useColors, useMySheets, useSettings, useTrainer } from '../../state/store';
import type { RouteBody } from '../../state/nav';
import { RULES } from '../../core/rulesRef';
import { bz, kf, run, EASE_IN } from '../../ui/fx/kf';
import { appById, MAX_RECENT, type AppId, type EntryFx } from './apps';
import { ShellCtx, type Rect, type ShellApi } from './ShellCtx';
import { Hub } from './Hub';
import { AppFrame } from './AppFrame';
import { SysBar, BAR_H } from './SysBar';
import { EntryLayer, FX_TIME, useAppReveal, type EntryInfo } from './Entry';
import { Recents } from './Recents';
import * as ViewShot from 'react-native-view-shot';
import { Tools } from './Tools';
import { RotoSheet } from './RotoSheet';
import { BootLayer, useBoot } from './Boot';
import { Welcome } from '../Welcome';

/** durata dell'uscita: bozza E5 «Spegnimento» (x2, 600 ms) × 1,7 */
const EXIT_MS = 600 * 1.7;

interface Entering {
  id: AppId;
  fx: EntryFx;
  from: Rect;
  n: number;
}
interface Exiting {
  id: AppId;
  to: Rect;
  n: number;
}

function AppLayer({ id, shown, entering, entryT, exiting, exitT, onPlace, shot }: { id: AppId; shown: boolean; entering: Entering | null; entryT: Animated.Value; exiting: Exiting | null; exitT: Animated.Value; onPlace: (id: AppId, p: string) => void; shot: (id: AppId, fn: (() => Promise<string | null>) | null) => void }) {
  // foto dell'app per la sua carta nei Recenti (bozza P0): si scatta quando la lasci. Sul sito non c'è: carta disegnata
  const box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    shot(id, async () => {
      if (!ViewShot.captureRef || !box.current) return null;
      try {
        return await ViewShot.captureRef(box as Parameters<typeof ViewShot.captureRef>[0], { format: 'jpg', quality: 0.7, result: 'tmpfile', width: 480 });
      } catch {
        return null;
      }
    });
    return () => shot(id, null);
  }, [id, shot]);
  const c = useColors();
  const { width: W, height: H } = useWindowDimensions();
  const isIn = entering?.id === id;
  const isOut = exiting?.id === id;
  // Android: se si stacca un'animazione col driver nativo, la vista resta com'era all'ultimo fotogramma (qui: schiacciata
  // e trasparente) e riaprendo l'app dall'Hub non si vedeva più. L'uscita resta quindi agganciata finché l'app è nascosta;
  // riaprendola, l'Hub rimette exitT a 0 (vista normale) prima di mostrarla.
  const wasOut = useRef(false);
  if (isOut) wasOut.current = true;
  else if (shown) wasOut.current = false;
  const keepOut = isOut || wasOut.current;
  const rv = useAppReveal(entryT, isIn ? entering!.fx : 'fade');
  // uscita «Spegnimento» (bozza E5, x2): l'app si chiude come un vecchio schermo. Si schiaccia in una riga
  // luminosa, la riga si stringe in un punto, il punto brilla e si spegne; sotto c'è già l'Hub.
  const ins = useSafeAreaInsets();
  const reduced = useSettings().motionNow === 'reduced';
  const A = H - BAR_H - ins.bottom;
  const out = useMemo(() => {
    if (!keepOut) return null;
    if (reduced) {
      const z = exitT.interpolate({ inputRange: [0, 1], outputRange: [0, 0] });
      return { wrap: { opacity: exitT.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }, glow: z, dot: { opacity: z } };
    }
    const d = A / 2 - H / 2; // perno al centro della parte visibile (sopra la barra di sistema)
    return {
      wrap: {
        opacity: kf(exitT, 1, [[0, 1], [0.72, 1], [0.73, 0], [1, 0]]),
        transform: [
          { translateY: d },
          { scaleY: kf(exitT, 1, [[0, 1], [0.42, 0.006], [1, 0.006]]) },
          { scaleX: kf(exitT, 1, [[0, 1], [0.42, 1], [0.72, 0.002], [1, 0.002]]) },
          { translateY: -d },
        ],
      },
      glow: kf(exitT, 1, [[0, 0], [0.42, 0.85], [0.72, 0.95], [0.73, 0], [1, 0]]),
      dot: {
        opacity: kf(exitT, 1, [[0, 0], [0.66, 0], [0.74, 1], [1, 0]]),
        transform: [{ scale: kf(exitT, 1, [[0, 0.4], [0.66, 0.4], [0.74, 1], [1, 0.2]]) }],
      },
    };
  }, [keepOut, exitT, A, H, reduced]);
  return (
    <>
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: c.bg, display: shown || isOut ? 'flex' : 'none', overflow: 'hidden', zIndex: isOut ? 2 : 1 },
        isIn ? { opacity: rv.op } : null,
        out ? out.wrap : null,
      ]}
      pointerEvents={shown && !isOut ? 'auto' : 'none'}
    >
      <Animated.View style={[{ flex: 1 }, isIn ? { transform: [{ translateY: rv.ty }, { scale: rv.sc }] } : null]}>
        <View ref={box} collapsable={false} style={{ flex: 1, backgroundColor: c.bg }}>
          <FxHiddenCtx.Provider value={!shown && !isOut}>
            <AppFrame id={id} onPlace={onPlace} />
          </FxHiddenCtx.Provider>
        </View>
      </Animated.View>
      {out && isOut ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: out.glow }]} /> : null}
    </Animated.View>
    {out && isOut ? (
      // il punto di luce che resta un attimo al centro dello schermo
      <Animated.View pointerEvents="none" style={[styles.dot, { left: W / 2 - 9, top: A / 2 - 9 }, out.dot]} />
    ) : null}
    </>
  );
}

export function Shell() {
  const { width: W, height: H } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const { motionNow, prefs } = useSettings();
  const cloud = useCloud();
  const sheets = useMySheets();
  const { t: trainer } = useTrainer();
  const barH = BAR_H + ins.bottom;
  const A = H - barH;

  const [cur, setCur] = useState<AppId | null>(null);
  const [recents, setRecents] = useState<AppId[]>([]);
  const [entering, setEntering] = useState<Entering | null>(null);
  const [exiting, setExiting] = useState<Exiting | null>(null);
  const [bounce, setBounce] = useState(0);
  const [pop, setPop] = useState<{ id: AppId; n: number } | null>(null);
  const [tools, setTools] = useState(false);
  const [recentsOpen, setRecentsOpen] = useState(false);
  const [roto, setRoto] = useState(false);
  const [places, setPlaces] = useState<Record<string, string>>({});
  const [shots, setShots] = useState<Record<string, string>>({});
  const shooters = useRef(new Map<AppId, () => Promise<string | null>>());
  const regShot = useCallback((id: AppId, fn: (() => Promise<string | null>) | null) => {
    if (fn) shooters.current.set(id, fn);
    else shooters.current.delete(id);
  }, []);
  /** scatta la foto dell'app che stai lasciando */
  const snap = useCallback((id: AppId | null) => {
    const fn = id ? shooters.current.get(id) : null;
    if (!id || !fn) return;
    fn().then((u) => u && setShots((x) => ({ ...x, [id]: u })), () => {});
  }, []);
  const openRecents = useCallback(
    (v: boolean) => {
      if (v && !st.current.recentsOpen) snap(st.current.cur);
      setRecentsOpen(v);
    },
    [snap],
  );
  const [routeTick, setRouteTick] = useState(0);
  const entryT = useRef(new Animated.Value(1)).current;
  const exitT = useRef(new Animated.Value(0)).current;
  const entryA = useRef<Animated.CompositeAnimation | null>(null);
  const tiles = useRef(new Map<AppId, (cb: (r: Rect) => void) => void>());
  const backs = useRef(new Map<AppId, () => boolean>());
  const routes = useRef(new Map<AppId, RouteBody>());
  const st = useRef({ cur, exiting, entering, tools, recentsOpen, roto });
  st.current = { cur, exiting, entering, tools, recentsOpen, roto };
  const seq = useRef(0);
  const boot = useBoot();

  const measure = (id: AppId, cb: (r: Rect) => void) => {
    const m = tiles.current.get(id);
    if (!m) return cb({ x: 0, y: 0, w: 0, h: 0 });
    let done = false;
    const once = (r: Rect) => {
      if (done) return;
      done = true;
      cb(r);
    };
    m(once);
    setTimeout(() => once({ x: 0, y: 0, w: 0, h: 0 }), 120);
  };

  const skipEntry = () => {
    entryA.current?.stop();
    entryT.setValue(1);
    setEntering(null);
  };

  const open = useCallback(
    (id: AppId, route?: RouteBody) => {
      if (route) routes.current.set(id, route);
      // l'app che riapri torna alla forma normale (vedi wasOut in AppLayer)
      if (!st.current.exiting) exitT.setValue(0);
      setRecentsOpen(false);
      setTools(false);
      setRoto(false);
      setRecents((l) => [id, ...l.filter((x) => x !== id)].slice(0, MAX_RECENT));
      if (st.current.cur && st.current.cur !== id) snap(st.current.cur);
      if (st.current.cur === id) {
        setRouteTick((x) => x + 1);
        return;
      }
      if (motionNow === 'off') {
        setCur(id);
        setRouteTick((x) => x + 1);
        return;
      }
      const fx: EntryFx = motionNow === 'reduced' ? 'fade' : appById(id).fx;
      measure(id, (from) => {
        const n = ++seq.current;
        entryA.current?.stop();
        entryT.setValue(0);
        setEntering({ id, fx, from: from.w ? from : { x: W / 2 - 31, y: A / 2 - 31, w: 62, h: 62 }, n });
        setCur(id);
        setRouteTick((x) => x + 1);
        requestAnimationFrame(() => {
          entryA.current = run(entryT, FX_TIME[fx].total, () => setEntering((e) => (e && e.n === n ? null : e)), fx === 'fade' ? 1 : undefined);
        });
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [motionNow, W, A],
  );

  const toHub = useCallback(() => {
    const s = st.current;
    if (s.tools || s.recentsOpen || s.roto) {
      setTools(false);
      setRecentsOpen(false);
      setRoto(false);
      if (s.cur == null) return;
    }
    if (s.exiting) return;
    if (s.cur == null) {
      setBounce((x) => x + 1);
      return;
    }
    const id = s.cur;
    snap(id);
    if (s.entering) skipEntry();
    if (motionNow === 'off') {
      setCur(null);
      return;
    }
    measure(id, (to) => {
      const n = ++seq.current;
      setExiting({ id, to, n });
      exitT.setValue(0);
      // senza driver nativo: con quello, su Android la vista dell'app restava schiacciata e trasparente anche dopo
      // (le proprietà messe dal driver nativo non tornano indietro da sole) e riaprendola dall'Hub non si vedeva.
      // È una sola vista per un secondo: col thread JS resta fluida.
      Animated.timing(exitT, { toValue: 1, duration: motionNow === 'reduced' ? 260 : EXIT_MS, easing: motionNow === 'reduced' ? Easing.linear : Easing.bezier(0.6, 0, 0.3, 1), useNativeDriver: false }).start(() => {
        setCur((c) => (c === id ? null : c));
        setExiting((e) => (e && e.n === n ? null : e));
        setPop({ id, n });
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionNow]);

  const back = useCallback(() => {
    const id = st.current.cur;
    if (st.current.recentsOpen) return setRecentsOpen(false);
    if (id == null) return;
    const fn = backs.current.get(id);
    if (!fn || !fn()) toHub();
  }, [toHub]);

  // «Apri la scheda» dalle animazioni degli eventi e dagli scambi
  useEffect(() => onOpenSheet((id) => open('team', { name: 'sheet', id })), [open]);

  // tasto Indietro di Android: prima Recenti, poi l'app aperta; nell'Hub l'app si chiude come sempre
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (st.current.recentsOpen) {
        setRecentsOpen(false);
        return true;
      }
      if (st.current.cur == null) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const close = useCallback((id: AppId) => {
    setShots((x) => {
      const n = { ...x };
      delete n[id];
      return n;
    });
    setRecents((l) => l.filter((x) => x !== id));
    setCur((c) => (c === id ? null : c));
  }, []);

  const api = useMemo<ShellApi>(
    () => ({
      cur,
      recents,
      open,
      toHub,
      back,
      resume: (id) => {
        if (!st.current.exiting) exitT.setValue(0);
        setRecents((l) => [id, ...l.filter((x) => x !== id)]);
        setCur(id);
      },
      close,
      closeAll: () => {
        setShots({});
        setRecents([]);
        setCur(null);
        setRecentsOpen(false);
      },
      bounce,
      pop,
      registerTile: (id, m) => {
        tiles.current.set(id, m);
        return () => {
          if (tiles.current.get(id) === m) tiles.current.delete(id);
        };
      },
      registerBack: (id, fn) => {
        backs.current.set(id, fn);
        return () => {
          if (backs.current.get(id) === fn) backs.current.delete(id);
        };
      },
      takeRoute: (id) => {
        const r = routes.current.get(id) ?? null;
        routes.current.delete(id);
        return r;
      },
      routeTick,
      tools,
      setTools,
      recentsOpen,
      setRecentsOpen: openRecents,
      roto,
      setRoto,
      rotoNews: cloud.status === 'error',
      online: !cloud.user || cloud.status !== 'offline',
      rotoMood: cloud.user && cloud.status === 'offline' ? 'sleep' : cloud.status === 'error' ? 'warning' : tools ? 'curious' : recentsOpen ? 'surprised' : 'happy',
      barH,
      entering: entering?.id ?? null,
    }),
    [cur, recents, open, toHub, back, close, bounce, pop, routeTick, tools, recentsOpen, roto, cloud.status, cloud.user, cloud.live, barH, entering],
  );

  // le schermate speciali (sopra a tutto) possono riportare all'Hub
  useEffect(() => {
    setHubJump(toHub);
    return () => setHubJump(null);
  }, [toHub]);

  const onPlace = useCallback((id: AppId, p: string) => setPlaces((o) => (o[id] === p ? o : { ...o, [id]: p })), []);
  const [gmLobby] = useMasterLobby();
  const info = useMemo<EntryInfo>(
    () => ({
      boxCount: sheets.filter((s) => !s.team).length,
      trainerName: trainer.name,
      trainerPhoto: trainer.photo,
      trainerAvatar: trainer.avatar,
      lobby: (() => {
        const l = cloud.lobbies.find((x) => x.id === trainer.lobby) || cloud.lobbies[0];
        return l ? 'COLLEGATO · ' + l.name.toUpperCase() : cloud.user ? 'PRONTO · NESSUNA LOBBY' : 'SENZA ACCOUNT';
      })(),
      ruleTitles: RULES.flatMap((s) => s.items.map((i) => i.t)),
      table: gmLobby
        ? (gmLobby.session.active ? 'SESSIONE ' + gmLobby.session.no : 'SESSIONE ' + (gmLobby.session.no + 1)) +
          ' · ' +
          ((n) => (n === 1 ? '1 GIOCATORE' : n + ' GIOCATORI'))(gmLobby.members.filter((m) => m.role !== 'gm').length)
        : undefined,
      npcs: () => (gmLobby ? npcDeck(gmLobby.id) : undefined),
    }),
    [sheets, trainer.name, trainer.photo, trainer.avatar, trainer.lobby, cloud.lobbies, cloud.user, gmLobby],
  );

  return (
    <ShellCtx.Provider value={api}>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <Animated.View style={[StyleSheet.absoluteFill, boot.active ? boot.root : null]}>
          <FxHiddenCtx.Provider value={cur != null && !exiting}>
            <Hub />
          </FxHiddenCtx.Provider>
          {recents.map((id) => (
            <AppLayer key={id} id={id} shown={cur === id} entering={entering} entryT={entryT} exiting={exiting} exitT={exitT} onPlace={onPlace} shot={regShot} />
          ))}
          {entering ? (
            <Pressable onPress={prefs.skip ? skipEntry : undefined} style={[styles.area, { height: A }]} accessibilityLabel={prefs.skip ? "Salta l'animazione" : undefined} accessibilityRole={prefs.skip ? 'button' : undefined}>
              <EntryLayer key={entering.n} fx={entering.fx} t={entryT} W={W} A={A} from={entering.from} color={appById(entering.id).color} info={info} />
            </Pressable>
          ) : null}
          <Recents places={places} shots={shots} />
          <SysBar />
          {boot.active ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: boot.white }]} /> : null}
        </Animated.View>
        <Tools visible={tools} onClose={() => setTools(false)} />
        <RotoSheet visible={roto} onClose={() => setRoto(false)} app={cur} />
        {boot.active ? <BootLayer t={boot.t} onSkip={boot.skip} /> : (
          <>
            <News />
            <EvoWatcher />
            <Welcome />
          </>
        )}
      </View>
    </ShellCtx.Provider>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', zIndex: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF', shadowColor: '#BFF0FF', shadowOpacity: 1, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 12 },
  area: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 20, overflow: 'hidden' },
});
