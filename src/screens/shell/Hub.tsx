// Hub: capsula di stato, saluto con l'ora, ricerca, incontro in corso, squadra e le nove app in griglia 3×3
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useColors, useMySheets, useSettings, useTrainer } from '../../state/store';
import { RANKS, CONDS } from '../../core/constants';
import { pname } from '../../core/db';
import { pickResults } from '../../core/search';
import { searchRef } from '../../core/rulesRef';
import { A as ABIL, M } from '../../core/db';
import { abName, mvName } from '../../core/i18n';
import { RankBall } from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconClose } from '../../ui/icons';
import { useTurns } from '../../state/turns';
import { useFightView } from '../../state/fight';
import type { PubFight } from '../../core/fight';
import { turnOrder } from '../../core/turns';
import { useOverlay } from '../../ui/overlay';
import { APPS, type AppDef } from './apps';
import { useMasterLobby, useRole } from '../../state/lobbyRows';
import { sessionSeconds } from '../../core/session';
import { useShell } from './ShellCtx';
import { Capsule, HeaderFade } from './Capsule';
import { NoticeTodoWatch, useNoticeTodo } from '../../state/noticeTodo';
import { LobbyPicker, useCurrentLobby } from '../../ui/LobbyPicker';
import { Plancia } from '../master/Plancia';

function Tile({ a, disabled, extra }: { a: AppDef; disabled?: string; extra?: string }) {
  const c = useColors();
  const sh = useShell();
  const ov = useOverlay();
  const ref = useRef<{ measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void } | null>(null);
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(
    () =>
      sh.registerTile(a.id, (cb) =>
        ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => cb({ x, y, w, h })),
      ),
    [a.id, sh.registerTile],
  );
  // dopo l'uscita la tessera dell'app rimbalza
  const popN = sh.pop?.id === a.id ? sh.pop.n : 0;
  useEffect(() => {
    if (!popN) return;
    pop.setValue(0.6);
    Animated.timing(pop, { toValue: 1, duration: 480 * 1.4, easing: Easing.bezier(0.3, 1.8, 0.5, 1), useNativeDriver: true }).start();
  }, [popN, pop]);
  const own = useBadge(a.id);
  const badge = extra || own;
  return (
    <Pressable
      onPress={() => (disabled ? ov.toast(disabled) : sh.open(a.id))}
      style={st.tileW}
      accessibilityRole="button"
      accessibilityLabel={a.label + (badge ? ' (' + badge + ')' : '')}
      accessibilityState={{ disabled: !!disabled }}
    >
      <View ref={ref as never} collapsable={false}>
      <Animated.View style={[st.tile, { backgroundColor: a.color, opacity: disabled ? 0.45 : 1, transform: [{ scale: pop }] }]}>
        <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d={a.icon} />
        </Svg>
        {/* bozza K1: bordo interno più scuro in basso (inset 0 -4px), niente ombra di sistema: su Android diventava un quadrato grigio */}
        <View style={st.tileShade} pointerEvents="none" />
        {badge ? (
          <View style={[st.badge, { backgroundColor: a.id === 'lobby' && own ? '#D8402B' : c.ink, borderColor: c.bg }]}>
            <Text style={[st.badgeT, { color: a.id === 'lobby' && own ? '#FFFFFF' : c.surface }]}>{badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      </View>
      <Text style={[st.tileT, { color: c.ink }]} numberOfLines={1}>
        {a.label}
      </Text>
    </Pressable>
  );
}

/** numeretti sulle tessere: Pokémon nel Box, lobby, turno in corso */
function useBadge(id: string): string {
  const todo = useNoticeTodo();
  const mine = useMySheets();
  const cloud = useCloud();
  const turns = useTurns();
  const { master } = useSettings();
  if (id === 'box') {
    const n = mine.filter((s) => !s.team).length;
    return n ? String(n) : '';
  }
  // la Lobby mostra quanti avvisi hai da fare (tiri chiesti, ricompense da ritirare)
  if (id === 'lobby') return todo ? String(todo) : '';
  if (id === 'enc' && master && turns.current != null) return 'T' + (turnOrder(turns.list).findIndex((f) => f.id === turns.current) + 1);
  return '';
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(i);
  }, []);
  return String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
}

/** ricerca dell'Hub: Pokémon, mosse, abilità e regole insieme */
function Search() {
  const c = useColors();
  const { lang } = useSettings();
  const sh = useShell();
  const [q, setQ] = useState('');
  const res = useMemo(() => {
    const s = q.trim();
    if (s.length < 2) return null;
    const poke = pickResults(s, { t1: '', t2: '', rank: '', sort: 'dex' }).slice(0, 4);
    const ref = searchRef(s);
    return { poke, moves: ref.moves.slice(0, 3), abils: ref.abils.slice(0, 3), rules: ref.rules.slice(0, 3) };
  }, [q]);
  const go = (fn: () => void) => {
    setQ('');
    fn();
  };
  const Row = ({ k, t, s, onPress }: { k: string; t: string; s: string; onPress: () => void }) => (
    <Pressable key={k} onPress={onPress} style={({ pressed }) => [st.res, { opacity: pressed ? 0.7 : 1, borderTopColor: c.line }]} accessibilityRole="button">
      <Text style={[st.resT, { color: c.ink }]} numberOfLines={1}>
        {t}
      </Text>
      <Text style={[st.resS, { color: c.muted }]}>{s}</Text>
    </Pressable>
  );
  const empty = res && !res.poke.length && !res.moves.length && !res.abils.length && !res.rules.length;
  return (
    <View style={[st.search, { backgroundColor: c.surface }]}>
      <View style={st.searchRow}>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14 M20 20l-4-4" />
        </Svg>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Cerca Pokémon, mosse, regole"
          placeholderTextColor={c.muted}
          style={[st.searchIn, { color: c.ink }]}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Cerca Pokémon, mosse e regole"
        />
        {q ? (
          <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel="Cancella la ricerca">
            <IconClose color={c.muted} size={16} />
          </Pressable>
        ) : null}
      </View>
      {res ? (
        <View style={{ paddingBottom: 6 }}>
          {res.poke.map((p) => (
            <Row key={'p' + p.d + p.n} k={'p' + p.d} t={pname(p)} s="POKÉMON" onPress={() => go(() => sh.open('dex', { name: 'poke', i: p.i }))} />
          ))}
          {res.moves.map((i) => (
            <Row key={'m' + i} k={'m' + i} t={mvName(M[i].n, lang)} s="MOSSA" onPress={() => go(() => sh.open('dex', { name: 'move', i }))} />
          ))}
          {res.abils.map((i) => (
            <Row key={'a' + i} k={'a' + i} t={abName(ABIL[i].n, lang)} s="ABILITÀ" onPress={() => go(() => sh.open('dex', { name: 'abil', i }))} />
          ))}
          {res.rules.map((r) => (
            <Row key={'r' + r.sec.k + r.item.t} k={'r' + r.item.t} t={r.item.t} s="REGOLA" onPress={() => go(() => sh.open('rules'))} />
          ))}
          {empty ? <Text style={[st.resS, { color: c.muted, padding: 12 }]}>Nessun risultato per «{q.trim()}»</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** incontro in corso nella lobby (giocatori e Master): turno, round, chi agisce e l'ordine */
function LobbyFight({ pub }: { pub: PubFight }) {
  const c = useColors();
  const sh = useShell();
  const list = pub.list.filter((x) => !x.caught && !x.fled);
  const cur = pub.list[pub.cur];
  const trainer = pub.list.find((x) => x.side === 'f' && x.who && x.who !== 'SELVATICO');
  const shown = list.slice(0, 4);
  return (
    <Pressable onPress={() => sh.open('enc')} style={[st.card, { backgroundColor: c.surface, borderLeftColor: c.ok }]} accessibilityRole="button" accessibilityLabel="Incontro in corso: apri Incontri">
      <View style={st.cardTop}>
        <Text style={[st.cardH, { color: c.ink }]}>Incontro in corso</Text>
        <Text style={[st.mono, { color: c.ok }]}>{'TURNO ' + (pub.cur + 1) + ' · ROUND ' + pub.round}</Text>
      </View>
      <Text style={[st.cardS, { color: c.ink }]} numberOfLines={1}>
        {trainer ? 'Sfida con un allenatore' : 'Pokémon selvatici'}
        {' · tocca a '}
        <Text style={{ fontFamily: F.bodyBold }}>{cur?.name || '—'}</Text>
      </Text>
      <View style={[st.fl, { borderTopColor: c.line }]}>
        {shown.map((f) => {
          const on = f.key === cur?.key;
          return (
            <View key={f.key} style={st.flRow}>
              <View style={[st.flDot, { backgroundColor: on ? c.ok : c.line }]} />
              <Text style={[st.flN, { color: on ? c.ink : c.muted, fontFamily: on ? F.bodyBold : F.body }]} numberOfLines={1}>
                {f.side === 'f' && f.who && f.who !== 'SELVATICO' ? 'Allenatore ' + f.who + ' · ' + f.name : f.name}
              </Text>
              <Text style={[st.mono, { color: c.muted }]}>{'INIZ ' + f.ini}</Text>
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}

/** incontro in corso (Master, senza lobby): ordine dei turni con chi agisce */
function Fight() {
  const c = useColors();
  const sh = useShell();
  const turns = useTurns();
  const { master } = useSettings();
  if (!master || turns.current == null) return null;
  const order = turnOrder(turns.list);
  const cur = order.find((f) => f.id === turns.current);
  return (
    <Pressable onPress={() => sh.open('enc')} style={[st.card, { backgroundColor: c.surface, borderLeftColor: c.ok }]} accessibilityRole="button" accessibilityLabel="Incontro in corso: apri Incontri">
      <View style={st.cardTop}>
        <Text style={[st.cardH, { color: c.ink }]}>Incontro in corso</Text>
        <Text style={[st.mono, { color: c.ok }]}>{'TURNO ' + (turnOrder(turns.list).findIndex((f) => f.id === turns.current) + 1) + ' · ROUND ' + turns.round}</Text>
      </View>
      <Text style={[st.cardS, { color: c.ink }]}>
        Tocca a <Text style={{ fontFamily: F.bodyBold }}>{cur?.name || '—'}</Text>
      </Text>
      <View style={[st.fl, { borderTopColor: c.line }]}>
        {order.slice(0, 4).map((f) => (
          <View key={f.id} style={st.flRow}>
            <View style={[st.flDot, { backgroundColor: f.id === turns.current ? c.ok : c.line }]} />
            <Text style={[st.flN, { color: f.id === turns.current ? c.ink : c.muted, fontFamily: f.id === turns.current ? F.bodyBold : F.body }]} numberOfLines={1}>
              {f.name}
            </Text>
            <Text style={[st.mono, { color: c.muted }]}>{'INIZ ' + f.total}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/** Master: riquadro scuro della Plancia (sessione e gruppo della sua lobby) */
function MasterCard() {
  const sh = useShell();
  const cloud = useCloud();
  const [lobby] = useMasterLobby();
  const [now, setNow] = useState(Date.now());
  const live = !!lobby && lobby.session.active && !lobby.session.paused;
  useEffect(() => {
    if (!live) return;
    const iv = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(iv);
  }, [live]);
  if (!lobby) return null;
  const s = lobby.session;
  const pl = lobby.members.filter((m) => m.role !== 'gm');
  const on = pl.filter((m) => (cloud.online[lobby.id] ?? []).includes(m.id)).length;
  const sec = sessionSeconds(s, now);
  const line = s.active ? 'Sessione ' + s.no + (s.paused ? ' in pausa' : ' in corso · ' + Math.floor(sec / 3600) + ':' + String(Math.floor((sec % 3600) / 60)).padStart(2, '0')) : 'Apri la sessione ' + (s.no + 1);
  return (
    <Pressable onPress={() => sh.open('plancia')} style={({ pressed }) => [st.gm, { transform: [{ scale: pressed ? 0.98 : 1 }] }]} accessibilityRole="button" accessibilityLabel={'Plancia del Master, ' + lobby.name + ': ' + line}>
      <View style={[st.gmLed, { backgroundColor: live ? '#3FD483' : s.active ? '#F2C81E' : '#93A7B2' }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.gmK} numberOfLines={1}>
          {'PLANCIA DEL MASTER · ' + lobby.name.toUpperCase()}
        </Text>
        <Text style={st.gmT} numberOfLines={1}>
          {line}
        </Text>
        <Text style={st.gmS}>{pl.length ? on + ' di ' + pl.length + (pl.length === 1 ? ' giocatore collegato' : ' giocatori collegati') : 'Nessun giocatore, per ora'}</Text>
      </View>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#9FB3BF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M9 6l6 6-6 6" />
      </Svg>
    </Pressable>
  );
}

/** riga della squadra: sfere del Rank e chi è KO o ha una condizione */
function Team() {
  const c = useColors();
  const sh = useShell();
  const team = useMySheets().filter((s) => s.team).slice(0, 6);
  const ko = team.filter((s) => s.hp <= 0).length;
  const cond = new Map<string, number>();
  team.forEach((s) => Object.entries(s.cond || {}).forEach(([k, on]) => on && cond.set(k, (cond.get(k) || 0) + 1)));
  const condTxt = [...cond.entries()].map(([k, n]) => n + ' ' + (CONDS.find((x) => x[0] === k)?.[1] || k).toUpperCase());
  const txt = [ko ? ko + ' KO' : '', ...condTxt].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={() => sh.open('team')} style={[st.team, { backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel={'Squadra: ' + team.length + ' Pokémon'}>
      <Text style={[st.teamH, { color: c.ink }]}>Squadra</Text>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {team.map((s) => (
          <RankBall key={s.id} rank={RANKS[s.rank]} size={24} />
        ))}
        {!team.length ? <Text style={[st.cardS, { color: c.muted }]}>nessun Pokémon</Text> : null}
      </View>
      <View style={{ flex: 1 }} />
      {txt ? (
        <Text style={[st.mono, { color: c.danger }]} numberOfLines={1}>
          {txt}
        </Text>
      ) : (
        <Text style={[st.mono, { color: c.muted }]}>{team.length + ' / 6'}</Text>
      )}
    </Pressable>
  );
}

export function Hub() {
  const c = useColors();
  const sh = useShell();
  const cloud = useCloud();
  const { t, list } = useTrainer();
  const clock = useClock();
  // Hub già aperto e premi il tasto Hub: rimbalzo
  const hop = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    hop.setValue(0);
    Animated.timing(hop, { toValue: 1, duration: 520, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }).start();
  }, [sh.bounce, hop]);
  const role = useRole();
  const [gmL] = useMasterLobby();
  // la lotta in corso: in modalità Master quella della sua lobby, da giocatore quella dove gioca l'allenatore
  const lobby = role.master ? gmL : cloud.lobbies.find((l) => l.id === t.lobby && l.role === 'player') || cloud.lobbies.find((l) => l.role === 'player');
  const fv = useFightView(lobby?.id || null);
  const live = fv.pub && fv.pub.live && !fv.pub.end ? fv.pub : null;
  const cur = useCurrentLobby();
  const [pick, setPick] = useState(false);
  const sub = cur.lobby && !cur.gm ? cur.lobby.code + ' · GIOCATORE' : lobby ? 'LOBBY ' + lobby.code : cloud.user ? (cloud.live ? 'IN LINEA' : 'CLOUD') : 'SU QUESTO TELEFONO';
  const name = t.name || (list.length > 1 ? 'Allenatore' : 'Allenatore');
  // modalità Master: l'Hub è direttamente la Plancia (con l'interruttore per tornare all'Hub da giocatore)
  if (role.master)
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B1620', zIndex: 0 }]}>
        <NoticeTodoWatch />
        <Animated.View style={{ flex: 1, transform: [{ translateY: hop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 10, 0] }) }] }}>
          <Plancia hub />
        </Animated.View>
      </View>
    );
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, zIndex: 0 }]}>
      <NoticeTodoWatch />
      <Capsule
        noBack
        title="Hub"
        sub={sub}
        onPress={() => setPick(true)}
        pressLabel="Hub: cambia lobby, passa a Master o entra in una nuova"
        right={<GearButton onPress={() => sh.open('settings')} />}
      />
      <LobbyPicker visible={pick} onClose={() => setPick(false)} onAdded={(_, gm) => !gm && sh.open('lobby')} />
      <Animated.View style={{ flex: 1, transform: [{ translateY: hop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 10, 0] }) }] }}>
        <ScrollView contentContainerStyle={[st.body, { paddingBottom: sh.barH + 24 }]} keyboardShouldPersistTaps="handled">
          <View style={st.hello}>
            <Text style={[st.h1, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {'Ciao, ' + name}
            </Text>
            <Text style={[st.mono, { color: c.muted }]}>{clock}</Text>
          </View>
          <Search />
          {live ? <LobbyFight pub={live} /> : <Fight />}
          <Team />
          <View style={[st.grid, { backgroundColor: c.surface }]}>
            {APPS.map((a) => (
              <Tile key={a.id} a={a} extra={a.id === 'enc' && live ? 'T' + (live.cur + 1) : undefined} />
            ))}
          </View>
        </ScrollView>
      </Animated.View>
      <HeaderFade top={60} />
    </View>
  );
}

function GearButton({ onPress }: { onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={[st.gear, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Impostazioni">
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1" />
      </Svg>
    </Pressable>
  );
}

const st = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  hello: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  h1: { fontFamily: F.display, fontSize: 28, flexShrink: 1 },
  mono: { fontFamily: F.mono, fontSize: 10.5 },
  search: { borderRadius: 22, overflow: 'hidden' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 14 },
  searchIn: { flex: 1, fontFamily: F.body, fontSize: 14, padding: 0, backgroundColor: 'transparent' },
  res: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1 },
  resT: { flex: 1, fontFamily: F.bodySemi, fontSize: 14 },
  resS: { fontFamily: F.mono, fontSize: 10 },
  gm: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: '#15252F', borderWidth: 1, borderColor: '#23394A' },
  gmLed: { width: 10, height: 10, borderRadius: 5 },
  gmK: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 1, color: '#7FA3B5' },
  gmT: { fontFamily: F.display, fontSize: 17, color: '#E6F0F4' },
  gmS: { fontFamily: F.body, fontSize: 12.5, color: '#93A7B2' },
  card: { borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, borderLeftWidth: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardH: { fontFamily: F.display, fontSize: 16 },
  cardS: { fontFamily: F.body, fontSize: 13, marginTop: 2 },
  fl: { marginTop: 6, borderTopWidth: 1 },
  flRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  flDot: { width: 8, height: 8, borderRadius: 4 },
  flN: { flex: 1, fontSize: 13 },
  team: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, paddingVertical: 10, paddingHorizontal: 14 },
  teamH: { fontFamily: F.display, fontSize: 15 },
  grid: { borderRadius: 26, paddingTop: 16, paddingBottom: 14, paddingHorizontal: 8, flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  tileW: { width: '33.333%', alignItems: 'center', gap: 7 },
  tile: { width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  tileShade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 20, borderBottomWidth: 4, borderColor: 'rgba(0,0,0,0.14)' },
  tileT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  badge: { position: 'absolute', top: -4, right: -6, minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  badgeT: { fontFamily: F.monoBold, fontSize: 10.5 },
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
