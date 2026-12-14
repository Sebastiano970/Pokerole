// Pokédex: elenco con filtri per generazione, tipo e rank
import { closestNames } from '../../core/suggest';
import { Heading, RotoStage, SpIn } from '../system/parts';
import React, { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FlatList, ScrollView } from '../../ui/scroll';
import { Image } from '../../ui/Img';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useMySheets, useSheetActions, useTrainer } from '../../state/store';
import { BottomSheet } from '../../ui/overlay';
import { PokeBall } from '../../ui/icons';
import { onRightClick, useContextMenu } from '../../ui/contextMenu';
import { useOverlay } from '../../ui/overlay';
import { newSheet, teamCount } from '../../core/rules';
import { useNav } from '../../state/nav';
import type { Pokemon } from '../../core/types';
import { GENS, RANKS, TYPE_IT } from '../../core/constants';
import { P, pname, speciesKey } from '../../core/db';
import { type DexFilter, dexResults, FORMS } from '../../core/search';
import { BIOMES } from '../../core/biomes';
import { ART, SPRITES } from '../../data/images';
import { F, pastel } from '../../ui/theme';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Select } from '../../ui/kit';
import { typePill } from '../../ui/poster';
import { useArea } from '../../ui/area';

const GAP = 10;
const HEAD_H = 66;

/** carta di una specie (bozza P1): disco col colore del tipo, numero, nome e pallini dei tipi.
 *  Nel Pokédex del personaggio i non visti sono ombre senza nome; «VISTO» o la Poké Ball se catturato */
const DexCard = memo(function DexCard({ p, w, st: state, onPress, onMenu, dark }: { p: Pokemon; w: number; st: 0 | 1 | 2 | 3; onPress: (i: number, e?: { nativeEvent?: { ctrlKey?: boolean } }) => void; onMenu?: (i: number, e: { nativeEvent: { pageX: number; pageY: number } }) => void; dark: boolean }) {
  // state: 3 = Pokédex completo, 2 = catturato, 1 = visto, 0 = mai visto
  const known = state > 0;
  const t0 = p.t[0] || 'Normal';
  const soft = known ? pastel(typePill(t0)[0], dark, -0.05) : dark ? '#1B2F3C' : '#EEF5F8';
  return (
    <Pressable
      disabled={!known}
      onPress={(e) => onPress(p.i, e as unknown as { nativeEvent?: { ctrlKey?: boolean } })}
      {...(onMenu && known ? onRightClick((e) => onMenu(p.i, e)) : {})}
      style={({ pressed }) => [st.card, { width: w, backgroundColor: dark ? '#14242F' : '#FFFFFF', transform: [{ scale: pressed ? 0.96 : 1 }] }]}
      accessibilityLabel={known ? pname(p) + ', numero ' + p.d + (state === 2 ? ', catturato' : state === 1 ? ', visto' : '') : 'Numero ' + p.d + ', mai visto'}
    >
      <LinearGradient colors={[dark ? '#1E3442' : '#FFFFFF', soft]} start={{ x: 0.5, y: 0.5 }} end={{ x: 1, y: 1 }} style={st.disc}>
        <Image source={ART[p.i] || SPRITES[p.i]} style={{ width: 70, height: 70 }} tintColor={known ? undefined : dark ? '#2A3B48' : '#C9D6DD'} contentFit="contain" recyclingKey={'d' + p.i} />
      </LinearGradient>
      <Text style={[st.no, { color: dark ? '#9FB3BF' : '#4D5C67' }]}>{'N. ' + String(p.d).padStart(3, '0')}</Text>
      <Text style={[st.nm, { color: dark ? '#FFFFFF' : '#13202A' }]} numberOfLines={1}>
        {known ? pname(p) : '???'}
      </Text>
      <View style={{ flexDirection: 'row', gap: 4, minHeight: 16 }}>
        {known
          ? p.t.filter(Boolean).map((t) => <View key={t} style={[st.dot, { backgroundColor: typePill(t)[0] }]} accessibilityLabel={TYPE_IT[t] || t} />)
          : null}
      </View>
      {state === 1 ? (
        <View style={st.seen}>
          <Text style={st.seenT}>VISTO</Text>
        </View>
      ) : state === 2 ? (
        <View style={st.ball}>
          <PokeBall size={16} />
        </View>
      ) : null}
    </Pressable>
  );
});

export type DexMode = 'all' | 'mine';
export type DexSort = 'num' | 'name';

/** quello che sa il personaggio: specie viste in lotta e catturate (schede) */
export function useDexKnown() {
  const mine = useMySheets();
  const { t } = useTrainer();
  return useMemo(() => {
    const caught = new Set(mine.map((s) => s.sk));
    const seen = new Set([...(t.dexSeen ?? []), ...caught]);
    const st = (p: Pokemon): 0 | 1 | 2 => {
      const fs = FORMS[p.d] || [p];
      if (fs.some((f) => caught.has(speciesKey(f)))) return 2;
      return fs.some((f) => seen.has(speciesKey(f))) ? 1 : 0;
    };
    let nSeen = 0;
    let nCaught = 0;
    const done = new Set<number>();
    seen.forEach((k) => {
      const i = P.findIndex((x) => speciesKey(x) === k);
      if (i < 0 || done.has(P[i].d)) return;
      done.add(P[i].d);
      nSeen++;
      if (st(P[i]) === 2) nCaught++;
    });
    return { st, nSeen, nCaught, name: t.name || 'Allenatore', formSeen: (x: Pokemon) => seen.has(speciesKey(x)) };
  }, [mine, t.dexSeen, t.name]);
}

const FIL = ['', 'Grass', 'Fire', 'Water', 'Bug', 'Flying', 'Poison', 'Normal', 'Electric', 'Ground', 'Fairy', 'Fighting', 'Psychic', 'Rock', 'Ghost', 'Ice', 'Dragon', 'Dark', 'Steel'];

/** testa della bozza P1: Completo / Del personaggio, nota, ricerca (dal genitore), tipi, titolo e conteggio */
function DexHead({ mode, setMode, type, setType, search, count, total, known, onSort }: { mode: DexMode; setMode: (m: DexMode) => void; type: string; setType: (t: string) => void; search?: ReactNode; count: number; total: number; known: ReturnType<typeof useDexKnown>; onSort?: () => void }) {
  const c = useColors();
  const dark = c.dark;
  return (
    <View style={{ gap: 12, paddingBottom: 10 }}>
      <View style={[st.tabs, { backgroundColor: c.surface }]} accessibilityRole="tablist">
        {([['all', 'Completo', String(total)], ['mine', 'Del personaggio', known.nSeen + ' VISTI']] as [DexMode, string, string][]).map(([k, n, sub]) => {
          const on = mode === k;
          return (
            <Pressable key={k} onPress={() => setMode(k)} style={[st.tab, on ? { backgroundColor: c.ink } : null]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <Text style={[st.tabT, { color: on ? c.surface : c.ink }]}>{n}</Text>
              <Text style={[st.tabS, { color: on ? c.surface : c.ink }]}>{sub}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[st.note, { backgroundColor: mode === 'mine' ? '#13202A' : dark ? '#123341' : '#E0F3FA' }]}>
        <Text style={[st.noteT, { color: mode === 'mine' ? '#E6F0F4' : dark ? '#BFE8F5' : '#0B4F66' }]}>
          {mode === 'mine'
            ? 'Quello che sa ' + known.name + ': un Pokémon diventa «visto» solo per chi era nella lotta. I non visti restano ombre: niente nome, tipi o voce.'
            : 'Tutto il Pokédex, fuori dal gioco: cerca, confronta e scegli il tuo Pokémon (es. a inizio campagna).'}
        </Text>
      </View>
      {search}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ marginHorizontal: -16 }} contentInset={{ left: 16, right: 16 }}>
        <View style={{ width: 10 }} />
        {FIL.map((k) => {
          const on = type === k;
          return (
            <Pressable key={k || 'all'} onPress={() => setType(k)} style={[st.chip, on ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
              <View style={[st.chipDot, { backgroundColor: k ? typePill(k)[0] : '#1BA6CF' }]} />
              <Text style={[st.chipT, { color: on ? c.surface : c.ink }]}>{k ? TYPE_IT[k] : 'Tutti'}</Text>
            </Pressable>
          );
        })}
        <View style={{ width: 10 }} />
      </ScrollView>
      <View style={st.headRow}>
        <Text style={[st.h, { color: c.ink }]}>{type ? TYPE_IT[type] : 'Archivio'}</Text>
        <View style={{ flex: 1 }} />
        <Text style={[st.cnt, { color: c.muted }]}>{mode === 'mine' ? 'VISTI ' + known.nSeen + ' · CATTURATI ' + known.nCaught + ' DI ' + total : count + ' DI ' + total + ' · ORDINE N.'}</Text>
        {onSort ? (
          <Pressable onPress={onSort} hitSlop={8} style={[st.sortB, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Ordina e filtra">
            <SortIcon color={c.ink} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function SortIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M7 4v16 M3.5 16.5 7 20l3.5-3.5 M17 20V4 M13.5 7.5 17 4l3.5 3.5" />
    </Svg>
  );
}

/** ordine e filtri in più (generazione, rank, bioma): dal tasto ⇅ */
export function DexSortSheet({ visible, onClose, sort, setSort, f, setF }: { visible: boolean; onClose: () => void; sort: DexSort; setSort: (s: DexSort) => void; f: DexFilter; setF: (f: DexFilter) => void }) {
  const c = useColors();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ordina e filtra">
      <Text style={[st.cnt, { color: c.muted, marginBottom: 6 }]}>ORDINE</Text>
      <View style={[st.tabs, { backgroundColor: c.soft, marginBottom: 14 }]}>
        {([['num', 'Numero'], ['name', 'Nome']] as [DexSort, string][]).map(([k, n]) => (
          <Pressable key={k} onPress={() => setSort(k)} style={[st.tab, sort === k ? { backgroundColor: c.ink } : null]} accessibilityRole="radio" accessibilityState={{ checked: sort === k }}>
            <Text style={[st.tabT, { color: sort === k ? c.surface : c.ink }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        <Select title="Generazione" value={f.gen} onChange={(v) => setF({ ...f, gen: v })} options={[{ value: '', label: 'Tutte le generazioni' }, ...GENS.map((g, i) => ({ value: String(i), label: g }))]} />
        <Select title="Rank" value={f.rank} onChange={(v) => setF({ ...f, rank: v })} options={[{ value: '', label: 'Tutti i Rank' }, ...RANKS.map((r) => ({ value: r, label: r }))]} />
        <Select title="Bioma" value={f.biome || ''} onChange={(v) => setF({ ...f, biome: v })} options={[{ value: '', label: 'Tutti i biomi' }, ...BIOMES.map((b) => ({ value: b.id as string, label: b.label, sub: b.desc }))]} />
      </View>
    </BottomSheet>
  );
}

/** stato della vista del Pokédex (modo, tipo, ordine, filtri) condiviso tra testata e lista */
export function useDexView() {
  const [mode, setMode] = useState<DexMode>('all');
  const [sort, setSort] = useState<DexSort>('num');
  const [f, setF] = useState<DexFilter>({ gen: '', type: '', rank: '', biome: '' });
  const [sheet, setSheet] = useState(false);
  return { mode, setMode, sort, setSort, f, setF, sheet, setSheet };
}

export default React.memo(DexList);
function DexList({ q, onCount, onSuggest, view: outer, search, sortInHead }: { q: string; onCount?: (n: number) => void; onSuggest?: (name: string) => void; view?: ReturnType<typeof useDexView>; search?: ReactNode; sortInHead?: boolean }) {
  const c = useColors();
  const nav = useNav();
  const ins = useSafeAreaInsets();
  const own = useDexView();
  const view = outer ?? own;
  const { f, setF, mode, sort } = view;
  const known = useDexKnown();
  const list = useMemo(() => {
    const r = dexResults(q, f);
    return sort === 'name' ? [...r].sort((a, b) => pname(a).localeCompare(pname(b))) : r;
  }, [q, f, sort]);
  const { width: AW } = useArea();
  const cols = Math.max(3, Math.min(8, Math.floor((AW - 32 + GAP) / (112 + GAP))));
  const cw = Math.floor((AW - 32 - GAP * (cols - 1)) / cols);
  // righe da «cols» carte: così la lista resta una colonna sola e scorre leggera anche con più di mille specie
  const rows = useMemo(() => {
    const out: Pokemon[][] = [];
    for (let k = 0; k < list.length; k += cols) out.push(list.slice(k, k + cols));
    return out;
  }, [list, cols]);
  useEffect(() => onCount?.(list.length), [list.length, onCount]);
  // PC: Ctrl+clic apre accanto, tasto destro apre il menu
  const menu = useContextMenu();
  const { addSheets } = useSheetActions();
  const mine = useMySheets();
  const ov = useOverlay();
  const open = useMemo(
    () => (i: number, e?: { nativeEvent?: { ctrlKey?: boolean } }) => (nav.desk && e?.nativeEvent?.ctrlKey && nav.pane ? nav.openBeside({ name: 'poke', i, mine: mode === 'mine' }) : nav.push({ name: 'poke', i, mine: mode === 'mine' })),
    [nav, mode],
  );
  const onMenu = menu
    ? (i: number, e: { nativeEvent: { pageX: number; pageY: number } }) =>
        menu(e, [
          { label: 'Apri', onPress: () => nav.push({ name: 'poke', i }) },
          ...(nav.pane ? [{ label: 'Apri accanto', onPress: () => nav.openBeside({ name: 'poke', i }) }] : []),
          {
            label: 'Crea scheda',
            sep: true,
            onPress: () => {
              const s = newSheet(P[i], teamCount(mine));
              addSheets([s]);
              ov.toast(P[i].n + ' aggiunto alle tue schede' + (s.team ? '' : ' (nel PC)'));
            },
          },
        ])
    : undefined;

  return (
    <>
    <FlatList
      data={rows}
      keyExtractor={(r) => String(r[0].i)}
      renderItem={({ item }) => (
        <View style={st.line}>
          {item.map((p) => <DexCard key={p.i} p={p} w={cw} st={mode === 'mine' ? known.st(p) : 3} onPress={open} onMenu={onMenu} dark={c.dark} />)}
        </View>
      )}
      initialNumToRender={5}
      windowSize={9}
      maxToRenderPerBatch={6}
      removeClippedSubviews
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: ins.bottom + 110 }}
      ListHeaderComponent={
        <DexHead mode={mode} setMode={view.setMode} type={f.type} setType={(t) => setF({ ...f, type: t })} search={search} count={list.length} total={DEX_TOTAL} known={known} onSort={sortInHead ? () => view.setSheet(true) : undefined} />
      }
      ListEmptyComponent={
        <Empty
          q={q}
          filtered={!!(f.gen || f.type || f.rank || f.biome)}
          onSuggest={onSuggest}
          onClear={() => {
            setF({ gen: '', type: '', rank: '', biome: '' });
            onSuggest?.('');
          }}
        />
      }
    />
    {outer ? null : <DexSortSheet visible={view.sheet} onClose={() => view.setSheet(false)} sort={view.sort} setSort={view.setSort} f={f} setF={setF} />}
    </>
  );
}

const DEX_TOTAL = Object.keys(FORMS).length;

const st = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 22 },
  tab: { flex: 1, height: 38, borderRadius: 19, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  tabS: { fontFamily: F.mono, fontSize: 9.5, opacity: 0.75 },
  note: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14 },
  noteT: { fontFamily: F.body, fontSize: 12, lineHeight: 17 },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipT: { fontFamily: F.bodyBold, fontSize: 13 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  h: { fontFamily: F.display, fontSize: 19 },
  cnt: { fontFamily: F.mono, fontSize: 10.5 },
  sortB: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  seen: { position: 'absolute', top: 8, right: 8, height: 18, paddingHorizontal: 6, borderRadius: 9, backgroundColor: '#E0F3FA', justifyContent: 'center' },
  seenT: { fontFamily: F.monoBold, fontSize: 8.5, color: '#0B6F8F' },
  ball: { position: 'absolute', top: 8, right: 8 },
  filters: { flexDirection: 'row', gap: 8, height: HEAD_H, alignItems: 'center' },
  sel: { flex: 1, height: 42 },
  line: { flexDirection: 'row', gap: GAP, marginBottom: GAP },
  card: { borderRadius: 20, alignItems: 'center', gap: 4, paddingVertical: 10, paddingHorizontal: 6, overflow: 'hidden' },
  disc: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8 },
  no: { fontFamily: F.mono, fontSize: 10 },
  own: { position: 'absolute', right: 10, top: 10, width: 8, height: 8, borderRadius: 4 },
  ft: { position: 'absolute', left: 14, right: 12, bottom: 12, gap: 5, alignItems: 'flex-start' },
  nm: { fontFamily: F.bodyBold, fontSize: 13.5 },
  near: { height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 8 },
});

/** nessun risultato (bozzetto X3): Roto, la frase chiara, «Forse cercavi» con le due specie più vicine e il tasto per ripartire */
function Empty({ q, filtered, onSuggest, onClear }: { q: string; filtered: boolean; onSuggest?: (name: string) => void; onClear: () => void }) {
  const c = useColors();
  const near = useMemo(() => closestNames(q, 2), [q]);
  const qq = q.trim();
  return (
    <View style={{ gap: 14, paddingTop: 10 }}>
      <RotoStage mood="curious" size={130} />
      <Heading title="Nessun Pokémon trovato" size={24} text={qq ? 'Non c’è nessuna voce che si chiama «' + qq + '»' + (filtered ? ' con questi filtri.' : '.') : 'Nessun Pokémon rispetta questi filtri.'} />
      {near.length ? (
        <SpIn style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ fontFamily: F.mono, fontSize: 10.5, color: c.muted }}>FORSE CERCAVI</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {near.map((x, k) => (
              <Pressable
                key={x.name}
                onPress={() => onSuggest?.(x.name)}
                disabled={!onSuggest}
                style={({ pressed }) => [st.near, { backgroundColor: c.surface, borderColor: k ? c.line : c.ink, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
                accessibilityRole="button"
                accessibilityLabel={'Forse cercavi ' + x.name}
              >
                <Image source={SPRITES[x.i]} style={{ width: 28, height: 28 }} contentFit="contain" />
                <Text style={{ fontFamily: F.bodyBold, fontSize: 14, color: c.ink }}>{x.name}</Text>
              </Pressable>
            ))}
          </View>
        </SpIn>
      ) : null}
      <Pressable onPress={onClear} style={{ alignSelf: 'center', paddingVertical: 6 }} accessibilityRole="button">
        <Text style={{ fontFamily: F.bodyBold, fontSize: 13.5, color: c.dark ? '#7FD3EE' : '#0B6F8F' }}>{filtered ? 'Togli i filtri e la ricerca' : 'Togli la ricerca'}</Text>
      </Pressable>
    </View>
  );
}
