// Zaino dell'allenatore a icone: tasca piccola (si usa in battaglia) e tasca grande, con il catalogo degli oggetti del manuale
import { moveMoney, parseAmount } from '../../core/inventory';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from '../../ui/Img';
import { useSettings, useTrainer } from '../../state/store';
import type { BagItem, Trainer } from '../../core/trainer';
import { CAT_BY, type CatItem, INV_CATS, searchCatalog, usableInBattle } from '../../core/inventory';
import { rid } from '../../core/rules';
import { ITEM_IMG } from '../../data/images';
import { TITEM_IMG } from '../../data/trainerItemImages';
import { BottomSheet } from '../../ui/overlay';
import { Btn, Input, Muted, Stepper, useAccent } from '../../ui/kit';
import { IconPlus, IconSearch } from '../../ui/icons';
import { F } from '../../ui/theme';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { inkOn } from '../../ui/components/accent';
import { CondChip } from '../sheet/CondChip';

export type PocketKey = 'smallPocket' | 'bigPocket';

export function itemIcon(c?: CatItem): number | undefined {
  if (!c) return undefined;
  return c.held ? ITEM_IMG[c.id] : TITEM_IMG[c.img];
}
const nameOf = (b: BagItem) => (b.ref && CAT_BY[b.ref] ? CAT_BY[b.ref].it : b.name || 'Oggetto');

const TILE: Record<string, string> = { pozioni: '#E6F4FB', stato: '#F3E3F2', bacche: '#FDEBDD', erbe: '#E6F4DF', revive: '#FFF6CC', ball: '#FDE4E7', viaggio: '#EEF0E6', trasporti: '#E0EDFA', protezione: '#EEE8FD', bevande: '#E3F4FA', dolci: '#F8E6EF', cibo: '#F7EED6', vitamine: '#E6F4DF' };

/** riga della bozza Z1: icona su tessera colorata, nome, «NUOVO · DAGLI AVVISI», effetto, unità del flacone, − quantità + */
function Tile({ b, onPress, onStep, last }: { b: BagItem; onPress: () => void; onStep: (d: number) => void; last?: boolean }) {
  const { c } = useSettings();
  const cat = b.ref ? CAT_BY[b.ref] : undefined;
  const ic = itemIcon(cat);
  const units = cat?.units || 0;
  const left = b.left ?? units;
  return (
    <View style={[st.irow, { borderBottomColor: c.dark ? c.line : '#E3EDF2', borderBottomWidth: last ? 0 : 1 }]}>
      <Pressable onPress={onPress} style={({ pressed }) => [st.iMain, { opacity: pressed ? 0.6 : 1 }]} accessibilityRole="button" accessibilityLabel={nameOf(b) + ', ' + b.qty + ': dettagli'}>
        <View style={[st.iconBox, { backgroundColor: c.dark ? c.soft : (cat && TILE[cat.cat]) || '#EEF5F8' }]}>
          {ic ? <Image source={ic} style={st.icon} contentFit="contain" /> : <Text style={[st.custom, { color: c.muted }]}>{nameOf(b).slice(0, 2).toUpperCase()}</Text>}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[st.tileT, { color: c.ink }]} numberOfLines={1}>{nameOf(b)}</Text>
          {b.isNew ? (
            <View style={st.newTag}>
              <Text style={st.newT}>NUOVO · DAGLI AVVISI</Text>
            </View>
          ) : null}
          <Text style={[st.tileS, { color: c.muted }]} numberOfLines={1}>{cat?.fx || 'Oggetto personalizzato'}</Text>
          {units && units <= 14 && b.qty > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
                {Array.from({ length: units }, (_, u) => (
                  <View key={u} style={[st.useg, { backgroundColor: u < left ? '#0B6F8F' : c.dark ? c.line : '#E3EDF2' }]} />
                ))}
              </View>
              <Text style={[st.utxt, { color: c.muted }]}>{left + '/' + units}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={st.stp}>
        <Pressable onPress={() => onStep(-1)} disabled={b.qty <= 0} style={[st.stB, { backgroundColor: c.dark ? c.soft : '#EEF5F8', opacity: b.qty <= 0 ? 0.4 : 1 }]} accessibilityLabel={'Uno in meno: ' + nameOf(b)}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.4} strokeLinecap="round"><Path d="M6 12h12" /></Svg>
        </Pressable>
        <Text style={[st.qtyV, { color: c.ink }]}>{b.qty}</Text>
        <Pressable onPress={() => onStep(1)} style={[st.stB, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]} accessibilityLabel={'Uno in più: ' + nameOf(b)}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.4} strokeLinecap="round"><Path d="M12 6v12M6 12h12" /></Svg>
        </Pressable>
      </View>
    </View>
  );
}

/** portafoglio: importo libero da togliere o aggiungere (scorciatoie 50 · 100 · 500 · 1.000); il saldo non va sotto zero */
export function Money() {
  const { t, upd } = useTrainer();
  const [amt, setAmt] = useState('');
  const [last, setLast] = useState<number | null>(null);
  const n = parseAmount(amt);
  const tooMuch = n > t.money;
  const apply = (sign: 1 | -1) => {
    const r = moveMoney(t.money, n, sign);
    if (!r.ok) return;
    upd((x) => (x.money = r.money));
    setLast(sign * n);
    setAmt('');
  };
  return (
    // portafoglio scuro di giorno e di notte (di notte un po' più chiaro dello sfondo, con il bordo)
    <View style={st.wallet}>
      <LinearGradient colors={['#13202A', '#1D3240']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {Array.from({ length: 90 }, (_, k) => (
          <View key={k} style={[st.wLine, { top: k * 3 }]} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Text style={st.wKB}>PORTAFOGLIO · POKÉDOLLARI</Text>
          <Text style={st.wV}>
            {t.money.toLocaleString('it-IT')}
            <Text style={{ fontSize: 15 }}> ₽</Text>
          </Text>
        </View>
        {last != null ? (
          <View style={[st.last, { backgroundColor: last > 0 ? '#2E9E62' : '#D93A4A' }]}>
            <Text style={st.lastT}>{(last > 0 ? '+' : '−') + Math.abs(last).toLocaleString('it-IT') + ' ₽'}</Text>
          </View>
        ) : null}
      </View>
      <View style={[st.wIn, { borderColor: tooMuch ? '#FF8A93' : 'transparent' }]}>
        <Text style={st.wKB}>IMPORTO</Text>
        <TextInput
          value={amt}
          onChangeText={(v) => setAmt(v.replace(/[^0-9]/g, '').slice(0, 8))}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor="#5B7584"
          style={st.wInT}
          accessibilityLabel="Importo da togliere o aggiungere"
        />
        <Text style={[st.wK, { color: '#7FB6C9', fontSize: 15 }]}>₽</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[50, 100, 500, 1000].map((q) => (
          <Pressable key={q} onPress={() => setAmt(String(q))} style={[st.wQ, { backgroundColor: n === q ? '#1BA6CF' : 'rgba(255,255,255,0.1)' }]} accessibilityRole="button">
            <Text style={st.wQT}>{q.toLocaleString('it-IT')}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={() => apply(-1)} disabled={!n || tooMuch} style={[st.wB, { backgroundColor: '#2B4352', opacity: n && !tooMuch ? 1 : 0.45 }]} accessibilityRole="button">
          <Text style={st.wBT}>− Togli</Text>
        </Pressable>
        <Pressable onPress={() => apply(1)} disabled={!n} style={[st.wB, st.wAdd, { opacity: n ? 1 : 0.45 }]} accessibilityRole="button">
          <Text style={st.wBT}>+ Aggiungi</Text>
        </Pressable>
      </View>
      {tooMuch ? <Text style={[st.wK, { color: '#FFB3B3', fontSize: 12, fontFamily: F.body }]}>{'Non hai abbastanza Pokédollari: puoi togliere al massimo ' + t.money.toLocaleString('it-IT') + ' ₽.'}</Text> : null}
    </View>
  );
}

/** catalogo: cerca e aggiungi (senza onCustom niente oggetti personalizzati: per le ricompense del Master) */
export function Picker({ visible, onClose, onPick, onCustom, pocket }: {
  visible: boolean;
  onClose: () => void;
  /** oggetti scelti, con la quantità di ognuno */
  onPick: (list: [CatItem, number][]) => void;
  onCustom?: (name: string) => void;
  pocket: PocketKey;
}) {
  const { c } = useSettings();
  const tint = useAccent();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(pocket === 'smallPocket' ? 'pozioni' : 'viaggio');
  const list = useMemo(() => searchCatalog(q, q ? '' : cat), [q, cat]);
  // scelta multipla: id -> quantità
  const [sel, setSel] = useState<Record<string, number>>({});
  const nSel = Object.values(sel).reduce((a, b) => a + b, 0);
  const kinds = Object.keys(sel).length;
  // ogni volta che si riapre, la ricerca e la scelta ripartono vuote
  useEffect(() => {
    if (visible) {
      setQ('');
      setSel({});
    }
  }, [visible]);
  const confirm = () => onPick(Object.entries(sel).filter(([id]) => CAT_BY[id]).map(([id, n]) => [CAT_BY[id], n]));
  const bump = (id: string, d: number) =>
    setSel((x) => {
      const n = (x[id] || 0) + d;
      const y = { ...x };
      if (n > 0) y[id] = Math.min(99, n);
      else delete y[id];
      return y;
    });
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={pocket === 'smallPocket' ? 'Tasca piccola' : 'Tasca grande'}
      right={<Btn small kind="primary" label={kinds ? 'Aggiungi ' + nSel : 'Aggiungi'} disabled={!kinds} onPress={confirm} />}
    >
      <Muted style={{ marginBottom: 8 }}>Tocca gli oggetti da mettere nello zaino, anche più di uno, poi «Aggiungi».</Muted>
      <View style={[st.search, { backgroundColor: c.soft }]}>
        <IconSearch color={c.muted} size={16} />
        <TextInput value={q} onChangeText={setQ} placeholder="Cerca un oggetto" placeholderTextColor={c.muted} style={[st.searchIn, { color: c.ink }]} />
      </View>
      {!q ? (
        <View style={[st.cats]}>
          {INV_CATS.map((k) => (
            <CondChip key={k.id} label={k.it} bg={tint} fg="#fff" on={cat === k.id} onPress={() => setCat(k.id)} />
          ))}
        </View>
      ) : null}
      <View style={st.grid}>
        {list.map((x) => {
          const ic = itemIcon(x);
          const n = sel[x.id] || 0;
          return (
            <Pressable
              key={x.id}
              onPress={() => (n ? bump(x.id, -n) : bump(x.id, 1))}
              style={({ pressed }) => [st.pick, { backgroundColor: pressed ? c.line : c.soft, borderColor: n ? tint : 'transparent' }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!n }}
              accessibilityLabel={'Aggiungi ' + x.it}
            >
              <View>
                {ic ? <Image source={ic} style={st.icon} contentFit="contain" /> : null}
                {n ? (
                  <View style={[st.qty, { backgroundColor: tint }]}>
                    <Text style={[st.qtyT, { color: inkOn(tint) }]}>{n}</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.pickT, { color: c.ink }]} numberOfLines={1}>{x.it}</Text>
                <Text style={[st.pickS, { color: c.muted }]} numberOfLines={2}>{x.fx}</Text>
                {x.price ? <Text style={[st.pickS, { color: c.muted }]}>{x.price} ₽</Text> : null}
              </View>
              {n ? (
                <View style={st.mini}>
                  <Pressable onPress={() => bump(x.id, -1)} hitSlop={6} style={[st.miniB, { backgroundColor: c.surface }]} accessibilityLabel={'Uno in meno: ' + x.it}>
                    <Text style={[st.miniT, { color: c.ink }]}>−</Text>
                  </Pressable>
                  <Pressable onPress={() => bump(x.id, 1)} hitSlop={6} style={[st.miniB, { backgroundColor: c.surface }]} accessibilityLabel={'Uno in più: ' + x.it}>
                    <Text style={[st.miniT, { color: c.ink }]}>+</Text>
                  </Pressable>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {!list.length ? <Muted>Nessun oggetto trovato.</Muted> : null}
      </View>
      {q && onCustom ? <Btn small label={'Aggiungi «' + q + '» come oggetto personalizzato'} onPress={() => onCustom(q)} style={{ marginTop: 10, alignSelf: 'flex-start' }} /> : null}
    </BottomSheet>
  );
}

/** dettaglio di un oggetto nello zaino */
export function Detail({ b, pocket, onClose }: { b: BagItem | null; pocket: PocketKey; onClose: () => void }) {
  const { c } = useSettings();
  const tint = useAccent();
  const { upd } = useTrainer();
  if (!b) return null;
  const cat = b.ref ? CAT_BY[b.ref] : undefined;
  const ic = itemIcon(cat);
  const other: PocketKey = pocket === 'smallPocket' ? 'bigPocket' : 'smallPocket';
  const edit = (fn: (x: BagItem, t: Trainer) => void) =>
    upd((t) => {
      const it = t[pocket].find((x) => x.id === b.id);
      if (it) fn(it, t);
    });
  const units = cat?.units || 0;
  const left = b.left ?? units;
  return (
    <BottomSheet visible={!!b} onClose={onClose} title={nameOf(b)}>
      <View style={st.detHead}>
        <View style={[st.detIcon, { backgroundColor: c.soft }]}>
          {ic ? <Image source={ic} style={{ width: 60, height: 60 }} contentFit="contain" /> : <Text style={[st.custom, { color: c.muted, fontSize: 22 }]}>{nameOf(b).slice(0, 2).toUpperCase()}</Text>}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          {cat ? <Text style={[st.detS, { color: c.muted }]}>{cat.en}{cat.price ? ' · ' + cat.price + ' ₽' : ''}</Text> : null}
          {cat ? <Text style={[st.detFx, { color: c.ink }]}>{cat.fx}</Text> : (
            <Input value={b.name} onChangeText={(v) => edit((x) => (x.name = v))} placeholder="Nome dell'oggetto" />
          )}
        </View>
      </View>
      <View style={[st.row, { marginTop: 14 }]}>
        <Text style={[st.rowL, { color: c.ink }]}>Quantità</Text>
        <Stepper value={b.qty} min={0} max={999} label="quantità" onChange={(v) => edit((x) => (x.qty = v))} />
      </View>
      {units && b.qty > 0 ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          <Text style={[st.rowL, { color: c.ink }]}>Unità rimaste nel flacone aperto: {left} / {units}</Text>
          <View style={st.units}>
            {Array.from({ length: units }, (_, u) => (
              <Pressable
                key={u}
                onPress={() => edit((x) => (x.left = (x.left ?? units) === u + 1 ? u : u + 1))}
                style={[st.unit, { borderColor: tint, backgroundColor: u < left ? tint : 'transparent' }]}
                accessibilityLabel={'Unità rimaste ' + (u + 1)}
              />
            ))}
          </View>
          <View style={st.row}>
            <Btn small label="Usa 1 unità" disabled={left <= 0} onPress={() => edit((x) => (x.left = Math.max(0, (x.left ?? units) - 1)))} />
            {left === 0 ? (
              <Btn small kind="primary" label="Apri un nuovo flacone" onPress={() => edit((x) => ((x.qty = Math.max(0, x.qty - 1)), (x.left = x.qty > 0 ? units : 0)))} />
            ) : null}
          </View>
          <Muted>Ogni unità cura 1 danno (2 unità per un danno Letale).</Muted>
        </View>
      ) : null}
      <View style={[st.row, { marginTop: 16, flexWrap: 'wrap' }]}>
        <Btn
          small
          label={other === 'smallPocket' ? 'Sposta nella tasca piccola' : 'Sposta nella tasca grande'}
          onPress={() => {
            upd((t) => {
              const i = t[pocket].findIndex((x) => x.id === b.id);
              if (i < 0) return;
              const [it] = t[pocket].splice(i, 1);
              t[other].push(it);
            });
            onClose();
          }}
        />
        <Btn
          small
          kind="danger"
          label="Togli dallo zaino"
          onPress={() => {
            upd((t) => (t[pocket] = t[pocket].filter((x) => x.id !== b.id)));
            onClose();
          }}
        />
      </View>
    </BottomSheet>
  );
}

/** le due tasche come schede (bozza Z1): quella scelta è scura con l'icona colorata */
function PocketTabs({ cur, set, counts }: { cur: PocketKey; set: (k: PocketKey) => void; counts: Record<PocketKey, number> }) {
  const { c } = useSettings();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="tablist">
      {([['smallPocket', 'Tasca piccola', 'In battaglia'], ['bigPocket', 'Tasca grande', 'Viaggio e campo']] as [PocketKey, string, string][]).map(([k, n, sub]) => {
        const on = cur === k;
        const fg = on ? '#FFFFFF' : c.ink;
        return (
          <Pressable key={k} onPress={() => set(k)} style={[st.pocket, on ? st.pocketOn : { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <View style={[st.pIc, { backgroundColor: on ? (k === 'smallPocket' ? '#D8402B' : '#FFB800') : c.dark ? c.soft : '#EEF5F8' }]}>
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={on ? '#FFFFFF' : c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d={k === 'smallPocket' ? 'M13.5 2L5 13.2h5L9 22l8.5-11.2h-5z' : 'M6 8h12v12H6z M9 8V5h6v3 M6 13h12'} />
              </Svg>
            </View>
            <View style={{ minWidth: 0, gap: 3, flexShrink: 1 }}>
              <Text style={[st.pN, { color: fg }]} numberOfLines={1}>{n}</Text>
              <Text style={[st.pS, { color: fg }]} numberOfLines={1}>{sub}</Text>
              <View style={[st.pC, { backgroundColor: on ? 'rgba(255,255,255,0.14)' : c.dark ? c.soft : '#EEF5F8' }]}>
                <Text style={[st.pCT, { color: fg }]}>{counts[k] + (counts[k] === 1 ? ' OGGETTO' : ' OGGETTI')}</Text>
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Pocket({ k }: { k: PocketKey }) {
  const { c } = useSettings();
  const { t, upd } = useTrainer();
  const [pick, setPick] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const items = t[k];
  const selected = items.find((x) => x.id === sel) || null;
  const add = (list: [string | null, number][], name = '') =>
    upd((x) => {
      for (const [ref, n] of list) {
        const same = ref ? x[k].find((y) => y.ref === ref) : null;
        if (same) same.qty += n;
        else x[k].push({ id: rid(), name, qty: n, ...(ref ? { ref } : {}), ...(ref && CAT_BY[ref]?.units ? { left: CAT_BY[ref].units } : {}) });
      }
    });
  return (
    <View style={[st.list, { backgroundColor: c.surface }]}>
      {items.map((b, n) => (
        <Tile
          key={b.id}
          b={b}
          last={n === items.length - 1}
          onPress={() => {
            setSel(b.id);
            if (b.isNew) upd((x) => { const it = x[k].find((y) => y.id === b.id); if (it) delete it.isNew; });
          }}
          onStep={(d) => upd((x) => { const it = x[k].find((y) => y.id === b.id); if (it) { it.qty = Math.max(0, it.qty + d); delete it.isNew; } })}
        />
      ))}
      {!items.length ? <Text style={[st.empty, { color: c.muted }]}>Questa tasca è vuota.</Text> : null}
      <Pressable onPress={() => setPick(true)} style={({ pressed }) => [st.addRow, { borderColor: c.dark ? c.line : '#B7C9D3', backgroundColor: pressed ? c.soft : 'transparent' }]} accessibilityLabel={k === 'smallPocket' ? 'Aggiungi alla tasca piccola' : 'Aggiungi alla tasca grande'}>
        <IconPlus color={c.ink} size={18} />
        <Text style={[st.tileT, { color: c.ink }]}>Aggiungi un oggetto</Text>
      </Pressable>
      <Picker
        visible={pick}
        pocket={k}
        onClose={() => setPick(false)}
        onPick={(list) => {
          add(list.map(([x, n]) => [x.id, n]));
          setPick(false);
        }}
        onCustom={(name) => {
          add([[null, 1]], name);
          setPick(false);
        }}
      />
      <Detail b={selected} pocket={k} onClose={() => setSel(null)} />
    </View>
  );
}

export function Inventory() {
  const { t, upd } = useTrainer();
  const [cur, setCur] = useState<PocketKey>('smallPocket');
  // un oggetto da battaglia finito nella tasca grande: lo segnaliamo, con «Sposta»
  const mis = t.bigPocket.filter((b) => b.ref && CAT_BY[b.ref] && usableInBattle(CAT_BY[b.ref]));
  const sum = (l: BagItem[]) => l.reduce((n, x) => n + x.qty, 0);
  return (
    <View style={{ gap: 12 }}>
      <Money />
      <PocketTabs cur={cur} set={setCur} counts={{ smallPocket: sum(t.smallPocket), bigPocket: sum(t.bigPocket) }} />
      {cur === 'bigPocket' && mis.length ? (
        <View style={st.mis}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#B07A00" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M12 3l9.5 17h-19z M12 10v4 M12 17.2v.3" /></Svg>
          <Text style={st.misT}>{mis.length === 1 ? nameOf(mis[0]) + ' si usa in battaglia: spostala nella tasca piccola per usarla in lotta.' : mis.length + ' oggetti si usano in battaglia: spostali nella tasca piccola per usarli in lotta.'}</Text>
          <Pressable
            onPress={() =>
              upd((x) => {
                const ids = new Set(mis.map((b) => b.id));
                x.smallPocket.push(...x.bigPocket.filter((b) => ids.has(b.id)));
                x.bigPocket = x.bigPocket.filter((b) => !ids.has(b.id));
              })
            }
            style={st.misB}
            accessibilityRole="button"
          >
            <Text style={st.misBT}>Sposta</Text>
          </Pressable>
        </View>
      ) : null}
      <Pocket key={cur} k={cur} />
    </View>
  );
}

const st = StyleSheet.create({
  newTag: { alignSelf: 'flex-start', height: 18, paddingHorizontal: 7, borderRadius: 9, backgroundColor: '#E0F3FA', justifyContent: 'center' },
  newT: { fontFamily: F.monoBold, fontSize: 9, letterSpacing: 0.4, color: '#0B6F8F' },
  useg: { flex: 1, height: 5, borderRadius: 3 },
  utxt: { fontFamily: F.mono, fontSize: 9.5 },
  wLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.04)' },
  wKB: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1.2, color: '#7FB6C9' },
  wAdd: { backgroundColor: '#1BA6CF', shadowColor: '#1BA6CF', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  last: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  lastT: { fontFamily: F.monoBold, fontSize: 11.5, color: '#FFFFFF' },
  pocket: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 22 },
  pocketOn: { backgroundColor: '#13202A', shadowColor: '#13202A', shadowOpacity: 0.2, shadowRadius: 11, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  pIc: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pN: { fontFamily: F.bodyBold, fontSize: 14.5 },
  pS: { fontFamily: F.body, fontSize: 11.5, opacity: 0.75 },
  pC: { alignSelf: 'flex-start', height: 20, paddingHorizontal: 8, borderRadius: 10, justifyContent: 'center' },
  pCT: { fontFamily: F.monoBold, fontSize: 10 },
  list: { borderRadius: 22, paddingTop: 6, paddingHorizontal: 14, paddingBottom: 14 },
  empty: { textAlign: 'center', fontFamily: F.body, fontSize: 13.5, paddingTop: 22, paddingBottom: 10 },
  mis: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, backgroundColor: '#FFF2CF' },
  misT: { flex: 1, fontFamily: F.body, fontSize: 13, lineHeight: 18, color: '#5C4100' },
  misB: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#B07A00', justifyContent: 'center' },
  misBT: { fontFamily: F.bodyBold, fontSize: 12.5, color: '#FFFFFF' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '23%', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', gap: 4 },
  irow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1 },
  iMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 24, borderWidth: 1.5, borderStyle: 'dashed', marginTop: 12 },
  iconBox: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 40, height: 40 },
  tileS: { fontFamily: F.body, fontSize: 12 },
  stp: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stB: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  stBig: { width: 44, height: 44, borderRadius: 22 },
  stT: { fontFamily: F.bodyBold, fontSize: 18, lineHeight: 20 },
  qtyV: { fontFamily: F.display, fontSize: 18, minWidth: 22, textAlign: 'center' },
  money: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 24, padding: 16, marginBottom: 24 },
  wallet: { borderRadius: 24, padding: 14, gap: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#2B4352' },
  wK: { fontFamily: F.mono, fontSize: 10.5 },
  wV: { fontFamily: F.monoBold, fontSize: 32, lineHeight: 36, color: '#BFF0FF' },
  wIn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 50, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1.5 },
  wInT: { flex: 1, minWidth: 0, width: 10, fontFamily: F.monoBold, fontSize: 22, color: '#FFFFFF', padding: 0, textAlign: 'right', backgroundColor: 'transparent' },
  wQ: { flex: 1, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  wQT: { fontFamily: F.monoBold, fontSize: 11.5, color: '#FFFFFF' },
  wB: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  wBT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  moneyV: { fontFamily: F.displayBold, fontSize: 28, lineHeight: 34 },
  custom: { fontFamily: F.display, fontSize: 16 },
  qty: { position: 'absolute', right: -6, top: -4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  qtyT: { fontFamily: F.bodyBold, fontSize: 11.5, color: '#fff' },
  tileT: { fontFamily: F.bodyBold, fontSize: 14.5 },
  unitsBar: { width: '60%', height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12, height: 46 },
  searchIn: { flex: 1, fontFamily: F.body, fontSize: 16 },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  grid: { gap: 6, marginTop: 12 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 8, borderWidth: 2 },
  mini: { flexDirection: 'row', gap: 6 },
  miniB: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  miniT: { fontFamily: F.bodyBold, fontSize: 18, marginTop: -2 },
  pickT: { fontFamily: F.bodyBold, fontSize: 15 },
  pickS: { fontFamily: F.body, fontSize: 12.5, lineHeight: 16 },
  detHead: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  detIcon: { width: 84, height: 84, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  detS: { fontFamily: F.body, fontSize: 13 },
  detFx: { fontFamily: F.bodySemi, fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowL: { fontFamily: F.bodySemi, fontSize: 15, flex: 1 },
  units: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  unit: { width: 22, height: 22, borderRadius: 6, borderWidth: 2 },
});
