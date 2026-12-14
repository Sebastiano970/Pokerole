// Simboli dei tipi in vettoriale (stile Poster): piccoli nelle targhette, enormi sullo sfondo della scheda
import Svg, { Circle, Path } from 'react-native-svg';

type Shape = ['p' | 's' | 'c' | 'r', string, number?, number?];
// p = forma piena, s = solo tratto (d, spessore), c = cerchio pieno "cx cy r", r = anello "cx cy r" con spessore
const SHAPES: Record<string, Shape[]> = {
  Psychic: [['r', '12 12 8.5', 3], ['c', '12 12 3.2']],
  Dark: [['p', 'M15.5 2.5a9.5 9.5 0 1 0 6 13.2A8 8 0 0 1 15.5 2.5z']],
  Fire: [['p', 'M12.5 2c.6 4 5.5 6 5.5 12a6 6 0 0 1-12 0c0-3 2-4.2 2.2-7 2 1 2.8 2.8 2.8 4.6 1.2-2 2-5 1.5-9.6z']],
  Grass: [['p', 'M4 20C4 10 10 4 20 4c0 10-6 16-16 16z']],
  Electric: [['p', 'M13.5 2L5 13.2h5L9 22l8.5-11.2h-5z']],
  Dragon: [['p', 'M4.5 4c4 0 6.5 2 7.5 5 1-3 3.5-5 7.5-5-1 8-3.5 13-7.5 16.5C8 17 5.5 12 4.5 4z']],
  Fairy: [['p', 'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z']],
  Water: [['p', 'M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z']],
  Ice: [['s', 'M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6', 2.6]],
  Fight: [['p', 'M10.5 2l2.4 5.2 5.6-1.4-1.4 5.6 4.4 2.6-5.2 1.6.6 5.8-5-3-4.8 3 .4-5.800L2.5 14l4.4-2.6-1.4-5.6 5.4 1.400z']],
  Bug: [['p', 'M12 6c4 0 6.5 3 6.5 7.500S15.5 21 12 21s-6.5-3-6.5-7.500S8 6 12 6z'], ['s', 'M9 5.500L7 2.500M15 5.500l2-3', 2.2]],
  Ghost: [['p', 'M5 21V11a7 7 0 0 1 14 0v10l-2.4-2-2.3 2-2.3-2-2.3 2-2.3-2z']],
  Steel: [['s', 'M12 3l7.8 4.500v9L12 21l-7.8-4.500v-9z', 3.2]],
  Ground: [['p', 'M2 20L9.5 6l4 7 2.5-4L22 20z']],
  Rock: [['p', 'M8 3h8l5 7-3 10H6L3 10z']],
  Normal: [['r', '12 12 8', 3.5]],
  Poison: [['c', '9 14 6.5'], ['c', '17.5 7.5 3.8']],
  Flying: [['p', 'M2 15c5-9 12-11 20-11-2 3-4 4-6 4.5 2 0 3 .5 4 1-2 3-5 4-8 4 1 .8 2 1 3 1-3 3-8 4-13 .5z']],
};

export function TypeGlyph({ t, size = 16, color = '#fff', opacity }: { t: string; size?: number; color?: string; opacity?: number }) {
  const shapes = SHAPES[t] || SHAPES.Normal;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" opacity={opacity}>
      {shapes.map(([k, d, w], i) => {
        if (k === 'p') return <Path key={i} d={d} fill={color} />;
        if (k === 's') return <Path key={i} d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
        const [cx, cy, r] = d.split(' ').map(Number);
        return k === 'c' ? <Circle key={i} cx={cx} cy={cy} r={r} fill={color} /> : <Circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={w} />;
      })}
    </Svg>
  );
}
