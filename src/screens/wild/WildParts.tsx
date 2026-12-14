// Pezzi del pannello dei Selvatici: gruppi di pillole, righe delle opzioni e la carta di un Pokémon generato
import { StyleSheet, Text, View } from 'react-native';
import { Image } from '../../ui/Img';
import { useSettings } from '../../state/store';
import type { Sheet } from '../../core/types';
import { ATTRS, RANKS } from '../../core/constants';
import { ITEM_BY, mIdx, NATURES } from '../../core/db';
import { hpMax, speciesOf } from '../../core/rules';
import { abName, mvName } from '../../core/i18n';
import { ART, SPRITES } from '../../data/images';
import { hpColor, typeDeep, typeDeepDay } from '../../ui/poster';
import { Blur, SceneBg } from '../../ui/Scene';
import { Btn, RankBall, SegBar, TypeIcon, TypeTag } from '../../ui/kit';
import { IconFemale, IconMale } from '../../ui/icons';
import { F } from '../../ui/theme';
import { CondChip } from '../sheet/CondChip';

/** gruppo di pillole: una sola scelta */
export function ChipRow<K extends string | number>({ items, value, onChange, tint }: { items: [K, string][]; value: K; onChange: (k: K) => void; tint: string }) {
  return (
    <View style={st.chips}>
      {items.map(([k, l]) => (
        <CondChip key={String(k)} label={l} bg={tint} fg="#fff" on={value === k} onPress={() => onChange(k)} />
      ))}
    </View>
  );
}

/** gruppo di pillole a scelta multipla, con «Tutti» che svuota la scelta */
export function MultiRow<K extends string | number>({ items, value, onChange, tint, all = 'Tutti' }: { items: [K, string][]; value: K[]; onChange: (v: K[]) => void; tint: string; all?: string }) {
  return (
    <View style={st.chips}>
      <CondChip label={all} bg={tint} fg="#fff" on={!value.length} onPress={() => onChange([])} />
      {items.map(([k, l]) => (
        <CondChip
          key={String(k)}
          label={l}
          bg={tint}
          fg="#fff"
          on={value.indexOf(k) >= 0}
          onPress={() => onChange(value.indexOf(k) >= 0 ? value.filter((x) => x !== k) : [...value, k])}
        />
      ))}
    </View>
  );
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const { c } = useSettings();
  return (
    <View style={st.row}>
      <Text style={[st.rowL, { color: c.muted }]}>{label}</Text>
      {children}
    </View>
  );
}

/** un Pokémon generato */
export function WildCard({ s, onAdd, onReroll, onExport, added, w }: { s: Sheet; onAdd: () => void; onReroll: () => void; onExport: () => void; added: boolean; w?: number }) {
  const { c, lang } = useSettings();
  const sp = speciesOf(s);
  const item = s.item ? ITEM_BY[s.item] : null;
  const nat = NATURES.find((n) => n.id === s.nature);
  const t0 = s.types[0] || 'Normal';
  const hm = Math.max(1, hpMax(s));
  return (
    <View style={[st.card, w ? { width: w, marginBottom: 0 } : null, { backgroundColor: c.surface }]}>
      <View style={st.band}>
        <SceneBg type={t0} glyph={220} gx={(w ?? 360) - 190} gy={-60} angle={120} />
        <View style={st.bandSh} pointerEvents="none">
          <Blur w={110} h={18} color={c.dark ? '#000000' : typeDeepDay(t0)} opacity={c.dark ? 0.45 : 0.28} />
        </View>
        {sp ? <Image source={ART[sp.i] || SPRITES[sp.i]} style={st.bandArt} contentFit="contain" /> : null}
        <View style={st.bandInf}>
          <View style={st.nameRow}>
            <RankBall rank={RANKS[s.rank]} size={22} />
            <Text style={[st.name, { color: c.dark ? '#FFFFFF' : '#1B1A20' }]} numberOfLines={1}>{s.species}</Text>
            {s.gender ? (
              <View style={[st.g, { backgroundColor: s.gender === 'm' ? '#5b8def' : '#ef6f9f' }]}>
                {s.gender === 'm' ? <IconMale size={11} /> : <IconFemale size={11} />}
              </View>
            ) : null}
          </View>
          <View style={st.tags}>
            {s.types.slice(0, 1).map((t) => <TypeTag key={t} t={t} small />)}
            {s.types[1] ? <TypeIcon t={s.types[1]} size={22} /> : null}
            <Text style={[st.rank, { color: typeDeep(t0, c.dark) }]}>selvatico, {RANKS[s.rank]}</Text>
          </View>
          <View style={st.hpRow}>
            <View style={{ flex: 1 }}>
              <SegBar value={s.hp} max={hm} color={hpColor(s.hp, hm)} track={c.dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.85)'} height={7} />
            </View>
            <Text style={[st.hpV, { color: c.dark ? '#FFFFFF' : '#1B1A20' }]}>{s.hp}/{hm}</Text>
          </View>
        </View>
      </View>
      <View style={st.body}>
      <View style={st.facts}>
        <Text style={[st.fact, { color: c.ink }]}><Text style={{ color: c.muted }}>Abilità </Text>{abName(s.ability, lang) || '–'}</Text>
        <Text style={[st.fact, { color: c.ink }]}><Text style={{ color: c.muted }}>Natura </Text>{nat ? nat.it : '–'}</Text>
        <Text style={[st.fact, { color: c.ink }]}><Text style={{ color: c.muted }}>Strumento </Text>{item ? item.it : 'nessuno'}</Text>
      </View>
      <View style={st.attrs}>
        {ATTRS.map(([k, l]) => (
          <View key={k} style={[st.attr, { backgroundColor: c.soft }]}>
            <Text style={[st.attrK, { color: c.muted }]}>{l.slice(0, 3)}</Text>
            <Text style={[st.attrV, { color: c.ink }]}>{s.attrs[k].v}</Text>
          </View>
        ))}
        <View style={[st.attr, { backgroundColor: c.soft }]}>
          <Text style={[st.attrK, { color: c.muted }]}>PS</Text>
          <Text style={[st.attrV, { color: c.ink }]}>{s.hp}</Text>
        </View>
      </View>
      <Text style={[st.moves, { color: c.ink }]}>
        <Text style={{ color: c.muted }}>Mosse </Text>
        {s.moves.length ? s.moves.map((m) => (mIdx[m.n] != null ? mvName(m.n, lang) : m.n)).join(', ') : 'nessuna al suo Rank'}
      </Text>
      <View style={st.acts}>
        <Btn small kind={added ? 'plain' : 'primary'} label={added ? 'Apri la scheda' : 'Aggiungi agli incontri'} onPress={onAdd} />
        <Btn small label="Rigenera" onPress={onReroll} />
        <Btn small label="Esporta" onPress={onExport} />
      </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  rowL: { fontFamily: F.bodySemi, fontSize: 14, width: 72 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { borderRadius: 28, marginBottom: 12, overflow: 'hidden' },
  band: { height: 124, overflow: 'hidden' },
  bandSh: { position: 'absolute', right: 26, top: 100 },
  bandArt: { position: 'absolute', right: 22, top: 8, width: 112, height: 108 },
  bandInf: { position: 'absolute', left: 16, top: 16, right: 150, gap: 8 },
  body: { padding: 14, gap: 10 },
  g: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hpV: { fontFamily: F.bodyBold, fontSize: 12, minWidth: 30, textAlign: 'right' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { fontFamily: F.display, fontSize: 20, flexShrink: 1 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  rank: { fontFamily: F.bodySemi, fontSize: 12, flexShrink: 1 },
  facts: { gap: 2 },
  fact: { fontFamily: F.bodySemi, fontSize: 14 },
  attrs: { flexDirection: 'row', gap: 6 },
  attr: { flex: 1, borderRadius: 14, paddingVertical: 6, alignItems: 'center' },
  attrK: { fontFamily: F.bodySemi, fontSize: 11 },
  attrV: { fontFamily: F.display, fontSize: 18 },
  moves: { fontFamily: F.bodySemi, fontSize: 14, lineHeight: 20 },
  acts: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
