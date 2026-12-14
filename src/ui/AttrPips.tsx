// Pallini degli attributi di un Pokémon: si capisce subito cosa è della specie e cosa è stato aggiunto.
//  ● pieno        = valore base della specie (non si può togliere)
//  ◉ chiaro       = punti aggiunti (allenamento, rank)
//  ○ vuoto        = spazio libero fino al massimo della specie
//  ● oro          = bonus dell'abilità o dello strumento
// Niente pallini oltre il massimo: quanti pallini vedi, tanti ne può avere.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../state/store';
import { F } from './theme';

/** mescola due colori #rrggbb (t = quanto del secondo) */
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

export function AttrPips({ base, v, cap, col, bonus = 0, sz = 16, label, onSet }: { base: number; v: number; cap: number; col: string; bonus?: number; sz?: number; label: string; onSet?: (i: number) => void }) {
  const c = useColors();
  const added = mix(col, '#FFFFFF', c.dark ? 0.45 : 0.55);
  const n = Math.max(cap, v);
  return (
    <View style={st.row} accessibilityLabel={`${label}: ${v} su ${cap} (${Math.min(base, v)} base, ${Math.max(0, v - base)} aggiunti)`}>
      {Array.from({ length: n + bonus }, (_, k) => {
        const i = k + 1;
        const gold = i > n;
        const isBase = i <= base && i <= v;
        const isAdd = !isBase && i <= v;
        const style = gold
          ? { backgroundColor: '#E8A33D' }
          : isBase
            ? { backgroundColor: col }
            : isAdd
              ? { backgroundColor: added, borderWidth: 2, borderColor: col }
              : { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: c.dark ? 'rgba(255,255,255,0.28)' : 'rgba(19,32,42,0.22)' };
        const dot = <View style={[{ width: sz, height: sz, borderRadius: sz / 2 }, style]} />;
        return onSet ? (
          <Pressable key={k} disabled={gold} hitSlop={3} onPress={() => onSet(i)} accessibilityRole="button" accessibilityLabel={label + ' ' + i}>
            {dot}
          </Pressable>
        ) : (
          <View key={k}>{dot}</View>
        );
      })}
    </View>
  );
}

/** «2 base + 2 · max 4» accanto ai pallini */
export function attrNote(base: number, v: number, cap: number) {
  const add = Math.max(0, v - base);
  return Math.min(base, v) + ' base' + (add ? ' + ' + add : '') + ' · max ' + cap;
}

/** legenda dei pallini, una riga sotto il titolo */
export function AttrLegend({ col }: { col: string }) {
  const c = useColors();
  const added = mix(col, '#FFFFFF', c.dark ? 0.45 : 0.55);
  const it = (s: object, t: string) => (
    <View style={st.leg}>
      <View style={[{ width: 10, height: 10, borderRadius: 5 }, s]} />
      <Text style={[st.legT, { color: c.muted }]}>{t}</Text>
    </View>
  );
  return (
    <View style={[st.row, { gap: 12, marginBottom: 2 }]}>
      {it({ backgroundColor: col }, 'base')}
      {it({ backgroundColor: added, borderWidth: 1.5, borderColor: col }, 'aggiunti')}
      {it({ borderWidth: 1.5, borderColor: c.dark ? 'rgba(255,255,255,0.28)' : 'rgba(19,32,42,0.22)' }, 'libero fino al massimo')}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legT: { fontFamily: F.mono, fontSize: 10 },
});
