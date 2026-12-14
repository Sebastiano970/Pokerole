// Regole · «Al tavolo» (le regole più usate) e calcolatore di efficacia con la regola del gruppo
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../state/store';
import { TYPES, TYPE_IT, typeColor, typeInk } from '../../core/constants';
import { typeEffect } from '../../core/effect';
import { TypeGlyph } from '../../ui/components/TypeGlyph';
import { F } from '../../ui/theme';

function Card({ k, children, note, dark }: { k: string; children: React.ReactNode; note: string; dark?: boolean }) {
  const c = useColors();
  return (
    <View style={[st.card, { backgroundColor: dark ? '#13202A' : c.surface }]}>
      <Text style={[st.k, { color: dark ? '#7FB6C9' : c.muted, fontFamily: F.monoBold }]}>{k}</Text>
      {children}
      <Text style={[st.note, { color: dark ? '#C9DCE4' : c.muted }]}>{note}</Text>
    </View>
  );
}

export function AtTable() {
  const c = useColors();
  return (
    <View style={{ gap: 10 }}>
      <View style={st.head}>
        <Text style={[st.h, { color: c.ink }]}>Al tavolo</Text>
        <Text style={[st.k, { color: c.muted }]}>LE PIÙ USATE</Text>
      </View>
      <View style={st.grid}>
        <Card k="SUCCESSI" note="4, 5 e 6 sono successi." dark>
          <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <View key={n} style={[st.die, { backgroundColor: n >= 4 ? '#1BA6CF' : '#2B4352' }]}>
                <Text style={[st.dieT, { color: '#FFFFFF' }]}>{n}</Text>
              </View>
            ))}
          </View>
        </Card>
        <Card k="AZIONI MULTIPLE" note="1ª azione 1 successo… 5ª azione 5.">
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 30 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <View key={n} style={{ flex: 1, height: 6 * n, borderRadius: 3, backgroundColor: '#1BA6CF' }} />
            ))}
          </View>
        </Card>
        <Card k="INIZIATIVA" note="Una volta per lotta.">
          <Text style={[st.v, { color: c.ink }]}>Destrezza + Allerta + 1 dado</Text>
        </Card>
        <Card k="DOLORE" note="Successi tolti ai tiri.">
          <Text style={[st.v, { color: c.ink }]}>Metà PS −1 · 1 PS −2</Text>
        </Card>
      </View>
    </View>
  );
}

function TypeRow({ on, onPick, label }: { on: (t: string) => boolean; onPick: (t: string) => void; label: (t: string) => string }) {
  const c = useColors();
  return (
    <View style={st.types}>
      {TYPES.map((t) => {
        const sel = on(t);
        return (
          <Pressable
            key={t}
            onPress={() => onPick(t)}
            style={[st.tb, { backgroundColor: sel ? typeColor(t) : c.soft, borderColor: sel ? typeColor(t) : 'transparent' }]}
            accessibilityRole="button"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={label(t)}
          >
            {sel ? <View style={[st.tbIn, { borderColor: c.surface }]} pointerEvents="none" /> : null}
            <TypeGlyph t={t} size={18} color={sel ? typeInk(t) : '#93A7B2'} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function EffectCalc() {
  const c = useColors();
  const [atk, setAtk] = useState('Water');
  const [def, setDef] = useState<string[]>(['Fire']);
  const e = typeEffect(atk, def);
  const pickDef = (t: string) =>
    setDef((d) => (d.includes(t) ? d.filter((x) => x !== t) : d.length >= 2 ? [d[1], t] : [...d, t]));
  const defTxt = def.length ? def.map((t) => TYPE_IT[t]).join(' / ') : 'nessun tipo';
  const big = e.level === 'immune' ? '0' : e.dice ? '+' + e.dice : e.minus ? '−' + e.minus : '=';
  const title =
    e.level === 'immune' ? 'Immune' : e.level === 'ultra' ? 'Estremamente efficace' : e.level === 'super' ? 'Super efficace' : e.level === 'barely' ? 'Quasi per niente efficace' : e.level === 'weak' ? 'Non molto efficace' : 'Efficacia normale';
  const sub =
    e.level === 'immune' ? 'Nessun danno.' : e.dice ? '+' + e.dice + (e.dice === 1 ? ' dado' : ' dadi') + ' di danno.' : e.minus ? '−' + e.minus + (e.minus === 1 ? ' danno' : ' danni') + ' dal totale, almeno 1 arriva.' : 'Il danno non cambia.';
  // colori della bozza R1: immune scuro, ×4 rosso, ×2 arancio, resistenze grigio, normale azzurro
  const [rbg, rfg] =
    e.level === 'immune' ? ['#13202A', '#FFFFFF'] : e.level === 'ultra' ? ['#D8402B', '#FFFFFF'] : e.level === 'super' ? ['#EE8130', '#1D0D00'] : e.level === 'barely' ? ['#93A7B2', '#13202A'] : e.level === 'weak' ? ['#B7C9D3', '#13202A'] : ['#E3F4FA', '#0B6F8F'];
  return (
    <View style={[st.calc, { backgroundColor: c.surface }]}>
      <View>
        <Text style={[st.k, { color: c.muted, fontFamily: F.monoBold }]}>REGOLA DEL GRUPPO</Text>
        <Text style={[st.h, { color: c.ink, marginTop: 2 }]}>Calcolatore di efficacia</Text>
      </View>
      <Text style={[st.lbl, { color: c.muted }]}>Tipo della mossa</Text>
      <TypeRow on={(t) => t === atk} onPick={setAtk} label={(t) => 'Mossa di tipo ' + TYPE_IT[t]} />
      <Text style={[st.lbl, { color: c.muted }]}>
        Tipi di chi la subisce <Text style={{ color: c.muted, fontFamily: F.body }}>(fino a 2)</Text>
      </Text>
      <TypeRow on={(t) => def.includes(t)} onPick={pickDef} label={(t) => 'Bersaglio di tipo ' + TYPE_IT[t]} />
      <View style={[st.res, { backgroundColor: rbg }]} accessibilityLiveRegion="polite">
        <Text style={[st.big, { color: rfg }]}>{big}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[st.resT, { color: rfg }]}>{title}</Text>
          <Text style={[st.note, { color: rfg, opacity: 0.9 }]}>{sub}</Text>
        </View>
      </View>
      <Text style={[st.note, { color: c.muted }]}>{TYPE_IT[atk] + ' contro ' + defTxt + ' · moltiplicatore ×' + (e.mult === 0.25 ? '¼' : e.mult === 0.5 ? '½' : e.mult) + '. Con resistenze il danno minimo è 1, con immunità 0.'}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  h: { fontFamily: F.display, fontSize: 19 },
  k: { fontFamily: F.mono, fontSize: 10, letterSpacing: 0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '48%', flexGrow: 1, borderRadius: 20, padding: 12, gap: 8 },
  note: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  v: { fontFamily: F.display, fontSize: 15, lineHeight: 18 },
  die: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dieT: { fontFamily: F.monoBold, fontSize: 13 },
  calc: { borderRadius: 24, padding: 14, gap: 10 },
  lbl: { fontFamily: F.bodyBold, fontSize: 12.5 },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tb: { width: '10%', aspectRatio: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  tbIn: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 10, borderWidth: 2 },
  res: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12 },
  big: { fontFamily: F.display, fontSize: 26, minWidth: 56 },
  resT: { fontFamily: F.bodyBold, fontSize: 15 },
});
