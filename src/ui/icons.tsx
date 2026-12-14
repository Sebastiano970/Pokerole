// Icone vettoriali (stessi disegni dell'HTML)
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { size?: number; color?: string; stroke?: number };

export const IconBack = ({ size = 20, color = '#fff', stroke = 2.6 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M15 5l-7 7 7 7" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
export const IconChevron = ({ size = 20, color = '#fff', stroke = 2.6, dir = 'down' }: P & { dir?: 'down' | 'left' | 'right' | 'up' }) => {
  const d = dir === 'down' ? 'M6 9l6 6 6-6' : dir === 'up' ? 'M6 15l6-6 6 6' : dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={d} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
};
export const IconShield = ({ size = 21, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
    <Path d="M12 8v5M12 16.2v.3" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
  </Svg>
);
export const IconTrash = ({ size = 19, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
export const IconPlus = ({ size = 22, color = '#fff', stroke = 2.4 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 6v12M6 12h12" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);
export const IconClose = ({ size = 20, color = '#fff', stroke = 2.6 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);
export const IconSearch = ({ size = 20, color = '#fff', stroke = 2.4 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={10.5} cy={10.5} r={6.5} stroke={color} strokeWidth={stroke} />
    <Path d="M15.5 15.5L21 21" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
  </Svg>
);
export const IconGrid = ({ size = 22, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={3.5} y={3.5} width={7} height={7} rx={2.2} stroke={color} strokeWidth={2.4} />
    <Rect x={13.5} y={3.5} width={7} height={7} rx={2.2} stroke={color} strokeWidth={2.4} />
    <Rect x={3.5} y={13.5} width={7} height={7} rx={2.2} stroke={color} strokeWidth={2.4} />
    <Rect x={13.5} y={13.5} width={7} height={7} rx={2.2} stroke={color} strokeWidth={2.4} />
  </Svg>
);
export const IconCards = ({ size = 22, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={3} y={4} width={13} height={16} rx={2.5} stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
    <Path d="M19 7v12a2 2 0 0 1-2 2H7" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
    <Path d="M6.5 9h6M6.5 12.5h6" stroke={color} strokeWidth={2.2} />
  </Svg>
);
export const IconDex = ({ size = 22, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={4} y={2.5} width={16} height={19} rx={3} stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
    <Circle cx={12} cy={10} r={4} stroke={color} strokeWidth={2.2} />
    <Circle cx={12} cy={10} r={1.3} fill={color} />
    <Path d="M8 17.5h8" stroke={color} strokeWidth={2.2} />
  </Svg>
);
/** tesserino: l'allenatore */
export const IconTrainer = ({ size = 22, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={2.2} />
    <Path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
  </Svg>
);
/** gruppo di persone: le lobby */
export const IconLobby = ({ size = 22, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={9} cy={8.5} r={3.3} stroke={color} strokeWidth={2.2} />
    <Path d="M3 19.5c.9-3 3.2-4.6 6-4.6s5.1 1.6 6 4.6" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    <Path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.8c1.7.6 2.9 2 3.5 4.2" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
  </Svg>
);
/** foglia: i Pokémon selvatici */
export const IconWild = ({ size = 22, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 19c0-8 5-14 15-15-.5 9-6 15-14 15H5Z" stroke={color} strokeWidth={2.2} strokeLinejoin="round" />
    <Path d="M5 19c3-4 6-7 10-9.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
  </Svg>
);
export const IconStar = ({ size = 34, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill={color} />
  </Svg>
);
export const IconCross = ({ size = 20, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x={9} y={3} width={6} height={18} rx={1.5} fill={color} />
    <Rect x={3} y={9} width={18} height={6} rx={1.5} fill={color} />
  </Svg>
);
export const IconCheck = ({ size = 16, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
export const IconMenu = ({ size = 22, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={5} r={2} fill={color} />
    <Circle cx={12} cy={12} r={2} fill={color} />
    <Circle cx={12} cy={19} r={2} fill={color} />
  </Svg>
);

export const IconMale = ({ size = 18, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={10} cy={14} r={5.6} stroke={color} strokeWidth={2.6} />
    <Path d="M14.2 9.8L20 4M14.5 4H20v5.5" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
export const IconFemale = ({ size = 18, color = '#fff' }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={9} r={5.6} stroke={color} strokeWidth={2.6} />
    <Path d="M12 14.6V22M8.5 18.6h7" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
  </Svg>
);

/** Poké Ball: a colori se "on", grigia se nel PC */
export const PokeBall = ({ size = 22, on = true }: { size?: number; on?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={10.5} fill={on ? '#fff' : '#d9dee6'} stroke="#1b2433" strokeWidth={1.6} />
    <Path d="M1.5 12a10.5 10.5 0 0 1 21 0z" fill={on ? '#e3350d' : '#9aa3b1'} stroke="#1b2433" strokeWidth={1.6} />
    <Path d="M1.5 12h21" stroke="#1b2433" strokeWidth={2} />
    <Circle cx={12} cy={12} r={3.4} fill="#fff" stroke="#1b2433" strokeWidth={1.8} />
  </Svg>
);
