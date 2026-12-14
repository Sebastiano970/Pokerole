// I Pokémon dell'allenatore in gioco (squadra e PC, tieni premuto per spostare) e i suoi incontri casuali
import React, { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, type GestureResponderEvent, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useEncounters, useMySheets, useSettings, useSheetActions, useTrainer } from '../../state/store';
import { TrainerSwitcher } from '../trainer/TrainerSwitcher';
import { useArea } from '../../ui/area';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { useCurtain as useBallWipe } from '../../ui/Curtain';
import { F } from '../../ui/theme';
import { FadeIn, Press, Segmented } from '../../ui/kit';
import { IconCross } from '../../ui/icons';
import { RANKS } from '../../core/constants';
import { matchTokens, norm, tokens } from '../../core/db';
import { BoxTile, SheetTile } from './SheetTile';
import { onRightClick } from '../../ui/contextMenu';
import { MoveToTrainer } from '../trainer/MoveToTrainer';
import { useTileActions } from './MineMenu';
import { type Sec, useTileDrag } from './MineDrag';
import { useCloud } from '../../state/cloud';
import { useShellMaybe } from '../shell/ShellCtx';
import { ListSkeleton, TeamEmpty } from '../system/Empty';
import { EncGrid, GAP, QuickRow, SelBar, Tick, BoxDock, Party } from './MineParts';


/** primo collegamento al cloud con il telefono ancora vuoto: le schede «a vuoto» che luccicano al posto della lista */
function MineGate(p: Parameters<typeof MineList>[0]) {
  const cloud = useCloud();
  const sheets = useMySheets();
  const sh = useShellMaybe();
  if (cloud.user && cloud.last == null && cloud.status === 'sync' && !sheets.length)
    return (
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: (sh?.barH ?? 0) + 30 }}>
        <ListSkeleton title={p.quick?.box ? 'Recupero il Box…' : 'Recupero la squadra…'} />
      </ScrollView>
    );
  return <MineList {...p} />;
}
export default React.memo(MineGate);
/** quick: tasti rapidi sopra la lista (solo sul telefono): cerca, Box, Selvatici, cura, sposta, seleziona, menu */
function MineList({ q, onCount, quick }: { q: string; onCount?: (n: number, tot: number) => void; quick?: { onMenu: () => void; onAdd?: () => void; onSearch?: () => void; onWild?: () => void; box: boolean; setBox: (v: boolean) => void } }) {
  const c = useColors();
  const sheets = useMySheets();
  const enc = useEncounters();
  const { master } = useSettings();
  const [view0, setView] = useState<'mine' | 'enc'>('mine');
  // gli incontri li vede solo il Master
  const view = master ? view0 : 'mine';
  const { updateSheet, deleteMany } = useSheetActions();
  /* pagina Box (telefono): il Pokémon scelto compare nel pannello in basso */
  const [boxSel, setBoxSel] = useState<string | null>(null);
  /* selezione di più schede per eliminarle insieme */
  const [picking, setPicking] = useState(false);
  /*
   * Modalità "Sposta": le miniature si afferrano subito, senza pressione lunga. Il browser del telefono
   * su quelle miniature non può più scorrere la pagina (touch-action: none), quindi il gesto è tutto nostro.
   * La lista si scorre toccando gli spazi tra le miniature o portando la miniatura ai bordi.
   */
  const [arrange, setArrange] = useState(false);
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [moving, setMoving] = useState<string[] | null>(null);
  const nTrainers = useTrainer().list.length;
  const nSel = Object.keys(sel).filter((k) => sel[k]).length;
  const toggleSel = (id: string) => setSel((x) => ({ ...x, [id]: !x[id] }));
  const stopPicking = () => {
    setPicking(false);
    setSel({});
  };
  // cambiando allenatore la selezione riparte da zero
  const tid = useTrainer().t.id;
  useEffect(() => setSel({}), [tid]);
  const nav = useNav();
  const shellNav = useShellMaybe();
  /* nel sito, sul telefono: si sposta solo con «Sposta» attivo (la pressione lunga lì litiga con lo scorrimento) */
  const onlyArrange = !!(globalThis as { document?: unknown }).document && !nav.desk;
  const ov = useOverlay();
  const ins = useSafeAreaInsets();
  const area = useArea();
  // larghezza vera dell'elenco (misurata): così le miniature stanno sempre due per riga, anche se il browser riporta male lo schermo
  const [lw, setLw] = useState<number | null>(null);
  const W = lw ?? area.width;
  const WH = area.height;
  // colonne: 2 sul telefono, di più quando c'è spazio (tablet, PC)
  // spazio vero per le miniature: misurato sulla griglia (tiene conto della barra di scorrimento del PC)
  const [gw, setGw] = useState<number | null>(null);
  const inner = gw ?? W - 32;
  // fasce larghe: una per riga sul telefono, più colonne quando c'è spazio
  const COLS = Math.max(1, Math.min(4, Math.floor((inner + GAP) / (330 + GAP))));
  // arrotondata per difetto: con i decimali alcuni telefoni mandavano a capo la seconda miniatura
  const tw = Math.floor((inner - GAP * (COLS - 1)) / COLS) - 1;

  const tk = tokens(q);
  const filtered = useMemo(
    () => sheets.filter((s) => matchTokens(norm(s.name + ' ' + s.species + ' ' + s.types.join(' ') + ' ' + RANKS[s.rank]), tk)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sheets, q],
  );
  useEffect(() => onCount?.(filtered.length, sheets.length), [filtered.length, sheets.length, onCount]);
  const encF = useMemo(
    () => enc.filter((s) => matchTokens(norm(s.name + ' ' + s.species + ' ' + s.types.join(' ') + ' ' + RANKS[s.rank]), tk)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enc, q],
  );

  const byId = useMemo(() => Object.fromEntries(sheets.map((s) => [s.id, s])), [sheets]);
  const teamTotal = sheets.filter((s) => s.team).length;
  const { drag, dragRef, order, ghost, ghostScale, scrollRef, scrollY, scrollMax, gridY, startDrag, onMove, onDrop, lastDragEnd } = useTileDrag({
    q, filtered, sheets, byId, teamTotal, COLS, tw, W, WH, bottom: ins.bottom + 96,
  });
  const boxPage = !!quick?.box && view === 'mine' && !arrange && !q;
  const boxCur = boxPage ? (order.pc.includes(boxSel ?? '') ? byId[boxSel as string] : byId[order.pc[0]]) ?? null : null;
  const bw = Math.floor((inner - 16) / 3) - 6;
  const wrapRef = useRef<ComponentRef<typeof View>>(null);

  /*
   * Versione per PC: clic = apri, Ctrl+clic = apri accanto, tasto destro = menu,
   * e col mouse il trascinamento parte appena ti muovi (senza tenere premuto).
   */
  const pend = useRef<{ id: string; e: GestureResponderEvent; x: number; y: number } | null>(null);
  const mouse = useMemo(() => {
    const mm = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
    return !!mm && mm('(pointer: fine)').matches;
  }, []);
  const wipe = useBallWipe();
  const openTile = (id: string, e?: { nativeEvent?: { ctrlKey?: boolean } }) => {
    if (Date.now() - lastDragEnd.current < 300) return;
    if (picking) return toggleSel(id);
    if (nav.desk && e?.nativeEvent?.ctrlKey && nav.pane) nav.openBeside({ name: 'sheet', id });
    else wipe(byId[id]?.types[0], () => nav.push({ name: 'sheet', id }, 'fade'));
  };
  const { tileMenu, heal } = useTileActions({ picking, teamTotal, nTrainers, setMoving });

  const grid = (sec: Sec, ids: string[]) => (
    <View
      style={st.grid}
      onLayout={(e) => {
        gridY.current[sec] = e.nativeEvent.layout.y;
        const w = Math.floor(e.nativeEvent.layout.width);
        if (w > 0 && w !== gw) setGw(w);
      }}
    >
      {ids.map((id, k) => {
        const s = byId[id];
        if (!s) return null;
        const dragging = drag?.id === id;
        return (
          <FadeIn key={id} delay={drag ? 0 : 80 + Math.min(k, 10) * 50}>
            <View style={[{ opacity: dragging ? 0.25 : 1 }, arrange ? ({ touchAction: 'none' } as object) : null]}>
            <Press
              onPress={(e) => (arrange ? undefined : openTile(id, e as unknown as { nativeEvent: { ctrlKey?: boolean } }))}
              onPressIn={(e) => {
                if (arrange && !dragRef.current) return startDrag(id, e);
                if (nav.desk && mouse && !picking && !q) pend.current = { id, e, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
              }}
              onPressOut={() => (pend.current = null)}
              {...onRightClick((e) => tileMenu(s, e))}
              onLongPress={picking || onlyArrange ? undefined : quick && !arrange ? () => setArrange(true) : (e) => startDrag(id, e)}
              delayLongPress={380}
              scale={0.97}
              accessibilityLabel={'Apri la scheda di ' + s.name}
            >
              <SheetTile s={s} w={tw} />
              {picking ? <Tick on={!!sel[id]} /> : null}
              {arrange ? (
                <View pointerEvents="none" style={[st.grip, { borderColor: c.ink }]}>
                  <Text style={[st.gripT, { color: c.ink }]}>⠿</Text>
                </View>
              ) : null}
            </Press>
            </View>
          </FadeIn>
        );
      })}
    </View>
  );

  const dragged = drag ? byId[drag.id] : null;
  return (
    <View
      ref={wrapRef}
      onLayout={(e: LayoutChangeEvent) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== lw) setLw(w);
      }}
      style={{ flex: 1 }}
      onMoveShouldSetResponderCapture={() => !!dragRef.current}
      onStartShouldSetResponderCapture={() => !!dragRef.current}
      onResponderMove={onMove}
      onResponderRelease={onDrop}
      onResponderTerminate={onDrop}
      onResponderTerminationRequest={() => false}
      // rete di sicurezza: su Android il rilascio a volte non arriva come evento "responder",
      // quindi seguiamo anche i tocchi grezzi, che risalgono sempre fino a qui
      onTouchMove={(e: GestureResponderEvent) => {
        const pp = pend.current;
        if (!dragRef.current && pp && Math.abs(e.nativeEvent.pageX - pp.x) + Math.abs(e.nativeEvent.pageY - pp.y) > 6) {
          pend.current = null;
          startDrag(pp.id, pp.e);
        }
        if (dragRef.current) onMove(e);
      }}
      onTouchEnd={() => {
        pend.current = null;
        if (dragRef.current) onDrop();
      }}
      onTouchCancel={() => dragRef.current && onDrop()}
    >
      <ScrollView
        ref={scrollRef}
        scrollEnabled={!drag}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        onContentSizeChange={(_w: number, h: number) => (scrollMax.current.content = h)}
        onLayout={(e: LayoutChangeEvent) => (scrollMax.current.view = e.nativeEvent.layout.height)}
        scrollEventThrottle={16}
        contentContainerStyle={{ padding: 16, paddingBottom: ins.bottom + (boxCur ? 260 : 110) }}
        keyboardShouldPersistTaps="handled"
      >
        {/* allenatori: la fila compare solo se ce n'è più di uno */}
        {nav.desk || (quick && nTrainers < 2) ? null : (
          <View style={st.bleed}>
            <TrainerSwitcher canAdd={false} edge={16} />
          </View>
        )}
        {quick && quick.onAdd && !arrange && !picking ? null : quick ? (
          <QuickRow
            quick={quick}
            arrange={arrange}
            picking={picking}
            view={view}
            nSheets={sheets.length}
            nPc={order.pc.length}
            nEnc={enc.length}
            teamTotal={teamTotal}
            onFinish={() => (arrange ? setArrange(false) : stopPicking())}
            onHeal={heal}
            onArrange={() => setArrange(true)}
            onPick={() => setPicking(true)}
          />
        ) : (
        <View style={st.topRow}>
          {view === 'mine' && sheets.length > 1 && !picking && !q ? (
            <Press onPress={() => setArrange((a) => !a)} style={[st.pickB, { backgroundColor: arrange ? c.ink : c.surface, borderColor: arrange ? c.ink : c.line }]} accessibilityLabel={arrange ? 'Fine spostamento' : 'Sposta le schede tra squadra e Box'}>
              <Text style={[st.pickT, { color: arrange ? c.bg : c.ink }]}>{arrange ? 'Fine' : 'Sposta'}</Text>
            </Press>
          ) : null}
          {(view === 'enc' ? enc.length : sheets.length) && !arrange ? (
            <Press onPress={() => (picking ? stopPicking() : setPicking(true))} style={[st.pickB, { backgroundColor: picking ? c.ink : c.surface, borderColor: picking ? c.ink : c.line }]} accessibilityLabel={picking ? 'Annulla la selezione' : 'Seleziona più schede'}>
              <Text style={[st.pickT, { color: picking ? c.bg : c.ink }]}>{picking ? 'Annulla' : 'Seleziona'}</Text>
            </Press>
          ) : null}
        </View>
        )}
        {master ? (
          <View style={{ marginBottom: 6 }}>
            <Segmented
              items={[['mine', 'Squadra e PC'], ['enc', enc.length ? 'Incontri (' + enc.length + ')' : 'Incontri']]}
              value={view}
              onChange={(v) => {
                setView(v);
                setSel({});
              }}
            />
          </View>
        ) : null}
        {view === 'enc' ? (
          <EncGrid
            total={enc.length}
            list={encF}
            tw={tw}
            picking={picking}
            sel={sel}
            onWidth={(w) => w !== gw && setGw(w)}
            onOpen={openTile}
            onMenu={tileMenu}
          />
        ) : !sheets.length ? (
          <View style={[st.empty, { borderColor: c.line }]}>
            <Text style={[st.emptyT, { color: c.ink }]}>Non hai ancora nessuna scheda.</Text>
            <Text style={[st.emptyS, { color: c.muted }]}>Tocca il «+» in alto, scrivi il nome del Pokémon e sceglilo dall'elenco.</Text>
          </View>
        ) : !filtered.length ? (
          <Text style={[st.emptyS, { color: c.muted, textAlign: 'center', marginTop: 30 }]}>Nessuna scheda trovata.</Text>
        ) : (
          <>
            {boxPage ? (
              order.pc.length ? (
                <View style={st.bxg} onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0 && w !== gw) setGw(w); }}>
                  {order.pc.map((id, k) => {
                    const s = byId[id];
                    if (!s) return null;
                    return (
                      <FadeIn key={id} delay={Math.min(k, 12) * 40}>
                        <Press onPress={() => (picking ? toggleSel(id) : setBoxSel(id))} scale={0.95} accessibilityLabel={s.name} style={[st.bxW, boxCur?.id === id && !picking ? { borderColor: c.ink } : null]}>
                          <BoxTile s={s} w={bw} />
                          {picking ? <Tick on={!!sel[id]} /> : null}
                        </Press>
                      </FadeIn>
                    );
                  })}
                </View>
              ) : (
                <Text style={[st.emptyS, { color: c.muted, textAlign: 'center', marginTop: 40 }]}>Il Box è vuoto. Dalla scheda di un Pokémon, tocca la Poké Ball in alto per mandarlo qui.</Text>
              )
            ) : (
            <>
            {teamTotal && !quick ? (
              <Press onPress={heal} style={[st.heal, { backgroundColor: c.dark ? 'rgba(224,69,123,0.16)' : 'rgba(224,69,123,0.11)', borderColor: c.dark ? 'rgba(224,69,123,0.35)' : 'rgba(224,69,123,0.28)' }]} accessibilityLabel="Centro Pokémon: cura tutta la squadra">
                <View style={st.healIc}>
                  <IconCross color="#fff" size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[st.healT, { color: c.dark ? '#ff8db3' : '#c2185b' }]}>Centro Pokémon</Text>
                  <Text style={[st.healS, { color: c.muted }]}>PS, Volontà e condizioni tornano a posto</Text>
                </View>
              </Press>
            ) : null}
            {quick ? null : (
            <View style={st.secH}>
              <Text style={[st.secT, { color: c.ink }]}>Squadra</Text>
              <View style={{ flex: 1 }} />
              <Party ranks={order.team.map((id) => byId[id]?.rank ?? 0).slice(0, 6)} line={c.line} />
            </View>
            )}
            {quick && !q && order.team.length ? (
              <View style={st.s1}>
                <Text style={[st.s1T, { color: c.muted }]}>Fino a 6 · gli altri nel Box</Text>
                <View style={{ flex: 1 }} />
                <Party ranks={order.team.map((id) => byId[id]?.rank ?? 0).slice(0, 6)} line={c.line} ink={c.muted} onAdd={quick.onAdd ?? (() => {})} />
              </View>
            ) : null}
            {order.team.length ? grid('team', order.team) : quick && !q ? (
              <View onLayout={(e) => (gridY.current.team = e.nativeEvent.layout.y)}>
                <TeamEmpty boxCount={order.pc.length} onEnc={() => shellNav?.open('enc')} onBox={() => quick.setBox(true)} onAdd={() => quick.onAdd?.()} />
              </View>
            ) : (
              <View onLayout={(e) => (gridY.current.team = e.nativeEvent.layout.y)} style={[st.slot, { borderColor: c.line }]}>
                <Text style={[st.emptyS, { color: c.muted }]}>Nessun Pokémon in squadra. Tocca la Poké Ball in una scheda per aggiungerlo.</Text>
              </View>
            )}
            {quick?.onAdd && !q && !arrange && order.team.length > 1 ? <Text style={[st.s1T, st.hint, { color: c.muted }]}>Tieni premuto una carta per riordinare</Text> : null}
            {sheets.length && (!quick || arrange || !!q) ? (
              <>
                <View style={st.secH}>
                  <Text style={[st.secT, { color: c.ink }]}>Box del PC</Text>
                  <Text style={[st.secN, { color: c.muted }]}>{order.pc.length === 1 ? '1 Pokémon' : order.pc.length + ' Pokémon'}</Text>
                </View>
                {order.pc.length ? grid('pc', order.pc) : (
                  <View onLayout={(e) => (gridY.current.pc = e.nativeEvent.layout.y)} style={[st.slot, { borderColor: c.line }]}>
                    <Text style={[st.emptyS, { color: c.muted }]}>Trascina qui una scheda per mandarla nel PC.</Text>
                  </View>
                )}
              </>
            ) : null}
            {sheets.length > 1 && !q && (!quick || arrange) ? <Text style={[st.tip, { color: c.muted }]}>{arrange ? 'Trascina le miniature dove vuoi, poi premi «Fine».' : onlyArrange ? 'Premi «Sposta» per spostare le miniature.' : 'Tieni premuta una miniatura, oppure premi «Sposta», per spostarla.'}</Text> : null}
            </>
            )}
          </>
        )}
      </ScrollView>
      {boxCur && !picking ? <BoxDock s={boxCur} teamFull={teamTotal >= 6} bottom={nav.desk ? 16 : ins.bottom + 92} onTeam={() => updateSheet(boxCur.id, (x) => (x.team = true))} /> : null}
      {picking ? (
        <SelBar
          bottom={ins.bottom + 96}
          nSel={nSel}
          canMove={view === 'mine' && nTrainers > 1}
          onAll={() => {
            const ids = (view === 'enc' ? encF : filtered).map((s) => s.id);
            const all = ids.every((id) => sel[id]);
            setSel(all ? {} : Object.fromEntries(ids.map((id) => [id, true])));
          }}
          onMove={() => setMoving(Object.keys(sel).filter((k) => sel[k]))}
          onDelete={() => {
            const ids = Object.keys(sel).filter((k) => sel[k]);
            ov.confirm(
              ids.length === 1 ? 'Eliminare 1 scheda?' : 'Eliminare ' + ids.length + ' schede?',
              'Le schede scelte verranno cancellate. Non si può annullare.',
              'Elimina',
              () => {
                deleteMany(ids);
                stopPicking();
                ov.toast(ids.length === 1 ? '1 scheda eliminata' : ids.length + ' schede eliminate');
              },
              true,
            );
          }}
        />
      ) : null}
      <MoveToTrainer ids={moving} onClose={() => setMoving(null)} onDone={stopPicking} />
      {dragged ? (
        <Animated.View
          pointerEvents="none"
          style={[st.ghost, { transform: [{ translateX: ghost.x }, { translateY: ghost.y }, { scale: ghostScale }] }]}
        >
          <SheetTile s={dragged} w={tw} />
        </Animated.View>
      ) : null}
    </View>
  );
}





const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  secH: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 10 },
  secT: { fontFamily: F.display, fontSize: 20 },
  secN: { fontFamily: F.bodyBold, fontSize: 13 },
  heal: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: 1, padding: 12 },
  healIc: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#e0457b', alignItems: 'center', justifyContent: 'center' },
  healT: { fontFamily: F.display, fontSize: 17, color: '#fff' },
  healS: { fontFamily: F.body, fontSize: 13 },
  slot: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 18, padding: 16, minHeight: 70, justifyContent: 'center' },
  empty: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 20, padding: 22, marginTop: 20 },
  emptyT: { fontFamily: F.display, fontSize: 18, marginBottom: 6 },
  emptyS: { fontFamily: F.body, fontSize: 15, lineHeight: 21 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  bleed: { marginHorizontal: -16, marginBottom: 10 },
  bxg: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  bxW: { borderWidth: 3, borderColor: 'transparent', borderRadius: 31, padding: 2 },
  grip: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 26, borderWidth: 2, borderStyle: 'dashed', alignItems: 'flex-end', justifyContent: 'flex-end', padding: 10 },
  gripT: { fontSize: 22, lineHeight: 24, opacity: 0.8 },
  pickB: { height: 34, borderRadius: 17, borderWidth: 1.5, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  pickT: { fontFamily: F.bodyBold, fontSize: 14 },
  s1: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 10 },
  s1T: { fontFamily: F.body, fontSize: 13 },
  hint: { textAlign: 'center', marginTop: 14 },
  tip: { fontFamily: F.body, fontSize: 13, textAlign: 'center', marginTop: 18 },
  ghost: { position: 'absolute', left: 0, top: 0, elevation: 14, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
});
