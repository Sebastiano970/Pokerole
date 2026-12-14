import Svg, { Path } from 'react-native-svg';

/** freccia ▾ accanto al nome nella capsula: «tocca per cambiare lobby» */
export function Chevron({ color = '#9FB3BF' }: { color?: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6 9l6 6 6-6" />
    </Svg>
  );
}

