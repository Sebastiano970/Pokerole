// Tavolo del Master (fase 9.2–9.3, bozza M2): PS e stati di tutti i Pokémon del gruppo, riposo al Centro Pokémon,
// punti allenamento a fine lotta, annulla dell'ultima modifica. Le modifiche arrivano alle schede dei giocatori
// in tempo reale e senza avvisi.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useCloud } from '../../state/cloud';
import { useColors } from '../../state/store';
import type { Lobby } from '../../state/cloudTypes';
import { type RemoteMon, useLobbyData, useLobbyRows, useMasterLobby } from '../../state/lobbyRows';
import { useNav } from '../../state/nav';
import { useShellMaybe } from '../shell/ShellCtx';
import { goTo } from './go';
import { Capsule } from '../shell/Capsule';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { alpha, F } from '../../ui/theme';
import { bz, SLOW } from '../../ui/fx/kf';
import { IconChevron } from '../../ui/icons';
import { Image } from '../../ui/Img';
import { ART, SPRITES } from '../../data/images';
import { COND_EXCLUDE, CONDS, RANKS } from '../../core/constants';
import { evoInfo, hpMax } from '../../core/rules';
import { approveEvo } from '../../core/evolution';
import { P, spByKey } from '../../core/db';
import type { Sheet } from '../../core/types';
import { awardPA } from '../../core/pa';
import { TutTarget } from '../desk/pc/pcTheme';
import { activeConds, healGroup, hpCol, initial, inTrouble, patchMon, playerColor, takePaPreset, teamOf, withChanges, onPaPreset } from './common';
import { type MineSummary, saveFightMine } from '../../state/fight';

type Change = Partial<Pick<Sheet, 'hp' | 'cond' | 'tp' | 'wp'>>;
const keyOf = (m: { owner: string; row: { id: string } }) => m.owner + '|' + m.row.id;

/** comparsa «tv-open»: scende di 6 px e appare (0,3 s ×1,7) */
export function Open({ children }: { children: React.ReactNode }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 300 * SLOW, easing: bz(0.2, 0.9, 0.3, 1), useNativeDriver: true }).start();
  }, [a]);
  return <Animated.View style={{ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }}>{children}</Animated.View>;
}

/** freccia che gira quando la scheda del giocatore si apre */
export function Chevron({ open, color }: { open: boolean; color: string }) {
  const a = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: open ? 1 : 0, duration: 250 * SLOW, easing: bz(0.2, 0.9, 0.3, 1), useNativeDriver: true }).start();
  }, [a, open]);
  return (
    <Animated.View style={{ transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
      <IconChevron dir="down" size={18} color={color} />
    </Animated.View>
  );
}

/** barra dei PS che si allunga o si accorcia con un piccolo rimbalzo (tv-bar, 0,35 s ×1,7) */
export function HpBar({ hp, max, track, h = 8 }: { hp: number; max: number; track: string; h?: number }) {
  const r = Math.max(0, Math.min(1, max > 0 ? hp / max : 0));
  const [w, setW] = useState(0);
  const a = useRef(new Animated.Value(r)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: r, duration: 350 * SLOW, easing: bz(0.3, 1.3, 0.5, 1), useNativeDriver: true }).start();
  }, [a, r]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flex: 1, height: h, borderRadius: h / 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: w,
          borderRadius: h / 2,
          backgroundColor: hpCol(hp, max),
          transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] }) }],
        }}
      />
    </View>
  );
}

/** pulsante tondo − / + */
export function Step({ label, sign, onPress, bg, fg, size = 32 }: { label: string; sign: string; onPress: () => void; bg: string; fg: string; size?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <Text style={{ fontFamily: F.display, fontSize: size * 0.56, color: fg, lineHeight: size * 0.7 }}>{sign}</Text>
    </Pressable>
  );
}

/** interruttore (Più avversari insieme) */
export function Toggle({ on }: { on: boolean }) {
  const a = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: on ? 1 : 0, duration: 250 * SLOW, useNativeDriver: true }).start();
  }, [a, on]);
  return (
    <View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: on ? '#3FD483' : '#D5E2E8' }}>
      <Animated.View style={{ position: 'absolute', left: 3, top: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }} />
    </View>
  );
}

/** avviso in basso con «Annulla» (bozza: tv-toast) */
export function UndoToast({ text, onUndo, bottom }: { text: string; onUndo: (() => void) | null; bottom: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 300 * SLOW, easing: bz(0.3, 1.5, 0.5, 1), useNativeDriver: true }).start();
  }, [a, text]);
  return (
    <Animated.View
      accessibilityRole="alert"
      style={[st.toast, { bottom, opacity: a.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}
    >
      <Text style={st.toastT}>{text}</Text>
      {onUndo ? (
        <Pressable onPress={onUndo} style={st.undo} accessibilityRole="button" accessibilityLabel="Annulla l'ultima modifica">
          <Text style={st.undoT}>Annulla</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

export function Tavolo({ embedded }: { embedded?: boolean } = {}) {
  const [lobby] = useMasterLobby();
  const c = useColors();
  const sh = useShellMaybe();
  const nav = useNav();
  if (!lobby)
    return (
      <View style={{ flex: 1 }}>
        <Capsule title="Tavolo" sub="NESSUNA LOBBY" led="#2E6F8E" />
        <Text style={[st.p, { color: c.muted, margin: 20 }]}>Il Tavolo c’è solo dove sei Master. Crea una lobby dall’app Lobby.</Text>
        <Pressable onPress={() => goTo(sh, nav, 'lobby', '')} style={[st.big, { backgroundColor: c.ink, marginHorizontal: 20 }]}>
          <Text style={[st.bigT, { color: c.bg }]}>Apri la Lobby</Text>
        </Pressable>
      </View>
    );
  return <TavoloOf key={lobby.id} lobby={lobby} embedded={embedded} />;
}

type Kind = null | 'mon' | 'rest' | 'pa';

function TavoloOf({ lobby, embedded }: { lobby: Lobby; embedded?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const { rows, setRows, load: reloadRows } = useLobbyRows(lobby.id);
  // modifiche fatte qui e non ancora tornate dal cloud: si vedono subito
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const shown = useMemo(() => (rows ? withChanges(rows, changes) : null), [rows, changes]);
  const data = useLobbyData(shown);
  const players = lobby.members.filter((m) => m.role !== 'gm');
  const online = cloud.online[lobby.id] ?? [];
  const [filt, setFilt] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean> | null>(null);
  const [sheet, setSheet] = useState<Kind>(null);
  const [cur, setCur] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; undo: Record<string, Change> | null; n: number } | null>(null);
  const tt = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pend = useRef<Record<string, { m: RemoteMon; change: Change }>>({});

  const group = useMemo(
    () =>
      players.map((p) => {
        const t = data.tr.find((x) => x.owner === p.id)?.t;
        const team = teamOf(data.mons, p.id).filter((m) => !t || m.sheet.owner === t.id);
        return { p, t, team, on: online.includes(p.id), bad: team.some((m) => inTrouble(m.sheet)) };
      }),
    [players, data, online],
  );
  useEffect(() => {
    if (open == null && rows) setOpen(Object.fromEntries(group.map((g) => [g.p.id, true])));
  }, [rows, group, open]);

  const say = (text: string, undo: Record<string, Change> | null = null) => {
    setToast((x) => ({ text, undo, n: (x?.n ?? 0) + 1 }));
    if (tt.current) clearTimeout(tt.current);
    tt.current = setTimeout(() => setToast(null), 3200 * 1.3);
  };
  useEffect(
    () => () => {
      if (tt.current) clearTimeout(tt.current);
      Object.values(timers.current).forEach(clearTimeout);
    },
    [],
  );

  /** salva (dopo un attimo, così più tocchi di fila diventano un salvataggio solo) */
  const flush = useCallback(
    async (k: string) => {
      const p = pend.current[k];
      if (!p) return;
      delete pend.current[k];
      try {
        await patchMon(cloud, p.m, p.change);
        setRows((r) => (r ? withChanges(r, { [k]: p.change }) : r));
        setChanges((x) => {
          if (pend.current[k]) return x;
          const { [k]: _gone, ...rest } = x;
          void _gone;
          return rest;
        });
      } catch (e) {
        ov.toast(e instanceof Error ? e.message : String(e));
        setChanges((x) => {
          const { [k]: _gone, ...rest } = x;
          void _gone;
          return rest;
        });
      }
    },
    [cloud, ov, setRows],
  );
  /** cambia una scheda: si vede subito, si salva dopo 450 ms; restituisce i valori di prima (per «Annulla») */
  const edit = (m: RemoteMon, change: Change, delay = 450): Change => {
    const k = keyOf(m);
    const before: Change = {};
    (Object.keys(change) as (keyof Change)[]).forEach((f) => ((before as Record<string, unknown>)[f] = (m.sheet as unknown as Record<string, unknown>)[f] ?? (f === 'cond' ? {} : 0)));
    setChanges((x) => ({ ...x, [k]: { ...x[k], ...change } }));
    const base = pend.current[k];
    pend.current[k] = { m: base?.m ?? m, change: { ...base?.change, ...change } };
    if (timers.current[k]) clearTimeout(timers.current[k]);
    timers.current[k] = setTimeout(() => flush(k), delay);
    return before;
  };
  const undo = (u: Record<string, Change>) => {
    for (const [k, ch] of Object.entries(u)) {
      const m = data.mons.find((x) => keyOf(x) === k);
      if (m) edit(m, ch, 0);
    }
    setToast(null);
    ov.toast('Modifica annullata');
  };
  const hp = (m: RemoteMon, d: number) => {
    const mx = hpMax(m.sheet);
    const v = Math.max(0, Math.min(mx, m.sheet.hp + d));
    if (v !== m.sheet.hp) edit(m, { hp: v });
  };

  const nOn = group.filter((g) => g.on).length;
  const nBad = group.filter((g) => g.bad).length;
  const allMons = group.flatMap((g) => g.team);
  const ko = allMons.filter((m) => m.sheet.hp <= 0).length;
  const stats: [string, string, boolean][] = [
    ['COLLEGATI', nOn + '/' + players.length, false],
    ['IN DIFFICOLTÀ', String(nBad), nBad > 0],
    ['POKÉMON K.O.', ko + '/' + allMons.length, ko > 0],
  ];
  const filters: [string, number][] = [
    ['Tutti', players.length],
    ['In difficoltà', nBad],
    ['Non collegati', players.length - nOn],
  ];
  const vis = group.filter((g) => filt === 0 || (filt === 1 && g.bad) || (filt === 2 && !g.on));
  // evoluzione pronta: PA bastano per evolvere (la fa avvenire il Master quando la storia lo permette)
  const evo = useMemo(() => {
    for (const g of group)
      for (const m of g.team) {
        const ev = evoInfo(m.sheet);
        if (ev.cost != null && ev.kids.length && ev.stage !== 'mega' && (m.sheet.tp || 0) >= ev.cost) return { g, m, cost: ev.cost };
      }
    return null;
  }, [group]);
  // richieste di evoluzione dei giocatori (hanno già speso i PA): il Master le fa partire da qui, sul PC come sul
  // telefono. La scena dell'evoluzione la vede il giocatore sul suo dispositivo, non il Master.
  const evoReqs = useMemo(() => group.flatMap((g) => g.team.filter((m) => !!m.sheet.evoReq && P[m.sheet.evoReq.pi]).map((m) => ({ g, m }))), [group]);
  const approve = (g: (typeof group)[number], m: RemoteMon) => {
    const to = P[m.sheet.evoReq?.pi ?? -1]?.n ?? '?';
    ov.confirm('Far evolvere ' + (m.sheet.name || m.sheet.species) + ' in ' + to + '?', (g.p.name || 'Il giocatore') + ' vedrà la scena dell’evoluzione sul suo dispositivo.', 'Evolvi', async () => {
      const ns = JSON.parse(JSON.stringify(m.sheet)) as typeof m.sheet;
      if (!approveEvo(ns)) return;
      try {
        await cloud.patchRow('sheets', m.owner, m.row.id, ns as unknown as Record<string, unknown>);
        reloadRows();
        say((m.sheet.name || m.sheet.species) + ' si evolve in ' + to + ': la scena la vede ' + (g.p.name || 'il giocatore'));
      } catch (e) {
        ov.toast(e instanceof Error ? e.message : String(e));
      }
    });
  };
  const openSheet = (g: (typeof group)[number], m: RemoteMon) =>
    nav.push({ name: 'rsheet', id: m.row.id, owner: g.p.id, trainer: m.sheet.owner ?? '', lobby: lobby.id, player: g.p.name || 'giocatore' });

  const cm = data.mons.find((m) => keyOf(m) === cur) ?? null;
  const cmOwner = cm ? players.find((p) => p.id === cm.owner) : null;
  const cmG = cm ? group.find((g) => g.p.id === cm.owner) : null;

  // ---------- punti allenamento ----------
  const [paScope, setPaScope] = useState<string | null>(null); // null = tutti i collegati
  const [paVal, setPaVal] = useState(0);
  const [foe, setFoe] = useState(1);
  const [won, setWon] = useState(true);
  // lotta senza punti allenamento (decide il Master): nessun PA a nessuno
  const [noPa, setNoPa] = useState(false);
  const [multi, setMulti] = useState(false);
  const [field, setField] = useState<Record<string, boolean>>({});
  const [restTo, setRestTo] = useState<Record<string, string>>({});
  // dopo una lotta: i giocatori che hanno lottato, collegati o no
  const [paSet, setPaSet] = useState<string[] | null>(null);
  const paWho = group.filter((g) => (paSet ? paSet.includes(g.p.id) : paScope ? g.p.id === paScope : g.on));
  const openPa = (scope: string | null) => {
    setPaScope(scope);
    setPaSet(null);
    // in campo: di partenza tutti i Pokémon in squadra non K.O.
    setField(Object.fromEntries(group.flatMap((g) => g.team.map((m) => [keyOf(m), m.sheet.hp > 0]))));
    setRestTo({});
    setSheet('pa');
  };
  // dagli Incontri: «Ai punti allenamento» apre il foglio già impostato con com'è finita la lotta
  const fromFight = useRef(false);
  const applyPreset = useRef<() => void>(() => {});
  useEffect(() => onPaPreset(() => applyPreset.current()), []);
  useEffect(() => {
    applyPreset.current = () => {
      if (!rows) return;
      const p = takePaPreset(lobby.id);
      if (!p) return;
      fromFight.current = true;
      setPaScope(null);
      setPaSet([...new Set(p.field.map((k) => k.split('|')[0]))]);
      setFoe(p.foe);
      setWon(p.won);
      setMulti(p.multi);
      setField(Object.fromEntries(group.flatMap((g) => g.team.map((m) => [keyOf(m), p.field.includes(keyOf(m))]))));
      setRestTo({});
      setNoPa(false);
      setSheet('pa');
    };
    applyPreset.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  // PC: il pannello dei PA è sempre aperto, di partenza in campo tutti i Pokémon in squadra non K.O.
  const fieldKey = group.map((g) => g.team.map(keyOf).join(',')).join(';');
  useEffect(() => {
    if (!embedded || !rows || fromFight.current) return;
    setField((f) => (Object.keys(f).length ? f : Object.fromEntries(group.flatMap((g) => g.team.map((m) => [keyOf(m), m.sheet.hp > 0])))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, fieldKey]);
  const paRows = paWho.map((g) => {
    const r0 = awardPA({
      master: paVal,
      won,
      multi,
      foeRank: foe,
      mons: g.team.map((m) => ({ id: keyOf(m), rank: m.sheet.rank, inField: !!field[keyOf(m)] })),
      restTo: restTo[g.p.id],
    });
    const r = noPa ? { ...r0, common: 0, share: 0, rest: 0, restTo: '', gains: {}, bonus: {} } : r0;
    return { g, r };
  });
  const give = () => {
    const before: Record<string, Change> = {};
    const lines: string[] = [];
    for (const { g, r } of paRows) {
      for (const m of g.team) {
        const k = keyOf(m);
        const gain = r.gains[k];
        if (!gain) continue;
        before[k] = edit(m, { tp: (m.sheet.tp || 0) + gain }, 0);
        lines.push((m.sheet.name || m.sheet.species) + ' +' + gain);
      }
    }
    if (noPa) {
      // il Master ha deciso: niente PA per questa lotta
      // i telefoni dei giocatori, sulla schermata di fine lotta, smettono di aspettare
      fromFight.current = false;
      const mine: Record<string, MineSummary> = {};
      for (const p of players) mine[p.id] = { pa: [], none: true };
      saveFightMine(cloud, lobby.id, mine).catch(() => {});
      cloud.logSession(lobby.id, 'battle', 'Lotta chiusa senza punti allenamento.').catch(() => {});
      setNoPa(false);
      setSheet(null);
      return ov.toast('Nessun PA per questa lotta');
    }
    if (!lines.length) return ov.toast('Nessun Pokémon in campo');
    {
      // anche dal Tavolo (non solo da «Ai punti allenamento»): se la lotta è appena finita, i giocatori vedono il riepilogo
      fromFight.current = false;
      // riepilogo per i telefoni dei giocatori: chi ha preso quanti PA e perché
      const all = paRows.flatMap(({ g, r }) =>
        g.team
          .filter((m) => r.gains[keyOf(m)])
          .map((m) => ({ user: g.p.id, name: m.sheet.name || m.sheet.species, sk: m.sheet.sk, gain: r.gains[keyOf(m)], who: (g.p.name || 'giocatore').toUpperCase(), d: r.share + ' comuni + ' + (r.bonus[keyOf(m)] ?? 0) + ' di Rank' + (r.restTo === keyOf(m) && r.rest ? ' + ' + r.rest + ' di resto' : '') })),
      );
      const mine: Record<string, MineSummary> = {};
      for (const p of players) mine[p.id] = { pa: all.map((x) => ({ name: x.name, sk: x.sk, gain: x.gain, who: x.who, mine: x.user === p.id, d: x.d })), none: false };
      saveFightMine(cloud, lobby.id, mine).catch(() => {});
    }
    cloud.logSession(lobby.id, 'battle', 'Punti allenamento: ' + lines.join(', ') + '.').catch(() => {});
    setSheet(null);
    say('PA assegnati ai Pokémon in campo', before);
  };

  const rest = async () => {
    setSheet(null);
    const before: Record<string, Change> = {};
    for (const m of allMons) before[keyOf(m)] = { hp: m.sheet.hp, cond: m.sheet.cond ?? {}, wp: m.sheet.wp };
    try {
      if (!rows) throw new Error('Aspetta che arrivino le schede dei giocatori');
      await healGroup(cloud, lobby, rows, { clear: true, trainers: false });
      say('Riposo: tutti curati', before);
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    }
  };

  const ink = c.ink;
  const card = c.surface;
  const soft = c.soft;
  const paBody = (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={[st.h2, { color: ink }]}>Punti allenamento</Text>
            <Text style={[st.pSub, { color: c.muted }]}>{paSet ? 'A CHI HA LOTTATO' : paScope ? 'A ' + (players.find((p) => p.id === paScope)?.name || 'GIOCATORE').toUpperCase() : 'A TUTTI I COLLEGATI'}</Text>
          </View>
          <Text style={[st.p, { color: c.muted, fontSize: 12.5 }]}>Master + vittoria/sconfitta + più avversari formano i punti comuni, che si dividono; poi ogni Pokémon aggiunge il suo bonus di Rank.</Text>
          <View style={[st.stepBox, { backgroundColor: soft }]}>
            <Step label="Un punto in meno" sign="−" onPress={() => setPaVal((v) => Math.max(0, v - 1))} bg={card} fg={ink} size={44} />
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={[st.big30, { color: ink }]}>{paVal}</Text>
              <Text style={[st.pSub, { color: c.muted }]}>PA DEL MASTER A GIOCATORE</Text>
            </View>
            <Step label="Un punto in più" sign="+" onPress={() => setPaVal((v) => Math.min(60, v + 1))} bg={card} fg={ink} size={44} />
          </View>
          <View style={[st.box, { backgroundColor: soft }]}>
            <Text style={[st.lab, { color: c.muted }]}>LA LOTTA · MANUALE P. 104</Text>
            <Text style={[st.boxH, { color: ink }]}>Rank dell’avversario più forte</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
              {RANKS.slice(0, 6).map((n, i) => (
                <Pressable key={n} onPress={() => setFoe(i)} style={[st.rChip, foe === i ? { backgroundColor: ink, borderColor: ink } : { backgroundColor: card, borderColor: c.line }]} accessibilityRole="radio" accessibilityState={{ checked: foe === i }}>
                  <Text style={[st.rChipT, { color: foe === i ? c.bg : ink }]}>{n}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[st.boxH, { color: ink }]}>
              Com’è finita <Text style={{ fontFamily: F.body, color: c.muted }}>(ai punti comuni)</Text>
            </Text>
            <View style={[st.seg, { backgroundColor: card }]}>
              {(
                [
                  ['Lotta vinta +2', true, '#2E9E62'],
                  ['Lotta persa +1', false, '#D8402B'],
                  ['Nessun PA', null, '#5B6B76'],
                ] as [string, boolean | null, string][]
              ).map(([n, v, col]) => {
                const sel = v === null ? noPa : !noPa && won === v;
                return (
                  <Pressable
                    key={n}
                    onPress={() => {
                      if (v === null) setNoPa(true);
                      else {
                        setNoPa(false);
                        setWon(v);
                      }
                    }}
                    style={[st.segB, sel ? { backgroundColor: col } : null]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: sel }}
                  >
                    <Text style={[st.rChipT, { color: sel ? '#FFFFFF' : ink }]}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable onPress={() => setMulti((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="switch" accessibilityState={{ checked: multi }}>
              <View style={{ flex: 1 }}>
                <Text style={[st.boxH, { color: ink }]}>Più avversari insieme</Text>
                <Text style={[st.p, { color: c.muted, fontSize: 11.5 }]}>+2 ai punti comuni</Text>
              </View>
              <Toggle on={multi} />
            </Pressable>
            <Text style={[st.p, { color: c.muted, fontSize: 11 }]}>Rank (dopo la divisione, per ogni Pokémon): 0 se più alto, 1 se uguale, 2 se uno sotto, 3 se due o più sotto. Conta solo chi è stato in campo almeno un round intero.</Text>
          </View>
          {!paRows.length ? <Text style={[st.p, { color: c.muted }]}>Nessun giocatore collegato: i PA vanno solo a chi gioca.</Text> : null}
          {paRows.map(({ g, r }) => (
            <View key={g.p.id} style={[st.box, { backgroundColor: c.dark ? alpha('#FFFFFF', 0.04) : '#F6FAFC', borderWidth: 1, borderColor: c.line }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={[st.pDot, { width: 26, height: 26, borderRadius: 13, backgroundColor: playerColor(lobby, g.p.id) }]}>
                  <Text style={[st.pDotT, { fontSize: 11 }]}>{initial(g.p.name || '?')}</Text>
                </View>
                <Text style={[st.pName, { color: ink, flex: 1, fontSize: 14 }]}>{g.p.name || 'Giocatore'}</Text>
                <Text style={[st.calc, { color: noPa ? c.muted : r.n ? (c.dark ? '#7EE2A8' : '#1E7A47') : '#C2311E' }]}>{noPa ? 'NESSUN PA' : r.n ? r.common + ' ÷ ' + r.n + ' = ' + r.share + ' A TESTA' : 'NESSUNO IN CAMPO'}</Text>
              </View>
              <Text style={[st.lab, { color: c.muted, fontSize: 9 }]}>IN CAMPO · TOCCA PER CAMBIARE</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {g.team.map((m) => {
                  const k = keyOf(m);
                  const on = !!field[k];
                  return (
                    <Pressable key={k} onPress={() => setField((f) => ({ ...f, [k]: !on }))} style={[st.cChip, on ? { backgroundColor: ink, borderColor: ink } : { backgroundColor: card, borderColor: c.line }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                      <Text style={[st.cChipT, { color: on ? c.bg : ink }]}>
                        {(m.sheet.name || m.sheet.species) + (on && r.gains[k] != null ? '  +' + r.gains[k] : '')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {r.n && !noPa ? (
                <Text style={[st.brk, { color: c.muted }]}>
                  {'COMUNE ' + r.common + ' = MASTER ' + paVal + (won ? ' + VINTA 2' : ' + PERSA 1') + (multi ? ' + AVVERSARI 2' : '') + ' · POI RANK: ' +
                    g.team
                      .filter((m) => field[keyOf(m)])
                      .map((m) => (m.sheet.name || m.sheet.species) + ' (' + (RANKS[m.sheet.rank] ?? '') + ') +' + r.bonus[keyOf(m)])
                      .join(', ')}
                </Text>
              ) : null}
              {r.rest ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[st.lab, { color: '#8A6400', fontSize: 9 }]}>{'RESTO +' + r.rest + ' A CHI HA FATTO DI PIÙ:'}</Text>
                  {g.team
                    .filter((m) => field[keyOf(m)])
                    .map((m) => {
                      const on = r.restTo === keyOf(m);
                      return (
                        <Pressable key={keyOf(m)} onPress={() => setRestTo((x) => ({ ...x, [g.p.id]: keyOf(m) }))} style={[st.rChip, { height: 28, backgroundColor: on ? '#F2C81E' : card, borderColor: on ? '#F2C81E' : '#E8D8A0' }]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                          <Text style={[st.rChipT, { color: on ? '#13202A' : ink }]}>{m.sheet.name || m.sheet.species}</Text>
                        </Pressable>
                      );
                    })}
                </View>
              ) : null}
            </View>
          ))}
          <Pressable onPress={give} disabled={!noPa && !paRows.some(({ r }) => r.n)} style={[st.big, { flex: 0, backgroundColor: ink, opacity: noPa || paRows.some(({ r }) => r.n) ? 1 : 0.5 }]} accessibilityRole="button">
            <Text style={[st.bigT, { color: c.bg, fontSize: 15 }]}>{noPa ? 'Chiudi senza PA' : 'Assegna i PA'}</Text>
          </Pressable>
        </View>
  );
  return (
    <View style={{ flex: 1, flexDirection: embedded ? 'row' : 'column', gap: embedded ? 14 : 0, padding: embedded ? 14 : 0 }}>
      {embedded ? null : <Capsule title="Tavolo" sub={lobby.session.active ? 'SESSIONE ' + lobby.session.no : 'SESSIONE CHIUSA'} led="#2E6F8E" />}
      <View style={embedded ? { flex: 1, minWidth: 0 } : { flex: 1 }}>
      <View style={{ paddingHorizontal: embedded ? 0 : 16, paddingBottom: 8, gap: 8, width: '100%', maxWidth: embedded ? undefined : 760, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stats.map(([k, v, red]) => (
            <View key={k} style={[st.stat, { backgroundColor: card }]}>
              <Text style={[st.statK, { color: c.muted }]}>{k}</Text>
              <Text style={[st.statV, { color: red ? '#D8402B' : ink }]}>{v}</Text>
            </View>
          ))}
        </View>
        {evoReqs.map(({ g, m }) => (
          <View key={'req' + m.row.id} style={st.evo}>
            {spByKey[m.sheet.sk] != null ? <Image source={ART[spByKey[m.sheet.sk]] || SPRITES[spByKey[m.sheet.sk]]} style={{ width: 52, height: 52 }} contentFit="contain" /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.evoK}>RICHIESTA DI EVOLUZIONE</Text>
              <Text style={st.evoN} numberOfLines={1}>
                {(m.sheet.name || m.sheet.species) + ' → ' + (P[m.sheet.evoReq?.pi ?? -1]?.n ?? '?')}
              </Text>
              <Text style={st.evoS}>{(g.p.name || 'Giocatore') + ' ha già speso ' + (m.sheet.evoReq?.cost ?? 0) + ' PA.'}</Text>
            </View>
            <Pressable onPress={() => openSheet(g, m)} style={({ pressed }) => [st.evoB, { backgroundColor: 'rgba(255,255,255,0.18)', transform: [{ scale: pressed ? 0.96 : 1 }] }]} accessibilityRole="button" accessibilityLabel={'Apri la scheda di ' + (m.sheet.name || m.sheet.species)}>
              <Text style={st.evoBT}>Scheda</Text>
            </Pressable>
            <Pressable onPress={() => approve(g, m)} style={({ pressed }) => [st.evoB, { transform: [{ scale: pressed ? 0.96 : 1 }] }]} accessibilityRole="button" accessibilityLabel={'Fai evolvere ' + (m.sheet.name || m.sheet.species)}>
              <Text style={st.evoBT}>Evolvi</Text>
            </Pressable>
          </View>
        ))}
        {evo && !evoReqs.length ? (
          <View style={st.evo}>
            {spByKey[evo.m.sheet.sk] != null ? <Image source={ART[spByKey[evo.m.sheet.sk]] || SPRITES[spByKey[evo.m.sheet.sk]]} style={{ width: 52, height: 52 }} contentFit="contain" /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.evoK}>EVOLUZIONE PRONTA</Text>
              <Text style={st.evoN} numberOfLines={1}>
                {(evo.m.sheet.name || evo.m.sheet.species) + ' di ' + (evo.g.p.name || 'giocatore')}
              </Text>
              <Text style={st.evoS}>{(evo.m.sheet.tp || 0) + ' PA, ne servono ' + evo.cost + '. Fallo evolvere quando la storia lo permette.'}</Text>
            </View>
            <Pressable onPress={() => openSheet(evo.g, evo.m)} style={({ pressed }) => [st.evoB, { transform: [{ scale: pressed ? 0.96 : 1 }] }]} accessibilityRole="button" accessibilityLabel={'Evolvi ' + (evo.m.sheet.name || evo.m.sheet.species)}>
              <Text style={st.evoBT}>Evolvi</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {filters.map(([n, k], i) => (
            <Pressable key={n} onPress={() => setFilt(i)} style={[st.filt, { backgroundColor: filt === i ? ink : card }]} accessibilityRole="radio" accessibilityState={{ checked: filt === i }}>
              <Text style={[st.filtT, { color: filt === i ? c.bg : ink }]}>{n}</Text>
              <Text style={[st.filtN, { color: filt === i ? c.bg : ink }]}>{k}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={embedded ? { paddingTop: 4, paddingBottom: 20, gap: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' } : { paddingHorizontal: 16, paddingTop: 4, paddingBottom: (sh?.barH ?? 0) + 40, gap: 10, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        {!rows ? <Text style={[st.p, { color: c.muted, textAlign: 'center', marginTop: 20 }]}>Carico le schede dei giocatori…</Text> : null}
        {rows && !players.length ? <Text style={[st.p, { color: c.muted, textAlign: 'center', marginTop: 20 }]}>Nessun giocatore nella lobby, per ora.</Text> : null}
        {vis.map((g) => {
          const isOpen = !!open?.[g.p.id];
          return (
            <View key={g.p.id} style={[st.card, { backgroundColor: card }, embedded ? { width: '32.5%' } : null, g.bad ? { borderWidth: 2, borderColor: c.dark ? '#7A2D24' : '#F3B5AC' } : null]}>
              <Pressable onPress={() => setOpen((o) => ({ ...o, [g.p.id]: !isOpen }))} style={st.head} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={(g.p.name || 'Giocatore') + (isOpen ? ', chiudi' : ', apri')}>
                <View style={[st.pDot, { backgroundColor: playerColor(lobby, g.p.id), opacity: g.on ? 1 : 0.45 }]}>
                  <Text style={st.pDotT}>{initial(g.p.name || '?')}</Text>
                  <View style={[st.pOn, { backgroundColor: g.on ? '#3FD483' : '#93A7B2', borderColor: card }]} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.pName, { color: ink }]} numberOfLines={1}>
                    {g.p.name || 'Giocatore'}
                  </Text>
                  <Text style={[st.pSub, { color: c.muted }]}>{(g.on ? 'COLLEGATO' : 'NON COLLEGATO') + ' · ' + g.team.length + ' POKÉMON'}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 3 }}>
                  {g.team.map((m) => (
                    <View key={m.row.id} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: hpCol(m.sheet.hp, hpMax(m.sheet)) }} />
                  ))}
                </View>
                <Chevron open={isOpen} color={c.muted} />
              </Pressable>
              {isOpen ? (
                <Open>
                  {g.t ? (
                    <View style={{ flexDirection: 'row', gap: 6, paddingBottom: 8 }}>
                      <Text style={[st.tag, { backgroundColor: soft, color: ink }]}>{(RANKS[g.t.rank] ?? '').toUpperCase()}</Text>
                      <Text style={[st.tag, { backgroundColor: soft, color: ink }]}>{g.t.money.toLocaleString('it-IT') + ' ₽'}</Text>
                    </View>
                  ) : (
                    <Text style={[st.p, { color: c.muted, paddingBottom: 6 }]}>Non ha ancora portato un allenatore.</Text>
                  )}
                  {g.team.map((m) => {
                    const mx = hpMax(m.sheet);
                    const cs = activeConds(m.sheet);
                    return (
                      <View key={m.row.id} style={[st.mon, { borderTopColor: soft }]}>
                        <Pressable
                          onPress={() => {
                            setCur(keyOf(m));
                            setSheet('mon');
                          }}
                          style={{ flex: 1, minWidth: 0, gap: 4 }}
                          accessibilityRole="button"
                          accessibilityLabel={(m.sheet.name || m.sheet.species) + ', ' + m.sheet.hp + ' PS su ' + mx + ': PS e stato'}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={[st.monN, { color: ink }]} numberOfLines={1}>
                              {m.sheet.name || m.sheet.species}
                            </Text>
                            <Text style={[st.monPa, { color: c.dark ? '#7FD3EE' : '#2E6F8E' }]}>{(m.sheet.tp || 0) + ' PA'}</Text>
                            {cs.map(([k, n, bg, fg]) => (
                              <Text key={k} style={[st.cond, { backgroundColor: bg, color: fg }]}>
                                {n.toUpperCase()}
                              </Text>
                            ))}
                            {m.sheet.hp <= 0 ? <Text style={[st.cond, { backgroundColor: '#13202A', color: '#FFFFFF' }]}>K.O.</Text> : null}
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <HpBar hp={m.sheet.hp} max={mx} track={soft} />
                            <Text style={[st.monHp, { color: ink }]}>{m.sheet.hp + '/' + mx}</Text>
                          </View>
                        </Pressable>
                        <Step label={'Togli un PS a ' + (m.sheet.name || m.sheet.species)} sign="−" onPress={() => hp(m, -1)} bg={soft} fg={ink} />
                        <Step label={'Aggiungi un PS a ' + (m.sheet.name || m.sheet.species)} sign="+" onPress={() => hp(m, 1)} bg={soft} fg={ink} />
                      </View>
                    );
                  })}
                  {g.t && !g.team.length ? <Text style={[st.p, { color: c.muted }]}>Nessun Pokémon in squadra.</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 8, paddingTop: 8 }}>
                    <Pressable
                      disabled={!g.t}
                      onPress={() => g.t && nav.push({ name: 'rtrainer', id: g.t.id, owner: g.p.id, lobby: lobby.id, player: g.p.name || 'giocatore' })}
                      style={[st.smallB, { backgroundColor: soft, opacity: g.t ? 1 : 0.5 }]}
                      accessibilityRole="button"
                    >
                      <Text style={[st.smallBT, { color: ink }]}>Scheda allenatore</Text>
                    </Pressable>
                    <Pressable disabled={!g.team.length} onPress={() => openPa(g.p.id)} style={[st.smallB, { backgroundColor: ink, opacity: g.team.length ? 1 : 0.5 }]} accessibilityRole="button">
                      <Text style={[st.smallBT, { color: c.bg }]}>Punti allenamento</Text>
                    </Pressable>
                  </View>
                </Open>
              ) : null}
            </View>
          );
        })}
        {rows && players.length && !vis.length ? <Text style={[st.p, { color: c.muted, textAlign: 'center', padding: 30 }]}>Nessuno in questo filtro. Bene così.</Text> : null}
        {players.length ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, width: '100%' }}>
            <Pressable onPress={() => setSheet('rest')} style={[st.big, { backgroundColor: card, borderWidth: 1.5, borderColor: ink }, embedded ? { flex: 0, paddingHorizontal: 22 } : null]} accessibilityRole="button">
              <Text style={[st.bigT, { color: ink }]}>{embedded ? 'Riposo al Centro Pokémon' : 'Riposo: cura tutti'}</Text>
            </Pressable>
            {embedded ? null : (
              <Pressable onPress={() => openPa(null)} style={[st.big, { backgroundColor: ink }]} accessibilityRole="button">
                <Text style={[st.bigT, { color: c.bg }]}>Punti allenamento</Text>
              </Pressable>
            )}
          </View>
        ) : null}
        <Text style={[st.foot, { color: c.muted }]}>Le modifiche non mandano avvisi: i giocatori le scoprono sulla loro scheda, o gliele dici tu al momento giusto.</Text>
      </ScrollView>

      {/* Pokémon: PS e stato */}
      </View>
      {embedded ? (
        <TutTarget id="tav-pa" style={{ width: 360, borderRadius: 20, backgroundColor: card, padding: 16 }}>
          <ScrollView>{paBody}</ScrollView>
        </TutTarget>
      ) : null}
      <BottomSheet visible={sheet === 'mon' && !!cm} onClose={() => setSheet(null)}>
        {cm ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 40, borderRadius: 5, backgroundColor: hpCol(cm.sheet.hp, hpMax(cm.sheet)) }} />
              <View style={{ flex: 1 }}>
                <Text style={[st.h2, { color: ink }]}>{cm.sheet.name || cm.sheet.species}</Text>
                <Text style={[st.pSub, { color: c.muted }]}>{'DI ' + (cmOwner?.name || 'GIOCATORE').toUpperCase() + ' · SOLO LETTURA TRANNE PS E STATO'}</Text>
              </View>
            </View>
            <View style={[st.stepBox, { backgroundColor: soft }]}>
              <Step label="Togli un PS" sign="−" onPress={() => hp(cm, -1)} bg={card} fg={ink} size={46} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={[st.big30, { color: hpCol(cm.sheet.hp, hpMax(cm.sheet)) }]}>{cm.sheet.hp + '/' + hpMax(cm.sheet)}</Text>
                <Text style={[st.pSub, { color: c.muted }]}>PUNTI SALUTE</Text>
              </View>
              <Step label="Aggiungi un PS" sign="+" onPress={() => hp(cm, 1)} bg={card} fg={ink} size={46} />
            </View>
            <Text style={[st.lab, { color: c.muted }]}>STATO</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(
                [['', 'Nessuno', ink, c.bg] as [string, string, string, string]].concat(CONDS)
              ).map(([k, n, bg, fg]) => {
                const on = k ? !!cm.sheet.cond?.[k] : !activeConds(cm.sheet).length;
                return (
                  <Pressable
                    key={k || 'none'}
                    onPress={() => {
                      if (!k) return edit(cm, { cond: {} });
                      const next = { ...(cm.sheet.cond ?? {}) };
                      if (next[k]) delete next[k];
                      else {
                        next[k] = true;
                        (COND_EXCLUDE[k] ?? []).forEach((x) => delete next[x]);
                      }
                      edit(cm, { cond: next });
                    }}
                    style={[st.cChip, on ? { backgroundColor: bg, borderColor: bg } : { backgroundColor: card, borderColor: c.line }]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                  >
                    <Text style={[st.cChipT, { color: on ? fg : ink }]}>{n}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => {
                  const b = edit(cm, { hp: hpMax(cm.sheet), cond: {} }, 0);
                  setSheet(null);
                  say((cm.sheet.name || cm.sheet.species) + ' curato', { [keyOf(cm)]: b });
                }}
                style={[st.big, { backgroundColor: c.dark ? '#16402A' : '#E3F5EA' }]}
                accessibilityRole="button"
              >
                <Text style={[st.bigT, { color: c.dark ? '#7EE2A8' : '#1E7A47' }]}>Cura completa</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setSheet(null);
                  if (cmG) openSheet(cmG, cm);
                }}
                style={[st.big, { backgroundColor: ink }]}
                accessibilityRole="button"
              >
                <Text style={[st.bigT, { color: c.bg }]}>Apri la scheda</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </BottomSheet>

      {/* riposo */}
      <BottomSheet visible={sheet === 'rest'} onClose={() => setSheet(null)}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Text style={[st.h2, { color: ink, textAlign: 'center' }]}>Riposo al Centro Pokémon?</Text>
          <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>Tutti i Pokémon in squadra del gruppo tornano a PS pieni e senza stati. Lo vedono tutti.</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
            <Pressable onPress={() => setSheet(null)} style={[st.big, { backgroundColor: soft }]} accessibilityRole="button">
              <Text style={[st.bigT, { color: ink }]}>Annulla</Text>
            </Pressable>
            <Pressable onPress={rest} style={[st.big, { backgroundColor: '#2E9E62' }]} accessibilityRole="button">
              <Text style={[st.bigT, { color: '#FFFFFF' }]}>Cura tutti</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      {/* punti allenamento */}
      {embedded ? null : <BottomSheet visible={sheet === 'pa'} onClose={() => setSheet(null)}>
        {paBody}
      </BottomSheet>}

      {toast ? <UndoToast key={toast.n} text={toast.text} onUndo={toast.undo ? () => undo(toast.undo!) : null} bottom={(sh?.barH ?? 0) + 16} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  p: { fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  h2: { fontFamily: F.display, fontSize: 22 },
  lab: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  stat: { flex: 1, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 10 },
  statK: { fontFamily: F.monoBold, fontSize: 9, letterSpacing: 0.7 },
  statV: { fontFamily: F.display, fontSize: 20 },
  evo: { backgroundColor: '#13202A', borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  evoK: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 1, color: '#FFD27A' },
  evoN: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  evoS: { fontFamily: F.body, fontSize: 12, color: '#9FB3BF' },
  evoB: { height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: '#D8402B', justifyContent: 'center' },
  evoBT: { fontFamily: F.display, fontSize: 13, color: '#FFFFFF' },
  filt: { height: 32, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 5 },
  filtT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  filtN: { fontFamily: F.mono, fontSize: 10, opacity: 0.7 },
  card: { borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 6 },
  pDot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  pDotT: { fontFamily: F.monoBold, fontSize: 14, color: '#FFFFFF' },
  pOn: { position: 'absolute', right: -1, bottom: -1, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  pName: { fontFamily: F.bodyBold, fontSize: 15 },
  pSub: { fontFamily: F.mono, fontSize: 10 },
  tag: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, fontFamily: F.monoBold, fontSize: 10, overflow: 'hidden' },
  mon: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1 },
  monN: { fontFamily: F.bodyBold, fontSize: 14, flexShrink: 1 },
  monPa: { fontFamily: F.monoBold, fontSize: 9.5 },
  monHp: { fontFamily: F.monoBold, fontSize: 11, width: 36, textAlign: 'right' },
  cond: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, fontFamily: F.monoBold, fontSize: 9, overflow: 'hidden' },
  smallB: { flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  smallBT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  big: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  foot: { fontFamily: F.body, fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 10 },
  stepBox: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 8 },
  big30: { fontFamily: F.display, fontSize: 30, lineHeight: 34 },
  cChip: { height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1.5, justifyContent: 'center' },
  cChipT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  box: { borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12, gap: 8 },
  boxH: { fontFamily: F.bodyBold, fontSize: 12.5 },
  rChip: { height: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1.5, justifyContent: 'center' },
  rChipT: { fontFamily: F.bodyBold, fontSize: 12 },
  seg: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 18 },
  segB: { flex: 1, height: 34, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  calc: { fontFamily: F.monoBold, fontSize: 10.5 },
  brk: { fontFamily: F.mono, fontSize: 9.5, lineHeight: 14 },
  toast: { position: 'absolute', left: 14, right: 14, height: 48, borderRadius: 16, backgroundColor: '#13202A', flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 8, zIndex: 30 },
  toastT: { flex: 1, fontFamily: F.bodySemi, fontSize: 13.5, color: '#FFFFFF' },
  undo: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center' },
  undoT: { fontFamily: F.display, fontSize: 14, color: '#7FE3FF' },
});
