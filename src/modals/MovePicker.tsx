// Scelta delle mosse: della specie (con il Rank) o da tutto il Movedex
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from '../ui/Img';
import { useSettings } from '../state/store';
import type { Sheet } from '../core/types';
import { catName, RANK_COLORS, RANKS, TYPE_IT, typeColor, typeInk, TYPES } from '../core/constants';
import { M, mIdx } from '../core/db';
import { speciesOf } from '../core/rules';
import { attrText, mvDesc, mvEffect, mvName } from '../core/i18n';
import { ICONS } from '../data/images';
import { BottomSheet } from '../ui/overlay';
import { FadeIn, KwText, RankBall, Segmented, TypeIcon, TypeTag } from '../ui/kit';
import { F } from '../ui/theme';
import { IconCheck, IconChevron, IconPlus, IconSearch } from '../ui/icons';

interface Row {
  k: number;
  r?: string;
  hi?: boolean;
}

/** rango della mossa per questa specie: pallina e nome, sempre leggibile */
function RankTag({ r, hi, warn, ink }: { r: string; hi?: boolean; warn: string; ink: string }) {
  return (
    <View style={st.rk}>
      <RankBall rank={r} size={16} />
      <Text style={[st.rkT, { color: hi ? warn : ink }]} numberOfLines={1}>{r}</Text>
    </View>
  );
}

function Detail({ k, r }: { k: number; r?: string }) {
  const { c, lang } = useSettings();
  const m = M[k];
  const sup = (m.c || '').slice(0, 3).toLowerCase() === 'sup';
  return (
    <FadeIn dy={10} style={[st.det, { borderTopColor: c.line }]}>
      <View style={st.detH}>
        {m.ci && ICONS[m.ci] ? <Image source={ICONS[m.ci]} style={{ width: 48, height: 26 }} contentFit="contain" /> : null}
        <TypeTag t={m.t} dark />
        <Text style={[st.detC, { color: c.ink }]}>{catName(m.c)}</Text>
      </View>
      {(r ? ([['Rank', r]] as const) : []).map(([kk, v]) => (
        <View key={kk} style={st.detF}>
          <Text style={[st.detK, { color: c.muted }]}>{kk}</Text>
          <Text style={[st.detV, { color: c.ink }]}>{v}</Text>
        </View>
      ))}
      {([['Potenza', sup ? '–' : String(m.pw)], ['Precisione', attrText(m.ac, lang) || '–'], ['Danni', attrText(m.dm, lang) || '–']] as const).map(([kk, v]) => (
        <View key={kk} style={st.detF}>
          <Text style={[st.detK, { color: c.muted }]}>{kk}</Text>
          <Text style={[st.detV, { color: c.ink }]}>{v}</Text>
        </View>
      ))}
      <View style={st.detF}>
        <Text style={[st.detK, { color: c.muted }]}>Effetto</Text>
        <KwText text={mvEffect(m, lang) || '–'} style={{ fontSize: 15, lineHeight: 22 }} />
      </View>
      {m.ig?.length ? (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {m.ig.map((h) => (ICONS[h] ? <Image key={h} source={ICONS[h]} style={{ width: 38, height: 38 }} contentFit="contain" /> : null))}
        </View>
      ) : null}
      {m.d ? <Text style={[st.desc, { color: c.muted }]}>{mvDesc(m, lang)}</Text> : null}
    </FadeIn>
  );
}

export default function MovePicker({ s, visible, onAdd, onClose }: { s: Sheet; visible: boolean; onAdd: (k: number) => void; onClose: () => void }) {
  const { c, lang } = useSettings();
  const sp = speciesOf(s);
  const [scope, setScope] = useState<'sp' | 'all'>(sp ? 'sp' : 'all');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (visible) {
      setScope(sp ? 'sp' : 'all');
      setType('');
      setQ('');
      setOpen({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const list = useMemo<Row[]>(() => {
    const ql = q.trim().toLowerCase();
    let out: Row[] = [];
    if (scope === 'sp' && sp) {
      const seen: Record<number, boolean> = {};
      sp.m.forEach((x) => {
        const k = mIdx[x[0]];
        if (k == null || seen[k]) return;
        seen[k] = true;
        out.push({ k, r: x[2], hi: RANKS.indexOf(x[2] as (typeof RANKS)[number]) > s.rank });
      });
      const ri = (r?: string) => {
        const i = RANKS.indexOf(r as (typeof RANKS)[number]);
        return i < 0 ? 99 : i;
      };
      out.sort((a, b) => ri(a.r) - ri(b.r) || M[a.k].n.localeCompare(M[b.k].n));
    } else out = M.map((_, k) => ({ k }));
    return out.filter((o) => {
      const m = M[o.k];
      if (type && m.t !== type) return false;
      if (!ql) return true;
      return m.n.toLowerCase().indexOf(ql) >= 0 || mvName(m.n, 'it').toLowerCase().indexOf(ql) >= 0 || (mvEffect(m, lang) || '').toLowerCase().indexOf(ql) >= 0;
    });
  }, [scope, type, q, sp, s.rank, lang]);

  const have = useMemo(() => new Set(s.moves.map((m) => m.n)), [s.moves]);

  const row = ({ item: o, index }: { item: Row; index: number }) => {
    // titolo di sezione quando inizia un nuovo rango (elenco della specie, in ordine di rango)
    const head = o.r && (index === 0 || list[index - 1]?.r !== o.r) ? o.r : null;
    const m = M[o.k];
    const sup = (m.c || '').slice(0, 3).toLowerCase() === 'sup';
    const on = have.has(m.n);
    const stab = s.types.indexOf(m.t) >= 0 && !sup;
    const meta = [catName(m.c), stab ? 'STAB' : '', m.ac ? attrText(m.ac, lang) : ''].filter(Boolean).join(' · ');
    return (
      <View>
      {head ? (
        <View style={st.secH}>
          <RankBall rank={head} size={20} />
          <Text style={[st.secT, { color: c.ink }]}>{head}</Text>
          {o.hi ? <Text style={[st.secS, { color: c.warn }]}>Rank superiore alla scheda</Text> : null}
          <View style={[st.secL, { backgroundColor: RANK_COLORS[head] || c.line }]} />
        </View>
      ) : null}
      <View style={[st.mp, { backgroundColor: c.soft, borderColor: o.hi ? c.warn : 'transparent', opacity: o.hi ? 0.92 : 1 }]}>
        <View style={st.mpRow}>
          <View style={[st.pw, { backgroundColor: typeColor(m.t) }]}>
            <TypeIcon t={m.t} size={26} />
            <Text style={[st.pwT, { color: typeInk(m.t) }]}>{sup ? '–' : m.pw}</Text>
          </View>
          <Pressable style={{ flex: 1 }} onPress={() => setOpen((x) => ({ ...x, [o.k]: !x[o.k] }))}>
            <View style={st.nameLine}>
              <Text style={[st.n, { color: c.ink, flexShrink: 1 }]} numberOfLines={1}>{mvName(m.n, lang)}</Text>
              {o.r ? <RankTag r={o.r} hi={o.hi} warn={c.warn} ink={c.ink} /> : null}
            </View>
            <Text style={[st.meta, { color: c.muted }]} numberOfLines={1}>{meta}</Text>
            <Text style={[st.e, { color: c.muted }]} numberOfLines={2}>{mvEffect(m, lang)}</Text>
          </Pressable>
          <View style={st.side}>
            <Pressable
              disabled={on}
              onPress={() => onAdd(o.k)}
              style={({ pressed }) => [st.add, { backgroundColor: on ? c.okSoft : c.ink, transform: [{ scale: pressed ? 0.9 : 1 }] }]}
              accessibilityLabel={on ? 'Già presente' : 'Aggiungi ' + m.n}
            >
              {on ? <IconCheck color={c.ok} size={18} /> : <IconPlus color={c.bg} size={22} stroke={3} />}
            </Pressable>
            <Pressable onPress={() => setOpen((x) => ({ ...x, [o.k]: !x[o.k] }))} hitSlop={6} style={st.arr} accessibilityLabel="Mostra la scheda completa">
              <IconChevron dir={open[o.k] ? 'up' : 'down'} color={c.muted} size={20} />
            </Pressable>
          </View>
        </View>
        {open[o.k] ? <Detail k={o.k} r={o.r} /> : null}
      </View>
      </View>
    );
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      full
      scroll={false}
      title="Aggiungi mosse"
      right={
        <Pressable onPress={onClose} style={[st.done, { backgroundColor: c.ink }]}>
          <Text style={[st.doneT, { color: c.bg }]}>Fatto</Text>
        </Pressable>
      }
    >
      <View style={{ paddingHorizontal: 16 }}>
        <Segmented
          items={[['sp', 'Della specie'], ['all', 'Tutto il Movedex']]}
          value={scope}
          onChange={(v) => (v === 'sp' && !sp ? null : setScope(v))}
        />
        <View style={[st.search, { backgroundColor: c.soft }]}>
          <IconSearch color={c.muted} size={18} />
          <TextInput value={q} onChangeText={setQ} placeholder="Cerca una mossa o un effetto" placeholderTextColor={c.muted} style={[st.in, { color: c.ink }]} />
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
        {['', ...TYPES].map((t) => {
          const on = type === t;
          return (
            <Pressable
              key={t || 'all'}
              onPress={() => setType(t)}
              style={[st.chip, { backgroundColor: on ? (t ? typeColor(t) : c.ink) : c.soft }]}
            >
              <Text style={[st.chipT, { color: on ? (t ? typeInk(t) : c.surface) : c.ink }]}>{t ? TYPE_IT[t] : 'Tutti'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <FlatList
        style={{ flex: 1 }}
        data={list}
        keyExtractor={(o) => String(o.k)}
        renderItem={row}
        extraData={[open, have, lang]}
        initialNumToRender={10}
        windowSize={9}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}
        ListHeaderComponent={
          <Text style={[st.hint, { color: c.muted }]}>
            {list.length + (list.length === 1 ? ' mossa' : ' mosse') + (scope === 'sp' ? ' della specie. Quelle con «Rank superiore» superano il Rank della scheda.' : '.')}
          </Text>
        }
        ListEmptyComponent={<Text style={[st.hint, { color: c.muted, textAlign: 'center' }]}>Nessuna mossa trovata.</Text>}
      />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  done: { paddingHorizontal: 18, height: 38, borderRadius: 999, justifyContent: 'center' },
  doneT: { fontFamily: F.bodyBold, color: '#fff', fontSize: 15 },
  search: { height: 46, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginTop: 10 },
  in: { flex: 1, fontFamily: F.bodySemi, fontSize: 16, paddingVertical: 0 },
  chips: { gap: 6, paddingHorizontal: 16, paddingVertical: 10 },
  chip: { paddingHorizontal: 13, height: 34, borderRadius: 999, justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 14 },
  hint: { fontFamily: F.body, fontSize: 14, lineHeight: 20, marginBottom: 8 },
  mp: { borderRadius: 22, borderWidth: 1.5, marginBottom: 8, overflow: 'hidden' },
  mpRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 },
  pw: { width: 52, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pwT: { fontFamily: F.display, fontSize: 18 },
  n: { fontFamily: F.display, fontSize: 17 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rk: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  rkT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  secH: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginBottom: 8 },
  secT: { fontFamily: F.display, fontSize: 18 },
  secS: { fontFamily: F.bodySemi, fontSize: 12.5 },
  secL: { flex: 1, height: 3, borderRadius: 2, opacity: 0.6 },
  meta: { fontFamily: F.bodySemi, fontSize: 13 },
  e: { fontFamily: F.body, fontSize: 13, lineHeight: 18, marginTop: 2 },
  side: { alignItems: 'center', gap: 6 },
  add: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  arr: { width: 32, height: 24, alignItems: 'center', justifyContent: 'center' },
  det: { borderTopWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8 },
  detH: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detC: { fontFamily: F.bodyBold, fontSize: 14 },
  detF: { gap: 2 },
  detK: { fontFamily: F.bodySemi, fontSize: 13 },
  detV: { fontFamily: F.bodySemi, fontSize: 15 },
  desc: { fontFamily: F.body, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
});
