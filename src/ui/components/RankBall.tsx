// Sfere dei ranghi in vettoriale, ridisegnate dalle immagini originali (nitide a ogni misura)
import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg';

const K = '#1B1B1D';
const TOP: Record<string, string> = { Starter: '#FFFFFF', Rookie: '#E8322E', Standard: '#2B93C8', Advanced: '#F2C81E', Expert: '#7FC29B', Ace: '#E3262B', Master: '#8E4FA0', Champion: '#F2CB1F' };

export function RankBall({ rank, size = 22 }: { rank: string; size?: number }) {
  const id = 'rb' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const top = TOP[rank] || TOP.Rookie;
  const bottom = rank === 'Expert' ? '#7FC29B' : rank === 'Ace' ? '#E3262B' : '#FFFFFF';
  const band = rank === 'Expert' ? '#E8622A' : rank === 'Champion' ? '#2BB7B3' : K;
  const ring = rank === 'Champion' ? '#2BB7B3' : K;
  const core = rank === 'Expert' ? '#E8622A' : '#FFFFFF';
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityLabel={'Rango ' + rank}>
      <Defs>
        <ClipPath id={id}>
          <Circle cx={20} cy={20} r={17.5} />
        </ClipPath>
      </Defs>
      <Circle cx={20} cy={20} r={17.5} fill={bottom} />
      <G clipPath={`url(#${id})`}>
        <Path d="M0 0h40v20H0z" fill={top} />
        {rank === 'Starter' ? <Path d="M26 6.5l4.5 4" stroke="#DADADA" strokeWidth={3} strokeLinecap="round" /> : null}
        {rank === 'Standard' ? <Path d="M3 13l7-7 3.5 3.5-8 8zM37 13l-7-7-3.5 3.5 8 8z" fill="#E8322E" /> : null}
        {rank === 'Advanced' ? <Path d="M13 2h14v9a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3z" fill="#3A3A3C" /> : null}
        {rank === 'Expert' ? <Circle cx={20} cy={20} r={13.5} fill="none" stroke="#3F8F68" strokeWidth={2.2} /> : null}
        {rank === 'Master' ? (
          <>
            <Circle cx={9.5} cy={8.5} r={5} fill="#D94F9A" stroke={K} strokeWidth={1.4} />
            <Circle cx={30.5} cy={8.5} r={5} fill="#D94F9A" stroke={K} strokeWidth={1.4} />
            <Path d="M16.5 14.5v-5l3.5 3.5 3.5-3.5v5" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
          </>
        ) : null}
        <Path d="M0 20h40" stroke={band} strokeWidth={3.6} />
        {rank === 'Ace' ? (
          <>
            {/* Pregio Ball: la fascia nera si allarga ai lati, con un filo rosso */}
            <Circle cx={2.5} cy={20} r={7} fill={K} />
            <Circle cx={37.5} cy={20} r={7} fill={K} />
            <Path d="M0 20h9.5M30.5 20H40" stroke="#E3262B" strokeWidth={1.5} />
            <Ellipse cx={29} cy={9} rx={4.2} ry={1.8} fill="#fff" transform="rotate(38 29 9)" />
          </>
        ) : null}
      </G>
      <Circle cx={20} cy={20} r={17.5} fill="none" stroke={K} strokeWidth={2.6} />
      <Circle cx={20} cy={20} r={5.8} fill={core} stroke={ring} strokeWidth={2.4} />
    </Svg>
  );
}

/** la sfera della fascia della scheda: metà superiore del colore del tipo */
export function BeltBall({ size = 56, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Circle cx={20} cy={20} r={17.5} fill="#fff" />
      <Path d="M2.5 20a17.5 17.5 0 0 1 35 0z" fill={color} />
      <Path d="M2.5 20h35" stroke="#1B1A20" strokeWidth={3.6} />
      <Circle cx={20} cy={20} r={17.5} fill="none" stroke="#1B1A20" strokeWidth={3.6} />
      <Circle cx={20} cy={20} r={6} fill="#fff" stroke="#1B1A20" strokeWidth={3.6} />
    </Svg>
  );
}
