// Statistiche dell'NPC (solo il Master): le stesse della linguetta «Statistiche» della scheda allenatore,
// senza tessera né altro. Rango ed età servono perché decidono i punti e i limiti.
// Ogni modifica si salva da sola poco dopo (e subito quando torni indietro).
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { IconBack } from '../../ui/icons';
import { ScrollView } from '../../ui/scroll';
import { useColors } from '../../state/store';
import { F } from '../../ui/theme';
import { RANKS } from '../../core/constants';
import { AGES, newTrainer, type Trainer } from '../../core/trainer';
import { newStats, NPC_ROLES, type Npc, type NpcStats } from '../../core/npc';
import { TrainerStats } from '../trainer/TrainerParts';
import { Select } from '../../ui/kit';
import { Capsule } from '../shell/Capsule';
import { NpcFace } from './Npc';

/** l'NPC visto come un allenatore, per riusare la linguetta Statistiche */
function asTrainer(s: NpcStats, rank: number): Trainer {
  const t = newTrainer();
  return { ...t, rank, age: s.age, attrs: { ...s.attrs }, social: { ...s.social }, skills: { ...s.skills }, extra: s.extra.map((e) => ({ ...e })) };
}

export function NpcStatsView({ npc, bottom, embedded, onBack, onSave }: { npc: Npc; bottom: number; embedded?: boolean; onBack: () => void; onSave: (s: NpcStats, rank: number) => void }) {
  const c = useColors();
  const d = npc.data;
  const [t, setT] = useState<Trainer>(() => asTrainer(d.stats ?? newStats(), d.rank));
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef(t);
  last.current = t;
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return;
    dirty.current = false;
    const x = last.current;
    onSave({ age: x.age, attrs: x.attrs, social: x.social, skills: x.skills, extra: x.extra }, x.rank);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  // uscendo (indietro, altro NPC, altra pagina) si salva quello che manca
  useEffect(() => () => flushRef.current(), []);
  const set = (fn: (x: Trainer) => void) => {
    setT((p) => {
      const x: Trainer = { ...p, attrs: { ...p.attrs }, social: { ...p.social }, skills: { ...p.skills }, extra: p.extra.map((e) => ({ ...e })) };
      fn(x);
      return x;
    });
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => flushRef.current(), 700);
  };
  const back = () => {
    flush();
    onBack();
  };

  return (
    <View style={{ flex: 1 }}>
      {embedded ? null : <Capsule
          title="Statistiche"
          sub={(d.name || 'NPC').toUpperCase()}
          led={NPC_ROLES[d.role][1]}
          left={
            <Pressable onPress={back} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Indietro">
              <IconBack size={18} color={c.ink} />
            </Pressable>
          }
        />}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: embedded ? 14 : 4, paddingBottom: bottom + 40, gap: 12, width: '100%', maxWidth: 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={[st.head, { backgroundColor: c.surface }]}>
          {embedded ? (
            <Text onPress={back} accessibilityRole="button" accessibilityLabel="Indietro" style={[st.back, { color: c.ink }]}>
              ‹ Indietro
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={st.face}>
              <NpcFace portrait={npc.portrait} pf={d.pf} av={d.av} role={d.role} h={56} w={56} radius={28} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.name, { color: c.ink }]} numberOfLines={1}>
                {d.name || 'Senza nome'}
              </Text>
              <Text style={[st.sub, { color: c.muted }]}>{NPC_ROLES[d.role][0].toUpperCase() + ' · SOLO TU'}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[st.lab, { color: c.muted }]}>RANGO</Text>
              <Select title="Rango" value={t.rank} onChange={(v) => set((x) => (x.rank = v))} options={RANKS.map((r, i) => ({ value: i, label: r }))} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[st.lab, { color: c.muted }]}>ETÀ</Text>
              <Select title="Età" value={t.age} onChange={(v) => set((x) => (x.age = v))} options={AGES.map(([k, l, [a, so]]) => ({ value: k, label: l, sub: '+' + a + ' attributi, +' + so + ' sociali' }))} />
            </View>
          </View>
        </View>
        <TrainerStats t={t} set={set} />
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  head: { borderRadius: 22, padding: 14, gap: 12 },
  face: { width: 56, height: 56, borderRadius: 28, overflow: 'hidden' },
  name: { fontFamily: F.display, fontSize: 20 },
  sub: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  lab: { fontFamily: F.monoBold, fontSize: 10 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  back: { fontFamily: F.bodyBold, fontSize: 14, alignSelf: 'flex-start' },
});
