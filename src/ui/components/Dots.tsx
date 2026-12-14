// Pallini di attributi e skill, con il saltello quando cambiano
import { Animated, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { usePopOnChange } from '../motion';
import { useColors } from '../../state/store';
import { useAccent } from './accent';

/* un pallino che "salta" quando si accende o si spegne */
function Dot({ i, filled, disabled, onPress, style }: { i: number; filled: boolean; disabled?: boolean; onPress: () => void; style: ViewStyle }) {
  const sc = usePopOnChange(filled, (f) => (f ? 0.55 : 1.25));
  return (
    <Pressable disabled={disabled} onPress={onPress} hitSlop={{ top: 12, bottom: 12, left: 3, right: 3 }} accessibilityLabel={'Valore ' + i} style={style.flex ? { flex: 1, minWidth: 12, maxWidth: 44 } : undefined}>
      <Animated.View style={[st.dot, style, style.flex ? { flex: undefined, width: '100%', minWidth: undefined, maxWidth: undefined } : null, { transform: [{ scale: sc }] }]} />
    </Pressable>
  );
}

/* ---------- pallini (attributi, skill...) ---------- */
export function Dots({
  value, limit, onSet, small, rankLimit, base, lockBase, color, bonus = 0, bonusColor = '#E8A33D', seg,
}: {
  value: number;
  limit: number;
  onSet?: (i: number) => void;
  small?: boolean;
  rankLimit?: number;
  base?: number;
  lockBase?: boolean;
  color?: string;
  /** punti dati dall'abilità (Forza Pura…): pallini dorati in fondo, oltre il massimo, non toccabili */
  bonus?: number;
  bonusColor?: string;
  /** a segmenti (bozza S3): rettangoli arrotondati invece dei pallini */
  seg?: boolean;
}) {
  const c = useColors();
  const acc = useAccent();
  // come nel prototipo: pallini piccoli, grigi i punti della specie, colorati quelli del Rank
  const sz = small ? 13 : 16;
  const on = color || acc;
  const baseCol = c.dark ? '#8E8C99' : '#B9B8C2';
  const shape = (filled: boolean, w?: number): ViewStyle => (seg ? { flex: 1, minWidth: 12, maxWidth: 44, height: 10, borderRadius: 5, borderWidth: filled ? 0 : 1.5 } : { width: w, height: w, borderRadius: (w ?? 0) / 2 });
  return (
    <View style={[st.dots, seg ? st.segs : null]}>
      {Array.from({ length: limit }, (_, k) => {
        const i = k + 1;
        const filled = i <= value;
        const locked = rankLimit !== undefined && i > rankLimit;
        const isBase = base !== undefined && i <= base;
        const dis = !onSet || (isBase && lockBase);
        return (
          <Dot
            key={i}
            i={i}
            filled={filled}
            disabled={dis}
            onPress={() => onSet?.(i)}
            style={{
              ...shape(filled, sz),
              borderColor: filled ? (isBase ? baseCol : locked ? c.danger : on) : c.line,
              backgroundColor: filled ? (isBase ? baseCol : locked ? c.danger : on) : 'transparent',
              borderStyle: locked && !filled ? 'dashed' : 'solid',
            }}
          />
        );
      })}
      {Array.from({ length: bonus }, (_, k) => (
        <Dot key={'b' + k} i={limit + k + 1} filled disabled onPress={() => {}} style={{ ...shape(true, sz), borderColor: bonusColor, backgroundColor: bonusColor }} />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingVertical: 4 },
  dot: { borderWidth: 2 },
  segs: { flexWrap: 'nowrap', gap: 4 },
});
