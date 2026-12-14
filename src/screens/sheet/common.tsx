// Stato della sessione di gioco (round, tiri) e parti comuni delle sezioni della scheda
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import type { RollAttr, Sheet, SkillKey } from '../../core/types';
import type { Roll } from '../../core/rules';
import { useColors } from '../../state/store';
import { Btn, inkOn, Muted, useAccent } from '../../ui/kit';
import { EASE_OUT } from '../../ui/motion';
import { F } from '../../ui/theme';

export interface Session {
  speciesEdit: boolean;
  actionsUsed: number;
  wpMode: '' | 'chances' | 'fate';
  roll: Roll | null;
  rollN: number;
  log: string[];
  dmg: { foe: number; extra: number };
  critMove: Record<number, boolean>;
  rollSel: { a: RollAttr; s: SkillKey | ''; x: number; req: number };
  msg: string;
}
export const newSession = (): Session => ({
  speciesEdit: false, actionsUsed: 0, wpMode: '', roll: null, rollN: 0, log: [], dmg: { foe: 0, extra: 0 }, critMove: {},
  rollSel: { a: 'dex', s: 'brawl', x: 0, req: 1 }, msg: '',
});

export interface SecProps {
  s: Sheet;
  /** modifica la scheda (salvata subito) */
  upd: (fn: (s: Sheet) => void) => void;
  ss: Session;
  setSS: (fn: (x: Session) => Session) => void;
}

export function pushLog(ss: Session, line: string): string[] {
  return [line, ...ss.log].slice(0, 14);
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/** un dado che entra rotolando */
function Die({ v, i, n }: { v: number; i: number; n: number }) {
  const c = useColors();
  const tint = useAccent();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 420, delay: i * 45, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [a, i, n]);
  const hit = v >= 4;
  return (
    <Animated.View
      accessibilityLabel={'Dado: ' + v}
      style={[
        st.die,
        { backgroundColor: hit ? tint : c.soft },
        {
          opacity: a,
          transform: [
            { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
            { rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['-360deg', '0deg'] }) },
            { translateY: a.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-14, -6, 0] }) },
          ],
        },
      ]}
    >
      {/* i puntini di un dado vero */}
      {Array.from({ length: 9 }, (_, k) => (
        <View key={k} style={st.pipCell}>
          {(PIPS[v] || []).includes(k) ? <View style={[st.pip, { backgroundColor: hit ? inkOn(tint) : c.muted }]} /> : null}
        </View>
      ))}
    </Animated.View>
  );
}

/** risultato dell'ultimo tiro con le spese di Volontà */
export function RollBox({ s, ss, onChances, onFate }: { s: Sheet; ss: Session; onChances: () => void; onFate: () => void }) {
  const c = useColors();
  const r = ss.roll;
  if (!r) return <Muted style={{ marginTop: 8 }}>Nessun tiro ancora. Prova «Precisione» su una mossa o «Tira».</Muted>;
  const tone = r.isDmg || r.ok ? c.ok : c.danger;
  const toneBg = r.isDmg || r.ok ? c.okSoft : c.dangerSoft;
  return (
    <View style={{ marginTop: 10 }}>
      <View style={st.dice}>
        {r.dice.map((d, i) => (
          <Die key={i + '-' + ss.rollN} v={d} i={i} n={ss.rollN} />
        ))}
        {!r.dice.length ? <Muted>0 dadi</Muted> : null}
      </View>
      <View style={st.verdictRow}>
        <View style={[st.verdict, { backgroundColor: toneBg }]}>
          <Text style={[st.verdictT, { color: tone }]}>{r.out}</Text>
        </View>
        <Text style={[st.label, { color: c.muted }]} numberOfLines={2}>{r.label}</Text>
      </View>
      <Muted>
        {r.hits} successi sui dadi{r.removed ? ', −' + r.removed + (r.minus ? (r.removed > r.minus ? ' (dolore e precisione)' : ' per la precisione') : ' per dolore') : ''}{r.auto ? ', +1 Sfidare il destino' : ''}
        {r.isDmg ? '' : ' = ' + r.net + ' (richiesti ' + r.req + ')'}
      </Muted>
      {r.detail ? <Muted>{r.detail}</Muted> : null}
      {!r.isDmg ? (
        <View style={st.wpRow}>
          <Btn small label="Tentare la sorte (1 Volontà)" onPress={onChances} disabled={s.wp < 1} />
          <Btn small label="Sfidare il destino (1 Volontà)" onPress={onFate} disabled={s.wp < 1} />
        </View>
      ) : null}
    </View>
  );
}

export const st = StyleSheet.create({
  dice: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  die: { width: 40, height: 40, borderRadius: 12, padding: 7, flexDirection: 'row', flexWrap: 'wrap' },
  pipCell: { width: '33.33%', height: '33.33%', alignItems: 'center', justifyContent: 'center' },
  pip: { width: 6, height: 6, borderRadius: 3 },
  verdictRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, marginBottom: 4 },
  verdict: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  verdictT: { fontFamily: F.display, fontSize: 16 },
  label: { flex: 1, fontFamily: F.bodySemi, fontSize: 14 },
  wpRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
