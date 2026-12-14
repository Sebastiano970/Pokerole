// Aggiungi: cerca uno o più Pokémon e crea le schede
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from '../ui/Img';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useSheetActions, useMySheets } from '../state/store';
import { useNav } from '../state/nav';
import { BottomSheet, useOverlay } from '../ui/overlay';
import { EASE, EASE_OUT } from '../ui/motion';
import { Select, TypeChip } from '../ui/kit';
import { F } from '../ui/theme';
import { IconCheck, IconClose, IconSearch } from '../ui/icons';
import { RANKS, TYPE_IT, TYPES } from '../core/constants';
import { norm, P, pname } from '../core/db';
import { type PickFilter, pickResults } from '../core/search';
import { newSheet, teamCount } from '../core/rules';
import { SPRITES } from '../data/images';
import type { Pokemon } from '../core/types';

const TYPE_OPTS = TYPES.slice().sort((a, b) => TYPE_IT[a].localeCompare(TYPE_IT[b])).map((t) => ({ value: t as string, label: TYPE_IT[t] }));

/** evidenzia la parte del nome che corrisponde alla ricerca */
function Hl({ name, q, color, mark }: { name: string; q: string; color: string; mark: string }) {
  const t = norm(q).split(/\s+/)[0];
  const i = t ? norm(name).indexOf(t) : -1;
  if (i < 0) return <Text style={[st.nm, { color }]}>{name}</Text>;
  return (
    <Text style={[st.nm, { color }]}>
      {name.slice(0, i)}
      <Text style={{ backgroundColor: mark }}>{name.slice(i, i + t.length)}</Text>
      {name.slice(i + t.length)}
    </Text>
  );
}

export default function AddPokemon({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const sheets = useMySheets();
  const { addSheets } = useSheetActions();
  const nav = useNav();
  const ov = useOverlay();
  const ins = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [f, setF] = useState<PickFilter>({ t1: '', t2: '', rank: '', sort: 'dex' });
  const [sel, setSel] = useState<number[]>([]);
  const list = useMemo(() => pickResults(q, f), [q, f]);
  const bar = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setQ('');
      setSel([]);
    }
  }, [visible]);
  useEffect(() => {
    Animated.timing(bar, { toValue: sel.length ? 1 : 0, duration: 360, easing: sel.length ? EASE_OUT : EASE, useNativeDriver: true }).start();
  }, [sel.length, bar]);

  const toggle = (i: number) => setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));

  const confirm = (ids = sel) => {
    if (!ids.length) return;
    ov.showLoader(1250);
    setTimeout(() => {
      let tc = teamCount(sheets);
      const made = ids.map((i) => {
        const s = newSheet(P[i], tc);
        if (s.team) tc++;
        return s;
      });
      addSheets(made);
      onClose();
      if (made.length === 1) nav.push({ name: 'sheet', id: made[0].id }, 'fade');
      else setTimeout(() => ov.toast(made.length + ' Pokémon aggiunti' + (tc >= 6 ? ' (quelli oltre la squadra sono nel PC)' : '')), 1300);
    }, 60);
  };

  const filtersOn = !!(f.t1 || f.t2 || f.rank);
  const hint =
    (q.trim() || filtersOn ? list.length + (list.length === 1 ? ' Pokémon trovato' : ' Pokémon trovati') : 'Tutti i ' + list.length + ' Pokémon: scorri la lista o scrivi il nome') +
    '. Tocca uno o più Pokémon, poi premi Aggiungi.';

  const row = ({ item: p }: { item: Pokemon }) => {
    const on = sel.includes(p.i);
    return (
      <Pressable
        onPress={() => toggle(p.i)}
        style={({ pressed }) => [
          st.row,
          { backgroundColor: c.soft, borderColor: on ? c.ink : 'transparent', opacity: pressed ? 0.8 : 1 },
        ]}
        accessibilityState={{ selected: on }}
        accessibilityLabel={pname(p)}
      >
        <Image source={SPRITES[p.i]} style={st.img} contentFit="contain" recyclingKey={'a' + p.i} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1}>
            <Text style={[st.num, { color: c.muted }]}>#{p.d} </Text>
            <Hl name={pname(p)} q={q} color={c.ink} mark={c.dark ? '#5a4a10' : '#ffe58a'} />
          </Text>
          <View style={st.chips}>
            {p.t.map((t) => (
              <TypeChip key={t} t={t} />
            ))}
          </View>
        </View>
        <Text style={[st.rk, { color: c.muted }]}>{p.r}</Text>
        <View style={[st.ck, { backgroundColor: on ? c.ink : 'transparent', borderColor: on ? c.ink : c.muted }]}>
          {on ? <IconCheck size={14} color={c.bg} /> : null}
        </View>
      </Pressable>
    );
  };

  const one = sel.length === 1;
  return (
    <BottomSheet visible={visible} onClose={onClose} full scroll={false}>
      <View style={{ paddingHorizontal: 16, flex: 1 }}>
        <View style={st.searchRow}>
          <View style={[st.search, { backgroundColor: c.soft, borderColor: c.ink }]}>
            <IconSearch color={c.muted} size={18} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Scrivi il nome, per esempio Pikachu"
              placeholderTextColor={c.muted}
              style={[st.input, { color: c.ink }]}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (sel.length) confirm();
                else if (list.length) confirm([list[0].i]);
              }}
            />
            {q ? (
              <Pressable onPress={() => setQ('')} hitSlop={8}>
                <IconClose color={c.muted} size={18} />
              </Pressable>
            ) : null}
          </View>
          <Pressable onPress={onClose} style={[st.close, { backgroundColor: c.soft }]}>
            <Text style={{ fontFamily: F.bodyBold, color: c.ink, fontSize: 15 }}>Chiudi</Text>
          </Pressable>
        </View>
        <View style={st.filters}>
          <Select title="Tipo 1" value={f.t1} onChange={(v) => setF({ ...f, t1: v })} options={[{ value: '', label: 'Tipo 1: tutti' }, ...TYPE_OPTS]} style={st.sel} />
          <Select title="Tipo 2" value={f.t2} onChange={(v) => setF({ ...f, t2: v })} options={[{ value: '', label: 'Tipo 2: tutti' }, ...TYPE_OPTS]} style={st.sel} />
        </View>
        <View style={st.filters}>
          <Select
            title="Rango"
            value={f.rank}
            onChange={(v) => setF({ ...f, rank: v })}
            options={[{ value: '', label: 'Rango: tutti' }, ...RANKS.map((r) => ({ value: r as string, label: r }))]}
            style={st.sel}
          />
          <Select
            title="Ordine"
            value={f.sort}
            onChange={(v) => setF({ ...f, sort: v })}
            options={[
              { value: 'dex', label: 'Ordine: Pokédex' },
              { value: 'az', label: 'Ordine: alfabetico' },
              { value: 'rank', label: 'Ordine: rango' },
            ]}
            style={st.sel}
          />
        </View>
        {filtersOn ? (
          <Pressable onPress={() => setF({ ...f, t1: '', t2: '', rank: '' })} style={{ alignSelf: 'flex-start', marginBottom: 6 }}>
            <Text style={{ fontFamily: F.bodyBold, color: c.accent }}>Togli i filtri</Text>
          </Pressable>
        ) : null}
        <FlatList
          data={list}
          keyExtractor={(p) => String(p.i)}
          renderItem={row}
          extraData={sel}
          initialNumToRender={10}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={<Text style={[st.hint, { color: c.muted }]}>{hint}</Text>}
          ListEmptyComponent={<Text style={[st.hint, { color: c.muted, textAlign: 'center' }]}>Nessun Pokémon trovato.</Text>}
          contentContainerStyle={{ paddingBottom: 110 }}
        />
      </View>
      <Animated.View
        pointerEvents={sel.length ? 'auto' : 'none'}
        style={[
          st.go,
          {
            bottom: ins.bottom + 12,
            opacity: bar,
            transform: [{ translateY: bar.interpolate({ inputRange: [0, 1], outputRange: [90, 0] }) }],
          },
        ]}
      >
        <Pressable onPress={() => confirm()} style={st.goB}>
          <Text style={st.goT} numberOfLines={1}>
            {one ? 'Aggiungi ' + pname(P[sel[0]]) : 'Aggiungi ' + sel.length + ' Pokémon'}
          </Text>
          <Text style={st.goS}>{one ? 'Apre la scheda' : "Torni all'elenco delle schede"}</Text>
        </Pressable>
        <Pressable onPress={() => setSel([])} style={st.goX} accessibilityLabel="Deseleziona tutto">
          <IconClose />
        </Pressable>
      </Animated.View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  search: { flex: 1, height: 50, borderRadius: 25, borderWidth: 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 },
  input: { flex: 1, fontFamily: F.bodySemi, fontSize: 17, paddingVertical: 0 },
  close: { height: 50, paddingHorizontal: 14, borderRadius: 14, justifyContent: 'center' },
  filters: { flexDirection: 'row', gap: 8, marginTop: 8 },
  sel: { flex: 1, height: 44 },
  hint: { fontFamily: F.body, fontSize: 14, lineHeight: 20, marginVertical: 10 },
  row: { height: 72, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, borderWidth: 2, paddingLeft: 8, paddingRight: 12, overflow: 'hidden' },
  edge: { width: 6, alignSelf: 'stretch' },
  img: { width: 54, height: 54 },
  num: { fontFamily: F.bodySemi, fontSize: 15 },
  nm: { fontFamily: F.display, fontSize: 17 },
  chips: { flexDirection: 'row', marginTop: 4 },
  rk: { fontFamily: F.bodySemi, fontSize: 13 },
  ck: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  go: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 8 },
  goB: { flex: 1, backgroundColor: '#1B1A20', borderRadius: 26, paddingVertical: 12, paddingHorizontal: 16, elevation: 10 },
  goT: { fontFamily: F.display, fontSize: 18, color: '#fff' },
  goS: { fontFamily: F.bodySemi, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  goX: { width: 56, borderRadius: 26, backgroundColor: '#45434F', alignItems: 'center', justifyContent: 'center', elevation: 10 },
});
