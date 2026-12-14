// PC · giocatore · Zaino (bozza PCG9): griglia degli oggetti con filtri, l'oggetto scelto a destra.
// Fuori dalla lotta gli oggetti si usano senza conferma; il portafoglio si apre dal riquadro dei soldi.
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../../ui/scroll';
import { useColors, useTrainer } from '../../../state/store';
import { useOverlay } from '../../../ui/overlay';
import { Image } from '../../../ui/Img';
import { CAT_BY, INV_CATS } from '../../../core/inventory';
import { rid } from '../../../core/rules';
import type { BagItem } from '../../../core/trainer';
import { itemIcon, Money, Picker, type PocketKey } from '../../trainer/Inventory';
import { Stepper } from '../../../ui/kit';
import { F } from '../../../ui/theme';
import { Lab, P, PcCard, pc, TutTarget, useSlash } from './pcTheme';

const ORO = '#B07A12';
type Entry = { b: BagItem; k: PocketKey };
const nameOf = (b: BagItem) => (b.ref && CAT_BY[b.ref] ? CAT_BY[b.ref].it : b.name || 'Oggetto');
const catOf = (b: BagItem) => (b.ref && CAT_BY[b.ref] ? CAT_BY[b.ref].cat : 'altro');

export function PcBag() {
  const c = useColors();
  const ov = useOverlay();
  const { t, upd } = useTrainer();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [wallet, setWallet] = useState(false);
  const [pick, setPick] = useState<PocketKey | null>(null);
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  useSlash(search);
  const all = useMemo<Entry[]>(() => [...t.smallPocket.map((b) => ({ b, k: 'smallPocket' as PocketKey })), ...t.bigPocket.map((b) => ({ b, k: 'bigPocket' as PocketKey }))], [t.smallPocket, t.bigPocket]);
  const cats = useMemo(() => INV_CATS.filter((x) => all.some((e) => catOf(e.b) === x.id)), [all]);
  const shown = all.filter((e) => (!cat || catOf(e.b) === cat) && (!q.trim() || nameOf(e.b).toLowerCase().includes(q.trim().toLowerCase())));
  const cur = all.find((e) => e.b.id === sel) ?? null;
  const edit = (e: Entry, fn: (x: BagItem) => void) =>
    upd((x) => {
      const it = x[e.k].find((y) => y.id === e.b.id);
      if (it) fn(it);
    });
  const use = (e: Entry) => {
    const units = e.b.ref ? CAT_BY[e.b.ref]?.units || 0 : 0;
    if (units) {
      const left = e.b.left ?? units;
      edit(e, (x) => {
        if (left > 1) x.left = left - 1;
        else {
          x.qty = Math.max(0, x.qty - 1);
          x.left = x.qty > 0 ? units : 0;
        }
      });
      ov.toast('Usata 1 unità di ' + nameOf(e.b) + '.');
      return;
    }
    if (e.b.qty <= 0) return;
    edit(e, (x) => (x.qty = Math.max(0, x.qty - 1)));
    ov.toast(nameOf(e.b) + ' usato.');
  };
  const add = (k: PocketKey, list: [string | null, number][], name = '') =>
    upd((x) => {
      for (const [ref, n] of list) {
        const same = ref ? x[k].find((y) => y.ref === ref) : null;
        if (same) same.qty += n;
        else x[k].push({ id: rid(), name, qty: n, ...(ref ? { ref } : {}), ...(ref && CAT_BY[ref]?.units ? { left: CAT_BY[ref].units } : {}) });
      }
    });
  const curCat = cur?.b.ref ? CAT_BY[cur.b.ref] : undefined;
  const ic = itemIcon(curCat);
  const units = curCat?.units || 0;

  return (
    <View style={pc.page}>
      <TutTarget id="bag-grid" style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <View style={st.head}>
          <Text style={[st.h, { color: c.ink }]}>Zaino</Text>
          <Pressable onPress={() => setWallet((v) => !v)} style={[st.money, wallet && { backgroundColor: ORO }]} accessibilityRole="button" accessibilityLabel={'Portafoglio: ' + t.money + ' Pokédollari'}>
            <Text style={[st.moneyT, wallet && { color: '#FFFFFF' }]}>{t.money.toLocaleString('it-IT') + ' ₽'}</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => setPick('bigPocket')} style={[st.addB, { borderColor: c.line }]} accessibilityRole="button">
            <Text style={[st.chipT, { color: c.ink }]}>+ Aggiungi</Text>
          </Pressable>
          <TextInput ref={search} value={q} onChangeText={setQ} placeholder="Cerca un oggetto  ( / )" placeholderTextColor={c.muted} style={[st.search, { backgroundColor: c.surface, borderColor: c.line, color: c.ink }]} accessibilityLabel="Cerca un oggetto" />
        </View>
        <View style={st.chips}>
          {[{ id: '', it: 'Tutto' }, ...cats].map((x) => {
            const on = cat === x.id;
            return (
              <Pressable key={x.id || 'all'} onPress={() => setCat(x.id)} style={[st.chip, on ? { backgroundColor: c.dark ? '#FFFFFF' : P.ink } : { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1.5 }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Text style={[st.chipT, { color: on ? (c.dark ? P.ink : '#FFFFFF') : c.ink }]}>{x.it}</Text>
              </Pressable>
            );
          })}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={st.grid}>
          {shown.map((e) => {
            const on = e.b.id === sel;
            const icon = itemIcon(e.b.ref ? CAT_BY[e.b.ref] : undefined);
            return (
              <View key={e.b.id} style={st.gCell}>
                <Pressable
                  onPress={() => {
                    setSel(e.b.id);
                    setWallet(false);
                    if (e.b.isNew) edit(e, (x) => delete x.isNew);
                  }}
                  style={[st.tile, { backgroundColor: c.surface }, on && { borderColor: ORO, borderWidth: 2.5 }, e.b.qty <= 0 && { opacity: 0.5 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={nameOf(e.b) + ', ' + e.b.qty}
                >
                  {icon ? <Image source={icon} style={{ width: 44, height: 44 }} contentFit="contain" /> : <Text style={[st.custom, { color: c.muted }]}>{nameOf(e.b).slice(0, 2).toUpperCase()}</Text>}
                  <Text style={[st.tileN, { color: c.ink }]} numberOfLines={2}>
                    {nameOf(e.b)}
                  </Text>
                  <Text style={[st.qty, { color: c.muted }]}>{'×' + e.b.qty}</Text>
                  {e.b.isNew ? (
                    <View style={st.new}>
                      <Text style={st.newT}>NUOVO</Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>
            );
          })}
          {!shown.length ? <Text style={[st.desc, { color: c.muted, padding: 10 }]}>{all.length ? 'Nessun oggetto con questo filtro.' : 'Lo zaino è vuoto: aggiungi un oggetto.'}</Text> : null}
        </ScrollView>
      </TutTarget>
      <PcCard style={{ width: 380, padding: 18, gap: 10 }}>
        {wallet || !cur ? (
          <>
            <Lab>PORTAFOGLIO</Lab>
            <Money />
            {!cur ? <Text style={[st.foot, { color: c.muted }]}>Scegli un oggetto per vederlo e usarlo.</Text> : null}
          </>
        ) : (
          <>
            <Lab>{(INV_CATS.find((x) => x.id === catOf(cur.b))?.it ?? 'Oggetto').toUpperCase()}</Lab>
            <View style={[st.big, { backgroundColor: c.bg }]}>{ic ? <Image source={ic} style={{ width: 96, height: 96 }} contentFit="contain" /> : <Text style={[st.custom, { color: c.muted, fontSize: 30 }]}>{nameOf(cur.b).slice(0, 2).toUpperCase()}</Text>}</View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={[st.name, { color: c.ink }]}>{nameOf(cur.b)}</Text>
              <Text style={[st.qtyB, { color: c.ink }]}>{'×' + cur.b.qty}</Text>
            </View>
            {curCat ? <Text style={[st.desc, { color: c.dark ? c.ink : P.body }]}>{curCat.fx}</Text> : null}
            {curCat?.price ? <Text style={[pc.mono, { color: c.muted }]}>{'PREZZO IN NEGOZIO ' + curCat.price + ' ₽'}</Text> : null}
            {units && cur.b.qty > 0 ? <Text style={[pc.mono, { color: c.muted }]}>{'UNITÀ NEL FLACONE APERTO ' + (cur.b.left ?? units) + ' / ' + units}</Text> : null}
            <View style={st.qRow}>
              <Text style={[st.qL, { color: c.ink }]}>Quantità</Text>
              <Stepper value={cur.b.qty} min={0} max={999} label="quantità" onChange={(v: number) => edit(cur, (x) => (x.qty = v))} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 'auto' }}>
              <Pressable disabled={cur.b.qty <= 0} onPress={() => use(cur)} style={[st.btn, { backgroundColor: cur.b.qty > 0 ? (c.dark ? '#FFFFFF' : P.ink) : c.line }]} accessibilityRole="button">
                <Text style={[st.btnT, { color: c.dark ? P.ink : '#FFFFFF' }]}>{units ? 'Usa 1 unità' : 'Usa'}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  upd((x) => void (x[cur.k] = x[cur.k].filter((y) => y.id !== cur.b.id)));
                  setSel(null);
                }}
                style={[st.btn2, { borderColor: c.line }]}
                accessibilityRole="button"
              >
                <Text style={[st.btn2T, { color: c.ink }]}>Togli dallo zaino</Text>
              </Pressable>
            </View>
            <Text style={[st.foot, { color: c.muted }]}>Fuori dalla lotta gli oggetti si usano senza conferma. In lotta: uno per round, al posto del cambio.</Text>
          </>
        )}
      </PcCard>
      <Picker
        visible={!!pick}
        pocket={pick ?? 'bigPocket'}
        onClose={() => setPick(null)}
        onPick={(list) => {
          add(pick ?? 'bigPocket', list.map(([x, n]) => [x.id, n]));
          setPick(null);
        }}
        onCustom={(name) => {
          add(pick ?? 'bigPocket', [[null, 1]], name);
          setPick(null);
        }}
      />
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  h: { fontFamily: F.display, fontSize: 22 },
  money: { height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: '#FFF6D0', justifyContent: 'center' },
  moneyT: { fontFamily: F.bodyBold, fontSize: 13, color: '#8A6400' },
  addB: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5, justifyContent: 'center' },
  search: { width: 260, height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5, fontFamily: F.body, fontSize: 13.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  gCell: { width: '20%', height: 142, padding: 5 },
  tile: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  tileN: { fontFamily: F.bodyBold, fontSize: 13, textAlign: 'center', lineHeight: 16 },
  qty: { position: 'absolute', top: 8, right: 10, fontFamily: F.monoBold, fontSize: 11 },
  new: { position: 'absolute', top: 8, left: 8, height: 16, paddingHorizontal: 5, borderRadius: 8, backgroundColor: P.red, justifyContent: 'center' },
  newT: { fontFamily: F.monoBold, fontSize: 8, color: '#FFFFFF' },
  custom: { fontFamily: F.display, fontSize: 18 },
  big: { height: 150, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontFamily: F.display, fontSize: 24 },
  qtyB: { fontFamily: F.monoBold, fontSize: 12 },
  desc: { fontFamily: F.body, fontSize: 13.5, lineHeight: 20 },
  qRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qL: { fontFamily: F.bodyBold, fontSize: 14 },
  btn: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 14 },
  btn2: { flex: 1, height: 46, borderRadius: 23, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  btn2T: { fontFamily: F.bodyBold, fontSize: 14 },
  foot: { fontFamily: F.body, fontSize: 12, lineHeight: 17.5 },
});
