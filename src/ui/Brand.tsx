// Marchio Tallgrass: simbolo (erba alta con gli occhi di Roto) e scritta, dagli SVG in assets/brand.
import Svg, { G, Path } from 'react-native-svg';

export const BRAND = { name: 'Tallgrass', lime: '#DAFC22', green: '#063F32' };

const MARK = 'M128 8Q153 -7 178 8L281 68Q306 83 306 112V231Q306 259 282 274L201 325Q218 247 279 196Q180 230 153 331Q153 228 177 165Q131 216 122 313Q105 228 18 196Q69 242 84 311L24 274Q0 259 0 231V112Q0 83 25 68ZM129 65a24 17 0 1 0 48 0a24 17 0 1 0 -48 0ZM33 132a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM80 179a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM189 179a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM219 150a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM249 121a15 15 0 1 0 30 0a15 15 0 1 0 -30 0Z';
// lettere della scritta (x, y dentro la scritta)
const WORD: [string, number, number][] = [
  ['M0 -43H118V-3H80V113H39V-3H0Z', 0, 62],
  ['M86 10V1H122V113H86V104C53 132 0 108 0 57S53 -18 86 10ZM36 57a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z', 100, 62],
  ['M0 -40L37 -62V113H0Z', 236, 62],
  ['M0 -40L37 -62V113H0Z', 290, 62],
  ['M85 10V1H121V107C121 163 59 174 10 140L29 114C52 130 86 130 85 102C52 127 0 105 0 55C0 7 52 -17 85 10ZM35 55a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z', 340, 62],
  ['M0 113V1H35V15Q45 -3 61 0V34Q36 31 36 62V113Z', 475, 62],
  ['M86 10V1H122V113H86V104C53 132 0 108 0 57S53 -18 86 10ZM36 57a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z', 544, 62],
  ['M93 10L78 36C62 27 38 24 38 34C38 46 97 40 97 78C97 118 42 127 0 102L16 75C37 88 60 91 60 81C60 69 3 75 3 36C3 1 50 -13 93 10Z', 675, 62],
  ['M93 10L78 36C62 27 38 24 38 34C38 46 97 40 97 78C97 118 42 127 0 102L16 75C37 88 60 91 60 81C60 69 3 75 3 36C3 1 50 -13 93 10Z', 778, 62],
];

/** solo il simbolo (306 × 331) */
export function TallgrassMark({ size = 32, color = BRAND.green }: { size?: number; color?: string }) {
  return (
    <Svg width={(size * 306) / 331} height={size} viewBox="0 0 306 331">
      <Path d={MARK} fill={color} fillRule="evenodd" />
    </Svg>
  );
}

/** simbolo + scritta «Tallgrass» (logo compatto) */
export function TallgrassLogo({ height = 32, color = BRAND.green, mark = true }: { height?: number; color?: string; mark?: boolean }) {
  const x0 = mark ? 0 : 250;
  const w = 1134 - x0;
  return (
    <Svg width={(height * w) / 258} height={height} viewBox={x0 + ' 0 ' + w + ' 258'} accessibilityLabel="Tallgrass">
      {mark ? (
        <G transform="translate(4 4) scale(0.75)">
          <Path d={MARK} fill={color} fillRule="evenodd" />
        </G>
      ) : null}
      <G transform="translate(254 19)">
        {WORD.map(([d, x, y], i) => (
          <Path key={i} d={d} transform={'translate(' + x + ' ' + y + ')'} fill={color} fillRule="evenodd" />
        ))}
      </G>
    </Svg>
  );
}
