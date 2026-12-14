// Versione per PC (bozze PC1–PC11 del Master, PCG1–PCG11 del giocatore):
// barra scura in alto, binario delle app a sinistra, scorciatoie in basso.
// Ogni app ha la sua pila di pagine; le schermate del telefono si riusano dentro le pagine larghe.
import { TallgrassLogo } from '../../../ui/Brand';
import { onOpenSheet } from '../../../state/openSheet';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavProvider, useNav, type RouteBody, type ShellLink } from '../../../state/nav';
import { useCloud, useColors, useSettings, useTrainer } from '../../../state/store';
import { useLobbyData, useLobbyRows, useMasterLobby, usePlayerLobby, useRole } from '../../../state/lobbyRows';
import { NoticeTodoWatch, useNoticeTodo } from '../../../state/noticeTodo';
import { clock, sessionSeconds, type LobbySession } from '../../../core/session';
import { F } from '../../../ui/theme';
import { ShellCtx, type ShellApi } from '../../shell/ShellCtx';
import type { AppId } from '../../shell/apps';
import { Body } from '../../shell/AppFrame';
import { Layer } from '../../Root';
import { Tools } from '../../shell/Tools';
import { RotoSheet } from '../../shell/RotoSheet';
import { NoticesScreen } from '../../lobby/NoticesScreen';
import { useKeys } from '../DeskSidebar';
import { PcTeam } from './PcTeam';
import { PcBox } from './PcBox';
import { PcTrainer } from './PcTrainer';
import { PcBag } from './PcBag';
import { PcDex } from './PcDex';
import { PcNotes } from './PcNotes';
import { PcRules } from './PcRules';
import { PcSettings } from './PcSettings';
import { PlayerEnc } from '../../master/PlayerEnc';
import { PcEncPrep, PcNotices, PcNpc, PcTable } from './PcMaster';
import { PcSessionPage } from './PcSession';
import { PcLobby as PcLobbyPage } from './PcLobby';
import { PcTutorial, tutorialWanted } from './PcTutorial';
import { onOpenNews } from '../../News';
import { useMySheets } from '../../../state/store';
import { P, TOP_H, FOOT_H, RAIL_W, SlashCtx, PaneShownCtx, PcLobbyCtx, type PcLobby, RailIcon, ICON_PATHS as I, memberColor, TutTarget } from './pcTheme';
import { LobbyPicker } from '../../../ui/LobbyPicker';

export type PcKey = AppId | 'avvisi';

interface RailItem {
  k: PcKey;
  label: string;
  /** colore della voce accesa (giocatore: colore dell'app; Master: sempre scuro) */
  on: string;
  d: string;
}

const PLAYER: RailItem[] = [
  { k: 'team', label: 'Squadra', on: '#D8402B', d: I.team },
  { k: 'enc', label: 'Incontri', on: '#2E9E62', d: I.enc },
  { k: 'lobby', label: 'Lobby', on: '#0B6F8F', d: I.lobby },
  { k: 'box', label: 'Box', on: '#5A62C8', d: I.box },
  { k: 'trainer', label: 'Allenatore', on: '#7A4FB5', d: I.trainer },
  { k: 'bag', label: 'Zaino', on: '#B07A12', d: I.bag },
  { k: 'dex', label: 'Pokédex', on: '#1BA6CF', d: I.dex },
  { k: 'notes', label: 'Note', on: '#C9477A', d: I.notes },
  { k: 'rules', label: 'Regole', on: '#4D5C67', d: I.rules },
];
const MASTER: RailItem[] = [
  { k: 'plancia', label: 'Plancia', on: P.ink, d: I.plancia },
  { k: 'tavolo', label: 'Tavolo', on: P.ink, d: I.tavolo },
  { k: 'enc', label: 'Incontri', on: P.ink, d: I.enc },
  { k: 'avvisi', label: 'Avvisi', on: P.ink, d: I.avvisi },
  { k: 'npc', label: 'NPC', on: P.ink, d: I.npc },
  { k: 'dex', label: 'Pokédex', on: P.ink, d: I.dex },
  { k: 'notes', label: 'Note', on: P.ink, d: I.notes },
  { k: 'lobby', label: 'Lobby', on: P.ink, d: I.lobby },
  { k: 'rules', label: 'Regole', on: P.ink, d: I.rules },
];

/* ---------- barra in alto ---------- */

/** puntino verde che pulsa (bozza: .pulse 1,4 s × 1,7) */
export function PulseDot({ color = '#3FD483', size = 9 }: { color?: string; size?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1400 * 1.7, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [a]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        shadowColor: color,
        shadowOpacity: 1,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 0 },
        opacity: a.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.35, 1] }),
      }}
    />
  );
}

function sessionLine(s: LobbySession) {
  return [s.place, s.tod, s.wx].filter(Boolean).join(' · ').toUpperCase();
}

function Clock({ s }: { s: LobbySession }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!s.active || s.paused) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [s.active, s.paused]);
  return <Text style={st.clock}>{clock(sessionSeconds(s, now))}</Text>;
}

function TopBar({ master, go }: { master: boolean; go: (k: PcKey) => void }) {
  const cloud = useCloud();
  const { t } = useTrainer();
  const [gm] = useMasterLobby();
  const [pl] = usePlayerLobby();
  const todo = useNoticeTodo();
  const lobby = master ? gm : pl;
  const [pick, setPick] = useState(false);
  // la pillola in alto apre tutte le lobby (Master e giocatore insieme): sceglierne una cambia anche il ruolo
  const pickLobby = () => (cloud.user ? setPick(true) : go('lobby'));
  const s = lobby?.session;
  const live = !!s?.active;
  const nick = cloud.nickname || t.name || 'Allenatore';
  return (
    <View style={st.top}>
      <View style={st.brand}>
        <TallgrassLogo height={28} color="#DAFC22" />
        <Text style={st.brandS}>{master ? 'MASTER · PC' : 'GIOCATORE · PC'}</Text>
      </View>
      <Pressable
        onPress={pickLobby}
        style={(ps) => [st.sess, (ps as { hovered?: boolean }).hovered && { backgroundColor: 'rgba(255,255,255,0.12)' }]}
        accessibilityRole="button"
        accessibilityLabel={'Le tue lobby: cambia lobby, passa a ' + (master ? 'Giocatore' : 'Master') + ' o aggiungine una'}
      >
        {live ? <PulseDot /> : <View style={[st.dot, { backgroundColor: '#93A7B2' }]} />}
        <Text style={st.sessT}>{!lobby ? 'Nessuna lobby' : live ? 'Sessione ' + s!.no : s!.no ? 'Sessione ' + s!.no + ' chiusa' : 'In attesa della sessione'}</Text>
        <Text style={st.sessS} numberOfLines={1}>
          {lobby ? (live && sessionLine(s!)) || lobby.name.toUpperCase() : cloud.user ? 'ENTRA DALLA LOBBY' : 'SENZA ACCOUNT'}
        </Text>
        {master && live ? <Clock s={s!} /> : null}
        {cloud.user ? <Text style={st.sessPick}>{(master ? 'MASTER' : 'GIOCATORE') + ' ▾'}</Text> : null}
      </Pressable>
      <LobbyPicker visible={pick} onClose={() => setPick(false)} onAdded={() => go('lobby')} />
      <View style={{ flex: 1 }} />
      {master ? (
        <>
          <View style={st.people}>
            {(gm?.members ?? [])
              .filter((m) => m.role !== 'gm')
              .map((m, i) => (
                <View key={m.id} style={[st.person, { backgroundColor: memberColor(i) }]} accessibilityLabel={m.name}>
                  <Text style={st.personT}>{(m.name[0] || '?').toUpperCase()}</Text>
                  <View style={[st.personLed, { backgroundColor: cloud.live ? '#3FD483' : '#93A7B2' }]} />
                </View>
              ))}
          </View>
          <View style={[st.cmd, !cloud.live && { backgroundColor: 'rgba(255,255,255,0.08)' }]} accessibilityLabel="Il PC ha la priorità sul telefono">
            <Text style={[st.cmdT, !cloud.live && { color: '#9FB3BF' }]}>{cloud.live ? '● PC COMANDA · SALVATO NEL CLOUD' : '○ NON IN LINEA · SALVO SUL PC'}</Text>
          </View>
        </>
      ) : (
        <>
          <Pressable onPress={() => go('lobby')} style={st.avv} accessibilityRole="button" accessibilityLabel={'Avvisi' + (todo ? ', ' + todo + ' da fare' : '')}>
            <RailIcon d={I.avvisi} color="#FFFFFF" size={16} />
            <Text style={st.avvT}>Avvisi</Text>
            {todo ? (
              <View style={st.badge}>
                <Text style={st.badgeT}>{todo}</Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable onPress={() => go('trainer')} style={st.me} accessibilityRole="button" accessibilityLabel={'Allenatore ' + (t.name || nick)}>
            <View style={[st.meAv]}>
              <Text style={st.meAvT}>{(t.name || nick)[0]?.toUpperCase() || '?'}</Text>
            </View>
            <View>
              <Text style={st.meN}>{nick}</Text>
              <Text style={st.meS}>{[(t.name || '').toUpperCase(), RANKS_UP[t.rank] ?? '', t.money + ' ₽'].filter(Boolean).join(' · ')}</Text>
            </View>
          </Pressable>
        </>
      )}
    </View>
  );
}
const RANKS_UP = ['STARTER', 'ROOKIE', 'STANDARD', 'ADVANCED', 'EXPERT', 'ACE', 'MASTER', 'CHAMPION'];

/* ---------- binario ---------- */

function Rail({ items, cur, go }: { items: RailItem[]; cur: PcKey; go: (k: PcKey) => void }) {
  const c = useColors();
  const set = { k: 'settings' as PcKey, label: 'Impost.', on: '#4D5C67', d: I.settings };
  const one = (it: RailItem, i: number) => {
    const on = cur === it.k;
    return (
      <Pressable
        key={it.k}
        onPress={() => go(it.k)}
        style={(ps) => [st.rItem, { backgroundColor: on ? it.on : (ps as { hovered?: boolean }).hovered ? c.bg : 'transparent' }, it.k === 'settings' && { marginTop: 'auto' }]}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={(it.k === 'settings' ? 'Impostazioni' : it.label) + (i < 9 ? ' (tasto ' + (i + 1) + ')' : '')}
      >
        <RailIcon d={it.d} color={on ? '#FFFFFF' : c.muted} />
        <Text style={[st.rT, { color: on ? '#FFFFFF' : c.muted }]}>{it.label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[st.rail, { backgroundColor: c.surface, borderRightColor: c.line }]}>
      {items.map(one)}
      {one(set, 99)}
    </View>
  );
}

/* ---------- pagine ---------- */

function PcBody({ k, lobbyId, master }: { k: PcKey; lobbyId: string | null; master: boolean }) {
  if (k === 'team') return <PcTeam />;
  if (k === 'box') return <PcBox />;
  if (k === 'trainer') return <PcTrainer />;
  if (k === 'bag') return <PcBag />;
  if (k === 'dex') return <PcDex master={master} />;
  if (k === 'notes') return <PcNotes master={master} />;
  if (k === 'rules') return <PcRules />;
  if (k === 'settings') return <PcSettings master={master} />;
  if (k === 'avvisi') return <PcNotices />;
  if (k === 'plancia') return <PcSessionPage />;
  if (k === 'tavolo') return <PcTable />;
  if (k === 'npc') return <PcNpc />;
  if (k === 'enc' && master) return <PcEncPrep />;
  if (k === 'lobby') return <PcLobbyPage master={master} />;
  if (k === 'enc' && !master) return <PlayerEnc pc />;
  return <Body id={k} />;
}

function PcStack({ k, lobbyId, take, tick, master }: { k: PcKey; lobbyId: string | null; take: (k: PcKey) => RouteBody | null; tick: number; master: boolean }) {
  const nav = useNav();
  const c = useColors();
  useEffect(() => {
    const r = take(k);
    if (r) nav.push(r, 'fade');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
      <PcBody k={k} lobbyId={lobbyId} master={master} />
      {nav.stack.map((r) => (
        <Layer key={r.key} route={r} closing={!!nav.closing[r.key]} />
      ))}
    </View>
  );
}

function PcPane({
  k,
  shown,
  lobbyId,
  take,
  tick,
  register,
  home,
  slash,
  master,
}: {
  k: PcKey;
  shown: boolean;
  master: boolean;
  lobbyId: string | null;
  take: (k: PcKey) => RouteBody | null;
  tick: number;
  register: (k: PcKey, fn: () => boolean) => () => void;
  home: () => void;
  slash: (k: PcKey, fn: () => void) => () => void;
}) {
  const link = useMemo<ShellLink>(() => ({ register: (fn) => register(k, fn), toHub: home }), [k, register, home]);
  const reg = useCallback((fn: () => void) => slash(k, fn), [k, slash]);
  return (
    <View style={[StyleSheet.absoluteFill, { display: shown ? 'flex' : 'none' }]} pointerEvents={shown ? 'auto' : 'none'}>
      <SlashCtx.Provider value={reg}>
        <PaneShownCtx.Provider value={shown}>
          <NavProvider shell={link}>
            <PcStack k={k} lobbyId={lobbyId} take={take} tick={tick} master={master} />
          </NavProvider>
        </PaneShownCtx.Provider>
      </SlashCtx.Provider>
    </View>
  );
}

export default function PcShell() {
  const c = useColors();
  const cloud = useCloud();
  // Master o giocatore: lo sceglie l'interruttore in alto (solo a chi è Master di una lobby)
  const role = useRole();
  const [gm] = useMasterLobby();
  const tr0 = useTrainer().t.lobby;
  const master = role.master;
  const items = master ? MASTER : PLAYER;
  const home: PcKey = master ? 'plancia' : 'team';
  const [cur, setCur] = useState<PcKey>(home);
  const [seen, setSeen] = useState<PcKey[]>([home]);
  // cambiando modalità si riparte dalla pagina principale di quella modalità
  const firstMode = useRef(true);
  useEffect(() => {
    if (firstMode.current) {
      firstMode.current = false;
      return;
    }
    setCur(home);
    setSeen([home]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [master]);
  const [tools, setTools] = useState(false);
  const [roto, setRoto] = useState(false);
  const [tick, setTick] = useState(0);
  // tutorial delle novità: all'avvio (finché non scegli «non mostrarlo più»), o da Impostazioni
  const [tut, setTut] = useState(false);
  const mine = useMySheets();
  const ready = mine.length > 0 || master;
  useEffect(() => {
    if (!ready) return;
    let dead = false;
    tutorialWanted().then((v) => !dead && v && setTut(true));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  useEffect(() => onOpenNews(() => setTut(true)), []);
  const routes = useRef<Partial<Record<PcKey, RouteBody>>>({});
  const backs = useRef<Partial<Record<PcKey, (() => boolean)[]>>>({});
  const slashes = useRef<Partial<Record<PcKey, () => void>>>({});
  const slash = useCallback((k: PcKey, fn: () => void) => {
    slashes.current[k] = fn;
    return () => {
      if (slashes.current[k] === fn) delete slashes.current[k];
    };
  }, []);
  const curRef = useRef(cur);
  curRef.current = cur;

  // passando da giocatore a Master (o viceversa) si torna alla prima app
  useEffect(() => {
    if (!items.some((x) => x.k === curRef.current) && curRef.current !== 'settings') {
      setCur(home);
      setSeen((s) => (s.includes(home) ? s : [...s, home]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [master]);

  const go = useCallback((k: PcKey) => {
    setCur(k);
    setSeen((s) => (s.includes(k) ? s : [...s, k]));
  }, []);
  const toKey = useCallback((id: AppId): PcKey => (master && (id === 'team' || id === 'box') ? 'tavolo' : id), [master]);
  const register = useCallback((k: PcKey, fn: () => boolean) => {
    const l = (backs.current[k] = backs.current[k] ?? []);
    l.push(fn);
    return () => {
      backs.current[k] = (backs.current[k] ?? []).filter((f) => f !== fn);
    };
  }, []);
  const back = useCallback(() => {
    const l = backs.current[curRef.current] ?? [];
    for (let i = l.length - 1; i >= 0; i--) if (l[i]()) return true;
    return false;
  }, []);
  const take = useCallback((k: PcKey) => {
    const r = routes.current[k] ?? null;
    delete routes.current[k];
    return r;
  }, []);
  const goHome = useCallback(() => go(home), [go, home]);

  const api = useMemo<ShellApi>(
    () => ({
      cur: cur === 'avvisi' ? null : cur,
      recents: seen.filter((x): x is AppId => x !== 'avvisi'),
      open: (id, route) => {
        const k = toKey(id);
        if (route) routes.current[k] = route;
        go(k);
        setTick((n) => n + 1);
      },
      toHub: goHome,
      registerBack: (id, fn) => register(id, fn),
      back: () => {
        back();
      },
      resume: (id) => go(toKey(id)),
      close: () => {},
      closeAll: () => {},
      bounce: 0,
      pop: null,
      registerTile: () => () => {},
      takeRoute: (id) => take(toKey(id)),
      routeTick: tick,
      tools,
      setTools,
      recentsOpen: false,
      setRecentsOpen: () => {},
      roto,
      setRoto,
      rotoNews: false,
      online: cloud.live,
      rotoMood: cloud.live ? 'happy' : 'sleep',
      barH: 0,
    }),
    [cur, seen, tick, tools, roto, cloud.live, go, goHome, register, back, take, toKey],
  );
  // «Apri la scheda» dalle animazioni degli eventi e dagli scambi
  useEffect(() => (master ? undefined : onOpenSheet((id) => api.open('team', { name: 'sheet', id }))), [api, master]);

  // tasti: 1–9 app, Esc indietro, D dadi, N appunto veloce, / cerca (la pagina lo prende da sé)
  useKeys((key, typing) => {
    if (key === 'Escape') return back();
    if (typing) return false;
    if (key === '/' && slashes.current[curRef.current]) {
      slashes.current[curRef.current]!();
      return true;
    }
    const n = Number(key);
    if (n >= 1 && n <= items.length) {
      go(items[n - 1].k);
      return true;
    }
    if (!master && (key === 'd' || key === 'D')) {
      setTools(true);
      return true;
    }
    if (!master && (key === 'n' || key === 'N')) {
      api.open('notes');
      return true;
    }
    if (master && (key === 'a' || key === 'A')) {
      go('avvisi');
      return true;
    }
    return false;
  });

  const lobbyId = (master ? gm?.id : (cloud.lobbies.find((l) => l.id === tr0 && l.role === 'player') ?? cloud.lobbies.find((l) => l.role === 'player'))?.id) ?? null;
  const lr = useLobbyRows(master ? (gm?.id ?? null) : null);
  const ld = useLobbyData(lr.rows);
  const pcLobby = useMemo<PcLobby | null>(() => (master ? { rows: lr.rows, setRows: lr.setRows, load: lr.load, data: ld } : null), [master, lr.rows, lr.setRows, lr.load, ld]);

  return (
    <ShellCtx.Provider value={api}>
      <PcLobbyCtx.Provider value={pcLobby}>
        <View style={[st.root, { backgroundColor: c.bg }]}>
          <TopBar master={master} go={go} />
          <View style={{ flex: 1, flexDirection: 'row', minHeight: 0 }}>
            <TutTarget id="rail" style={{ flexDirection: 'row' }}>
              <Rail items={items} cur={cur} go={go} />
            </TutTarget>
            <TutTarget id="page" style={{ flex: 1, minWidth: 0 }}>
              {seen.map((k) => (
                <PcPane key={k} k={k} shown={cur === k} lobbyId={lobbyId} take={take} tick={tick} register={register} home={goHome} slash={slash} master={master} />
              ))}
            </TutTarget>
          </View>
          <Foot master={master} />
          <Tools visible={tools} onClose={() => setTools(false)} />
          <RotoSheet visible={roto} onClose={() => setRoto(false)} app={cur === 'avvisi' ? null : cur} />
          {!master ? <NoticeTodoWatch /> : null}
          <PcTutorial master={master} visible={tut} onClose={() => setTut(false)} go={go} home={goHome} />
        </View>
      </PcLobbyCtx.Provider>
    </ShellCtx.Provider>
  );
}

function Foot({ master }: { master: boolean }) {
  const c = useColors();
  const { rollMode } = useSettings();
  const keys = master ? ['1–9 · APP', 'T · TIRO NASCOSTO', 'A · ANNUNCIO', '/ · CERCA'] : ['1–9 · APP', 'D · DADI', 'N · APPUNTO VELOCE', '/ · CERCA'];
  return (
    <View style={[st.foot, { backgroundColor: c.surface, borderTopColor: c.line }]}>
      {keys.map((k) => (
        <Text key={k} style={[st.footT, { color: c.muted }]}>
          {k}
        </Text>
      ))}
      <View style={{ flex: 1 }} />
      <Text style={[st.footT, { color: c.muted }]}>{master ? '✓ SALVATO NEL CLOUD SOLO QUANDO CAMBIA QUALCOSA' : 'TIRI: ' + (rollMode === 'live' ? 'DAL VIVO' : 'NELL’APP') + ' (IMPOSTAZIONI)'}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1 },
  top: { height: TOP_H, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, backgroundColor: P.ink },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandS: { fontFamily: F.mono, fontSize: 10, color: '#93A7B2', letterSpacing: 1.2 },
  sess: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', maxWidth: 560 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  sessT: { fontFamily: F.bodyBold, fontSize: 14, color: '#FFFFFF' },
  sessS: { fontFamily: F.mono, fontSize: 11, color: '#9FB3BF', flexShrink: 1 },
  sessPick: { fontFamily: F.monoBold, fontSize: 10, color: '#FFFFFF', opacity: 0.85, marginLeft: 2 },
  clock: { fontFamily: F.mono, fontSize: 12, color: '#FFFFFF', marginLeft: 6 },
  people: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  person: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  personT: { fontFamily: F.monoBold, fontSize: 12, color: '#FFFFFF' },
  personLed: { position: 'absolute', right: -1, bottom: -1, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: P.ink },
  cmd: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: 'rgba(63,212,131,0.14)', justifyContent: 'center' },
  cmdT: { fontFamily: F.monoBold, fontSize: 10.5, color: '#7FF0B4' },
  avv: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)' },
  avvT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
  badge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: '#D8402B', alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontFamily: F.mono, fontSize: 10, color: '#FFFFFF' },
  me: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meAv: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#D8402B', alignItems: 'center', justifyContent: 'center' },
  meAvT: { fontFamily: F.display, fontSize: 15, color: '#FFFFFF' },
  meN: { fontFamily: F.bodyBold, fontSize: 14, color: '#FFFFFF' },
  meS: { fontFamily: F.mono, fontSize: 9.5, color: '#9FB3BF' },
  rail: { width: RAIL_W, borderRightWidth: 1, alignItems: 'center', gap: 6, paddingVertical: 12 },
  rItem: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 2 },
  rT: { fontFamily: F.bodyBold, fontSize: 9 },
  foot: { height: FOOT_H, flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 20, borderTopWidth: 1 },
  footT: { fontFamily: F.mono, fontSize: 10 },
});
