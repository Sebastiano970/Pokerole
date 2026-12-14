// PC · giocatore · Box (bozza PCG4): squadra in alto, il Box sotto, il Pokémon scelto a destra.
// Spostare tra Squadra e Box non chiede conferma (stessa logica dell'app Box del telefono).
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../../ui/scroll';
import { useColors, useMySheets, useSheetActions, useTrainer } from '../../../state/store';
import { useNav } from '../../../state/nav';
import { useOverlay } from '../../../ui/overlay';
import { Image } from '../../../ui/Img';
import { ART, SPRITES } from '../../../data/images';
import { spByKey } from '../../../core/db';
import { typeColor } from '../../../core/constants';
import { BOX_SIZE, TEAM_MAX, boxLayout, boxName, firstFree, type Place } from '../../../core/box';
import type { Sheet } from '../../../core/types';
import { F, mix } from '../../../ui/theme';
import { Lab, P, PcCard, pc } from './pcTheme';
import { artOf, thumbOf } from '../../../ui/shiny';

function Cell({ s, on, h, img, onPress, label, dots }: { s: Sheet | null; on: boolean; h: number; img: number; onPress: () => void; label: string; dots?: boolean }) {
  const c = useColors();
  const si = s ? spByKey[s.sk] : null;
  return (
    <Pressable
      onPress={onPress}
      style={(ps) => [
        st.cell,
        { height: h, backgroundColor: on ? (c.dark ? '#123445' : '#EAF7FC') : s ? (c.dark ? c.bg : P.soft) : (ps as { hovered?: boolean }).hovered ? c.bg : 'transparent' },
        on ? { borderColor: P.cyan, borderWidth: 2.5 } : !s ? { borderColor: c.dark ? c.line : '#E3ECF0', borderWidth: 1.5 } : null,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
    >
      {s ? (
        <>
          <Image source={thumbOf(si, s.sh)} style={{ width: img, height: img }} contentFit="contain" />
          <Text style={[st.cellN, { color: c.ink, fontSize: img > 64 ? 13 : 12 }]} numberOfLines={1}>
            {s.name || s.species}
          </Text>
          {dots ? (
            <View style={st.typesDots}>
              {s.types.map((x) => (
                <View key={x} style={[st.tDot, { backgroundColor: typeColor(x) }]} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </Pressable>
  );
}

export function PcBox() {
  const c = useColors();
  const nav = useNav();
  const ov = useOverlay();
  const { t, upd } = useTrainer();
  const mine = useMySheets();
  const { updateSheet } = useSheetActions();
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const team = useMemo(() => mine.filter((s) => s.team && !s.wild).slice(0, TEAM_MAX), [mine]);
  const L = useMemo(() => boxLayout(mine, t.boxes?.length ?? 1), [mine, t.boxes]);
  const nBox = L.boxes.length;
  const b = Math.min(cur, nBox - 1);
  const byId = useMemo(() => Object.fromEntries(mine.map((s) => [s.id, s])), [mine]);
  const selS = sel ? byId[sel] ?? null : null;
  const used = L.boxes[b].filter(Boolean).length;

  const putAt = (id: string, p: Place) => {
    updateSheet(id, (x) => {
      x.team = false;
      x.box = p.box;
      x.slot = p.slot;
    });
    setCur(p.box);
  };
  // nel Box aperto; se è pieno nel primo posto libero degli altri; se sono tutti pieni ne apre uno nuovo
  const toBox = (id: string) => {
    const k = L.boxes[b].indexOf(null);
    if (k >= 0) return putAt(id, { box: b, slot: k });
    const p = firstFree(L.boxes, b);
    if (p) {
      ov.toast(boxName(t.boxes, b) + ' è pieno: ' + (byId[id]?.name || 'il Pokémon') + ' va nel ' + boxName(t.boxes, p.box) + '.');
      return putAt(id, p);
    }
    upd((x) => {
      const names = (x.boxes ?? []).slice();
      while (names.length < nBox) names.push('');
      names.push('');
      x.boxes = names;
    });
    ov.toast('Tutti i Box sono pieni: ne ho aperto uno nuovo.');
    putAt(id, { box: nBox, slot: 0 });
  };
  const toTeam = (id: string) => {
    if (team.length >= TEAM_MAX) return ov.toast('La squadra è piena: metti prima un Pokémon nel Box.');
    updateSheet(id, (x) => (x.team = true));
  };
  const tapSlot = (k: number) => {
    const id = L.boxes[b][k];
    if (id) return setSel((v) => (v === id ? null : id));
    // posto vuoto con un Pokémon scelto: lo sposta lì
    if (selS) putAt(selS.id, { box: b, slot: k });
  };
  const si = selS ? spByKey[selS.sk] : null;
  const tc = selS ? typeColor(selS.types[0]) : P.cyan;
  const where = selS ? (selS.team ? 'In squadra' : boxName(t.boxes, L.at[selS.id]?.box ?? 0) + ' · posto ' + ((L.at[selS.id]?.slot ?? 0) + 1)) : '';

  return (
    <View style={pc.page}>
      <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
        <PcCard>
          <View style={st.head}>
            <Text style={[st.h, { color: c.ink }]}>Squadra</Text>
            <Text style={[pc.mono, { color: c.muted }]}>{team.length + ' / ' + TEAM_MAX + ' · SCEGLI E USA I PULSANTI'}</Text>
          </View>
          <View style={st.row6}>
            {Array.from({ length: TEAM_MAX }, (_, i) => {
              const s = team[i] ?? null;
              return (
                <View key={i} style={{ flex: 1 }}>
                  <Cell dots s={s} on={!!s && s.id === sel} h={130} img={72} onPress={() => (s ? setSel((v) => (v === s.id ? null : s.id)) : selS && !selS.team ? toTeam(selS.id) : undefined)} label={s ? (s.name || s.species) + ', in squadra' : 'Posto libero in squadra'} />
                </View>
              );
            })}
          </View>
        </PcCard>
        <PcCard style={{ flex: 1, minHeight: 0 }}>
          <View style={st.head}>
            {nBox > 1 ? (
              <Pressable onPress={() => setCur((b - 1 + nBox) % nBox)} style={[st.arrow, { backgroundColor: c.bg }]} accessibilityRole="button" accessibilityLabel="Box precedente">
                <Text style={[st.arrowT, { color: c.ink }]}>‹</Text>
              </Pressable>
            ) : null}
            <Text style={[st.h, { color: c.ink, flex: 1 }]}>{boxName(t.boxes, b)}</Text>
            <Text style={[pc.mono, { color: c.muted }]}>{used + ' / ' + BOX_SIZE + (nBox > 1 ? ' · ' + (b + 1) + ' DI ' + nBox : '')}</Text>
            {nBox > 1 ? (
              <Pressable onPress={() => setCur((b + 1) % nBox)} style={[st.arrow, { backgroundColor: c.bg }]} accessibilityRole="button" accessibilityLabel="Box successivo">
                <Text style={[st.arrowT, { color: c.ink }]}>›</Text>
              </Pressable>
            ) : null}
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={st.grid}>
            {L.boxes[b].map((id, k) => {
              const s = id ? byId[id] ?? null : null;
              return (
                <View key={k} style={st.gCell}>
                  <Cell s={s} on={!!s && s.id === sel} h={110} img={64} onPress={() => tapSlot(k)} label={s ? (s.name || s.species) + ', posto ' + (k + 1) : 'Posto ' + (k + 1) + ' libero' + (selS ? ': sposta qui ' + (selS.name || selS.species) : '')} />
                </View>
              );
            })}
          </ScrollView>
        </PcCard>
      </View>
      <PcCard style={{ width: 340, gap: 10 }}>
        <Lab>SELEZIONATO</Lab>
        {selS ? (
          <>
            <View style={[st.big, { backgroundColor: mix(tc, c.surface, 0.8) }]}>
              <Image source={artOf(si, selS.sh)} style={{ width: 120, height: 120 }} contentFit="contain" />
            </View>
            <Text style={[st.selN, { color: c.ink }]}>{selS.name || selS.species}</Text>
            <Text style={[st.selS, { color: c.muted }]}>{where}</Text>
            <Pressable onPress={() => (selS.team ? toBox(selS.id) : toTeam(selS.id))} style={[st.btn, { backgroundColor: c.dark ? '#FFFFFF' : P.ink }]} accessibilityRole="button">
              <Text style={[st.btnT, { color: c.dark ? P.ink : '#FFFFFF' }]}>{selS.team ? 'Metti nel Box' : 'Metti in squadra'}</Text>
            </Pressable>
            <Pressable onPress={() => nav.push({ name: 'sheet', id: selS.id }, 'fade')} style={[st.btn2, { borderColor: c.line }]} accessibilityRole="button">
              <Text style={[st.btn2T, { color: c.ink }]}>Apri la scheda</Text>
            </Pressable>
          </>
        ) : (
          <Text style={[st.selS, { color: c.muted }]}>Scegli un Pokémon dalla squadra o dal Box.</Text>
        )}
        <View style={[st.note, { backgroundColor: c.bg }]}>
          <Text style={[st.noteT, { color: c.muted }]}>
            Spostare tra Squadra e Box non chiede conferma. In lotta il cambio si fa da Incontri, una volta per round.
          </Text>
        </View>
      </PcCard>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  h: { fontFamily: F.display, fontSize: 20 },
  row6: { flexDirection: 'row', gap: 10 },
  cell: { borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 3 },
  cellN: { fontFamily: F.bodyBold, maxWidth: '92%' },
  typesDots: { flexDirection: 'row', justifyContent: 'center', gap: 3 },
  tDot: { width: 9, height: 9, borderRadius: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  gCell: { width: '16.666%', padding: 5 },
  arrow: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  arrowT: { fontFamily: F.bodyBold, fontSize: 18, marginTop: -2 },
  big: { height: 150, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  selN: { fontFamily: F.display, fontSize: 24 },
  selS: { fontFamily: F.body, fontSize: 13 },
  btn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 14 },
  btn2: { height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  btn2T: { fontFamily: F.bodyBold, fontSize: 13.5 },
  note: { marginTop: 'auto', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  noteT: { fontFamily: F.body, fontSize: 12, lineHeight: 17.5 },
});
