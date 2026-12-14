// Archivio NPC del Master (fase 9.4, bozza M3): lista con ricerca e filtri, scheda del personaggio (informazioni
// da far scoprire a tutti o ad alcuni, note segrete, squadra con «visto/non visto», evoluzione) e modulo per
// crearlo o cambiarlo. «Vista giocatore» mostra la stessa scheda come la vedono i giocatori.
import { TutTarget } from '../desk/pc/pcTheme';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image as RNImage, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useCloud } from '../../state/cloud';
import { useColors } from '../../state/store';
import type { Lobby } from '../../state/cloudTypes';
import { useMasterLobby } from '../../state/lobbyRows';
import { npcActions, useNpcs } from '../../state/npcs';
import { pickImage, uploadImage } from '../../state/lobbyImages';
import { useShellMaybe } from '../shell/ShellCtx';
import { Capsule } from '../shell/Capsule';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { bz, SLOW } from '../../ui/fx/kf';
import { IconBack, IconPlus, IconSearch } from '../../ui/icons';
import { Image } from '../../ui/Img';
import { DrawnAvatar } from '../../ui/DrawnAvatar';
import { SPRITES } from '../../data/images';
import { RANKS } from '../../core/constants';
import { norm, P, pname, spByKey, speciesKey } from '../../core/db';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { factOn, monName, type Npc, type NpcData, type NpcFrame, type NpcFact, type NpcMon, type NpcSeen, NPC_FILTERS, NPC_ROLES, NPC_TEAM_MAX, npcEvo, npcMatch, npcMonSheet, seenState, toggleSeen } from '../../core/npc';
import { goTo } from './go';
import { NpcStatsView } from './NpcStats';
import { FoeSheet } from './FoeSheet';
import { evolveSheet } from '../../core/evolution';
import type { Sheet } from '../../core/types';
import { T_ATTRS, T_SKILL_GROUPS, T_SKILLS } from '../../core/trainer';
import { useNav } from '../../state/nav';
import { SHINY_GOLD, thumbOf } from '../../ui/shiny';
import { photoFrame } from '../../core/photoFrame';
import { PhotoEditor } from '../trainer/PhotoEditor';
import { isPf, loadPhoto, pfId, shrinkTo } from '../../core/photos';

const PURPLE = '#7A4FB5';
const SECRET_BG = '#FFF6D8';
const SECRET_RING = '#F2DD8E';
const LOCK = 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3';
const OPEN = 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2';
const INFO = 'M12 8h.01 M11 12h1v5h1';

const Ico = ({ d, size = 16, color = '#FFFFFF' }: { d: string; size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d={d} stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** entrata «np-card» (sale di 14 px, 0,4 s ×1,7, sfasate di 0,05 s) / «np-in» / «np-open» */
function Enter({ children, style, delay = 0, dy = 14, from = 0.97, dur = 400 }: { children: React.ReactNode; style?: object; delay?: number; dy?: number; from?: number; dur?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: dur * SLOW, delay: delay * SLOW, easing: bz(0.2, 1.1, 0.35, 1), useNativeDriver: true }).start();
  }, [a, delay, dur]);
  return (
    <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

function Press({ onPress, style, children, label, disabled, role = 'button', checked }: { onPress?: () => void; style?: object; children: React.ReactNode; label?: string; disabled?: boolean; role?: 'button' | 'radio' | 'checkbox' | 'switch'; checked?: boolean }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'button' ? { disabled: !!disabled } : { checked: !!checked, disabled: !!disabled }}
      style={({ pressed }) => [style, { opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed && !disabled ? 0.97 : 1 }] }]}
    >
      {children}
    </Pressable>
  );
}

/** interruttore (0,25 s ×1,7) */
function Switch({ on, color = '#13202A' }: { on: boolean; color?: string }) {
  const a = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: on ? 1 : 0, duration: 250 * SLOW, useNativeDriver: true }).start();
  }, [a, on]);
  return (
    <View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: on ? color : '#D5E2E8' }}>
      <Animated.View style={{ position: 'absolute', left: 3, top: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }} />
    </View>
  );
}

/** proporzioni della cornice dell'editor (altezza / larghezza): a metà tra la scheda della lista e quella grande */
export const NPC_AR = 0.62;

/** ritratto dell'NPC: la foto (con l'inquadratura scelta nell'editor), oppure il ritratto disegnato sul colore del ruolo */
export function NpcFace({ portrait, pf, av, role, h, w, radius = 0 }: { portrait: string | null; pf?: NpcFrame; av: number; role: number; h: number; w?: number; radius?: number }) {
  const col = NPC_ROLES[role]?.[1] ?? PURPLE;
  const [bw, setBw] = useState(w ?? 0);
  const W = w ?? bw;
  let img: React.ReactNode = null;
  if (portrait && pf && W > 0) {
    // stessa inquadratura su riquadri di forma diversa: la foto copre il riquadro, poi posizione, rotazione e zoom
    // (la posizione è in larghezze della cornice dell'editor: si riporta alla larghezza di questo riquadro)
    // la cornice dell'editor (1 × NPC_AR) ingrandita fino a coprire questo riquadro: foto e spostamenti in scala
    const k = Math.max(W, h / NPC_AR);
    const f = photoFrame({ uri: '', ...pf }, k, k * NPC_AR);
    img = (
      <Image
        source={{ uri: portrait }}
        contentFit="fill"
        style={{ position: 'absolute', left: (W - f.w) / 2, top: (h - f.h) / 2, width: f.w, height: f.h, transform: [{ translateX: pf.x * k }, { translateY: pf.y * k }, { rotate: pf.r + 'deg' }, { scale: pf.z }] }}
      />
    );
  } else if (portrait) img = pf ? null : <Image source={{ uri: portrait }} style={StyleSheet.absoluteFill} contentFit="cover" />;
  return (
    <View onLayout={w ? undefined : (e) => setBw(Math.round(e.nativeEvent.layout.width))} style={{ height: h, width: w, borderRadius: radius, overflow: 'hidden', backgroundColor: col, alignItems: 'center', justifyContent: 'flex-end' }}>
      {portrait ? (
        img
      ) : (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.14)' }]} />
          <View style={{ marginBottom: -h * 0.08 }}>
            <DrawnAvatar i={av % 6} size={h * 0.82} />
          </View>
        </>
      )}
    </View>
  );
}

const Mono = ({ children, color, size = 10 }: { children: React.ReactNode; color: string; size?: number }) => <Text style={{ fontFamily: F.monoBold, fontSize: size, letterSpacing: 1, color }}>{children}</Text>;

type View0 = { v: 'list' } | { v: 'detail'; id: string } | { v: 'form'; id: string | null } | { v: 'stats'; id: string };

export function NpcApp({ embedded }: { embedded?: boolean } = {}) {
  const [lobby] = useMasterLobby();
  const c = useColors();
  const sh = useShellMaybe();
  const nav = useNav();
  if (!lobby)
    return (
      <View style={{ flex: 1 }}>
        <Capsule title="NPC" sub="NESSUNA LOBBY" led={PURPLE} />
        <Text style={[st.p, { color: c.muted, margin: 20 }]}>Gli NPC ci sono solo dove sei Master. Crea una lobby dall’app Lobby.</Text>
        <Press onPress={() => goTo(sh, nav, 'lobby', '')} style={[st.big, { backgroundColor: c.ink, marginHorizontal: 20 }]}>
          <Text style={[st.bigT, { color: c.bg }]}>Apri la Lobby</Text>
        </Press>
      </View>
    );
  return <NpcOf key={lobby.id} lobby={lobby} embedded={embedded} />;
}

function NpcOf({ lobby, embedded }: { lobby: Lobby; embedded?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const { list, setList, err, load } = useNpcs(lobby.id);
  const act = useMemo(() => npcActions(cloud, lobby.id), [cloud, lobby.id]);
  const [view, setView] = useState<View0>({ v: 'list' });
  const [q, setQ] = useState('');
  const [filt, setFilt] = useState(0);
  const [busy, setBusy] = useState(false);
  const bottom = (sh?.barH ?? 0) + 16;

  const run = async (f: () => Promise<unknown>, done?: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await f();
      if (done) ov.toast(done);
      await load();
      return true;
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** cambio immediato sulla copia (si vede subito), poi salvataggio */
  const patch = (n: Npc, v: Partial<Pick<Npc, 'data' | 'notes' | 'hidden' | 'portrait'>>, done?: string) => {
    setList((l) => (l ? l.map((x) => (x.id === n.id ? { ...x, ...v } : x)) : l));
    act
      .update(n.id, v)
      .then(() => done && ov.toast(done))
      .catch((e) => {
        ov.toast(e instanceof Error ? e.message : String(e));
        load();
      });
  };

  const all = list ?? [];
  const vis = all.filter(NPC_FILTERS[filt][1]).filter((n) => npcMatch(n, q));
  const cur = view.v !== 'list' && view.id ? all.find((n) => n.id === view.id) ?? null : null;

  const formV =
    view.v === 'form' ? (
      <NpcForm
        lobby={lobby}
        npc={view.id ? cur : null}
        busy={busy}
        bottom={bottom}
        onClose={() => setView(view.id ? { v: 'detail', id: view.id } : { v: 'list' })}
        onSave={async (data, o) => {
          if (view.id && cur) {
            const ok = await run(() => act.update(cur.id, { data, notes: o.notes, hidden: o.hidden, portrait: o.portrait }), 'Modifiche salvate');
            if (ok) setView({ v: 'detail', id: cur.id });
          } else {
            let id = '';
            const ok = await run(async () => (id = await act.create(data, o)), data.name + ' creato');
            if (ok && id) setView({ v: 'detail', id });
          }
        }}
        onDelete={() =>
          cur &&
          ov.confirm('Eliminare ' + (cur.data.name || 'questo NPC') + '?', 'Spariscono anche le sue informazioni e le note. Non si torna indietro.', 'Elimina', async () => {
            const ok = await run(() => act.remove(cur.id), 'NPC eliminato');
            if (ok) setView({ v: 'list' });
          }, true)
        }
      />
    ) : null;

  const detailV =
    view.v === 'detail' && cur ? <NpcDetail lobby={lobby} npc={cur} busy={busy} run={run} patch={patch} act={act} bottom={bottom} onBack={() => setView({ v: 'list' })} onEdit={() => setView({ v: 'form', id: cur.id })} onStats={() => setView({ v: 'stats', id: cur.id })} /> : null;
  const statsV =
    view.v === 'stats' && cur ? (
      <NpcStatsView
        key={cur.id}
        npc={cur}
        bottom={bottom}
        embedded={embedded}
        onBack={() => setView({ v: 'detail', id: cur.id })}
        onSave={(stats, rank) => {
          const now = all.find((n) => n.id === cur.id) ?? cur;
          patch(now, { data: { ...now.data, stats, rank } });
        }}
      />
    ) : null;
  if (!embedded && statsV) return statsV;
  if (!embedded && formV) return formV;
  if (!embedded && detailV) return detailV;

  const listV = (
    <View style={{ flex: 1 }}>
      {embedded ? null : <Capsule title="NPC" sub={all.length + ' NELLA LOBBY'} led={PURPLE} />}
      <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8, width: '100%', maxWidth: embedded ? undefined : 760, alignSelf: 'center' }}>
        <View style={[st.search, { backgroundColor: c.surface, borderColor: c.line }]}>
          <IconSearch size={18} color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Cerca per nome o luogo" placeholderTextColor={c.muted} style={[st.searchT, { color: c.ink }]} accessibilityLabel="Cerca un NPC per nome o luogo" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {NPC_FILTERS.map(([n, f], i) => (
            <Press key={n} onPress={() => setFilt(i)} role="radio" checked={filt === i} style={[st.filt, filt === i ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]}>
              <Text style={[st.filtT, { color: filt === i ? c.bg : c.ink }]}>{n}</Text>
              <Text style={[st.filtN, { color: filt === i ? c.bg : c.muted }]}>{all.filter(f).length}</Text>
            </Press>
          ))}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 80, width: '100%', maxWidth: embedded ? undefined : 760, alignSelf: 'center' }}>
        {list == null ? <Text style={[st.p, { color: c.muted, textAlign: 'center', marginTop: 30 }]}>Carico gli NPC…</Text> : null}
        {err ? <Text style={[st.p, { color: '#C2311E', textAlign: 'center', marginVertical: 10 }]}>{err}</Text> : null}
        <View style={st.grid}>
          {vis.map((n, i) => (
            <Enter key={n.id} delay={i * 50} style={embedded ? [st.cell, { width: '25%' }] : st.cell}>
              <Press onPress={() => setView({ v: 'detail', id: n.id })} label={(n.data.name || 'NPC') + (n.hidden ? ', segreto' : '')} style={[st.card, { backgroundColor: c.surface }]}>
                <View>
                  <NpcFace portrait={n.portrait} pf={n.data.pf} av={n.data.av} role={n.data.role} h={embedded ? 170 : 128} />
                  {n.hidden ? (
                    <View style={st.secret}>
                      <Ico d={LOCK} size={10} />
                      <Text style={st.secretT}>SEGRETO</Text>
                    </View>
                  ) : null}
                  <View style={[st.role, { backgroundColor: NPC_ROLES[n.data.role][1] }]}>
                    <Text style={st.roleT}>{NPC_ROLES[n.data.role][0].toUpperCase()}</Text>
                  </View>
                </View>
                <View style={{ paddingHorizontal: 11, paddingTop: 9, paddingBottom: 11, gap: 4 }}>
                  <Text style={[st.cardN, { color: c.ink }]} numberOfLines={1}>
                    {n.data.name || 'Senza nome'}
                  </Text>
                  {n.data.place ? (
                    <Text style={[st.cardS, { color: c.muted }]} numberOfLines={1}>
                      {n.data.place.toUpperCase()}
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', gap: 2, minHeight: 30, alignItems: 'center' }}>
                    {n.data.team.length ? (
                      n.data.team.slice(0, 4).map((m, k) => <Image key={k} source={SPRITES[spByKey[m.sk]]} style={{ width: 30, height: 30 }} contentFit="contain" />)
                    ) : (
                      <Text style={{ fontFamily: F.body, fontSize: 11.5, color: c.muted }}>Nessun Pokémon</Text>
                    )}
                  </View>
                </View>
              </Press>
            </Enter>
          ))}
        </View>
        {list && !vis.length && !err ? <Text style={[st.p, { color: c.muted, textAlign: 'center', padding: 30 }]}>{all.length ? 'Nessun NPC qui.' : 'Ancora nessun NPC. Crea il primo: Capopalestra, rivali, abitanti…'}</Text> : null}
      </ScrollView>
      <Press onPress={() => setView({ v: 'form', id: null })} label="Nuovo NPC" style={[st.fab, { bottom: bottom + 10 }]}>
        <IconPlus size={20} color="#FFFFFF" />
        <Text style={st.fabT}>Nuovo NPC</Text>
      </Press>
    </View>
  );
  if (!embedded) return listV;
  // PC (bozza PC5): l'elenco a sinistra, la scheda dell'NPC (o il modulo) a destra
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 14, padding: 14 }}>
      <View style={{ flex: 1, minWidth: 0, borderRadius: 20, backgroundColor: c.surface, overflow: 'hidden' }}>{listV}</View>
      <TutTarget id="npc-side" style={{ width: 460, borderRadius: 20, backgroundColor: c.bg, overflow: 'hidden' }}>
        {statsV ?? formV ?? detailV ?? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}>
            <Text style={{ fontFamily: F.body, fontSize: 13.5, color: c.muted, textAlign: 'center' }}>Scegli un NPC a sinistra per vederlo, rivelare le sue informazioni e portarlo in lotta.</Text>
          </View>
        )}
      </TutTarget>
    </View>
  );
}

type Act = ReturnType<typeof npcActions>;

/** riassunto delle statistiche nella pagina dell'NPC: tocca per compilarle (solo il Master) */
function StatsBox({ npc, onPress }: { npc: Npc; onPress: () => void }) {
  const c = useColors();
  const s = npc.data.stats;
  if (!s)
    return (
      <Press onPress={onPress} label="Compila le statistiche dell'NPC" style={[st.dash, { height: 52, borderColor: c.muted }]}>
        <Text style={[st.dashT, { color: c.muted, fontSize: 14 }]}>+ Compila le statistiche (come un allenatore)</Text>
      </Press>
    );
  const top = T_SKILLS.map((k) => [k, s.skills[k]] as const)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const lab = (k: string) => T_SKILL_GROUPS.flatMap((g) => g[1]).find((x) => x[0] === k)?.[1] ?? k;
  return (
    <Press onPress={onPress} label="Statistiche dell'NPC: tocca per modificarle" style={[st.box, { backgroundColor: c.surface, gap: 8 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Mono color={c.muted}>{'STATISTICHE · ' + RANKS[npc.data.rank].toUpperCase()}</Mono>
        <Mono color={c.muted}>MODIFICA ›</Mono>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {T_ATTRS.map(([k, l]) => (
          <View key={k} style={[st.statChip, { backgroundColor: c.soft }]}>
            <Text style={[st.statChipT, { color: c.muted }]}>{l}</Text>
            <Text style={[st.statChipV, { color: c.ink }]}>{s.attrs[k]}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontFamily: F.body, fontSize: 12.5, color: c.muted }} numberOfLines={2}>
        {'PS ' + (4 + s.attrs.vit + (npc.data.rank >= 6 ? 3 : 0)) + ' · Volontà ' + (s.attrs.ins + 3 + (npc.data.rank >= 6 ? 3 : 0)) + (top.length ? ' · ' + top.map(([k, v]) => lab(k) + ' ' + v).join(', ') : '')}
      </Text>
    </Press>
  );
}

function NpcDetail({ lobby, npc, busy, run, patch, act, bottom, onBack, onEdit, onStats }: { lobby: Lobby; npc: Npc; busy: boolean; run: (f: () => Promise<unknown>, done?: string) => Promise<boolean>; patch: (n: Npc, v: Partial<Pick<Npc, 'data' | 'notes' | 'hidden' | 'portrait'>>, done?: string) => void; act: Act; bottom: number; onBack: () => void; onEdit: () => void; onStats: () => void }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const [pv, setPv] = useState(false);
  const [sheet, setSheet] = useState<null | 'info' | 'add' | 'pick'>(null);
  // scheda completa di un Pokémon della squadra (indice in d.team)
  const [monOpen, setMonOpen] = useState<number | null>(null);
  const [ri, setRi] = useState<NpcFact | null>(null);
  const [riTo, setRiTo] = useState<string[]>([]);
  const [riN, setRiN] = useState(false);
  const [ai, setAi] = useState('');
  const players = lobby.members.filter((m) => m.role !== 'gm');
  const d = npc.data;
  const nOn = npc.facts.filter(factOn).length;
  const facts = pv ? npc.facts.filter((f) => f.to_all) : npc.facts;
  const team = pv ? d.team.filter((m) => m.seen) : d.team;
  const name = (u: string) => players.find((p) => p.id === u)?.name || 'giocatore';
  const setTeam = (t: NpcMon[], done?: string) => patch(npc, { data: { ...d, team: t } }, done);
  /** apre la scheda del Pokémon: se non c'è ancora la crea (dal Pokédex, con il suo Rank) e la salva */
  const openMon = (i: number) => {
    const m = d.team[i];
    if (!m) return;
    if (!m.s || m.s.sk !== m.sk) {
      const s0 = npcMonSheet(m);
      if (!s0) return ov.toast('Scheda non disponibile per questo Pokémon');
      setTeam(d.team.map((x, j) => (j === i ? { ...x, s: s0 } : x)));
    }
    setMonOpen(i);
  };
  const monM = monOpen != null ? d.team[monOpen] : undefined;
  const monS = monM ? (monM.s && monM.s.sk === monM.sk ? monM.s : npcMonSheet(monM)) : null;

  const show = () =>
    run(async () => {
      await act.show(npc.id, true, false);
      // nella chat di gruppo: il ritratto (se c'è) con le informazioni che tutti conoscono
      const known = npc.facts.filter((f) => f.to_all).map((f) => f.body);
      const cap = (d.name || 'Nuovo personaggio') + (d.place ? ' · ' + d.place : '') + (known.length ? '\n' + known.join('\n') : '');
      if (npc.portrait) {
        const id = await uploadImage(cloud, lobby.id, npc.portrait);
        await cloud.rpc('send_message', { l: lobby.id, kind: 'img', body: cap, extra: { img: id, npc: npc.id } });
      } else await cloud.rpc('send_message', { l: lobby.id, kind: 'gm', body: cap, extra: { npc: npc.id } });
    }, (npc.portrait ? 'Immagine di ' : 'Presentazione di ') + (d.name || 'NPC') + ' mandata nella chat di gruppo, con le ' + npc.facts.filter((f) => f.to_all).length + ' informazioni per tutti');

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 40 }}>
        <Enter dy={0} dur={380}>
          <View style={{ height: 290 }}>
            <NpcFace portrait={npc.portrait} pf={d.pf} av={d.av} role={d.role} h={290} />
            <LinearGradient colors={['rgba(10,18,26,0)', 'rgba(10,18,26,0.85)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
            <Press onPress={pv ? () => setPv(false) : onBack} label="Indietro" style={[st.round, { left: 12 }]}>
              <IconBack size={18} color="#13202A" />
            </Press>
            {!pv ? (
              <>
                <Press onPress={onEdit} label="Modifica" style={[st.round, { right: 12 }]}>
                  <Ico d="M4 20h4l10-10-4-4L4 16z M14 6l4 4" color="#13202A" size={17} />
                </Press>
                <Press
                  onPress={() => patch(npc, { hidden: !npc.hidden }, npc.hidden ? 'Ora i giocatori lo conoscono' : 'Torna segreto: i giocatori non lo vedono più')}
                  label={npc.hidden ? 'Segreto: tocca per farlo conoscere' : 'Conosciuto: tocca per renderlo segreto'}
                  style={[st.known, { backgroundColor: npc.hidden ? 'rgba(10,18,26,0.8)' : 'rgba(46,158,98,0.9)' }]}
                >
                  <Ico d={npc.hidden ? LOCK : OPEN} size={12} />
                  <Text style={st.knownT}>{npc.hidden ? 'SEGRETO' : 'CONOSCIUTO'}</Text>
                </Press>
              </>
            ) : null}
            <Press onPress={() => setPv((x) => !x)} label={pv ? 'Torna alla vista del Master' : 'Guarda come lo vedono i giocatori'} style={[st.pvB, { backgroundColor: pv ? 'rgba(46,158,98,0.9)' : 'rgba(10,18,26,0.55)' }]}>
              <Text style={st.pvT}>{pv ? '◀ TORNA MASTER' : 'VISTA GIOCATORE ▶'}</Text>
            </Press>
            <View style={st.heroTxt} pointerEvents="none">
              {!pv ? (
                <View style={[st.role, { position: 'relative', alignSelf: 'flex-start', right: 0, bottom: 0, backgroundColor: NPC_ROLES[d.role][1] }]}>
                  <Text style={st.roleT}>{NPC_ROLES[d.role][0].toUpperCase()}</Text>
                </View>
              ) : null}
              <Text style={st.heroN}>{pv && npc.hidden ? '???' : d.name || 'Senza nome'}</Text>
              {d.place ? <Text style={st.heroP}>{d.place}</Text> : null}
            </View>
          </View>
        </Enter>
        <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 12, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {pv && npc.hidden ? (
            <View style={[st.box, { backgroundColor: c.dark ? '#2A2410' : SECRET_BG }]}>
              <Text style={[st.p, { color: c.dark ? '#F2DD8E' : '#4A3A00' }]}>È segreto: i giocatori non lo vedono per niente. Quando lo fai conoscere, vedranno nome, foto, le informazioni scoperte e i Pokémon visti.</Text>
            </View>
          ) : null}
          {!pv ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Press onPress={show} disabled={busy} label="Mostra al gruppo" style={[st.act, { backgroundColor: c.ink }]}>
                <Text style={[st.actT, { color: c.bg }]}>Mostra al gruppo</Text>
              </Press>
            </View>
          ) : null}
          {!pv ? (
            <View style={[st.box, { backgroundColor: c.surface, flexDirection: 'row' }]}>
              {(
                [
                  ['POKÉMON', String(d.team.length)],
                  ['RUOLO', NPC_ROLES[d.role][0]],
                ] as [string, string][]
              ).map(([k, v]) => (
                <View key={k} style={{ flex: 1 }}>
                  <Mono color={c.muted}>{k}</Mono>
                  <Text style={[st.factV, { color: c.ink }]}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {!pv ? <StatsBox npc={npc} onPress={onStats} /> : null}

          <View style={[st.box, { backgroundColor: c.surface, gap: 8 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Mono color={c.muted}>{pv ? 'COSA SAI DI LUI' : 'COSA SANNO I GIOCATORI'}</Mono>
              {!pv ? <Mono color="#2E9E62">{nOn + ' / ' + npc.facts.length + ' SBLOCCATE'}</Mono> : null}
            </View>
            {facts.map((f) => {
              const on = factOn(f);
              const who = on ? (f.to_all ? 'SBLOCCATA PER TUTTI' : 'SBLOCCATA PER ' + f.to_users.map(name).join(', ').toUpperCase()) : 'NASCOSTA · TOCCA PER SBLOCCARE';
              return (
                <Enter key={f.id} dy={10} from={1} dur={350}>
                  <Press
                    onPress={pv ? undefined : () => {
                      setRi(f);
                      setRiTo(f.to_all ? [] : f.to_users.slice());
                      setRiN(false);
                      setSheet('info');
                    }}
                    label={f.body + ': ' + who.toLowerCase()}
                    style={[st.fact, pv ? { backgroundColor: c.soft } : on ? { backgroundColor: c.dark ? '#16402A' : '#E3F5EA' } : { backgroundColor: c.soft, borderWidth: 1.5, borderColor: c.line }]}
                  >
                    <View style={[st.factI, { backgroundColor: pv ? PURPLE : on ? '#2E9E62' : '#4D5C67' }]}>
                      <Ico d={pv ? INFO : on ? OPEN : LOCK} size={14} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[st.factT, { color: on || pv ? c.ink : c.muted }]}>{f.body}</Text>
                      {!pv ? <Text style={[st.factS, { color: on ? (c.dark ? '#7EE2A8' : '#1E7A47') : '#8A98A3' }]}>{who}</Text> : null}
                    </View>
                  </Press>
                </Enter>
              );
            })}
            {pv && !facts.length ? <Text style={[st.p, { color: c.muted, fontSize: 13.5 }]}>Non sai ancora niente di lui.</Text> : null}
            {pv && npc.facts.some((f) => !f.to_all && f.to_users.length) ? <Text style={[st.p, { color: c.muted, fontSize: 12 }]}>Le informazioni sbloccate solo per alcuni le vede solo chi le ha scoperte.</Text> : null}
            {!pv ? (
              <Press
                onPress={() => {
                  setAi('');
                  setSheet('add');
                }}
                label="Aggiungi un'informazione nascosta"
                style={[st.dash, { borderColor: c.muted }]}
              >
                <Text style={[st.dashT, { color: c.muted }]}>+ Aggiungi un’informazione (parte nascosta)</Text>
              </Press>
            ) : null}
          </View>

          {!pv ? (
            <Press
              onPress={onEdit}
              label="Note segrete: tocca per modificarle"
              style={[st.box, { backgroundColor: c.dark ? '#2A2410' : SECRET_BG, borderWidth: 1, borderColor: c.dark ? '#5A4A10' : SECRET_RING }]}
            >
              <Mono color="#8A6400">NOTE SEGRETE · SOLO TU</Mono>
              <Text style={[st.p, { color: c.dark ? '#F2DD8E' : '#4A3A00', marginTop: 4, fontSize: 14.5 }]}>{npc.notes || 'Nessuna nota.'}</Text>
            </Press>
          ) : null}

          {!pv || team.length ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
              <Text style={[st.h3, { color: c.ink }]}>{pv ? 'Pokémon visti' : 'Squadra'}</Text>
              {!pv ? <Text style={{ fontFamily: F.mono, fontSize: 10, color: c.muted }}>{d.team.length + ' / ' + NPC_TEAM_MAX}</Text> : null}
            </View>
          ) : null}
          {team.map((m, k) => {
            const sk = pv ? m.seen! : m.sk;
            const ss = seenState(m);
            const evo = !pv ? npcEvo(m.sk) : null;
            const idx = d.team.indexOf(m);
            return (
              <Enter key={k + sk} dy={10} from={1} dur={350}>
                {/* per il Master: nome intero sopra (tocca per la scheda), pulsanti sotto a destra */}
                <View style={[st.mon, { backgroundColor: c.surface }, !pv && { flexWrap: 'wrap', justifyContent: 'flex-end', rowGap: 6 }]}>
                  <Press disabled={pv} onPress={() => openMon(idx)} label={'Apri la scheda di ' + monName(sk)} style={[{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }, !pv && { flexBasis: '100%' }]}>
                    <View style={[st.monI, { backgroundColor: c.soft }]}>
                      <Image source={thumbOf(spByKey[sk], !pv && m.sh)} style={{ width: 48, height: 48 }} contentFit="contain" />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[st.monN, { color: c.ink }]} numberOfLines={1}>
                        {(!pv && m.sh ? '✦ ' : '') + (!pv && m.s?.name && m.s.name !== monName(sk) ? m.s.name + ' · ' : '') + monName(sk)}
                      </Text>
                      <Text style={{ fontFamily: F.mono, fontSize: 10, color: c.muted }} numberOfLines={1}>
                        {pv ? 'ULTIMA VOLTA CHE L’HAI VISTO' : RANKS[m.rank].toUpperCase() + (ss === 'old' ? ' · VISTO COME ' + monName(m.seen!).toUpperCase() : '')}
                      </Text>
                    </View>
                    {!pv ? <Text style={{ fontFamily: F.mono, fontSize: 10, color: c.muted }}>SCHEDA ›</Text> : null}
                  </Press>
                  {evo ? (
                    <Press
                      onPress={() => {
                        // la scheda salvata evolve con lui (attributi, mosse e nome restano, come per i Pokémon dei giocatori)
                        let ns: Sheet | undefined;
                        if (m.s && spByKey[evo] != null) {
                          ns = JSON.parse(JSON.stringify(m.s)) as Sheet;
                          evolveSheet(ns, spByKey[evo]);
                        }
                        setTeam(d.team.map((x, j) => (j === idx ? { ...x, sk: evo, ...(ns ? { s: ns, rank: ns.rank } : {}) } : x)), monName(m.sk) + ' si è evoluto in ' + monName(evo) + (m.seen ? ': i giocatori lo vedranno così alla prossima lotta' : ''));
                      }}
                      label={'Fai evolvere ' + monName(m.sk) + ' in ' + monName(evo)}
                      style={[st.pill, { backgroundColor: c.dark ? '#2E2342' : '#F3E9FF' }]}
                    >
                      <Text style={[st.pillT, { color: c.dark ? '#C9A8F5' : PURPLE }]}>EVOLVI</Text>
                    </Press>
                  ) : null}
                  {!pv ? (
                    <Press
                      onPress={() => setTeam(d.team.map((x, j) => (j === idx ? { ...x, sh: x.sh ? undefined : true } : x)), m.sh ? monName(m.sk) + ' torna normale' : monName(m.sk) + ' è cromatico ✦')}
                      label={m.sh ? 'Cromatico: tocca per renderlo normale' : 'Segna cromatico'}
                      style={[st.x, { backgroundColor: m.sh ? SHINY_GOLD : c.soft }]}
                    >
                      <Text style={{ fontSize: 14, color: m.sh ? '#5A4300' : c.muted }}>✦</Text>
                    </Press>
                  ) : null}
                  {!pv ? (
                    <Press
                      onPress={() => setTeam(d.team.map((x, j) => (j === idx ? toggleSeen(x) : x)))}
                      label={ss === 'old' ? 'Aggiorna come lo vedono i giocatori' : ss === 'yes' ? 'Visto dai giocatori: tocca per toglierlo' : 'Mai visto: tocca se i giocatori l’hanno visto'}
                      style={[st.pill, { backgroundColor: ss === 'old' ? '#FFF3D1' : ss === 'yes' ? '#E3F5EA' : c.soft }]}
                    >
                      <Text style={[st.pillT, { color: ss === 'old' ? '#8A6400' : ss === 'yes' ? '#1E7A47' : '#8A98A3' }]}>{ss === 'old' ? 'AGGIORNA' : ss === 'yes' ? 'VISTO' : 'NON VISTO'}</Text>
                    </Press>
                  ) : null}
                  {!pv ? (
                    <Press onPress={() => setTeam(d.team.filter((_, j) => j !== idx))} label={'Togli ' + monName(m.sk) + ' dalla squadra'} style={[st.x, { backgroundColor: c.soft }]}>
                      <Text style={{ fontFamily: F.bodyBold, fontSize: 15, color: c.ink }}>×</Text>
                    </Press>
                  ) : null}
                </View>
              </Enter>
            );
          })}
          {!pv && !d.team.length ? (
            <View style={[st.box, { backgroundColor: c.surface }]}>
              <Text style={[st.p, { color: c.muted, textAlign: 'center', fontSize: 13.5 }]}>Non porta Pokémon. Aggiungine se deve lottare.</Text>
            </View>
          ) : null}
          {!pv ? (
            <Press onPress={() => (d.team.length >= NPC_TEAM_MAX ? ov.toast('Squadra piena: al massimo 6') : setSheet('pick'))} label="Aggiungi un Pokémon alla squadra" style={[st.dash, { height: 48, borderColor: c.muted }]}>
              <Text style={[st.dashT, { color: c.muted, fontSize: 14 }]}>+ Aggiungi Pokémon</Text>
            </Press>
          ) : null}
        </View>
      </ScrollView>

      {/* sblocca un'informazione */}
      <BottomSheet visible={sheet === 'info' && !!ri} onClose={() => setSheet(null)} title={ri && factOn(ri) ? 'Informazione sbloccata' : 'Sblocca un’informazione'}>
        {ri ? (
          <View style={{ gap: 10 }}>
            <View style={[st.box, { backgroundColor: c.soft }]}>
              <Text style={[st.p, { color: c.ink, fontSize: 14.5 }]}>{ri.body}</Text>
            </View>
            <Mono color={c.muted}>CHI LA SCOPRE</Mono>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[{ id: '', name: 'Tutti' }, ...players].map((p) => {
                const on = p.id ? riTo.includes(p.id) : !riTo.length;
                return (
                  <Press
                    key={p.id || 'all'}
                    role="checkbox"
                    checked={on}
                    onPress={() => setRiTo((t) => (!p.id ? [] : t.includes(p.id) ? t.filter((x) => x !== p.id) : [...t, p.id]))}
                    style={[st.chip, on ? { backgroundColor: c.ink, borderColor: c.ink } : { backgroundColor: c.surface, borderColor: c.line }]}
                  >
                    <Text style={[st.chipT, { color: on ? c.bg : c.ink }]}>{p.name || 'giocatore'}</Text>
                  </Press>
                );
              })}
            </View>
            <Press role="switch" checked={riN} onPress={() => setRiN((x) => !x)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[st.p, { color: c.ink, fontFamily: F.bodyBold, fontSize: 13.5 }]}>Manda anche un avviso</Text>
                <Text style={[st.p, { color: c.muted, fontSize: 12 }]}>{npc.hidden ? 'L’NPC è segreto: l’avviso parte quando lo fai conoscere.' : 'Spento: la scoprono quando aprono l’NPC.'}</Text>
              </View>
              <Switch on={riN} color="#3FD483" />
            </Press>
            <Press
              disabled={busy}
              onPress={async () => {
                const f = ri;
                setSheet(null);
                const all = !riTo.length;
                await run(() => act.reveal(f.id, all, riTo, riN), (all ? 'Sbloccata per tutti' : 'Sbloccata per ' + riTo.map(name).join(', ')) + (riN && !npc.hidden ? ' · avviso mandato' : ' · niente avviso'));
              }}
              style={[st.big, { flex: 0, backgroundColor: c.ink }]}
            >
              <Text style={[st.bigT, { color: c.bg }]}>{factOn(ri) ? 'Aggiorna' : 'Sblocca'}</Text>
            </Press>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 22 }}>
              {factOn(ri) ? (
                <Press
                  onPress={async () => {
                    setSheet(null);
                    await run(() => act.reveal(ri.id, false, [], false), 'Di nuovo nascosta');
                  }}
                  style={{ padding: 8 }}
                >
                  <Text style={[st.link, { color: c.ink }]}>Nascondi di nuovo</Text>
                </Press>
              ) : null}
              <Press
                onPress={async () => {
                  setSheet(null);
                  await run(() => act.removeFact(ri.id), 'Informazione eliminata');
                }}
                style={{ padding: 8 }}
              >
                <Text style={[st.link, { color: '#C2311E' }]}>Elimina</Text>
              </Press>
            </View>
          </View>
        ) : null}
      </BottomSheet>

      {/* nuova informazione */}
      <BottomSheet visible={sheet === 'add'} onClose={() => setSheet(null)} title="Nuova informazione">
        <View style={{ gap: 10 }}>
          <TextInput value={ai} onChangeText={setAi} multiline maxLength={600} placeholder="Cosa possono scoprire su di lui" placeholderTextColor={c.muted} style={[st.area, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Nuova informazione" />
          <Text style={[st.p, { color: c.muted, fontSize: 12 }]}>Parte nascosta: la sblocchi tu quando la scoprono.</Text>
          <Press
            disabled={!ai.trim() || busy}
            onPress={async () => {
              setSheet(null);
              await run(() => act.addFact(npc.id, ai, (npc.facts.at(-1)?.pos ?? 0) + 1), 'Aggiunta come nascosta');
            }}
            style={[st.big, { flex: 0, backgroundColor: c.ink }]}
          >
            <Text style={[st.bigT, { color: c.bg }]}>Aggiungi</Text>
          </Press>
        </View>
      </BottomSheet>

      <MonPick
        visible={sheet === 'pick'}
        onClose={() => setSheet(null)}
        onPick={(sk, rank) => {
          setSheet(null);
          const s0 = npcMonSheet({ sk, rank, seen: null });
          setTeam([...d.team, { sk, rank, seen: null, ...(s0 ? { s: s0 } : {}) }], monName(sk) + ' aggiunto alla squadra');
        }}
      />
      {monM && monS && !pv ? (
        <FoeSheet
          s={monS}
          sh={!!monM.sh}
          who={(d.name || 'NPC').toUpperCase()}
          onClose={() => setMonOpen(null)}
          onChange={(ns) => {
            const i = monOpen!;
            setTeam(d.team.map((x, j) => (j === i ? { ...x, s: ns, rank: ns.rank } : x)));
          }}
        />
      ) : null}
    </View>
  );
}

/** scegli un Pokémon da tutto il Pokédex, con il suo Rank */
function MonPick({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (sk: string, rank: number) => void }) {
  const c = useColors();
  const [q, setQ] = useState('');
  const [rank, setRank] = useState(1);
  useEffect(() => {
    if (visible) setQ('');
  }, [visible]);
  const found = useMemo(() => {
    const k = norm(q.trim());
    const out: number[] = [];
    for (let i = 0; i < P.length && out.length < 24; i++) {
      const p = P[i];
      if (!k ? !p.f : norm(pname(p)).includes(k) || String(p.d) === k) out.push(i);
    }
    return out;
  }, [q]);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Aggiungi alla squadra">
      <View style={{ gap: 10 }}>
        <Mono color={c.muted}>RANK DEL POKÉMON</Mono>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {RANKS.slice(0, 6).map((n, i) => (
            <Press key={n} role="radio" checked={rank === i} onPress={() => setRank(i)} style={[st.chip, { height: 30 }, rank === i ? { backgroundColor: c.ink, borderColor: c.ink } : { backgroundColor: c.surface, borderColor: c.line }]}>
              <Text style={[st.chipT, { fontSize: 12, color: rank === i ? c.bg : c.ink }]}>{n}</Text>
            </Press>
          ))}
        </View>
        <View style={[st.search, { backgroundColor: c.soft, borderColor: c.soft }]}>
          <IconSearch size={18} color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Cerca nel Pokédex (nome o numero)" placeholderTextColor={c.muted} style={[st.searchT, { color: c.ink }]} accessibilityLabel="Cerca un Pokémon" />
        </View>
        <View style={st.pickGrid}>
          {found.map((i) => (
            <Press key={i} onPress={() => onPick(speciesKey(P[i]), rank)} label={'Aggiungi ' + pname(P[i])} style={[st.pickC, { backgroundColor: c.soft }]}>
              <Image source={SPRITES[i]} style={{ width: 44, height: 44 }} contentFit="contain" />
              <Text style={{ fontFamily: F.bodyBold, fontSize: 10.5, color: c.ink }} numberOfLines={1}>
                {pname(P[i])}
              </Text>
            </Press>
          ))}
        </View>
        {!found.length ? <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>Nessun Pokémon con questo nome.</Text> : null}
      </View>
    </BottomSheet>
  );
}

/** crea o modifica un NPC */
function NpcForm({ lobby, npc, busy, bottom, onClose, onSave, onDelete }: { lobby: Lobby; npc: Npc | null; busy: boolean; bottom: number; onClose: () => void; onSave: (d: NpcData, o: { portrait: string | null; notes: string; hidden: boolean; first: string }) => void; onDelete: () => void }) {
  const c = useColors();
  const ov = useOverlay();
  const d0 = npc?.data;
  const [nn, setNn] = useState(d0?.name ?? '');
  const [np, setNp] = useState(d0?.place ?? '');
  const [role, setRole] = useState(d0?.role ?? 2);
  // il rango dell'NPC non si mostra né si sceglie: resta quello salvato (o Rookie)
  const rank = d0?.rank ?? 1;
  const [av, setAv] = useState(d0?.av ?? 0);
  const [photo, setPhoto] = useState<string | null>(npc?.portrait ?? null);
  const [pf, setPf] = useState<NpcFrame | undefined>(d0?.pf);
  const [edit, setEdit] = useState(false);
  const [first, setFirst] = useState('');
  const [notes, setNotes] = useState(npc?.notes ?? '');
  const [secret, setSecret] = useState(npc ? npc.hidden : false);
  void lobby;
  const ok = !!nn.trim();
  const pick = async () => {
    try {
      const p = await pickImage(600);
      if (p) {
        setPhoto(p.data);
        setPf({ w: p.w, h: p.h, x: 0, y: 0, z: 1, r: 0 });
        setEdit(true);
      }
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    }
  };
  /** foto vecchia senza misure: si leggono dall'immagine per poterla inquadrare */
  const frameIt = () => {
    if (!photo) return pick();
    if (pf) return setEdit(true);
    RNImage.getSize(
      photo,
      (w, h) => {
        setPf({ w, h, x: 0, y: 0, z: 1, r: 0 });
        setEdit(true);
      },
      () => pick(),
    );
  };
  /** dall'editor: la foto nuova (scelta lì dentro) torna come immagine da salvare nel cloud */
  const applied = async (ph: { uri: string; w: number; h: number; x: number; y: number; z: number; r: number }) => {
    setEdit(false);
    let data: string | null = ph.uri;
    try {
      if (isPf(ph.uri)) data = await loadPhoto(pfId(ph.uri), true);
      else if (!ph.uri.startsWith('data:')) data = (await shrinkTo(ph.uri, ph.w, ph.h, 600)).data;
    } catch {
      data = null;
    }
    if (!data) return ov.toast('Foto non leggibile, riprova');
    setPhoto(data);
    setPf({ w: ph.w, h: ph.h, x: ph.x, y: ph.y, z: ph.z, r: ph.r });
  };
  return (
    <Enter dy={0} dur={380} style={{ flex: 1 }}>
      <PhotoEditor
        visible={edit}
        id={'npc-' + (npc?.id ?? 'nuovo')}
        photo={photo && pf ? { uri: photo, ...pf } : undefined}
        ar={NPC_AR}
        title="Immagine dell'NPC"
        hint="Scegli una foto per l'NPC"
        onClose={() => setEdit(false)}
        onApply={applied}
        onRemove={() => {
          setEdit(false);
          setPhoto(null);
          setPf(undefined);
        }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8 }}>
        <Press onPress={onClose} label="Chiudi" style={[st.round, { position: 'relative', left: 0, top: 0, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface }]}>
          <Text style={{ fontSize: 20, color: c.ink }}>×</Text>
        </Press>
        <Text style={[st.h3, { color: c.ink, fontSize: 21 }]}>{npc ? 'Modifica NPC' : 'Nuovo NPC'}</Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, gap: 10, width: '100%', maxWidth: 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <Mono color={c.muted}>IMMAGINE</Mono>
        <View style={st.ports}>
          <Press onPress={frameIt} label={photo ? 'Inquadra o cambia la foto' : 'Scegli una foto dalla galleria'} style={[st.port, { backgroundColor: c.surface, borderWidth: 1.5, borderColor: photo ? PURPLE : c.line, borderStyle: photo ? 'solid' : 'dashed' }]}>
            {photo ? <NpcFace portrait={photo} pf={pf} av={av} role={role} h={84} w={84} /> : <Text style={[st.dashT, { color: c.muted, textAlign: 'center' }]}>Galleria</Text>}
          </Press>
          {Array.from({ length: 5 }, (_, i) => (
            <Press
              key={i}
              role="radio"
              checked={!photo && av === i}
              onPress={() => {
                setPhoto(null);
                setPf(undefined);
                setAv(i);
              }}
              label={'Ritratto disegnato ' + (i + 1)}
              style={[st.port, !photo && av === i ? { borderWidth: 3, borderColor: PURPLE } : null]}
            >
              <NpcFace portrait={null} av={i} role={role} h={84} />
            </Press>
          ))}
        </View>
        <Text style={[st.p, { color: c.muted, fontSize: 11.5 }]}>Una foto dalla galleria (toccala di nuovo per inquadrarla: posizione, zoom e rotazione) oppure un ritratto disegnato.</Text>
        <Mono color={c.muted}>NOME</Mono>
        <TextInput value={nn} onChangeText={setNn} maxLength={60} placeholder="Es. Nonna Clelia" placeholderTextColor={c.muted} style={[st.input, { backgroundColor: c.surface, color: c.ink }]} accessibilityLabel="Nome" />
        <Mono color={c.muted}>RUOLO</Mono>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {NPC_ROLES.map(([n, col], i) => (
            <Press key={n} role="radio" checked={role === i} onPress={() => setRole(i)} style={[st.chip, role === i ? { backgroundColor: col, borderColor: col } : { backgroundColor: c.surface, borderColor: c.line }]}>
              <Text style={[st.chipT, { color: role === i ? '#FFFFFF' : c.ink }]}>{n}</Text>
            </Press>
          ))}
        </View>
        <Mono color={c.muted}>DOVE SI TROVA</Mono>
        <TextInput value={np} onChangeText={setNp} maxLength={80} placeholder="Facoltativo · es. Lavandonia" placeholderTextColor={c.muted} style={[st.input, { backgroundColor: c.surface, color: c.ink, fontSize: 15 }]} accessibilityLabel="Dove si trova" />
        {!npc ? (
          <>
            <Mono color={c.muted}>PRIMA COSA CHE SANNO I GIOCATORI</Mono>
            <TextInput value={first} onChangeText={setFirst} multiline maxLength={600} placeholder="Quello che vedono o sentono dire di lui" placeholderTextColor={c.muted} style={[st.area, { backgroundColor: c.surface, color: c.ink }]} accessibilityLabel="Prima cosa che sanno i giocatori" />
          </>
        ) : null}
        <Mono color="#8A6400">NOTE SEGRETE · SOLO TU</Mono>
        <TextInput value={notes} onChangeText={setNotes} multiline maxLength={4000} placeholder="Segreti, intenzioni, cosa succede se…" placeholderTextColor={c.dark ? '#9A8A50' : '#8A7A40'} style={[st.area, { minHeight: 86, backgroundColor: c.dark ? '#2A2410' : SECRET_BG, borderWidth: 1, borderColor: c.dark ? '#5A4A10' : SECRET_RING, color: c.dark ? '#F2DD8E' : '#4A3A00' }]} accessibilityLabel="Note segrete" />
        <Press role="switch" checked={secret} onPress={() => setSecret((x) => !x)} style={[st.box, { backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={[st.p, { color: c.ink, fontFamily: F.bodyBold }]}>Segreto</Text>
            <Text style={[st.p, { color: c.muted, fontSize: 12 }]}>I giocatori non sanno ancora chi è.</Text>
          </View>
          <Switch on={secret} color={c.dark ? '#7A4FB5' : '#13202A'} />
        </Press>
        {npc ? (
          <Press onPress={onDelete} style={{ alignSelf: 'center', paddingVertical: 12 }}>
            <Text style={[st.link, { color: '#C2311E' }]}>Elimina NPC</Text>
          </Press>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: bottom, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Press
          disabled={!ok || busy}
          onPress={() => onSave({ name: nn.trim(), role, place: np.trim(), rank, av, team: d0?.team ?? [], ...(photo && pf ? { pf } : {}), ...(d0?.stats ? { stats: d0.stats } : {}) }, { portrait: photo, notes: notes.trim(), hidden: secret, first })}
          style={[st.big, { flex: 0, height: 54, borderRadius: 27, backgroundColor: c.ink }]}
        >
          <Text style={[st.bigT, { color: c.bg, fontSize: 15.5 }]}>{npc ? 'Salva le modifiche' : 'Crea NPC'}</Text>
        </Press>
      </View>
    </Enter>
  );
}

/* ---------- giocatore: i personaggi che conosce in una lobby ---------- */

/** riga di un personaggio nella pagina della lobby del giocatore */
export function NpcRow({ n, onPress }: { n: NpcSeen; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} label={n.name + ', ' + NPC_ROLES[n.role][0]} style={[st.prow, { backgroundColor: c.surface }]}>
      <NpcFace portrait={n.portrait} pf={n.pf} av={n.av} role={n.role} h={48} w={48} radius={16} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.monN, { color: c.ink }]} numberOfLines={1}>
          {n.name || 'Qualcuno'}
        </Text>
        <Text style={{ fontFamily: F.mono, fontSize: 10, color: c.muted }} numberOfLines={1}>
          {[n.place.toUpperCase(), n.facts.length ? n.facts.length + (n.facts.length === 1 ? ' COSA CHE SAI' : ' COSE CHE SAI') : ''].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Press>
  );
}

/** scheda di un personaggio come la vede il giocatore (la «vista giocatore» della bozza) */
export function NpcPlayerView({ n }: { n: NpcSeen }) {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      <View style={{ borderRadius: 22, overflow: 'hidden' }}>
        <NpcFace portrait={n.portrait} pf={n.pf} av={n.av} role={n.role} h={220} />
        <LinearGradient colors={['rgba(10,18,26,0)', 'rgba(10,18,26,0.85)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={[st.heroTxt, { bottom: 14 }]} pointerEvents="none">
          <Text style={st.heroN}>{n.name || 'Qualcuno'}</Text>
          {n.place ? <Text style={st.heroP}>{n.place}</Text> : null}
        </View>
      </View>
      <View style={[st.box, { backgroundColor: c.soft, gap: 8 }]}>
        <Mono color={c.muted}>COSA SAI DI LUI</Mono>
        {n.facts.map((f, i) => (
          <View key={i} style={[st.fact, { backgroundColor: c.surface }]}>
            <View style={[st.factI, { backgroundColor: PURPLE }]}>
              <Ico d={INFO} size={14} />
            </View>
            <Text style={[st.factT, { flex: 1, color: c.ink }]}>{f}</Text>
          </View>
        ))}
        {!n.facts.length ? <Text style={[st.p, { color: c.muted, fontSize: 13.5 }]}>Non sai ancora niente di lui.</Text> : null}
      </View>
      {n.seen.length ? (
        <View style={{ gap: 8 }}>
          <Text style={[st.h3, { color: c.ink }]}>Pokémon visti</Text>
          {n.seen.map((sk, i) => (
            <View key={i} style={[st.mon, { backgroundColor: c.soft }]}>
              <View style={[st.monI, { backgroundColor: c.surface }]}>
                <Image source={SPRITES[spByKey[sk]]} style={{ width: 48, height: 48 }} contentFit="contain" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.monN, { color: c.ink }]}>{monName(sk)}</Text>
                <Text style={{ fontFamily: F.mono, fontSize: 10, color: c.muted }}>ULTIMA VOLTA CHE L’HAI VISTO</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}


const st = StyleSheet.create({
  statChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 10, borderRadius: 15 },
  statChipT: { fontFamily: F.bodySemi, fontSize: 12 },
  statChipV: { fontFamily: F.display, fontSize: 15 },
  p: { fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  h3: { fontFamily: F.display, fontSize: 19 },
  search: { height: 46, borderRadius: 23, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
  searchT: { flex: 1, minWidth: 0, fontFamily: F.body, fontSize: 15, paddingVertical: 0 },
  filt: { height: 32, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 5 },
  filtT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  filtN: { fontFamily: F.mono, fontSize: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  cell: { width: '50%', padding: 5 },
  card: { borderRadius: 22, overflow: 'hidden' },
  secret: { position: 'absolute', left: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(10,18,26,0.8)' },
  secretT: { fontFamily: F.monoBold, fontSize: 9, color: '#FFFFFF' },
  role: { position: 'absolute', right: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  roleT: { fontFamily: F.monoBold, fontSize: 9, color: '#FFFFFF' },
  cardN: { fontFamily: F.bodyBold, fontSize: 14.5 },
  cardS: { fontFamily: F.mono, fontSize: 9.5 },
  fab: { position: 'absolute', right: 16, height: 54, paddingLeft: 16, paddingRight: 20, borderRadius: 27, backgroundColor: PURPLE, flexDirection: 'row', alignItems: 'center', gap: 8, shadowColor: PURPLE, shadowOpacity: 0.35, shadowRadius: 11, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  fabT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  round: { position: 'absolute', top: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  known: { position: 'absolute', right: 60, top: 14, height: 32, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  knownT: { fontFamily: F.monoBold, fontSize: 10, color: '#FFFFFF' },
  pvB: { position: 'absolute', right: 12, bottom: 16, zIndex: 2, height: 30, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.7)', justifyContent: 'center' },
  pvT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFFFFF' },
  heroTxt: { position: 'absolute', left: 18, right: 150, bottom: 16, gap: 2 },
  heroN: { fontFamily: F.display, fontSize: 32, lineHeight: 36, color: '#FFFFFF', marginTop: 6 },
  heroP: { fontFamily: F.body, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  act: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  actT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  box: { borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 },
  factV: { fontFamily: F.bodyBold, fontSize: 14, marginTop: 2 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10, borderRadius: 14 },
  factI: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  factT: { fontFamily: F.body, fontSize: 14, lineHeight: 19.6 },
  factS: { fontFamily: F.monoBold, fontSize: 9.5, marginTop: 3 },
  dash: { height: 40, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  dashT: { fontFamily: F.bodyBold, fontSize: 13 },
  mon: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 12 },
  monI: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  monN: { fontFamily: F.bodyBold, fontSize: 15 },
  pill: { height: 28, paddingHorizontal: 9, borderRadius: 14, justifyContent: 'center' },
  pillT: { fontFamily: F.monoBold, fontSize: 9 },
  x: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1.5, justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  big: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 14 },
  link: { fontFamily: F.bodyBold, fontSize: 13.5 },
  area: { minHeight: 76, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, fontFamily: F.body, fontSize: 15, lineHeight: 21, textAlignVertical: 'top' },
  input: { height: 50, borderRadius: 16, paddingHorizontal: 14, fontFamily: F.body, fontSize: 16 },
  ports: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  port: { width: '31%', flexGrow: 1, height: 84, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pickC: { width: '22.5%', flexGrow: 1, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center', gap: 2 },
  prow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 10 },
});
