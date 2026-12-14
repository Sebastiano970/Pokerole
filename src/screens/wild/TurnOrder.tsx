// Ordine dei turni (Master): scegli chi combatte e tira l'iniziativa per tutti.
// I Pokémon dei giocatori si aggiungono a mano col totale che ti dicono.
// Partita la lotta, i turni si scorrono nella finestra che resta sopra a tutte le pagine (TurnWindow).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { impact, ImpactStyle } from '../../ui/haptics';
import { Image } from '../../ui/Img';
import { useEncounters, useMySheets, useSettings } from '../../state/store';
import { endFight, setTurns, setTurnUi, useTurnUi, useTurns } from '../../state/turns';
import { BottomSheet } from '../../ui/overlay';
import { Btn, Muted } from '../../ui/kit';
import { IconClose, IconPlus } from '../../ui/icons';
import { F } from '../../ui/theme';
import { spByKey } from '../../core/db';
import { SPRITES } from '../../data/images';
import { d6, initiative } from '../../core/rules';
import { removeFighter, rollAll, turnOrder } from '../../core/turns';
import type { Sheet } from '../../core/types';

/** schede di chi può combattere (squadra e selvatici in gioco) e chi è svenuto */
export function useFightSheets() {
  const team = useMySheets().filter((s) => s.team);
  const enc = useEncounters();
  const byId: Record<string, Sheet> = {};
  [...team, ...enc].forEach((s) => (byId[s.id] = s));
  /** svenuto: non agisce e viene saltato */
  const out = (id: string) => !!byId[id] && byId[id].hp <= 0;
  return { team, enc, byId, out };
}

export function TurnOrder() {
  const { c } = useSettings();
  const ui = useTurnUi();
  const visible = ui.setup;
  const onClose = () => setTurnUi({ setup: false });
  const { team, enc, byId, out } = useFightSheets();
  const turns = useTurns();
  const [name, setName] = useState('');
  const [tot, setTot] = useState('');

  const inList = (id: string) => turns.list.some((f) => f.id === id);
  const order = turnOrder(turns.list);
  // la lotta è partita quando l'iniziativa è stata tirata (c'è qualcuno di turno)
  const rolled = turns.current != null;

  const toggle = (s: Sheet) =>
    setTurns((t) =>
      t.list.some((f) => f.id === s.id)
        ? removeFighter(t, s.id)
        : { ...t, list: [...t.list, { id: s.id, name: s.name || s.species, base: initiative(s), die: 0, total: 0 }] },
    );
  const addManual = () => {
    const n = name.trim(), v = parseInt(tot, 10);
    if (!n || !Number.isFinite(v)) return;
    setTurns((t) => ({ ...t, list: [...t.list, { id: 'm' + Date.now(), name: n, base: 0, die: 0, total: Math.max(0, Math.min(99, v)), manual: true }] }));
    setName('');
    setTot('');
  };
  const roll = () => {
    impact(ImpactStyle.Medium);
    // le iniziative di base si rileggono dalle schede: possono essere cambiate
    setTurns((t) => rollAll({ ...t, list: t.list.map((f) => (byId[f.id] ? { ...f, base: initiative(byId[f.id]), name: byId[f.id].name || byId[f.id].species } : f)) }, () => d6(1)[0]));
    // si chiude la scelta e compare la finestra dei turni
    setTurnUi({ setup: false, open: true, min: false });
  };

  const pick = (title: string, list: Sheet[]) =>
    list.length ? (
      <>
        <Text style={[st.h, { color: c.muted }]}>{title}</Text>
        <View style={st.chips}>
          {list.map((s) => {
            const on = inList(s.id);
            const i = spByKey[s.sk];
            return (
              <Pressable key={s.id} onPress={() => toggle(s)} style={[st.chip, { backgroundColor: on ? c.ink : c.soft }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={s.name || s.species}>
                {i != null ? <Image source={SPRITES[i]} style={{ width: 26, height: 26 }} contentFit="contain" /> : null}
                <Text style={[st.chipT, { color: on ? c.bg : c.ink }]} numberOfLines={1}>{s.name || s.species}</Text>
              </Pressable>
            );
          })}
        </View>
      </>
    ) : null;

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ordine dei turni">
      {rolled ? (
        <>
          <View style={st.top}>
            <Text style={[st.round, { color: c.ink }]}>Round {turns.round}</Text>
            <Btn small label="Ritira l’iniziativa" onPress={roll} />
          </View>
          <View style={{ gap: 8 }}>
            {order.map((f, k) => {
              const cur = f.id === turns.current, ko = out(f.id);
              return (
                <View key={f.id} style={[st.row, { backgroundColor: cur ? c.ink : c.soft, opacity: ko ? 0.45 : 1 }]}>
                  <Text style={[st.pos, { color: cur ? c.bg : c.muted }]}>{k + 1}</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.name, { color: cur ? c.bg : c.ink }]} numberOfLines={1}>{f.name}</Text>
                    <Text style={[st.sub, { color: cur ? c.bg : c.muted, opacity: cur ? 0.75 : 1 }]} numberOfLines={1}>
                      {ko ? 'Svenuto: salta il turno' : f.manual ? 'Aggiunto a mano' : 'base ' + f.base + ' + dado ' + f.die}
                    </Text>
                  </View>
                  <Text style={[st.tot, { color: cur ? c.bg : c.ink }]}>{f.total}</Text>
                  <Pressable onPress={() => setTurns((t) => removeFighter(t, f.id))} hitSlop={8} accessibilityLabel={'Togli ' + f.name} accessibilityRole="button">
                    <IconClose size={16} color={cur ? c.bg : c.muted} />
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Btn kind="primary" label="Torna alla finestra dei turni" style={{ marginTop: 14 }} onPress={() => setTurnUi({ setup: false, open: true, min: false })} />
          <Btn label="Fine della lotta" style={{ marginTop: 8 }} onPress={endFight} />
        </>
      ) : (
        <Muted>Scegli chi combatte, poi tira l’iniziativa: Destrezza + Allerta + 1d6. Agisce prima chi ha il totale più alto.</Muted>
      )}
      {pick('La tua squadra', team)}
      {pick('Selvatici in gioco', enc)}
      <Text style={[st.h, { color: c.muted }]}>Pokémon dei giocatori (totale detto da loro)</Text>
      <View style={st.add}>
        <TextInput value={name} onChangeText={setName} placeholder="Nome" placeholderTextColor={c.muted} style={[st.in, { backgroundColor: c.soft, color: c.ink, flex: 1 }]} accessibilityLabel="Nome del Pokémon del giocatore" />
        <TextInput value={tot} onChangeText={(v) => setTot(v.replace(/[^0-9]/g, '').slice(0, 2))} placeholder="Tot." placeholderTextColor={c.muted} keyboardType="number-pad" style={[st.in, { backgroundColor: c.soft, color: c.ink, width: 70, textAlign: 'center' }]} accessibilityLabel="Iniziativa totale" onSubmitEditing={addManual} />
        <Pressable onPress={addManual} style={[st.plus, { backgroundColor: name.trim() && tot ? c.ink : c.soft }]} accessibilityRole="button" accessibilityLabel="Aggiungi all’ordine dei turni">
          <IconPlus size={20} color={name.trim() && tot ? c.bg : c.muted} />
        </Pressable>
      </View>
      {!rolled ? <Btn kind="primary" label={'Tira l’iniziativa' + (turns.list.length ? ' (' + turns.list.length + ')' : '')} style={{ marginTop: 16 }} disabled={!turns.list.length} onPress={roll} /> : turns.list.some((f) => !f.manual && !f.die) ? <Muted style={{ marginTop: 10 }}>Chi hai aggiunto dopo non ha ancora tirato: tocca «Ritira l’iniziativa».</Muted> : null}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  round: { fontFamily: F.displayBold, fontSize: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14 },
  pos: { fontFamily: F.bodyBold, fontSize: 14, width: 18, textAlign: 'center' },
  name: { fontFamily: F.bodyBold, fontSize: 16 },
  sub: { fontFamily: F.body, fontSize: 12 },
  tot: { fontFamily: F.displayBold, fontSize: 24, minWidth: 30, textAlign: 'right' },
  h: { fontFamily: F.bodySemi, fontSize: 13.5, marginTop: 18, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingLeft: 8, paddingRight: 14, height: 40, maxWidth: '100%' },
  chipT: { fontFamily: F.bodyBold, fontSize: 14, flexShrink: 1 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  in: { height: 48, borderRadius: 16, paddingHorizontal: 14, fontFamily: F.bodyBold, fontSize: 15 },
  plus: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
