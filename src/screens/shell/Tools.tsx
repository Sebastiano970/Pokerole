// Strumenti: si apre sopra qualsiasi app. Dadi (1–10, successo con 4–6) e un appunto veloce che finisce in Note di campo
import { usePlayLobby, useRollReport } from '../../state/rollReport';
import { useMasterLobby } from '../../state/lobbyRows';
import { RollsRow } from '../lobby/RollLogScreen';
import { useShellMaybe } from './ShellCtx';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useColors, useMySheets, useSettings, useTrainer } from '../../state/store';
import { ATTRS, SKILL_KEYS, SOCIAL } from '../../core/constants';
import { T_ATTRS, T_SKILL_GROUPS, T_SOCIAL } from '../../core/trainer';
import { useNotes } from '../../state/notes';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Stepper } from '../../ui/kit';
import { F } from '../../ui/theme';
import { DICE_MAX, DICE_MIN, rollFree, type FreeRoll } from '../../core/dice';

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2],
  ],
};

function Die({ v, i, n }: { v: number; i: number; n: number }) {
  const c = useColors();
  const a = useRef(new Animated.Value(0)).current;
  const ok = v >= 4;
  // ogni dado cade un po' dopo il precedente, gira e rimbalza
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 520, delay: i * 60, easing: Easing.bezier(0.3, 1.5, 0.5, 1), useNativeDriver: true }).start();
  }, [n, i, a]);
  return (
    <Animated.View
      style={[
        st.die,
        {
          backgroundColor: ok ? c.ink : c.surface,
          borderColor: ok ? c.ink : c.line,
          opacity: a.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-26, 0] }) },
            { rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] }) },
            { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
          ],
        },
      ]}
      accessibilityLabel={'Dado ' + v + (ok ? ', successo' : '')}
    >
      {PIPS[v].map(([x, y], k) => (
        <View key={k} style={[st.pip, { left: 7 + x * 10, top: 7 + y * 10, backgroundColor: ok ? c.bg : c.ink }]} />
      ))}
    </Animated.View>
  );
}

export function Tools({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const ov = useOverlay();
  const { rollMode } = useSettings();
  const { add } = useNotes();
  const [n, setN] = useState(2);
  const [roll, setRoll] = useState<FreeRoll | null>(null);
  const [rolls, setRolls] = useState(0);
  const [done, setDone] = useState(false);
  // tiro segreto: nel Registro tiri lo vedete solo tu e il Master (anche dal vivo)
  const [secret, setSecret] = useState(false);
  const [note, setNote] = useState('');
  const live = rollMode === 'live';
  const report = useRollReport();
  const sh = useShellMaybe();
  const play = usePlayLobby().lobby;
  const [mLobby] = useMasterLobby();
  const logLobby = play?.id ?? (mLobby?.session.active ? mLobby.id : null);
  /* ---------- prova già calcolata: chi tira (allenatore o un Pokémon della squadra), attributo e abilità ---------- */
  const { t } = useTrainer();
  const team = useMySheets().filter((s) => s.team);
  const [comp, setComp] = useState(false);
  const [who, setWho] = useState('t');
  const [pa, setPa] = useState<string | null>(null);
  const [ps, setPs] = useState<string | null>(null);
  const mon = who === 't' ? null : (team.find((s) => s.id === who) ?? null);
  const aList: [string, string, number][] = mon
    ? [...ATTRS.map(([k, l]) => [k, l, mon.attrs[k].v] as [string, string, number]), ...SOCIAL.map(([k, l]) => [k, l, mon.social[k] ?? 1] as [string, string, number])]
    : [...T_ATTRS.map(([k, l]) => [k, l, t.attrs[k]] as [string, string, number]), ...T_SOCIAL.map(([k, l]) => [k, l, t.social[k]] as [string, string, number])];
  const sList: [string, string, number][] = mon
    ? SKILL_KEYS.map(([k, l]) => [k, l, mon.skills[k] ?? 0] as [string, string, number])
    : T_SKILL_GROUPS.flatMap((g) => g[1]).map(([k, l]) => [k, l, t.skills[k] ?? 0] as [string, string, number]);
  const aV = aList.find((x) => x[0] === pa) ?? null;
  const sV = sList.find((x) => x[0] === ps) ?? null;
  const whoName = mon ? mon.name || mon.species : t.name || 'Allenatore';
  const provaLabel = comp && (aV || sV) ? [aV?.[1], sV?.[1]].filter(Boolean).join(' + ') + ' di ' + whoName : null;
  useEffect(() => {
    if (!comp || (!aV && !sV)) return;
    setN(Math.max(DICE_MIN, Math.min(DICE_MAX, (aV?.[2] ?? 0) + (sV?.[2] ?? 0))));
    setRoll(null);
    setDone(false);
  }, [comp, who, pa, ps, aV?.[2], sV?.[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const chip = (on: boolean, label: string, onPress: () => void, key: string) => (
    <Pressable key={key} onPress={onPress} style={[st.chip, on ? { backgroundColor: c.ink } : { backgroundColor: c.surface }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[st.chipT, { color: on ? c.bg : c.ink }]}>{label}</Text>
    </Pressable>
  );
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Strumenti">
      <View style={[st.card, { backgroundColor: c.soft }]}>
        <View style={st.row}>
          <View style={{ flex: 1 }}>
            <Text style={[st.h, { color: c.ink }]}>Dadi</Text>
            <Text style={[st.s, { color: c.muted }]}>{live ? 'Dal vivo: tira i dadi veri al tavolo' : 'Ogni 4, 5 o 6 è un successo'}</Text>
          </View>
          <Stepper value={n} min={DICE_MIN} max={DICE_MAX} onChange={(v: number) => setN(v)} />
        </View>
        <Pressable onPress={() => setComp((x) => !x)} style={st.secRow} accessibilityRole="button" accessibilityState={{ expanded: comp }}>
          <View style={{ flex: 1 }}>
            <Text style={[st.secT, { color: c.ink }]}>Prova già calcolata</Text>
            <Text style={[st.s, { color: c.muted, marginTop: 0 }]}>{provaLabel ? provaLabel + ' · ' + n + (n === 1 ? ' dado' : ' dadi') : 'Scegli chi tira, attributo e abilità: i dadi li conta l’app.'}</Text>
          </View>
          <Text style={[st.s, { color: c.muted }]}>{comp ? '▴' : '▾'}</Text>
        </Pressable>
        {comp ? (
          <View style={{ gap: 8 }}>
            <Text style={[st.lab, { color: c.muted }]}>CHI TIRA</Text>
            <View style={st.chips}>
              {chip(who === 't', t.name || 'Allenatore', () => setWho('t'), 't')}
              {team.map((s) => chip(who === s.id, s.name || s.species, () => setWho(s.id), s.id))}
            </View>
            <Text style={[st.lab, { color: c.muted }]}>ATTRIBUTO</Text>
            <View style={st.chips}>{aList.map(([k, l, v]) => chip(pa === k, l + ' ' + v, () => setPa(pa === k ? null : k), k))}</View>
            <Text style={[st.lab, { color: c.muted }]}>ABILITÀ</Text>
            <View style={st.chips}>{sList.map(([k, l, v]) => chip(ps === k, l + ' ' + v, () => setPs(ps === k ? null : k), k))}</View>
          </View>
        ) : null}
        {logLobby ? (
          <Pressable onPress={() => setSecret((v) => !v)} style={st.secRow} accessibilityRole="switch" accessibilityState={{ checked: secret }} accessibilityLabel="Tiro segreto">
            <View style={{ flex: 1 }}>
              <Text style={[st.secT, { color: c.ink }]}>Tiro segreto</Text>
              <Text style={[st.s, { color: c.muted, marginTop: 0 }]}>{secret ? 'Nel Registro tiri lo vedete solo tu e il Master.' : 'Nel Registro tiri lo vedono tutti.'}</Text>
            </View>
            <View style={[st.sw, { backgroundColor: secret ? '#7A4FB5' : '#B8C8D0' }]}>
              <View style={[st.swK, { left: secret ? 22 : 2 }]} />
            </View>
          </Pressable>
        ) : null}
        {live ? (
          <>
            <Text style={[st.big, { color: c.ink }]}>{'Tira ' + n + (n === 1 ? ' dado' : ' dadi')}</Text>
            <Pressable
              onPress={() => {
                if (!done)
                  report(
                    provaLabel
                      ? { kind: 'prova', label: provaLabel, mode: 'live', dice: null, pool: n, secret }
                      : { kind: 'libero', label: n + (n === 1 ? ' dado libero' : ' dadi liberi'), mode: 'live', dice: null, pool: n, secret },
                  );
                setDone(true);
              }}
              style={[st.btn, { backgroundColor: done ? c.ok : c.ink }]}
              accessibilityRole="button"
            >
              <Text style={[st.btnT, { color: c.bg }]}>{done ? 'Fatto · il risultato si dice al tavolo' : 'Fatto, ho tirato'}</Text>
            </Pressable>
          </>
        ) : (
          <>
            {roll ? (
              <View style={st.dice}>
                {roll.dice.map((v, i) => (
                  <Die key={i + '-' + rolls} v={v} i={i} n={rolls} />
                ))}
              </View>
            ) : null}
            {roll ? <Text style={[st.big, { color: c.ink }]}>{roll.successes === 1 ? '1 successo' : roll.successes + ' successi'}</Text> : null}
            <Pressable
              onPress={() => {
                const r = rollFree(n);
                setRoll(r);
                setRolls((x) => x + 1);
                report(
                  provaLabel
                    ? { kind: 'prova', label: provaLabel, mode: 'app', dice: r.dice, pool: n, secret }
                    : { kind: 'libero', label: n + (n === 1 ? ' dado libero' : ' dadi liberi'), mode: 'app', dice: r.dice, pool: n, secret },
                );
              }}
              style={[st.btn, { backgroundColor: c.ink }]}
              accessibilityRole="button"
            >
              <Text style={[st.btnT, { color: c.bg }]}>{'Tira ' + n + (n === 1 ? ' dado' : ' dadi')}</Text>
            </Pressable>
          </>
        )}
      </View>
      {logLobby ? (
        <View style={{ marginTop: 12 }}>
          <RollsRow
            onPress={() => {
              onClose();
              sh?.open('lobby', { name: 'rolls', id: logLobby });
            }}
          />
        </View>
      ) : null}
      <View style={[st.card, { backgroundColor: c.soft, marginTop: 12 }]}>
        <Text style={[st.h, { color: c.ink }]}>Appunto veloce</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Finisce in Note di campo"
          placeholderTextColor={c.muted}
          multiline
          style={[st.in, { color: c.ink, backgroundColor: c.surface }]}
          accessibilityLabel="Appunto veloce"
        />
        <Pressable
          onPress={() => {
            add(note, true);
            setNote('');
            ov.toast('Salvato in Note di campo');
          }}
          disabled={!note.trim()}
          style={[st.btn, { backgroundColor: c.ink, opacity: note.trim() ? 1 : 0.4 }]}
          accessibilityRole="button"
        >
          <Text style={[st.btnT, { color: c.bg }]}>Salva l’appunto</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 22, padding: 14, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 32, paddingHorizontal: 11, borderRadius: 16, justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  lab: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  secT: { fontFamily: F.bodyBold, fontSize: 14 },
  sw: { width: 50, height: 30, borderRadius: 15 },
  swK: { position: 'absolute', top: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' },
  h: { fontFamily: F.display, fontSize: 18 },
  s: { fontFamily: F.body, fontSize: 13, marginTop: 2 },
  big: { fontFamily: F.display, fontSize: 22, textAlign: 'center' },
  dice: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  die: { width: 38, height: 38, borderRadius: 10, borderWidth: 1.5 },
  pip: { position: 'absolute', width: 6, height: 6, borderRadius: 3, marginLeft: -1, marginTop: -1 },
  btn: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnT: { fontFamily: F.bodyBold, fontSize: 15 },
  in: { minHeight: 64, borderRadius: 14, padding: 12, fontFamily: F.body, fontSize: 15, textAlignVertical: 'top' },
});
