// Plancia del Master (fase 9.1, bozza M1): la console della sessione. Sessione (apri, pausa, chiudi, luogo,
// momento, meteo, tempo), il gruppo a colpo d'occhio (chi è collegato, PS dei Pokémon, chi è in difficoltà),
// azioni rapide e le app del Master. Sempre scura, come una console.
import { P } from '../../core/db';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useCloud } from '../../state/cloud';
import { useColors } from '../../state/store';
import type { Lobby } from '../../state/cloudTypes';
import { useLobbyData, useLobbyRows, useMasterLobby } from '../../state/lobbyRows';
import { useLobbyFeed } from '../../state/lobbyFeed';
import { prefetchDeck } from '../../state/npcs';
import { useShellMaybe } from '../shell/ShellCtx';
import { canGo, goTo, type MasterDest } from './go';
import { useNav, type RouteBody } from '../../state/nav';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { SLOW } from '../../ui/fx/kf';
import { RotoSay } from '../shell/RotoSheet';
import { Roto } from '../../ui/Roto';
import { MOMENTS, PLACES, sessionSeconds, WX } from '../../core/session';
import { RANKS } from '../../core/constants';
import { useGmFight } from '../../state/fight';
import { FightFoeSheet } from './FoeSheet';
import { MonImg, ShinyBox } from './encParts';
import { hpMax } from '../../core/sheetRules';
import { LobbyPicker } from '../../ui/LobbyPicker';
import { AnnSheet, applyScene, DiceSheet, RewardSheet, SceneSheet } from '../lobby/Session';
import { activeConds, healGroup, hm, hpCol, initial, inTrouble, playerColor, teamOf } from './common';

const D = { bg: '#0B1620', bg2: '#17303E', card: '#15252F', ring: '#23394A', ring2: '#2A3B48', deep: '#0E1A23', ink: '#E6F0F4', label: '#7FA3B5', muted: '#93A7B2', green: '#3FD483', amber: '#F2C81E', red: '#D8402B' };

const IC = {
  ann: 'M3 11l15-6v14L3 13z M7 12v6',
  reward: 'M4 10h16v10H4z M2 6h20v4H2z M12 6v14 M12 6c-2-4-6-3-5 0 M12 6c2-4 6-3 5 0',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  table: 'M4 6h16v12H4z M8 10h3 M8 14h8 M14 10h2',
  enc: 'M4 20 L12 4 L20 20 M8 14h8',
  dex: 'M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M9 8h6 M9 12h4',
  notes: 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z M9 3v18 M12.5 8h3.5 M12.5 12h3.5',
  lobby: 'M5 12a7 7 0 0 1 14 0 M8 12a4 4 0 0 1 8 0 M12 12v8',
  rules: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14 M20 20l-4-4',
  chat: 'M4 5h16v11H9l-5 4z',
  npc: 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8 M5 20c1-4 4-6 7-6s6 2 7 6',
};
function Ico({ d, size = 18, color = '#FFFFFF' }: { d: string; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** pulsante che si stringe un po' quando lo premi (bozza: pl-press) */
function Press({ onPress, style, children, label, disabled }: { onPress?: () => void; style?: object; children: React.ReactNode; label?: string; disabled?: boolean }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => [style, { opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed && !disabled ? 0.97 : 1 }] }]}>
      {children}
    </Pressable>
  );
}

/** LED che pulsa (1,2 s ×1,7) quando la sessione è in corso */
function Led({ color, on }: { color: string; on: boolean }) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on) return a.setValue(1);
    const ease = Easing.bezier(0.42, 0, 0.58, 1);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 0.3, duration: 600 * SLOW, easing: ease, useNativeDriver: true }),
        Animated.timing(a, { toValue: 1, duration: 600 * SLOW, easing: ease, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, on]);
  return <Animated.View style={[st.led, { backgroundColor: color, shadowColor: color, opacity: a }]} />;
}

/** pallino del giocatore con l'iniziale e il punto verde se è collegato */
function PlayerDot({ name, color, on, size = 34, ring = D.card }: { name: string; color: string; on: boolean; size?: number; ring?: string }) {
  return (
    <View style={[st.pDot, { width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: on ? 1 : 0.45 }]}>
      <Text style={[st.pDotT, { fontSize: size * 0.38 }]}>{initial(name)}</Text>
      <View style={[st.pOn, { backgroundColor: on ? D.green : '#5E7685', borderColor: ring }]} />
    </View>
  );
}

type Sheet0 = null | 'player' | 'ann' | 'rew' | 'dice' | 'scene' | 'lobbies';

/** hub: la Plancia fa da Hub del Master (interruttore Master / Giocatore e ingranaggio delle Impostazioni) */
export function Plancia({ hub }: { hub?: boolean } = {}) {
  const cloud = useCloud();
  const sh = useShellMaybe();
  const nav = useNav();
  const ins = useSafeAreaInsets();
  const [lobby, setLobby, mine] = useMasterLobby();
  if (!lobby)
    return (
      <View style={[st.page, { paddingTop: ins.top + 10 }]}>
        <Head title="Plancia" sub="MASTER" />
        <View style={{ padding: 20, gap: 14, alignItems: 'center' }}>
          <Roto size={110} mood="curious" />
          <Text style={st.h1}>Nessuna lobby da Master</Text>
          <Text style={[st.p, { textAlign: 'center' }]}>La Plancia c’è solo dove sei Master. Crea una lobby e manda il codice ai giocatori.</Text>
          <Press onPress={() => goTo(sh, nav, 'lobby', '')} style={[st.bigBtn, { backgroundColor: D.green, alignSelf: 'stretch' }]} label="Crea una lobby">
            <Text style={[st.bigBtnT, { color: '#05210F' }]}>Crea una lobby</Text>
          </Press>
        </View>
      </View>
    );
  return <PlanciaOf key={lobby.id} lobby={lobby} mine={mine} onPick={setLobby} cloudOk={!!cloud.user} hub={hub} />;
}

function Head({ title, sub, onPress, right }: { title: string; sub: string; onPress?: () => void; right?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 10 }}>
      {right ? <View style={{ position: 'absolute', right: 0, top: 10 }}>{right}</View> : null}
      <Pressable onPress={onPress} disabled={!onPress} style={st.cap} accessibilityRole={onPress ? 'button' : 'header'} accessibilityLabel={onPress ? title + ', ' + sub.toLowerCase() + ': cambia lobby o passa a Giocatore' : undefined}>
        <View style={[st.led, { backgroundColor: D.red, shadowColor: D.red }]} />
        <Text style={st.capT}>{title}</Text>
        <Text style={st.capS} numberOfLines={1}>
          {sub}
        </Text>
        {onPress ? <Ico d="M6 9l6 6 6-6" size={14} color="#9FB3BF" /> : null}
      </Pressable>
    </View>
  );
}

function PlanciaOf({ lobby, mine, onPick, hub }: { lobby: Lobby; mine: Lobby[]; onPick: (id: string) => void; cloudOk: boolean; hub?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const sh = useShellMaybe();
  const nav = useNav();
  const ov = useOverlay();
  const ins = useSafeAreaInsets();
  const { rows, load } = useLobbyRows(lobby.id);
  const data = useLobbyData(rows);
  // schede dei giocatori: dall'Hub del Master si aprono dentro l'app Tavolo (che ha la sua pila e il tasto indietro)
  const pushR = (r: RouteBody) => (hub && sh ? sh.open('tavolo', r) : nav.push(r));
  const evoReqs = data.mons.filter((m) => !!m.sheet.evoReq && P[m.sheet.evoReq.pi]);
  const { reload: reloadFeed } = useLobbyFeed(lobby.id);
  useEffect(() => prefetchDeck(cloud, lobby.id), [cloud, lobby.id]);
  const s = lobby.session;
  const live = s.active && !s.paused;
  const [now, setNow] = useState(Date.now());
  const [sheet, setSheet] = useState<Sheet0>(null);
  // lotta in corso: gli avversari si aprono da qui, senza passare da Lobby o Incontri (solo il Master)
  const fightG = useGmFight(lobby.id);
  const [foeKey, setFoeKey] = useState<string | null>(null);
  const foesNow = fightG.gm?.fight.live ? fightG.gm.fight.list.filter((x) => x.side === 'f' && !x.caught && !x.fled) : [];
  const [cur, setCur] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!live) return;
    const iv = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(iv);
  }, [live]);
  // dopo una modifica: lobby (sessione) e avvisi aggiornati
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      if (done) ov.toast(done);
      reloadFeed();
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const players = lobby.members.filter((m) => m.role !== 'gm');
  const online = cloud.online[lobby.id] ?? [];
  const nOn = players.filter((p) => online.includes(p.id)).length;
  const group = useMemo(
    () =>
      players.map((p) => {
        const t = data.tr.find((x) => x.owner === p.id)?.t;
        const team = teamOf(data.mons, p.id).filter((m) => !t || m.sheet.owner === t.id);
        return { p, t, team, on: online.includes(p.id), alert: team.some((m) => inTrouble(m.sheet)) };
      }),
    [players, data, online],
  );
  const low = group.find((g) => g.alert);
  const absent = group.filter((g) => !g.on);
  const sec = sessionSeconds(s, now);
  const tip = !s.active
    ? 'Tutto pronto per la sessione ' + (s.no + 1) + '.' + (absent.length === 1 ? ' ' + (absent[0].p.name || 'Un giocatore') + ' non è ancora collegato.' : absent.length > 1 ? ' ' + absent.length + ' giocatori non sono ancora collegati.' : '')
    : s.paused
      ? 'Sessione in pausa: i giocatori lo vedono.'
      : low
        ? (low.p.name || 'Un giocatore') + ' ha un Pokémon in difficoltà.'
        : 'Sessione in corso da ' + hm(sec) + '. Il gruppo sta bene.';

  const scene: [string, string, () => void][] = [
    ['DOVE', s.place || PLACES[0], () => setSheet('scene')],
    [
      'MOMENTO',
      s.tod || 'Giorno',
      () => {
        const m = MOMENTS[(MOMENTS.indexOf(s.tod || 'Giorno') + 1) % MOMENTS.length];
        run(() => cloud.setMoment(lobby.id, m), s.active ? 'Aggiornato per tutti: momento' : 'Momento: ' + m.toLowerCase());
      },
    ],
    [
      'METEO',
      s.wx || WX[0],
      () => {
        const w = WX[(WX.indexOf(s.wx || WX[0]) + 1) % WX.length];
        run(() => cloud.setScene(lobby.id, w, null), s.active ? 'Aggiornato per tutti: meteo' : 'Meteo: ' + w.toLowerCase());
      },
    ],
  ];
  const close = () =>
    ov.confirm('Chiudere la sessione ' + s.no + '?', 'Tutti vedranno il riepilogo: durata, tiri, catture e momenti della sera.', 'Chiudi la sessione', () => run(() => cloud.endSession(lobby.id), 'Sessione chiusa · riepilogo salvato'));
  const sessBtns: [string, () => void, 0 | 1 | 2][] = !s.active
    ? [['Apri la sessione ' + (s.no + 1), () => run(() => applyScene(cloud, lobby, true, s.wx || WX[0], s.place || PLACES[0], s.tod || 'Giorno'), 'Sessione aperta: avvisati tutti'), 1]]
    : s.paused
      ? [
          ['Riprendi', () => run(() => cloud.pauseSession(lobby.id, false), 'Sessione ripresa'), 1],
          ['Chiudi', close, 2],
        ]
      : [
          ['Pausa', () => run(() => cloud.pauseSession(lobby.id, true), 'Pausa: lo vedono tutti'), 0],
          ['Chiudi', close, 2],
        ];

  const center = () =>
    ov.confirm('Centro Pokémon?', 'PS e Volontà al massimo per tutti gli allenatori e i Pokémon in squadra dei giocatori.', 'Cura tutti', () =>
      run(async () => {
        if (!rows) throw new Error('Aspetta che arrivino le schede dei giocatori');
        await healGroup(cloud, lobby, rows, { clear: false, trainers: true });
        load();
      }, 'Tutti curati'),
    );
  const quick: [string, string, string, () => void][] = [
    ['Annuncio', '#0B6F8F', IC.ann, () => setSheet('ann')],
    ['Ricompensa', '#B07A12', IC.reward, () => setSheet('rew')],
    ['Tiro nascosto', '#13202A', IC.eye, () => setSheet('dice')],
    ['Centro Pokémon', '#E0457B', IC.heart, center],
  ];
  const apps = (
    [
      ['Tavolo', '#2E6F8E', IC.table, 'tavolo'],
      ['NPC', '#7A4FB5', IC.npc, 'npc'],
      ['Incontri', '#2E9E62', IC.enc, 'enc'],
      ['Annunci', '#E2792B', IC.ann, 'notices'],
      ['Lobby', '#0B6F8F', IC.lobby, 'lobby'],
      ['Pokédex', '#1BA6CF', IC.dex, 'dex'],
      ['Note di campo', '#C9477A', IC.notes, 'notes'],
      ['Regole', '#4D5C67', IC.rules, 'rules'],
    ] as [string, string, string, MasterDest][]
  )
    .filter((a) => canGo(sh, a[3]))
    .map(([n, col, d, dest]) => [n, col, d, () => goTo(sh, nav, dest, lobby.id)] as [string, string, string, () => void]);
  const pg = group.find((g) => g.p.id === cur);

  return (
    <View style={st.page}>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top, paddingHorizontal: 14, paddingBottom: (sh?.barH ?? 0) + 40, gap: 12, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Head
          title="Plancia"
          sub={lobby.code + ' · MASTER'}
          onPress={() => setSheet('lobbies')}
          right={
            hub && sh ? (
              <Press onPress={() => sh.open('settings')} style={st.gear} label="Impostazioni">
                <Ico d="M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1" size={20} color="#E6F0F4" />
              </Press>
            ) : undefined
          }
        />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <Roto size={64} mood={low && s.active ? 'warning' : s.active ? 'curious' : 'happy'} />
          <View style={{ flex: 1 }}>
            <RotoSay text={tip} />
          </View>
        </View>

        {/* sessione */}
        <View style={[st.card, { gap: 12 }]}>
          <View style={st.rowSB}>
            <Text style={st.lab}>{'SESSIONE ' + (s.active ? s.no : s.no + 1)}</Text>
            <View style={[st.row, { gap: 6 }]}>
              <Led color={live ? D.green : s.active ? D.amber : D.muted} on={live} />
              <Text style={[st.monoB, { color: live ? D.green : s.active ? D.amber : D.muted }]}>{live ? 'IN CORSO' : s.active ? 'IN PAUSA' : 'CHIUSA'}</Text>
            </View>
          </View>
          <View style={[st.row, { alignItems: 'baseline', gap: 10 }]}>
            <Text style={[st.clock, { color: s.active ? '#FFFFFF' : '#5E7685' }]}>{hm(s.active ? sec : 0)}</Text>
            <Text style={st.small}>{live ? '' : s.active ? 'in pausa: i giocatori lo vedono' : 'apri la sessione quando siete pronti'}</Text>
          </View>
          <View style={[st.row, { gap: 6, flexWrap: 'wrap' }]}>
            {scene.map(([k, v, go]) => (
              <Press key={k} onPress={go} style={st.chip} label={k.toLowerCase() + ': ' + v + ', tocca per cambiare'} disabled={busy}>
                <Text style={st.chipK}>{k}</Text>
                <Text style={st.chipV}>{v}</Text>
              </Press>
            ))}
          </View>
          <View style={[st.row, { gap: 8 }]}>
            {sessBtns.map(([n, go, k]) => (
              <Press key={n} onPress={go} disabled={busy} label={n} style={[st.sBtn, k === 1 ? { backgroundColor: D.green } : k === 2 ? { backgroundColor: D.red } : { borderWidth: 1.5, borderColor: D.ring2 }]}>
                <Text style={[st.sBtnT, { color: k === 1 ? '#05210F' : '#FFFFFF' }]}>{n}</Text>
              </Press>
            ))}
          </View>
        </View>

        {foesNow.length ? (
          <View style={[st.card, { gap: 10, paddingVertical: 12 }]}>
            <View style={st.rowSB}>
              <Text style={st.lab}>{'LOTTA IN CORSO · ROUND ' + (fightG.gm?.fight.round ?? 1)}</Text>
              <Press onPress={() => goTo(sh, nav, 'enc', lobby.id)} label="Apri Incontri">
                <Text style={[st.monoB, { color: D.green }]}>INCONTRI ›</Text>
              </Press>
            </View>
            {foesNow.map((f) => (
              <Press key={f.key} onPress={() => setFoeKey(f.key)} label={'Scheda di ' + f.name} style={[st.row, { gap: 10 }]}>
                <ShinyBox on={f.sh} size={44} radius={12} bg="rgba(255,255,255,.08)">
                  <MonImg sk={f.sk} size={40} sh={f.sh} />
                </ShinyBox>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.sBtnT, { color: '#FFFFFF', textAlign: 'left' }]} numberOfLines={1}>
                    {(f.sh ? '✦ ' : '') + f.name}
                  </Text>
                  <Text style={[st.mono, { color: D.muted, fontSize: 9.5 }]} numberOfLines={1}>
                    {(f.who + ' · PS ' + Math.max(0, f.hp) + '/' + f.max + ' · ' + (RANKS[f.rank] ?? '')).toUpperCase()}
                  </Text>
                </View>
                <Text style={[st.monoB, { color: '#F2C81E' }]}>SCHEDA ›</Text>
              </Press>
            ))}
          </View>
        ) : null}

        {/* bozza S7: evoluzioni pagate dai giocatori, partono quando il Master preme «Evolvi» */}
        {evoReqs.length ? (
          <View style={[st.card, { gap: 10, paddingVertical: 12 }]}>
            <Text style={st.lab}>{'EVOLUZIONI DA FAR PARTIRE · ' + evoReqs.length}</Text>
            {evoReqs.map((m) => {
              const pl = lobby.members.find((x) => x.id === m.owner);
              const to = m.sheet.evoReq ? P[m.sheet.evoReq.pi]?.n ?? '?' : '?';
              return (
                <Press
                  key={m.sheet.id}
                  onPress={() => pushR({ name: 'rsheet', id: m.sheet.id, owner: m.owner, trainer: m.trainer, lobby: lobby.id, player: pl?.name || 'giocatore' })}
                  label={(m.sheet.name || m.sheet.species) + ' in ' + to + ': apri per evolvere'}
                  style={[st.row, { gap: 10 }]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.sBtnT, { color: '#FFFFFF', textAlign: 'left' }]} numberOfLines={1}>
                      {(m.sheet.name || m.sheet.species) + ' → ' + to}
                    </Text>
                    <Text style={[st.mono, { color: D.muted, fontSize: 9.5 }]}>{((pl?.name || 'GIOCATORE') + ' · PA GIÀ SPESI: ' + (m.sheet.evoReq?.cost ?? 0)).toUpperCase()}</Text>
                  </View>
                  <View style={[st.sBtn, { backgroundColor: D.red, flex: 0, paddingHorizontal: 16 }]}>
                    <Text style={[st.sBtnT, { color: '#FFFFFF' }]}>Apri</Text>
                  </View>
                </Press>
              );
            })}
          </View>
        ) : null}

        {/* il gruppo */}
        <View style={[st.card, { gap: 10, paddingVertical: 12 }]}>
          <View style={st.rowSB}>
            <Text style={st.lab}>{'IL GRUPPO · ' + nOn + ' DI ' + players.length + ' COLLEGATI'}</Text>
            {players.length ? <Text style={[st.mono, { color: D.muted, fontSize: 9.5 }]}>TOCCA PER I DETTAGLI</Text> : null}
          </View>
          {!players.length ? <Text style={st.small}>Nessun giocatore, per ora. Manda il codice {lobby.code} ai giocatori.</Text> : null}
          {group.map((g) => (
            <Pressable
              key={g.p.id}
              onPress={() => {
                setCur(g.p.id);
                setSheet('player');
              }}
              style={[st.row, { gap: 10, paddingVertical: 2 }]}
              accessibilityRole="button"
              accessibilityLabel={(g.p.name || 'Giocatore') + (g.on ? ', collegato' : ', non collegato') + (g.alert ? ', un Pokémon in difficoltà' : '')}
            >
              <PlayerDot name={g.p.name || '?'} color={playerColor(lobby, g.p.id)} on={g.on} />
              <View style={{ width: 66 }}>
                <Text style={st.pName} numberOfLines={1}>
                  {g.p.name || 'Giocatore'}
                </Text>
                <Text style={[st.mono, { fontSize: 9, color: g.on ? D.green : D.muted }]}>{g.on ? 'COLLEGATO' : 'NON C’È'}</Text>
              </View>
              <View style={[st.row, { flex: 1, gap: 5 }]}>
                {g.team.length ? (
                  g.team.slice(0, 6).map((m) => (
                    <View key={m.row.id} style={{ flex: 1, maxWidth: 46, gap: 3 }}>
                      <View style={st.bar}>
                        <View style={{ height: '100%', width: Math.max(0, Math.min(100, (m.sheet.hp / Math.max(1, hpMax(m.sheet))) * 100)) + '%', backgroundColor: hpCol(m.sheet.hp, hpMax(m.sheet)) }} />
                      </View>
                      <Text style={[st.mono, { fontSize: 8.5, color: D.muted }]} numberOfLines={1}>
                        {m.sheet.name || m.sheet.species}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={[st.small, { fontSize: 11.5 }]}>{rows ? (g.t ? 'Nessun Pokémon in squadra' : 'Non ha portato un allenatore') : 'Carico…'}</Text>
                )}
              </View>
              {g.alert ? (
                <View style={st.alert}>
                  <Text style={st.alertT}>!</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>

        <View>
          <Text style={[st.lab, { marginHorizontal: 2, marginBottom: 8 }]}>AZIONI RAPIDE</Text>
          <View style={[st.row, { gap: 8 }]}>
            {quick.map(([n, col, d, go]) => (
              <Press key={n} onPress={go} label={n} style={[st.card, st.quick]}>
                <View style={[st.qIc, { backgroundColor: col }]}>
                  <Ico d={d} />
                </View>
                <Text style={st.qT}>{n}</Text>
              </Press>
            ))}
          </View>
        </View>

        <View>
          <Text style={[st.lab, { marginHorizontal: 2, marginBottom: 8 }]}>APP DEL MASTER</Text>
          <View style={st.apps}>
            {apps.map(([n, col, d, go]) => (
              <Press key={n} onPress={go} label={n} style={st.app}>
                <View style={[st.tile, { backgroundColor: col }]}>
                  <Ico d={d} size={26} />
                </View>
                <Text style={st.appT} numberOfLines={1}>
                  {n}
                </Text>
              </Press>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* giocatore */}
      <BottomSheet visible={sheet === 'player' && !!pg} onClose={() => setSheet(null)}>
        {pg ? (
          <View style={{ gap: 12 }}>
            <View style={[st.row, { gap: 12 }]}>
              <PlayerDot name={pg.p.name || '?'} color={playerColor(lobby, pg.p.id)} on={pg.on} size={46} ring={c.surface} />
              <View style={{ flex: 1 }}>
                <Text style={[st.sheetH, { color: c.ink }]}>{pg.p.name || 'Giocatore'}</Text>
                <Text style={[st.sheetS, { color: c.muted }]}>{pg.t ? ((pg.t.name || 'Allenatore') + ' · ' + (RANKS[pg.t.rank] ?? '')).toUpperCase() : 'NESSUN ALLENATORE IN GIOCO'}</Text>
              </View>
              <Text style={[st.monoB, { color: pg.on ? (c.dark ? D.green : '#1E7A47') : c.muted }]}>{pg.on ? '● COLLEGATO' : 'NON COLLEGATO'}</Text>
            </View>
            {pg.team.map((m) => {
              const mx = hpMax(m.sheet);
              const cs = activeConds(m.sheet);
              return (
                <Pressable
                  key={m.row.id}
                  onPress={() => {
                    setSheet(null);
                    pushR({ name: 'rsheet', id: m.row.id, owner: m.owner, trainer: m.trainer, lobby: lobby.id, player: pg.p.name || 'giocatore' });
                  }}
                  style={[st.monRow, { backgroundColor: c.soft }]}
                  accessibilityRole="button"
                  accessibilityLabel={'Apri la scheda di ' + (m.sheet.name || m.sheet.species)}
                >
                  <Text style={[st.monN, { color: c.ink }]} numberOfLines={1}>
                    {m.sheet.name || m.sheet.species}
                  </Text>
                  {cs.slice(0, 1).map(([k, n, bg, fg]) => (
                    <View key={k} style={[st.cond, { backgroundColor: bg }]}>
                      <Text style={[st.condT, { color: fg }]}>{n.toUpperCase()}</Text>
                    </View>
                  ))}
                  <View style={[st.bar, { width: 90, height: 8, backgroundColor: c.line }]}>
                    <View style={{ height: '100%', width: Math.max(0, Math.min(100, (m.sheet.hp / Math.max(1, mx)) * 100)) + '%', backgroundColor: hpCol(m.sheet.hp, mx) }} />
                  </View>
                  <Text style={[st.monHp, { color: c.ink }]}>{m.sheet.hp + '/' + mx}</Text>
                  <Text style={[st.monHp, { color: c.muted }]}>›</Text>
                </Pressable>
              );
            })}
            {!pg.team.length ? <Text style={[st.p, { color: c.muted }]}>Nessun Pokémon in squadra.</Text> : null}
            <View style={[st.row, { gap: 8 }]}>
              {(
                [
                  ['Apri la scheda', '#2E6F8E', () => pg.t && pushR({ name: 'rtrainer', id: pg.t.id, owner: pg.p.id, lobby: lobby.id, player: pg.p.name || 'giocatore' })],
                  ['Annuncio', '#1BA6CF', () => setSheet('ann')],
                  ['Ricompensa', '#B07A12', () => setSheet('rew')],
                ] as [string, string, () => void][]
              ).map(([n, col, go], i) => (
                <Press
                  key={n}
                  onPress={() => {
                    if (i === 0) setSheet(null);
                    go();
                  }}
                  disabled={i === 0 && !pg.t}
                  label={n + ' per ' + (pg.p.name || 'il giocatore')}
                  style={[st.pAct, { backgroundColor: col }]}
                >
                  <Text style={st.pActT}>{n}</Text>
                </Press>
              ))}
            </View>
          </View>
        ) : null}
      </BottomSheet>

      <AnnSheet
        lobby={lobby}
        to0={cur && sheet === 'ann' ? [cur] : null}
        visible={sheet === 'ann'}
        onClose={() => {
          setSheet(null);
          setCur(null);
        }}
        onSend={(b, t) => run(() => cloud.sendNotice(lobby.id, 'ann', b, {}, t), 'Annuncio inviato').then(() => setSheet(null))}
      />
      <RewardSheet
        lobby={lobby}
        to0={cur && sheet === 'rew' ? [cur] : null}
        visible={sheet === 'rew'}
        onClose={() => {
          setSheet(null);
          setCur(null);
        }}
        onSend={(b, p, t) => run(() => cloud.sendNotice(lobby.id, 'reward', b, p, t), 'Ricompensa inviata').then(() => setSheet(null))}
      />
      <DiceSheet
        visible={sheet === 'dice'}
        onClose={() => setSheet(null)}
        onSecret={(r) => run(() => cloud.logSession(lobby.id, 'roll', 'Tiro segreto: ' + r.successes + (r.successes === 1 ? ' successo' : ' successi') + ' su ' + r.dice.length + '.'))}
        onShow={(r, why) => run(() => cloud.sendNotice(lobby.id, 'ann', why, { dice: r.dice, successes: r.successes }, null), 'Tiro mostrato a tutti').then(() => setSheet(null))}
      />
      <SceneSheet
        visible={sheet === 'scene'}
        start={0}
        wx={s.wx}
        place={s.place}
        tod={s.tod}
        onClose={() => setSheet(null)}
        onDone={(wx, place, tod) => run(() => applyScene(cloud, lobby, false, wx, place, tod), 'Aggiornato per tutti').then(() => setSheet(null))}
      />
      <LobbyPicker visible={sheet === 'lobbies'} onClose={() => setSheet(null)} onAdded={(_, gm) => !gm && sh?.open('lobby')} />
      {foeKey ? <FightFoeSheet lobby={lobby.id} fkey={foeKey} onClose={() => setFoeKey(null)} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: D.bg },
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#050C11', borderWidth: 1.5, borderColor: D.ring2 },
  h1: { fontFamily: F.display, fontSize: 24, color: D.ink, textAlign: 'center' },
  p: { fontFamily: F.body, fontSize: 14, lineHeight: 20, color: D.muted },
  cap: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingLeft: 16, paddingRight: 12, borderRadius: 20, backgroundColor: '#050C11', borderWidth: 1.5, borderColor: D.ring2, maxWidth: '86%' },
  capT: { fontFamily: F.display, fontSize: 15, color: '#FFFFFF' },
  capS: { fontFamily: F.mono, fontSize: 10.5, color: '#9FB3BF', flexShrink: 1 },
  led: { width: 9, height: 9, borderRadius: 5, shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  card: { backgroundColor: D.card, borderRadius: 22, borderWidth: 1, borderColor: D.ring, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowSB: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lab: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 1.1, color: D.label },
  mono: { fontFamily: F.mono, fontSize: 10.5, color: D.ink },
  monoB: { fontFamily: F.monoBold, fontSize: 10.5 },
  clock: { fontFamily: F.monoBold, fontSize: 40, letterSpacing: -0.8 },
  small: { fontFamily: F.body, fontSize: 12.5, color: D.muted, flexShrink: 1 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: D.deep, borderWidth: 1, borderColor: D.ring2, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipK: { fontFamily: F.mono, fontSize: 9, color: D.label },
  chipV: { fontFamily: F.bodyBold, fontSize: 12.5, color: D.ink },
  sBtn: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  sBtnT: { fontFamily: F.display, fontSize: 14 },
  pDot: { alignItems: 'center', justifyContent: 'center' },
  pDotT: { fontFamily: F.monoBold, color: '#FFFFFF', fontSize: 13 },
  pOn: { position: 'absolute', right: -1, bottom: -1, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  pName: { fontFamily: F.bodyBold, fontSize: 13.5, color: D.ink },
  bar: { height: 6, borderRadius: 3, backgroundColor: D.bg, overflow: 'hidden' },
  alert: { width: 20, height: 20, borderRadius: 10, backgroundColor: D.red, alignItems: 'center', justifyContent: 'center' },
  alertT: { fontFamily: F.display, fontSize: 12, color: '#FFFFFF' },
  quick: { flex: 1, height: 78, borderRadius: 18, padding: 0, alignItems: 'center', justifyContent: 'center', gap: 6 },
  qIc: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  qT: { fontFamily: F.bodyBold, fontSize: 11, color: D.ink, textAlign: 'center', lineHeight: 13 },
  apps: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  app: { width: '25%', alignItems: 'center', gap: 6 },
  tile: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: 'rgba(0,0,0,0.18)' },
  appT: { fontFamily: F.bodyBold, fontSize: 11.5, color: D.ink },
  sheetH: { fontFamily: F.display, fontSize: 20, color: '#13202A' },
  sheetS: { fontFamily: F.mono, fontSize: 10, color: '#4D5C67' },
  monRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 16, backgroundColor: '#EEF5F8' },
  monN: { flex: 1, fontFamily: F.bodyBold, fontSize: 14, color: '#13202A' },
  monHp: { fontFamily: F.mono, fontSize: 11, width: 40, textAlign: 'right', color: '#13202A' },
  cond: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  condT: { fontFamily: F.monoBold, fontSize: 9.5 },
  pAct: { flex: 1, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  pActT: { fontFamily: F.bodyBold, fontSize: 12.5, color: '#FFFFFF', textAlign: 'center' },
  bigBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  bigBtnT: { fontFamily: F.display, fontSize: 15 },
  lobRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1.5, marginBottom: 8 },
  lobAb: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
