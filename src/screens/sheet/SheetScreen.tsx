// La scheda di un Pokémon (bozze S2–S4): testata col colore del tipo, linguette Lotta · Scheda · Allenamento
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useArea } from '../../ui/area';
import { isSwipe, swipeDone } from '../../ui/swipeGuard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGroupOf, useMySheets, useStore } from '../../state/store';
import { EncounterBar } from './EncounterBar';
import { useNav } from '../../state/nav';
import { sheetRoute, useRemote } from '../../state/remote';
import { useOverlay } from '../../ui/overlay';
import { useCurtain as useBallWipe } from '../../ui/Curtain';
import type { Sheet } from '../../core/types';
import { CONDS, RANKS } from '../../core/constants';
import { ITEM_BY, M, P, spByKey } from '../../core/db';
import { canSwitchGender, genderRate, moveFromData, normalizeSheet, teamCount } from '../../core/rules';
import { ART, SPRITES } from '../../data/images';
import { SheetHead, SheetTabs } from './SheetHead';
import LottaSec from './LottaSec';
import { hpMax, wpMax, clamp } from '../../core/rules';
import { useRollReport } from '../../state/rollReport';
import { useShellMaybe } from '../shell/ShellCtx';
import { typeDeep } from '../../ui/poster';
import { AccentCtx, FadeIn, OnSurface } from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconFemale, IconMale, IconTrash } from '../../ui/icons';
import { newSession, type Session } from './common';
import MainSec from './MainSec';
import StatsSec from './StatsSec';
import TrainSec from './TrainSec';
import WeaknessSheet from '../../modals/Weakness';
import ItemPicker from '../../modals/ItemPicker';
import MovePicker from '../../modals/MovePicker';
import { SpinBall } from './SpinBall';
import { artOf, SHINY_GOLD } from '../../ui/shiny';

type Sec = 'moves' | 'main' | 'dice';

export default function SheetScreen({ id, sec: sec0 }: { id: string; sec?: Sec }) {
  const store = useStore();
  const { c, sheets, updateSheet, deleteSheet } = store;
  const nav = useNav();
  const remote = useRemote();
  const ov = useOverlay();
  const ins = useSafeAreaInsets();
  const s = sheets.find((x) => x.id === id);
  // si scorre tra le schede dello stesso gruppo: i tuoi Pokémon oppure gli incontri
  const group = useGroupOf(id);
  const mine = useMySheets();
  const [sec, setSec] = useState<Sec>(sec0 ?? 'moves');
  const sh = useShellMaybe();
  const [ss, setSSRaw] = useState<Session>(newSession);
  const setSS = (fn: (x: Session) => Session) => setSSRaw(fn);
  // ogni tiro fatto nella scheda finisce nel Registro tiri della lobby (se c'è una sessione aperta)
  const report = useRollReport(s?.owner);
  const lastN = useRef(0);
  useEffect(() => {
    const r = ss.roll;
    if (!r || ss.rollN === lastN.current || remote) return;
    lastN.current = ss.rollN;
    const base = r.label.replace(/\s*\((precisione|danno)[^)]*\)\s*$/, '');
    const kind = r.isDmg ? 'danno' : r.isAcc ? 'lotta' : 'prova';
    const label = base + (r.isDmg ? ' · danno' : r.isAcc ? ' · precisione' : '') + (r.rerolled ? ' · ritirato' : '');
    report({
      kind,
      label,
      mode: 'app',
      dice: r.dice.slice(0, 12),
      pool: r.pool,
    });
  }, [ss.rollN, ss.roll, report, remote]);
  const [mx, setMx] = useState(false);
  const [itemOpen, setItemOpen] = useState(false);
  const [mpOpen, setMpOpen] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const go = (to: string, dir: 'left' | 'right') => {
    if (to === id) return;
    nav.replace(sheetRoute(remote, to), dir);
  };

  // scorri col dito a destra/sinistra per cambiare scheda
  const { width: W } = useArea();
  const wide = W >= 880;
  // PC largo: testata orizzontale e Lotta · Scheda · Allenamento affiancate (bozza PCG1)
  const full = W >= 1180;
  // ritorno alla squadra: la sfera si chiude e si riapre, girando al contrario (su PC la scheda si chiude e basta)
  const wipe = useBallWipe();
  const typeRef = useRef<string | undefined>(undefined);
  typeRef.current = s?.types[0];
  const stackRef = useRef(nav.stack);
  stackRef.current = nav.stack.filter((r) => !nav.closing[r.key]);
  useEffect(() => {
    if (nav.desk) return;
    return nav.onBack(() => {
      // solo se in cima c'è questa scheda e sotto la squadra (non un'altra pagina)
      const live = stackRef.current;
      const top = live[live.length - 1];
      if (live.length !== 1 || !top || top.name !== 'sheet') return false;
      wipe(typeRef.current, () => nav.pop(), true);
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav.desk]);
  const sRef = useRef({ id, sheets: group, w: W });
  sRef.current = { id, sheets: group, w: W };
  // la scheda segue un po' il dito, così si capisce che sta per cambiare; se il gesto è troppo corto torna a posto
  const sx = useRef(new Animated.Value(0)).current;
  const back = () =>
    Animated.spring(sx, {
      toValue: 0,
      useNativeDriver: true,
      speed: 22,
      bounciness: 6,
    }).start();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        // fase di "cattura": basta scorrere, anche partendo da un pulsante, senza tenere premuto
        onMoveShouldSetPanResponderCapture: (_, g) => sRef.current.sheets.length > 1 && isSwipe(g.dx, g.dy),
        onMoveShouldSetPanResponder: (_, g) => sRef.current.sheets.length > 1 && isSwipe(g.dx, g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => sx.setValue(g.dx * 0.35),
        onPanResponderTerminate: back,
        onPanResponderRelease: (_, g) => {
          const { id: cur, sheets: list, w } = sRef.current;
          if (list.length < 2 || !swipeDone(g.dx, g.dy, g.vx, w)) return back();
          sx.setValue(0);
          const i = list.findIndex((x) => x.id === cur);
          const n = list.length;
          const to = list[(i + (g.dx < 0 ? 1 : -1) + n) % n];
          go(to.id, g.dx < 0 ? 'left' : 'right');
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (!s) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const upd = (fn: (x: Sheet) => void) =>
    updateSheet(id, (x) => {
      fn(x);
      normalizeSheet(x);
    });
  const si = spByKey[s.sk];
  const t0 = s.types[0] || 'Normal';
  const num = si != null ? '#' + String(P[si].d).padStart(3, '0') : '';
  const gr = genderRate(s);
  const gSwitch = canSwitchGender(s);
  const genderNode = s.gender ? (
    <Pressable
      disabled={!gSwitch}
      onPress={() => upd((x) => (x.gender = x.gender === 'm' ? 'f' : 'm'))}
      hitSlop={6}
      style={[st.g, st.gSmall, { backgroundColor: s.gender === 'm' ? '#3b82d6' : '#e05a8a' }]}
      accessibilityLabel={(s.gender === 'm' ? 'Maschio' : 'Femmina') + (gSwitch ? ': tocca per cambiare' : gr === 0 ? ' (solo maschi)' : gr === 8 ? ' (solo femmine)' : '')}
    >
      {s.gender === 'm' ? <IconMale size={13} /> : <IconFemale size={13} />}
    </Pressable>
  ) : null;
  const gi = group.findIndex((x) => x.id === id);

  const toggleTeam = () => {
    if (!s.team && teamCount(mine) >= 6) {
      ov.toast('La squadra ha già 6 Pokémon: mandane prima uno nel PC.');
      return;
    }
    const next = !s.team;
    upd((x) => (x.team = next));
    ov.toast(next ? s.name + ' è ora in squadra (' + (teamCount(mine) + 1) + '/6).' : s.name + ' è stato mandato nel PC.');
  };
  // con altre pagine sotto (es. dal Pokédex) si torna indietro normalmente
  const goHome = () => (nav.desk || nav.stack.filter((r) => !nav.closing[r.key]).length !== 1 ? nav.pop() : wipe(s.types[0], () => nav.pop(), true));
  const del = () =>
    ov.confirm(
      'Elimina la scheda',
      'Vuoi eliminare la scheda di ' + (s.name || 'questo Pokémon') + '? Non si può annullare.',
      'Elimina',
      () => {
        nav.pop();
        setTimeout(() => deleteSheet(id), 360);
      },
      true,
    );

  const secs: [Sec, string][] = [
    ['moves', 'Lotta'],
    ['main', 'Scheda'],
    ['dice', 'Allenamento'],
  ];
  const props = { s, upd, ss, setSS };
  const n = group.length;
  const prev = n > 1 ? () => go(group[(gi - 1 + n) % n].id, 'right') : undefined;
  const next = n > 1 ? () => go(group[(gi + 1) % n].id, 'left') : undefined;
  const conds = CONDS.filter(([k]) => s.cond?.[k]);
  const head = (
    <SheetHead
      k={s.id}
      inset={wide}
      row={full}
      name={s.name}
      onName={(v) => upd((x) => (x.name = v))}
      pos={n > 1 ? gi + 1 + ' / ' + n : ''}
      sub={((num ? 'N. ' + num.slice(1) + ' · ' : '') + (RANKS[s.rank] ?? '') + (n > 1 ? ' · ' + (gi + 1) + ' DI ' + n : '')).toUpperCase()}
      type={t0}
      types={s.types}
      art={artOf(si, s.sh)}
      rank={RANKS[s.rank]}
      hp={s.hp}
      hpMax={hpMax(s)}
      wp={s.wp}
      wpMax={wpMax(s)}
      onHp={(d) => upd((x) => (x.hp = clamp(x.hp + d, 0, hpMax(x))))}
      onWp={(d) => upd((x) => (x.wp = clamp(x.wp + d, 0, wpMax(x))))}
      onBack={wide && (remote || !full) ? undefined : goHome}
      onPrev={prev}
      onNext={next}
      onTypes={() => setMx(true)}
      chips={
        <>
          {s.hp <= 0 ? (
            <View style={[st.cond, { backgroundColor: '#13202A' }]}>
              <Text style={[st.condT, { color: '#FFFFFF' }]}>Esausto</Text>
            </View>
          ) : null}
          {conds.map(([k, label, bg, fg]) => (
            <View key={k} style={[st.cond, { backgroundColor: bg }]}>
              <Text style={[st.condT, { color: fg }]}>{label}</Text>
            </View>
          ))}
        </>
      }
    />
  );
  const lotta = <LottaSec s={s} upd={upd} ss={ss} setSS={setSS} remote={!!remote} onAdd={() => setMpOpen(true)} onIncontri={sh ? () => sh.open('enc') : nav.desk ? () => nav.push({ name: 'incontri' }) : undefined} />;
  const train = <TrainSec {...props} onMove={() => setMpOpen(true)} onStats={() => setSec('main')} />;
  const mainSec = (
    <View>
      <StatsSec {...props} onItem={() => setItemOpen(true)} />
      <MainSec {...props} onItem={() => setItemOpen(true)} />
      {/* squadra o PC, sesso, eliminazione: stanno qui, la testata resta come nella bozza */}
      <View style={[st.acts, { backgroundColor: c.surface }]}>
        {s.wild ? null : (
          <Pressable onPress={toggleTeam} style={st.act} accessibilityRole="button" accessibilityLabel={s.team ? 'Nella squadra: tocca per mandarlo nel PC' : 'Nel PC: tocca per metterlo in squadra'}>
            <SpinBall on={!!s.team} />
            <Text style={[st.actT, { color: c.ink }]}>{s.team ? 'In squadra' : 'Nel Box'}</Text>
          </Pressable>
        )}
        {genderNode ? (
          <View style={st.act}>
            {genderNode}
            <Text style={[st.actT, { color: c.ink }]}>{s.gender === 'm' ? 'Maschio' : 'Femmina'}</Text>
          </View>
        ) : null}
        <Pressable
          onPress={() => {
            const on = !s.sh;
            upd((x) => (x.sh = on || undefined));
            ov.toast(on ? (s.name || s.species) + ' è cromatico ✦' : (s.name || s.species) + ' torna normale');
          }}
          style={st.act}
          accessibilityRole="switch"
          accessibilityState={{ checked: !!s.sh }}
          accessibilityLabel={s.sh ? 'Cromatico: tocca per renderlo normale' : 'Normale: tocca per segnarlo cromatico'}
        >
          <View style={[st.g, st.gSmall, { backgroundColor: s.sh ? SHINY_GOLD : c.soft }]}>
            <Text style={{ fontSize: 13, color: s.sh ? '#5A4300' : c.muted }}>✦</Text>
          </View>
          <Text style={[st.actT, { color: c.ink }]}>{s.sh ? 'Cromatico' : 'Normale'}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        {remote ? null : (
          <Pressable onPress={del} style={st.act} accessibilityRole="button" accessibilityLabel="Elimina la scheda">
            <IconTrash color={c.danger} />
          </Pressable>
        )}
      </View>
    </View>
  );
  const body = (
    <OnSurface.Provider value={false}>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, gap: 12 }}>
        {s.wild && !remote ? <EncounterBar s={s} /> : null}
        <FadeIn key={sec} dy={18}>
          {sec === 'moves' ? lotta : sec === 'main' ? mainSec : train}
        </FadeIn>
      </View>
    </OnSurface.Provider>
  );
  return (
    <AccentCtx.Provider value={typeDeep(t0, c.dark)}>
      <View style={{ flex: 1, backgroundColor: c.bg }} {...swipe.panHandlers}>
        <Animated.View style={{ flex: 1, transform: [{ translateX: sx }] }}>
          {full ? (
            // PC largo (bozza PCG1): testata orizzontale e le tre parti affiancate, senza linguette
            <ScrollView
              ref={scroll}
              style={{ flex: 1 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                padding: 14,
                paddingBottom: 40 + ins.bottom,
                gap: 14,
                width: '100%',
                maxWidth: 1600,
                alignSelf: 'center',
              }}
            >
              {head}
              <OnSurface.Provider value={false}>
                {s.wild && !remote ? <EncounterBar s={s} /> : null}
                <View style={st.cols}>
                  {(
                    [
                      ['SCHEDA', mainSec],
                      ['LOTTA', lotta],
                      ['ALLENAMENTO', train],
                    ] as const
                  ).map(([t, node], i) => (
                    <FadeIn key={t} dy={14} delay={i * 70 * 1.7} style={st.col}>
                      <Text style={[st.colL, { color: c.muted }]}>{t}</Text>
                      {node}
                    </FadeIn>
                  ))}
                </View>
              </OnSurface.Provider>
            </ScrollView>
          ) : wide ? (
            // su PC: il Pokémon resta fermo in una colonna a sinistra, a destra le linguette
            <View style={{ flex: 1, flexDirection: 'row' }}>
              <ScrollView style={{ width: 400, flexGrow: 0 }} contentContainerStyle={{ padding: 12, paddingRight: 0 }}>
                {head}
              </ScrollView>
              <ScrollView
                ref={scroll}
                style={{ flex: 1 }}
                keyboardShouldPersistTaps="handled"
                stickyHeaderIndices={[0]}
                contentContainerStyle={{
                  paddingBottom: 40 + ins.bottom,
                  maxWidth: 820,
                }}
              >
                <View
                  style={{
                    backgroundColor: c.bg,
                    paddingHorizontal: 14,
                    paddingTop: 14,
                  }}
                >
                  <SheetTabs items={secs} value={sec} onChange={setSec} />
                </View>
                {body}
              </ScrollView>
            </View>
          ) : (
            <ScrollView
              ref={scroll}
              keyboardShouldPersistTaps="handled"
              stickyHeaderIndices={[1]}
              contentContainerStyle={{
                paddingBottom: 40 + ins.bottom + (sh?.barH ?? 0),
              }}
            >
              {head}
              <View
                style={{
                  backgroundColor: c.bg,
                  paddingHorizontal: 14,
                  paddingTop: 10,
                  paddingBottom: 2,
                }}
              >
                <SheetTabs items={secs} value={sec} onChange={setSec} />
              </View>
              {body}
            </ScrollView>
          )}
        </Animated.View>

        <WeaknessSheet types={s.types} visible={mx} onClose={() => setMx(false)} />
        <ItemPicker
          visible={itemOpen}
          current={s.item}
          onClose={() => setItemOpen(false)}
          onPick={(itId) => {
            setItemOpen(false);
            upd((x) => (x.item = itId));
            const x = ITEM_BY[itId];
            ov.toast(x ? s.name + ' ora tiene ' + x.it + '.' : s.name + ' non tiene più strumenti.');
          }}
        />
        <MovePicker
          s={s}
          visible={mpOpen}
          onClose={() => setMpOpen(false)}
          onAdd={(k) => {
            if (s.moves.some((m) => m.n === M[k].n)) return;
            upd((x) => x.moves.push(moveFromData(k)));
          }}
        />
      </View>
    </AccentCtx.Provider>
  );
}

const st = StyleSheet.create({
  acts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 12,
  },
  act: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
  actT: { fontFamily: F.bodyBold, fontSize: 14 },
  statusBg: { position: 'absolute', left: 0, right: 0, top: 0 },
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  col: { flex: 1, minWidth: 0 },
  colL: {
    fontFamily: F.mono,
    fontSize: 10.5,
    letterSpacing: 1.2,
    marginBottom: 8,
    marginLeft: 4,
  },
  colH: {
    fontFamily: F.display,
    fontSize: 20,
    height: 44,
    lineHeight: 44,
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  // il nome può usare anche lo spazio sopra il Pokémon (che sta più in basso): i nomi lunghi non si tagliano
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: -100,
  },
  gSmall: { width: 22, height: 22, borderRadius: 11, marginTop: 0 },
  g: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cond: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  condT: { fontFamily: F.bodyBold, fontSize: 11, color: '#1B1A20' },
  tgt: {
    backgroundColor: 'rgba(10,16,28,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    justifyContent: 'center',
  },
  tgtT: { fontFamily: F.bodyBold, color: '#fff', fontSize: 12 },
});
