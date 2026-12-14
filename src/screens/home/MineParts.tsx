// Pezzi della lista Squadra e Box: spunta di selezione, righe del foglio «Squadra», pannello del Box, sfere della squadra
import { openTurns } from '../../state/turns';
import { useSettings } from '../../state/store';
import {
  StyleSheet, Text, View,
  Pressable,
} from 'react-native';
import { useState } from 'react';
import { useColors } from '../../state/store';
import { FadeIn } from '../../ui/kit';
import { onRightClick } from '../../ui/contextMenu';
import { SheetTile } from './SheetTile';
import { BottomSheet } from '../../ui/overlay';
import { IconMenu as IconMore, IconSearch } from '../../ui/icons';
import { Muted } from '../../ui/kit';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { useCurtain as useBallWipe } from '../../ui/Curtain';
import { F } from '../../ui/theme';
import { Press, RankBall, SegBar } from '../../ui/kit';
import { IconCheck, IconChevron } from '../../ui/icons';
import { RANKS } from '../../core/constants';
import { hpMax } from '../../core/rules';
import { BoxTile } from './SheetTile';
import { hpColor } from '../../ui/poster';
import type { Sheet } from '../../core/types';

/** spazio tra le miniature */
export const GAP = 10;

/* spunta sulle miniature durante la selezione */
export function Tick({ on }: { on: boolean }) {
  return (
    <View pointerEvents="none" style={[st.tick, on ? st.tickOn : null]}>
      {on ? <IconCheck color="#fff" size={16} /> : null}
    </View>
  );
}

/* sei posti della squadra: una Poké Ball per ogni Pokémon presente */
/** riga del foglio «Squadra» (altre azioni) */
export function MoreRow({ label, sub, onPress }: { label: string; sub: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} style={[st.more, { borderBottomColor: c.line }]} accessibilityRole="button">
      <View style={{ flex: 1 }}>
        <Text style={[st.moreT, { color: c.ink }]}>{label}</Text>
        <Text style={[st.moreS, { color: c.muted }]}>{sub}</Text>
      </View>
      <IconChevron dir="right" size={18} color={c.muted} />
    </Press>
  );
}

/** pannello in basso nella pagina Box: il Pokémon scelto, «Metti in squadra» e «Apri la scheda» */
export function BoxDock({ s, teamFull, bottom, onTeam }: { s: Sheet; teamFull: boolean; bottom: number; onTeam: () => void }) {
  const c = useColors();
  const wipe = useBallWipe();
  const nav = useNav();
  const ov = useOverlay();
  const hm = Math.max(1, hpMax(s));
  return (
    <View style={[st.dock, { bottom, backgroundColor: c.surface }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={st.dockTh}>
          <BoxTile s={s} w={52} thumb />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[st.dockN, { color: c.ink }]} numberOfLines={1}>{s.name || 'Senza nome'}</Text>
            <Text style={[st.secN, { color: c.muted }]} numberOfLines={1}>{s.species}, {s.hp}/{hm}</Text>
          </View>
          <SegBar value={s.hp} max={hm} color={hpColor(s.hp, hm)} track={c.line} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Press
          onPress={() => {
            if (teamFull) return ov.toast('La squadra è piena: sposta prima un Pokémon nel Box');
            onTeam();
            ov.toast((s.name || s.species) + ' è in squadra');
          }}
          style={[st.dockB, { backgroundColor: c.soft }]}
        >
          <Text style={[st.pickT, { color: c.ink }]}>Metti in squadra</Text>
        </Press>
        <Press onPress={() => wipe(s.types[0], () => nav.push({ name: 'sheet', id: s.id }, 'fade'))} style={[st.dockB, { backgroundColor: c.ink }]}>
          <Text style={[st.pickT, { color: c.bg }]}>Apri la scheda</Text>
        </Press>
      </View>
    </View>
  );
}

export function Party({ ranks, line, onAdd, ink }: { ranks: number[]; line: string; onAdd?: () => void; ink?: string }) {
  // bozza S1: una sfera Rank per ogni Pokémon in squadra e alla fine il cerchio tratteggiato con «+»
  if (onAdd)
    return (
      <View style={st.party} accessibilityLabel={'Squadra: ' + ranks.length + ' Pokémon su 6'}>
        {ranks.map((r, k) => (
          <RankBall key={k} rank={RANKS[r]} size={24} />
        ))}
        {ranks.length < 6 ? (
          <Pressable onPress={onAdd} hitSlop={8} accessibilityRole="button" accessibilityLabel="Aggiungi un Pokémon" style={[st.plus, { borderColor: ink ?? line }]}>
            <Text style={[st.plusT, { color: ink ?? line }]}>+</Text>
          </Pressable>
        ) : null}
      </View>
    );
  return (
    <View style={st.party} accessibilityLabel={ranks.length + ' Pokémon in squadra su 6'}>
      {Array.from({ length: 6 }, (_, k) =>
        k < ranks.length ? <RankBall key={k} rank={RANKS[ranks[k]]} size={18} /> : <View key={k} style={[st.slotDot, { borderColor: line }]} />,
      )}
    </View>
  );
}

/** fila dei tasti rapidi sopra la squadra (telefono): Box, Selvatici, Menu, cerca, altre azioni */
export function QuickRow({ quick, arrange, picking, view, nSheets, nPc, nEnc, teamTotal, onFinish, onHeal, onArrange, onPick }: {
  quick: { onMenu: () => void; onSearch?: () => void; onWild?: () => void; box: boolean; setBox: (v: boolean) => void };
  arrange: boolean;
  picking: boolean;
  view: 'mine' | 'enc';
  nSheets: number;
  nPc: number;
  nEnc: number;
  teamTotal: number;
  onFinish: () => void;
  onHeal: () => void;
  onArrange: () => void;
  onPick: () => void;
}) {
  const c = useColors();
  const [more, setMore] = useState(false);
  const { master } = useSettings();
  return (
    <>
    <View style={st.qRow}>
      {arrange || picking ? (
        // mentre sposti o selezioni c'è solo il tasto per finire
        <Press onPress={() => onFinish()} style={[st.qB, { backgroundColor: c.ink }]} accessibilityLabel={arrange ? 'Fine spostamento' : 'Annulla la selezione'}>
          <Text style={[st.pickT, { color: c.bg }]}>{arrange ? 'Fine' : 'Annulla'}</Text>
        </Press>
      ) : (
        <>
          {view === 'mine' && nSheets ? (
            <Press onPress={() => quick.setBox(!quick.box)} style={[st.qB, { backgroundColor: quick.box ? c.ink : c.surface }]} accessibilityLabel={'Box: ' + nPc + ' Pokémon'}>
              <Text style={[st.pickT, { color: quick.box ? c.bg : c.ink }]}>Box {nPc}</Text>
            </Press>
          ) : null}
          {quick.onWild ? (
            <Press onPress={quick.onWild} style={[st.qB, { backgroundColor: c.surface }]}>
              <Text style={[st.pickT, { color: c.ink }]}>Selvatici</Text>
            </Press>
          ) : null}
          <Press onPress={quick.onMenu} style={[st.qB, { backgroundColor: c.surface }]} accessibilityLabel="Menu">
            <Text style={[st.pickT, { color: c.ink }]}>Menu</Text>
          </Press>
        </>
      )}
      <View style={{ flex: 1 }} />
      {quick.onSearch && !arrange && !picking ? (
        <Press onPress={quick.onSearch} style={[st.qB, st.qIc, { backgroundColor: c.surface }]} accessibilityLabel="Cerca tra le schede">
          <IconSearch color={c.ink} size={18} />
        </Press>
      ) : null}
      {!arrange && !picking ? (
        <Press onPress={() => setMore(true)} style={[st.qB, st.qIc, { backgroundColor: c.surface }]} accessibilityLabel="Altre azioni: cura, sposta, seleziona">
          <IconMore color={c.ink} size={18} />
        </Press>
      ) : null}
    </View>
    <BottomSheet visible={more} onClose={() => setMore(false)} title="Squadra">
      {view === 'mine' && teamTotal ? <MoreRow label="Cura la squadra" sub="Centro Pokémon: Vita e Volontà al massimo, via le condizioni" onPress={() => { setMore(false); onHeal(); }} /> : null}
      {view === 'mine' && nSheets > 1 ? <MoreRow label="Sposta" sub="Trascina le schede tra squadra e Box" onPress={() => { setMore(false); quick.setBox(false); onArrange(); }} /> : null}
      {(view === 'enc' ? nEnc : nSheets) ? <MoreRow label="Seleziona" sub="Scegli più schede per esportarle, curarle o eliminarle" onPress={() => { setMore(false); onPick(); }} /> : null}
      {master ? <MoreRow label="Ordine dei turni" sub="Master: tira l’iniziativa e scorri i turni" onPress={() => { setMore(false); setTimeout(openTurns, 250); }} /> : null}
      {!nSheets ? <Muted>Aggiungi un Pokémon con il «+» in alto.</Muted> : null}
    </BottomSheet>
    </>
  );
}

/** barra in basso durante la selezione: tutte, sposta a un altro allenatore, elimina */
export function SelBar({ bottom, nSel, canMove, onAll, onMove, onDelete }: { bottom: number; nSel: number; canMove: boolean; onAll: () => void; onMove: () => void; onDelete: () => void }) {
  const c = useColors();
  return (
    <View style={[st.selBar, { bottom, backgroundColor: c.surface, borderColor: c.line }]}>
      <Press
        onPress={onAll}
        style={[st.selB, { backgroundColor: c.soft }]}
      >
        <Text style={[st.pickT, { color: c.ink }]}>Tutte</Text>
      </Press>
      <Text style={[st.selN, { color: c.muted }]}>{nSel ? (nSel === 1 ? '1 scelta' : nSel + ' scelte') : 'Tocca le schede'}</Text>
      {canMove ? (
        <Press
          disabled={!nSel}
          onPress={onMove}
          style={[st.selB, { backgroundColor: nSel ? c.ink : c.soft }]}
          accessibilityLabel="Sposta le schede scelte a un altro allenatore"
        >
          <Text style={[st.pickT, { color: nSel ? c.bg : c.muted }]}>Sposta a…</Text>
        </Press>
      ) : null}
      <Press
        disabled={!nSel}
        onPress={onDelete}
        style={[st.selB, { backgroundColor: nSel ? c.danger : c.soft }]}
        accessibilityLabel="Elimina le schede scelte"
      >
        <Text style={[st.pickT, { color: nSel ? '#fff' : c.muted }]}>{nSel ? 'Elimina ' + nSel : 'Elimina'}</Text>
      </Press>
    </View>
  );
}

/** incontri casuali del Master: miniature dei selvatici in gioco */
export function EncGrid({ total, list, tw, picking, sel, onWidth, onOpen, onMenu }: {
  total: number;
  list: Sheet[];
  tw: number;
  picking: boolean;
  sel: Record<string, boolean>;
  onWidth: (w: number) => void;
  onOpen: (id: string, e?: { nativeEvent?: { ctrlKey?: boolean } }) => void;
  onMenu: (s: Sheet, e: { nativeEvent: { pageX: number; pageY: number } }) => void;
}) {
  const c = useColors();
  return !total ? (
    <View style={[st.empty, { borderColor: c.line }]}>
      <Text style={[st.emptyT, { color: c.ink }]}>Nessun incontro in corso.</Text>
      <Text style={[st.emptyS, { color: c.muted }]}>Genera un Pokémon in «Selvatici» e premi «Aggiungi agli incontri». Nella sua scheda segnerai se è stato catturato, se è scappato o se è stato sconfitto.</Text>
    </View>
  ) : !list.length ? (
    <Text style={[st.emptyS, { color: c.muted, textAlign: 'center', marginTop: 30 }]}>Nessun incontro trovato.</Text>
  ) : (
    <>
      <View style={st.secH}>
        <Text style={[st.secT, { color: c.ink }]}>Incontri casuali</Text>
        <Text style={[st.secN, { color: c.muted }]}>{list.length === 1 ? '1 Pokémon' : list.length + ' Pokémon'}</Text>
      </View>
      <View
        style={st.grid}
        onLayout={(e) => {
          const w = Math.floor(e.nativeEvent.layout.width);
          if (w > 0) onWidth(w);
        }}
      >
        {list.map((s, k) => (
          <FadeIn key={s.id} delay={80 + Math.min(k, 10) * 50}>
            <View style={{ width: tw }}>
            <Press onPress={(e) => onOpen(s.id, e as unknown as { nativeEvent: { ctrlKey?: boolean } })} {...onRightClick((e) => onMenu(s, e))} scale={0.97} accessibilityLabel={'Apri la scheda dell\'incontro con ' + s.name}>
              <SheetTile s={s} w={tw} />
              {picking ? <Tick on={!!sel[s.id]} /> : null}
            </Press>
            </View>
          </FadeIn>
        ))}
      </View>
      <Text style={[st.tip, { color: c.muted }]}>Apri una scheda per segnare com'è finito l'incontro.</Text>
    </>
  );
}

const st = StyleSheet.create({
  plus: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  plusT: { fontFamily: F.bodySemi, fontSize: 15, lineHeight: 18 },
  party: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slotDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, marginHorizontal: 1 },
  secN: { fontFamily: F.bodyBold, fontSize: 13 },
  dock: { position: 'absolute', left: 12, right: 12, borderRadius: 28, padding: 14, gap: 12, elevation: 12, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  dockTh: { width: 52, height: 52, borderRadius: 18, overflow: 'hidden' },
  dockN: { fontFamily: F.display, fontSize: 18, flexShrink: 1 },
  dockB: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 62, paddingVertical: 8, borderBottomWidth: 1 },
  moreT: { fontFamily: F.bodyBold, fontSize: 15.5 },
  moreS: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  pickT: { fontFamily: F.bodyBold, fontSize: 14 },
  tick: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 14, borderWidth: 2.5, borderColor: '#fff', backgroundColor: 'rgba(0,0,0,0.18)', alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: '#e0457b', borderColor: '#fff' },
  qB: { height: 40, borderRadius: 20, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  qIc: { width: 40, paddingHorizontal: 0 },
  qRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  selB: { height: 42, borderRadius: 21, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  selBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 28, borderWidth: 1, elevation: 10, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  selN: { flex: 1, textAlign: 'center', fontFamily: F.bodySemi, fontSize: 14 },
  empty: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 20, padding: 22, marginTop: 20 },
  emptyS: { fontFamily: F.body, fontSize: 15, lineHeight: 21 },
  emptyT: { fontFamily: F.display, fontSize: 18, marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  secH: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 10 },
  secT: { fontFamily: F.display, fontSize: 20 },
  tip: { fontFamily: F.body, fontSize: 13, textAlign: 'center', marginTop: 18 },
});
