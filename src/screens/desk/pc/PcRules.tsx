// PC · Regole (bozze PCG8 giocatore e PC9 Master): sezioni a sinistra, schede al centro, calcolatore di efficacia a destra.
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../../ui/scroll';
import { useColors, useSettings } from '../../../state/store';
import { useNav } from '../../../state/nav';
import { RULES, searchRef } from '../../../core/rulesRef';
import { M, A } from '../../../core/db';
import { abEffect, abName, mvEffect, mvName } from '../../../core/i18n';
import { TYPES, TYPE_IT, typeColor } from '../../../core/constants';
import { typeEffect } from '../../../core/effect';
import { F } from '../../../ui/theme';
import { Lab, P, pc, useSlash } from './pcTheme';

const LEVEL: Record<string, [string, string, string]> = {
  ultra: ['DOPPIAMENTE SUPEREFFICACE', '+2 dadi al danno', '#2E9E62'],
  super: ['SUPEREFFICACE', '+1 dado al danno', '#2E9E62'],
  '': ['EFFICACIA NORMALE', 'Nessun cambio', '#4D5C67'],
  weak: ['NON MOLTO EFFICACE', '−1 danno (minimo 1)', '#B07A12'],
  barely: ['QUASI PER NIENTE EFFICACE', '−2 danni (minimo 1)', '#C2311E'],
  immune: ['NESSUN EFFETTO', '0 danni', '#13202A'],
};

function TypeChips({ value, onPick, multi }: { value: string[]; onPick: (t: string) => void; multi?: boolean }) {
  const c = useColors();
  return (
    <View style={st.chips}>
      {TYPES.map((t) => {
        const on = value.includes(t);
        return (
          <Pressable key={t} onPress={() => onPick(t)} style={[st.tChip, on ? { backgroundColor: typeColor(t) } : { borderColor: c.line, borderWidth: 1.5 }]} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }}>
            <Text style={[st.tChipT, { color: on ? '#FFFFFF' : c.ink }]}>{TYPE_IT[t] || t}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PcRules() {
  const c = useColors();
  const { lang } = useSettings();
  const nav = useNav();
  const [q, setQ] = useState('');
  const [sec, setSec] = useState(RULES[0].k);
  const [atk, setAtk] = useState('Fire');
  const [def, setDef] = useState<string[]>(['Grass', 'Steel']);
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  useSlash(search);
  const found = useMemo(() => (q.trim() ? searchRef(q, 30) : null), [q]);
  const cur = RULES.find((r) => r.k === sec) ?? RULES[0];
  const e = typeEffect(atk, def);
  const [lab, big, col] = LEVEL[e.level] ?? LEVEL[''];
  const card = (t: string, d: string, key: string, onPress?: () => void) => (
    <View key={key} style={st.gCell}>
      <Pressable disabled={!onPress} onPress={onPress} style={[st.card, { backgroundColor: c.surface }]}>
        <Text style={[st.cardT, { color: c.ink }]}>{t}</Text>
        <Text style={[st.cardD, { color: c.dark ? c.muted : P.body }]}>{d}</Text>
      </Pressable>
    </View>
  );
  return (
    <View style={pc.page}>
      <View style={[st.col, { width: 260, backgroundColor: c.surface }]}>
        <Text style={[st.h, { color: c.ink }]}>Regole</Text>
        <TextInput ref={search} value={q} onChangeText={setQ} placeholder="Cerca ( / )" placeholderTextColor={c.muted} style={[st.search, { backgroundColor: c.bg, color: c.ink }]} accessibilityLabel="Cerca nelle regole, mosse e abilità" />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 4 }}>
          {RULES.map((r) => {
            const on = !found && r.k === sec;
            return (
              <Pressable
                key={r.k}
                onPress={() => {
                  setSec(r.k);
                  setQ('');
                }}
                style={[st.sec, on && { backgroundColor: c.dark ? '#FFFFFF' : P.ink }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[st.secT, { color: on ? (c.dark ? P.ink : '#FFFFFF') : c.ink }]} numberOfLines={1}>
                  {r.title}
                </Text>
                <Text style={[st.secN, { color: on ? (c.dark ? P.ink : '#FFFFFF') : c.ink }]}>{r.items.length}</Text>
              </Pressable>
            );
          })}
          <Text style={[st.note, { color: c.muted }]}>Riassunto del manuale Pokérole 3.0 con le pagine; le regole della casa del gruppo stanno in cima.</Text>
        </ScrollView>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text style={[st.h2, { color: c.ink }]}>{found ? 'Risultati per «' + q.trim() + '»' : cur.title}</Text>
          {!found && cur.p ? <Text style={[pc.mono, { color: c.muted }]}>{'MANUALE ' + cur.p.toUpperCase()}</Text> : null}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={st.grid}>
          {found ? (
            <>
              {found.rules.map(({ sec: s, item }) => card(item.t, item.d, 'r' + s.k + item.t, () => (setSec(s.k), setQ(''))))}
              {found.moves.map((i) => card(mvName(M[i].n, lang) + ' · mossa', mvEffect(M[i], lang) || '—', 'm' + i, () => nav.push({ name: 'move', i }, 'fade')))}
              {found.abils.map((i) => card(abName(A[i].n, lang) + ' · abilità', abEffect(A[i], lang) || '—', 'a' + i, () => nav.push({ name: 'abil', i }, 'fade')))}
              {!found.rules.length && !found.moves.length && !found.abils.length ? <Text style={[st.note, { color: c.muted, padding: 6 }]}>Niente trovato: prova con un’altra parola.</Text> : null}
            </>
          ) : (
            cur.items.map((it) => card(it.t, it.d, it.t))
          )}
        </ScrollView>
      </View>
      <View style={[st.col, { width: 420, backgroundColor: c.surface }]}>
        <Text style={[st.h, { color: c.ink }]}>Calcolatore di efficacia</Text>
        <Lab>MOSSA</Lab>
        <TypeChips value={[atk]} onPick={setAtk} />
        <Lab>BERSAGLIO · FINO A DUE TIPI</Lab>
        <TypeChips multi value={def} onPick={(t) => setDef((d) => (d.includes(t) ? d.filter((x) => x !== t) : [...d, t].slice(-2)))} />
        <View style={[st.res, { backgroundColor: col }]}>
          <Text style={st.resK}>{lab}</Text>
          <Text style={st.resV}>{def.length ? big : 'Scegli il bersaglio'}</Text>
          <Text style={st.resS}>{(TYPE_IT[atk] || atk) + ' contro ' + (def.length ? def.map((d) => TYPE_IT[d] || d).join(' / ') : '…') + ' · regola della casa.'}</Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  col: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 8, minHeight: 0 },
  h: { fontFamily: F.display, fontSize: 20 },
  h2: { fontFamily: F.display, fontSize: 22 },
  search: { height: 38, paddingHorizontal: 14, borderRadius: 19, fontFamily: F.body, fontSize: 13.5 },
  sec: { height: 40, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  secT: { flex: 1, fontFamily: F.bodyBold, fontSize: 14 },
  secN: { fontFamily: F.mono, fontSize: 10, opacity: 0.7 },
  note: { fontFamily: F.body, fontSize: 11.5, lineHeight: 17, marginTop: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  gCell: { width: '50%', padding: 5 },
  card: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  cardT: { fontFamily: F.bodyBold, fontSize: 15 },
  cardD: { fontFamily: F.body, fontSize: 13.5, lineHeight: 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tChip: { height: 26, paddingHorizontal: 8, borderRadius: 13, justifyContent: 'center' },
  tChipT: { fontFamily: F.bodyBold, fontSize: 11.5 },
  res: { marginTop: 'auto', borderRadius: 18, padding: 16, gap: 4 },
  resK: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.2, color: 'rgba(255,255,255,0.8)' },
  resV: { fontFamily: F.display, fontSize: 28, color: '#FFFFFF' },
  resS: { fontFamily: F.body, fontSize: 13, color: 'rgba(255,255,255,0.9)' },
});
