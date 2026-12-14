// Generatore di Pokémon selvatici: opzioni (tutto può restare «a caso») e risultati da aggiungere alle schede
import { useArea } from '../../ui/area';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { Image } from '../../ui/Img';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings, useSheetActions } from '../../state/store';
import { useNav } from '../../state/nav';
import type { Sheet } from '../../core/types';
import { GENS, RANKS, TYPE_IT, TYPES } from '../../core/constants';
import { NATURES, P, pname } from '../../core/db';
import { BIOMES } from '../../core/biomes';
import { pickResults } from '../../core/search';
import { candidates, DEFAULT_WILD, generateWild, specialOf, type StageOpt, type WildOpts } from '../../core/wild';
import { exportSheets } from '../../core/backup';
import { openTurns, useTurns } from '../../state/turns';
import { openRules } from './RulesSheet';
import { IconChevron } from '../../ui/icons';
import { abName } from '../../core/i18n';
import { SPRITES } from '../../data/images';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Btn, Card, Expand, Muted, RankBall, Select, Stepper, TypeIcon, useAccent } from '../../ui/kit';
import { IconClose, IconSearch } from '../../ui/icons';
import { F } from '../../ui/theme';
import { CondChip } from '../sheet/CondChip';
import { ChipRow, MultiRow, Row, WildCard } from './WildParts';

const STAGES: [StageOpt, string][] = [[1, 'Primo'], [2, 'Secondo'], [3, 'Finale']];
const ITEM_PCT = [0, 10, 25, 50, 75, 100];
const LEAN_PCT = [0, 30, 60, 100];




export default function WildPanel({ genTick }: { genTick: number }) {
  const { c, lang } = useSettings();
  const tint = useAccent();
  const ins = useSafeAreaInsets();
  const ov = useOverlay();
  const nav = useNav();
  const { addSheets } = useSheetActions();
  const [o, setO] = useState<WildOpts>(DEFAULT_WILD);
  const [count, setCount] = useState(1);
  const [res, setRes] = useState<{ s: Sheet; added: boolean }[]>([]);
  const [pickOpen, setPickOpen] = useState(false);
  const turns = useTurns();
  const [pq, setPq] = useState('');
  const set = (patch: Partial<WildOpts>) => setO((x) => ({ ...x, ...patch }));
  const pool = useMemo(() => (o.species != null ? 1 : candidates(o).length), [o]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { width: AW } = useArea();
  const wide = AW >= 900;
  // larghezza delle schede generate nella colonna di destra (una, due o tre per riga)
  const rightW = AW - 440 - 40;
  const perRow = rightW >= 1100 ? 3 : rightW >= 640 ? 2 : 1;
  const cardW = Math.floor((rightW - 14 * (perRow - 1)) / perRow);
  const pinned = o.species != null ? P[o.species] : null;

  const generate = () => {
    const out: { s: Sheet; added: boolean }[] = [];
    for (let i = 0; i < count; i++) {
      const r = generateWild(o);
      if (!r.sheet) {
        ov.toast(r.error || 'Nessun risultato');
        return;
      }
      out.push({ s: r.sheet, added: false });
    }
    setRes(out);
    // porta i risultati in vista
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
  };
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genTick]);

  const abilityOpts = [
    { value: 'random', label: 'Casuale' },
    { value: 'first', label: 'Prima abilità della specie' },
    { value: 'second', label: 'Seconda abilità della specie' },
    ...(pinned ? pinned.a.filter(Boolean).map((a) => ({ value: a, label: abName(a, lang) })) : []),
  ];

  const optionsC = (
    <>
      <Pressable onPress={openTurns} style={({ pressed }) => [st.turns, { backgroundColor: wide ? c.surface : c.soft, opacity: pressed ? 0.7 : 1 }]} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Text style={[st.turnsT, { color: c.ink }]}>Ordine dei turni</Text>
          <Text style={[st.turnsS, { color: c.muted }]}>{turns.current != null ? 'Lotta in corso: round ' + turns.round + ', tocca per riaprire la finestra' : 'Tira l’iniziativa per tutti e scorri i turni della lotta'}</Text>
        </View>
        <IconChevron dir="right" size={18} color={c.muted} />
      </Pressable>
      <Pressable onPress={openRules} style={({ pressed }) => [st.turns, { backgroundColor: wide ? c.surface : c.soft, opacity: pressed ? 0.7 : 1 }]} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Text style={[st.turnsT, { color: c.ink }]}>Regole e ricerca</Text>
          <Text style={[st.turnsS, { color: c.muted }]}>Condizioni, meteo, critici, cattura; mosse e abilità</Text>
        </View>
        <IconSearch size={18} color={c.muted} />
      </Pressable>
      <Card title="Chi incontri">
        <Row label="Specie">
          <Pressable onPress={() => setPickOpen(true)} style={({ pressed }) => [st.pick, { backgroundColor: pressed ? c.line : c.soft }]}>
            {pinned ? <Image source={SPRITES[pinned.i]} style={{ width: 28, height: 28 }} contentFit="contain" /> : <IconSearch color={c.muted} size={16} />}
            <Text style={[st.pickT, { color: pinned ? c.ink : c.muted }]} numberOfLines={1}>{pinned ? pname(pinned) : 'Casuale'}</Text>
            {pinned ? (
              <Pressable hitSlop={10} onPress={() => set({ species: null, ability: 'random' })} accessibilityLabel="Specie casuale">
                <IconClose color={c.muted} size={16} />
              </Pressable>
            ) : null}
          </Pressable>
        </Row>
        <Row label="Rank">
          <Select
            title="Rank"
            value={o.rank}
            onChange={(v) => set({ rank: v })}
            options={[{ value: -1, label: 'Quello suggerito della specie' }, ...RANKS.map((r, i) => ({ value: i, label: r }))]}
            style={{ flex: 1 }}
            icon={o.rank >= 0 ? <RankBall rank={RANKS[o.rank]} size={22} /> : undefined}
          />
        </Row>
        {!pinned ? (
          <>
            <Row label="Tipo">
              <View style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
                {[0, 1].map((k) => (
                  <Select
                    key={k}
                    title={k ? 'Secondo tipo' : 'Primo tipo'}
                    value={o.types[k]}
                    onChange={(v) => set({ types: (k ? [o.types[0], v] : [v, o.types[1]]) as [string, string] })}
                    options={[{ value: '', label: 'Casuale' }, ...TYPES.map((t) => ({ value: t as string, label: TYPE_IT[t] }))]}
                    style={{ flex: 1 }}
                    icon={o.types[k] ? <TypeIcon t={o.types[k]} size={22} /> : undefined}
                  />
                ))}
              </View>
            </Row>
          </>
        ) : null}
        <View style={st.row}>
          <Text style={[st.rowL, { color: c.ink, flex: 1 }]}>Pokémon da generare</Text>
          <Stepper value={count} onChange={setCount} min={1} max={6} label="Pokémon" />
        </View>
        <Btn kind="primary" label={count > 1 ? 'Genera ' + count + ' Pokémon' : 'Genera'} onPress={generate} style={{ marginTop: 12 }} disabled={!pool} />
        <Muted style={{ marginTop: 10 }}>
          {pinned
            ? specialOf(pinned.d)
              ? ({ L: 'Leggendario', M: 'Misterioso', P: 'Pokémon Paradosso', UB: 'Ultracreatura' } as const)[specialOf(pinned.d)!] + ' scelto: verrà generato solo lui.'
              : 'Specie fissata: verrà generata solo lei.'
            : pool
              ? pool + (pool === 1 ? ' Pokémon possibile' : ' Pokémon possibili') + ' con questi filtri. Leggendari, Misteriosi, Paradosso e Ultracreature non escono mai a caso: per generarli sceglili in «Specie».'
              : 'Nessun Pokémon rispetta questi filtri.'}
        </Muted>
      </Card>

      <Card>
        <Expand heading title="Altre opzioni">
          {!pinned ? (
            <>
            <Text style={[st.h, { color: c.muted, marginTop: 4 }]}>Habitat (anche più di uno per una zona mista)</Text>
            <View style={[st.chips, { marginBottom: 14 }]}>
              <CondChip label="Qualsiasi" bg={tint} fg="#fff" on={!o.biomes.length} onPress={() => set({ biomes: [] })} />
              {BIOMES.map((b) => (
                <CondChip
                  key={b.id}
                  label={b.label}
                  bg={b.color}
                  fg={b.ink}
                  on={o.biomes.indexOf(b.id) >= 0}
                  onPress={() => set({ biomes: o.biomes.indexOf(b.id) >= 0 ? o.biomes.filter((x) => x !== b.id) : [...o.biomes, b.id] })}
                />
              ))}
            </View>
            <ChipRow items={[['any', 'Qualsiasi'], ['single', 'Tipo singolo'], ['dual', 'Doppio tipo']]} value={o.typeMode} onChange={(v) => set({ typeMode: v })} tint={tint} />
            <Text style={[st.h, { color: c.muted }]}>Generazione</Text>
            <MultiRow items={GENS.map((_, i) => [i, String(i + 1)] as [number, string])} value={o.gens} onChange={(v) => set({ gens: v })} tint={tint} all="Tutte" />
            <Text style={[st.h, { color: c.muted }]}>Stadio evolutivo</Text>
            <MultiRow items={STAGES} value={o.stages} onChange={(v) => set({ stages: v })} tint={tint} />
            </>
          ) : null}
          <Text style={[st.h2, { color: c.ink }]}>Dettagli</Text>
        <Row label="Abilità">
          <Select title="Abilità" value={o.ability} onChange={(v) => set({ ability: v })} options={abilityOpts} style={{ flex: 1 }} />
        </Row>
        <Text style={[st.h, { color: c.muted }]}>Sesso</Text>
        <ChipRow items={[['random', 'Casuale'], ['m', '♂ Maschio'], ['f', '♀ Femmina'], ['none', 'Senza sesso']]} value={o.gender} onChange={(v) => set({ gender: v })} tint={tint} />
        <Row label="Natura">
          <Select
            title="Natura"
            value={o.nature}
            onChange={(v) => set({ nature: v })}
            options={[{ value: '', label: 'Casuale' }, ...NATURES.map((n) => ({ value: n.id, label: n.it + ' (' + n.id + ')', sub: n.keys }))]}
            style={{ flex: 1 }}
          />
        </Row>
        <Text style={[st.h, { color: c.muted }]}>Strumento tenuto: probabilità</Text>
        <ChipRow items={ITEM_PCT.map((n) => [n, n + '%'] as [number, string])} value={o.itemChance} onChange={(v) => set({ itemChance: v })} tint={tint} />
        <View style={{ marginTop: 8 }}>
          <ChipRow items={[['type', 'Adatto al suo tipo'], ['any', 'Qualsiasi']]} value={o.itemMode} onChange={(v) => set({ itemMode: v })} tint={tint} />
        </View>
        <Muted style={{ marginTop: 6 }}>«Adatto al suo tipo»: Carbonella per un Pokémon Fuoco, Acqua Magica per uno Acqua… altrimenti una bacca.</Muted>
          <Text style={[st.h2, { color: c.ink }]}>Mosse e punti</Text>
        <View style={st.chips}>
          <CondChip label="Attacco e supporto mescolati" bg={tint} fg="#fff" on={o.mixMoves} onPress={() => set({ mixMoves: !o.mixMoves })} />
        </View>
        <Muted style={{ marginTop: 6 }}>
          Le mosse escono dalla lista della specie fino al suo Rank, quante ne permette la Percezione + 3. {o.mixMoves ? '' : 'Spento: prima le mosse d\'attacco, il supporto solo se non bastano.'}
        </Muted>
        <View style={[st.chips, { marginTop: 12 }]}>
          <CondChip label="Punti dove servono alle sue mosse" bg={tint} fg="#fff" on={o.leanMoves} onPress={() => set({ leanMoves: !o.leanMoves })} />
        </View>
        <Text style={[st.h, { color: c.muted }]}>Quanto segue i punti forti della specie</Text>
        <ChipRow items={LEAN_PCT.map((n) => [n, n + '%'] as [number, string])} value={o.lean} onChange={(v) => set({ lean: v })} tint={tint} />
        <Muted style={{ marginTop: 6 }}>0% punti sparsi a caso, 100% quasi tutti negli attributi in cui la specie è più portata.</Muted>

        </Expand>
      </Card>


    </>
  );
  const resultsC = (
    <>
      {res.length > 1 ? (
        <Btn
          label={'Esporta tutti e ' + res.length + ', uno per file'}
          style={{ marginBottom: 12, width: '100%' }}
          onPress={async () => {
            try {
              const n = await exportSheets(res.map((x) => x.s));
              if (n) ov.toast(n + ' schede esportate, una per file');
            } catch (e) {
              ov.toast('Esportazione non riuscita: ' + (e instanceof Error ? e.message : String(e)));
            }
          }}
        />
      ) : null}
      {res.map((x, i) => (
        <WildCard
          key={x.s.id}
          w={wide ? cardW : undefined}
          s={x.s}
          added={x.added}
          onAdd={() => {
            if (x.added) {
              nav.push({ name: 'sheet', id: x.s.id });
              return;
            }
            addSheets([{ ...x.s, wild: true }]);
            setRes((list) => list.map((y, k) => (k === i ? { ...y, added: true } : y)));
            ov.toast(x.s.species + ' è tra gli incontri: lo trovi in Pokémon › Incontri');
          }}
          onExport={async () => {
            try {
              if (await exportSheets([x.s])) ov.toast('Scheda di ' + x.s.species + ' esportata');
            } catch (e) {
              ov.toast('Esportazione non riuscita: ' + (e instanceof Error ? e.message : String(e)));
            }
          }}
          onReroll={() => {
            const r = generateWild(o);
            if (r.sheet) setRes((list) => list.map((y, k) => (k === i ? { s: r.sheet!, added: false } : y)));
          }}
        />
      ))}

    </>
  );
  const sheetsC = (
    <>
      <BottomSheet visible={pickOpen} onClose={() => setPickOpen(false)} title="Scegli la specie">
        <View style={[st.search, { backgroundColor: c.soft }]}>
          <IconSearch color={c.muted} size={16} />
          <TextInput value={pq} onChangeText={setPq} placeholder="Nome o numero" placeholderTextColor={c.muted} style={[st.searchIn, { color: c.ink }]} autoFocus />
        </View>
        <View style={{ gap: 6, marginTop: 10 }}>
          {(pq ? pickResults(pq, { t1: '', t2: '', rank: '', sort: 'dex' }) : []).slice(0, 12).map((p) => (
            <Pressable
              key={p.i}
              onPress={() => {
                set({ species: p.i, ability: 'random' });
                setPickOpen(false);
                setPq('');
              }}
              style={({ pressed }) => [st.pres, { backgroundColor: pressed ? c.line : c.soft }]}
            >
              <Image source={SPRITES[p.i]} style={{ width: 36, height: 36 }} contentFit="contain" />
              <Text style={[st.pickT, { color: c.ink }]}>#{p.d} {pname(p)}</Text>
            </Pressable>
          ))}
          {!pq ? <Muted>Scrivi il nome del Pokémon da fissare. Gli altri filtri non contano più. Qui puoi scegliere anche Leggendari, Misteriosi, Paradosso e Ultracreature.</Muted> : null}
        </View>
      </BottomSheet>
    </>
  );

  return (
    wide ? (
      // su PC: le opzioni a sinistra, i Pokémon generati a destra affiancati
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <ScrollView style={{ width: 440, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {optionsC}
        </ScrollView>
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
          {res.length ? (
            <View style={st.grid}>{resultsC}</View>
          ) : (
            <View style={st.none}>
              <Text style={[st.noneT, { color: c.ink }]}>Nessun Pokémon generato</Text>
              <Text style={[st.noneS, { color: c.muted }]}>Scegli le opzioni a sinistra e premi «Genera».</Text>
            </View>
          )}
        </ScrollView>
        {sheetsC}
      </View>
    ) : (
    <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: ins.bottom + 120 }} keyboardShouldPersistTaps="handled">
      {optionsC}
      {resultsC}
      {sheetsC}
    </ScrollView>
    )
  );
}

const st = StyleSheet.create({
  turns: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16 },
  turnsT: { fontFamily: F.bodyBold, fontSize: 16 },
  turnsS: { fontFamily: F.body, fontSize: 12.5, marginTop: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' },
  none: { alignItems: 'center', paddingTop: 120, gap: 8 },
  noneT: { fontFamily: F.display, fontSize: 22 },
  noneS: { fontFamily: F.body, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  rowL: { fontFamily: F.bodySemi, fontSize: 14, width: 72 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  h: { fontFamily: F.bodySemi, fontSize: 14, marginTop: 14, marginBottom: 8 },
  h2: { fontFamily: F.display, fontSize: 17, marginTop: 22, marginBottom: 4 },
  pick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12, height: 44 },
  pickT: { flex: 1, fontFamily: F.bodySemi, fontSize: 15 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12, height: 46 },
  searchIn: { flex: 1, fontFamily: F.body, fontSize: 16 },
  pres: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 8 },
});
