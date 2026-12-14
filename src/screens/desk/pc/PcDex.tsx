// PC · Pokédex (bozze PCG6 giocatore e PC6 Master): filtri per tipo e generazione, griglia a 7 colonne, voce a destra.
// Giocatore: «Completo» (tutte le specie) o «Del personaggio» (visti e presi, gli altri come sagome).
// Master: in più chi del gruppo l'ha visto e chi lo ha in squadra, e «Usa negli Incontri».
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../../ui/scroll';
import { useColors, useSettings } from '../../../state/store';
import { useNav } from '../../../state/nav';
import { useShell } from '../../shell/ShellCtx';
import { Image } from '../../../ui/Img';
import { ART, SPRITES } from '../../../data/images';
import { P as DEX, pname, speciesKey } from '../../../core/db';
import { abName } from '../../../core/i18n';
import { ATTRS, TYPES, TYPE_IT, genOf, typeColor } from '../../../core/constants';
import { DEX_BASE, FORMS, dexResults } from '../../../core/search';
import type { Pokemon } from '../../../core/types';
import { useDexKnown } from '../../home/DexList';
import { setEncPick } from '../../../state/encPick';
import { F, mix } from '../../../ui/theme';
import { Lab, P, pc, TutTarget, usePcLobby, useSlash } from './pcTheme';
import { artOf, SHINY_GOLD } from '../../../ui/shiny';

const PAGE = 84;
const SHORT = ['FOR', 'DES', 'VIT', 'SPE', 'PER'];

function Cell({ p, on, sil, seen, onPress }: { p: Pokemon; on: boolean; sil: boolean; seen: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <View style={st.gCell}>
      <Pressable onPress={onPress} style={[st.cell, { backgroundColor: c.surface }, on && { borderColor: P.cyan, borderWidth: 2.5 }]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={sil ? 'N. ' + p.d + ', non ancora visto' : pname(p)}>
        <Image source={SPRITES[p.i]} style={{ width: 56, height: 56 }} contentFit="contain" tintColor={sil ? (c.dark ? '#2A3B48' : '#C9D6DD') : undefined} />
        {seen ? (
          <View style={st.seen}>
            <Text style={st.seenT}>VISTO</Text>
          </View>
        ) : null}
        <Text style={[st.no, { color: c.muted }]}>{'N. ' + String(p.d).padStart(4, '0')}</Text>
        <Text style={[st.nm, { color: c.ink }]} numberOfLines={1}>
          {sil ? '???' : pname(p)}
        </Text>
        <View style={{ flexDirection: 'row', gap: 3 }}>
          {(sil ? [] : p.t).map((t) => (
            <View key={t} style={[st.tDot, { backgroundColor: typeColor(t) }]} />
          ))}
        </View>
      </Pressable>
    </View>
  );
}

export function PcDex({ master }: { master?: boolean }) {
  const c = useColors();
  const { lang } = useSettings();
  const nav = useNav();
  const sh = useShell();
  const known = useDexKnown();
  const lob = usePcLobby();
  const [mode, setMode] = useState<'all' | 'mine'>('all');
  const [q, setQ] = useState('');
  const [shy, setShy] = useState(false);
  const [type, setType] = useState('');
  const [gen, setGen] = useState('');
  const [n, setN] = useState(PAGE);
  const [sel, setSel] = useState<number>(DEX_BASE[0]?.i ?? 0);
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  useSlash(search);
  const list = useMemo(() => dexResults(q, { gen, type, rank: '' }), [q, gen, type]);
  const mine = mode === 'mine' && !master;
  const p = DEX[sel];
  const tc = typeColor(p.t[0]);
  const stOf = (x: Pokemon) => (mine ? known.st(x) : 2);
  const selSt = mine ? known.st(p) : known.st(p);
  const hidden = mine && selSt === 0;
  const voce = (lang === 'it' ? p.pd : p.pde) || p.pde || p.pd || '';
  const forms = (FORMS[p.d]?.length ?? 1) - 1;
  // Master: chi del gruppo l'ha visto e chi lo ha
  const group = useMemo(() => {
    if (!master || !lob) return null;
    const keys = new Set((FORMS[p.d] ?? [p]).map(speciesKey));
    const seen = lob.data.tr.filter((x) => (x.t.dexSeen ?? []).some((k) => keys.has(k))).map((x) => x.t.name || 'Allenatore');
    const has = lob.data.mons.filter((m) => keys.has(m.sheet.sk)).map((m) => (lob.data.tr.find((x) => x.t.id === m.trainer)?.t.name || 'Allenatore') + ' (' + (m.sheet.name || m.sheet.species) + ')');
    return { seen, has };
  }, [master, lob, p]);
  const chip = (on: boolean) => (on ? { backgroundColor: c.dark ? '#FFFFFF' : P.ink } : { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1.5 });
  const chipT = (on: boolean) => ({ color: on ? (c.dark ? P.ink : '#FFFFFF') : c.ink });

  return (
    <View style={pc.page}>
      <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <View style={st.head}>
          <Text style={[st.h, { color: c.ink }]}>Pokédex</Text>
          {master ? null : (
            <TutTarget id="dex-seg" style={[st.seg, { backgroundColor: c.surface }]}>
              {(
                [
                  ['all', 'Completo'],
                  ['mine', 'Del personaggio'],
                ] as const
              ).map(([k, l]) => (
                <Pressable key={k} onPress={() => setMode(k)} style={[st.segB, mode === k && { backgroundColor: c.dark ? '#FFFFFF' : P.ink }]} accessibilityRole="tab" accessibilityState={{ selected: mode === k }}>
                  <Text style={[st.segT, { color: mode === k ? (c.dark ? P.ink : '#FFFFFF') : c.muted }]}>{l}</Text>
                </Pressable>
              ))}
            </TutTarget>
          )}
          <Text style={[pc.mono, { color: c.muted }]}>{mine ? known.nSeen + ' VISTI · ' + known.nCaught + ' PRESI' : DEX_BASE.length + (master ? ' SPECIE · FORME DENTRO LA VOCE' : ' SPECIE · CERCA E SCEGLI')}</Text>
          <View style={{ flex: 1 }} />
          <TextInput
            ref={search}
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setN(PAGE);
            }}
            placeholder="Nome o numero  ( / )"
            placeholderTextColor={c.muted}
            style={[st.search, { backgroundColor: c.surface, color: c.ink }]}
            accessibilityLabel="Cerca una specie"
          />
        </View>
        <View style={st.chips}>
          {['', ...TYPES].map((t) => (
            <Pressable
              key={t || 'all'}
              onPress={() => {
                setType(t);
                setN(PAGE);
              }}
              style={[st.chip, chip(type === t)]}
              accessibilityRole="tab"
              accessibilityState={{ selected: type === t }}
            >
              <View style={[st.cDot, { backgroundColor: t ? typeColor(t) : P.cyan }]} />
              <Text style={[st.chipT, chipT(type === t)]}>{t ? TYPE_IT[t] || t : 'Tutti'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[st.chips, { alignItems: 'center' }]}>
          <Lab style={{ marginRight: 4 }}>GEN</Lab>
          {['', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((g) => (
            <Pressable
              key={g || 'all'}
              onPress={() => {
                setGen(g);
                setN(PAGE);
              }}
              style={[st.gen, chip(gen === g)]}
              accessibilityRole="tab"
              accessibilityState={{ selected: gen === g }}
              accessibilityLabel={g ? 'Generazione ' + g : 'Tutte le generazioni'}
            >
              <Text style={[st.genT, chipT(gen === g)]}>{g || 'Tutte'}</Text>
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <Lab>{list.length + ' DI ' + DEX_BASE.length}</Lab>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={st.grid}>
          {list.slice(0, n).map((x) => (
            <Cell key={x.i} p={x} on={x.d === p.d} sil={stOf(x) === 0} seen={mine && stOf(x) === 1} onPress={() => setSel(x.i)} />
          ))}
          {!list.length ? <Text style={[st.voce, { color: c.muted, padding: 10 }]}>{'Nessuna specie trovata' + (q.trim() ? ' per «' + q.trim() + '».' : ' con questi filtri.')}</Text> : null}
          {list.length > n ? (
            <Pressable onPress={() => setN((v) => v + PAGE)} style={[st.more, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button">
              <Text style={[st.moreT, { color: c.ink }]}>Mostra altri</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
      <TutTarget id="dex-right" style={[st.right, { backgroundColor: c.surface }]}>
        <View style={[st.art, { backgroundColor: mix(tc, c.surface, 0.82) }]}>
          <Image source={hidden ? ART[p.i] || SPRITES[p.i] : artOf(p.i, shy)} style={{ width: 170, height: 170 }} contentFit="contain" tintColor={hidden ? (c.dark ? '#2A3B48' : '#C9D6DD') : undefined} />
          {hidden ? null : (
            <Pressable onPress={() => setShy((v) => !v)} style={{ position: 'absolute', top: 10, right: 10, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: shy ? SHINY_GOLD : c.surface }} accessibilityRole="switch" accessibilityState={{ checked: shy }} accessibilityLabel={shy ? 'Mostra la versione normale' : 'Mostra la versione cromatica'}>
              <Text style={{ fontSize: 15, color: shy ? '#5A4300' : c.muted }}>✦</Text>
            </Pressable>
          )}
          <Text style={[st.artNo, { color: c.muted }]}>{'N. ' + String(p.d).padStart(4, '0') + ' · GEN ' + genOf(p.d)}</Text>
          {p.r && !hidden ? (
            <View style={st.rank}>
              <Text style={st.rankT}>{p.r.toUpperCase()}</Text>
            </View>
          ) : null}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 18, gap: 12 }}>
          {hidden ? (
            <>
              <Text style={[st.name, { color: c.ink }]}>???</Text>
              <View style={[st.box, { backgroundColor: c.bg }]}>
                <Text style={[st.boxT, { color: c.ink }]}>{known.name + ' non l’ha ancora visto. Nel Pokédex del personaggio compare come sagoma.'}</Text>
              </View>
            </>
          ) : (
            <>
              <View>
                <Text style={[st.name, { color: c.ink }]}>{pname(p)}</Text>
                {p.ci || p.c ? <Text style={[st.cat, { color: c.muted }]}>{'Pokémon ' + (p.ci || p.c)}</Text> : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {p.t.map((t) => (
                  <View key={t} style={[st.type, { backgroundColor: typeColor(t) }]}>
                    <Text style={st.typeT}>{TYPE_IT[t] || t}</Text>
                  </View>
                ))}
              </View>
              {voce ? <Text style={[st.voce, { color: c.dark ? c.ink : P.body }]}>{voce}</Text> : null}
              <Lab>ATTRIBUTI MASSIMI</Lab>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {ATTRS.map(([, , sk], i) => (
                  <View key={sk} style={[st.tile, { backgroundColor: c.bg }]}>
                    <Text style={[st.tileV, { color: c.ink }]}>{p.s[sk]?.[1] ?? '—'}</Text>
                    <Text style={[st.tileL, { color: c.muted }]}>{SHORT[i]}</Text>
                  </View>
                ))}
              </View>
              <Lab>ABILITÀ · ALTEZZA</Lab>
              <Text style={[st.boxT, { color: c.ink }]}>{p.a.map((a) => abName(a, lang)).join(' / ') + (p.ht ? ' · ' + p.ht : '')}</Text>
              {forms > 0 ? (
                <Pressable onPress={() => nav.push({ name: 'poke', i: p.i }, 'fade')} style={st.forms} accessibilityRole="button">
                  <Text style={st.formsT}>{forms + (forms === 1 ? ' forma alternativa' : ' forme alternative') + ' (Mega, regionali…) dentro questa voce ›'}</Text>
                </Pressable>
              ) : null}
              {master ? (
                <>
                  <Lab>PER IL MASTER</Lab>
                  <View style={st.gm}>
                    <Text style={st.gmT}>
                      <Text style={st.gmK}>{'VISTO DA  '}</Text>
                      {group ? (group.seen.length ? group.seen.join(', ') : 'nessuno del gruppo') : '—'}
                    </Text>
                    <Text style={st.gmT}>
                      <Text style={st.gmK}>{'NELLA LOBBY  '}</Text>
                      {group ? (group.has.length ? group.has.join(', ') : '—') : '—'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setEncPick(p.i);
                      sh.open('enc');
                    }}
                    style={[st.btn, { backgroundColor: c.dark ? '#FFFFFF' : P.ink }]}
                    accessibilityRole="button"
                  >
                    <Text style={[st.btnT, { color: c.dark ? P.ink : '#FFFFFF' }]}>Usa negli Incontri</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Lab>IL TUO PERSONAGGIO</Lab>
                  <View style={[st.box, { backgroundColor: c.bg }]}>
                    <Text style={[st.boxT, { color: c.ink }]}>
                      {selSt === 2 ? known.name + ' ne ha almeno uno.' : selSt === 1 ? known.name + ' l’ha già visto in lotta.' : known.name + ' non l’ha ancora visto. Nel Pokédex del personaggio compare come sagoma.'}
                    </Text>
                  </View>
                </>
              )}
              <Pressable onPress={() => nav.push({ name: 'poke', i: p.i, mine }, 'fade')} accessibilityRole="link">
                <Text style={[pc.link, { textAlign: 'center' }]}>VOCE COMPLETA · MOSSE E LINEA EVOLUTIVA ›</Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </TutTarget>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  h: { fontFamily: F.display, fontSize: 22 },
  seg: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 18 },
  segB: { height: 30, paddingHorizontal: 14, borderRadius: 15, justifyContent: 'center' },
  segT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  search: { width: 300, height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: P.cyan, fontFamily: F.body, fontSize: 13.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { height: 28, paddingHorizontal: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  cDot: { width: 8, height: 8, borderRadius: 4 },
  chipT: { fontFamily: F.bodyBold, fontSize: 12 },
  gen: { height: 26, minWidth: 26, paddingHorizontal: 8, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  genT: { fontFamily: F.monoBold, fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  gCell: { width: '14.2857%', padding: 4 },
  cell: { borderRadius: 16, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center', gap: 2 },
  seen: { height: 14, paddingHorizontal: 5, borderRadius: 7, backgroundColor: '#E0F3FA', justifyContent: 'center' },
  seenT: { fontFamily: F.monoBold, fontSize: 8, color: '#0E7EA1' },
  no: { fontFamily: F.mono, fontSize: 9 },
  nm: { fontFamily: F.bodyBold, fontSize: 12, maxWidth: '100%' },
  tDot: { width: 10, height: 10, borderRadius: 5 },
  more: { width: '100%', marginTop: 4, marginHorizontal: 4, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  moreT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  right: { width: 420, borderRadius: 20, overflow: 'hidden' },
  art: { height: 200, alignItems: 'center', justifyContent: 'center' },
  artNo: { position: 'absolute', left: 16, top: 14, fontFamily: F.mono, fontSize: 11 },
  rank: { position: 'absolute', right: 16, top: 12, height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: P.ink, justifyContent: 'center' },
  rankT: { fontFamily: F.monoBold, fontSize: 10, color: '#FFFFFF' },
  name: { fontFamily: F.display, fontSize: 26 },
  cat: { fontFamily: F.body, fontSize: 13 },
  type: { height: 26, paddingHorizontal: 11, borderRadius: 13, justifyContent: 'center' },
  typeT: { fontFamily: F.bodyBold, fontSize: 12, color: '#FFFFFF' },
  voce: { fontFamily: F.body, fontSize: 13.5, lineHeight: 21 },
  tile: { flex: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center' },
  tileV: { fontFamily: F.display, fontSize: 20 },
  tileL: { fontFamily: F.mono, fontSize: 8.5 },
  forms: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#E0F3FA' },
  formsT: { fontFamily: F.body, fontSize: 12.5, color: '#0B4F66' },
  box: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  boxT: { fontFamily: F.body, fontSize: 13, lineHeight: 19 },
  gm: { borderRadius: 14, backgroundColor: P.ink, paddingVertical: 10, paddingHorizontal: 12, gap: 6 },
  gmT: { fontFamily: F.body, fontSize: 13, color: '#E6F0F4' },
  gmK: { fontFamily: F.mono, fontSize: 9.5, color: '#9FB3BF' },
  btn: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 13.5 },
});
