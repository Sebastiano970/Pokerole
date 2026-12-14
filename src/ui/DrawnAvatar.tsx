// Avatar disegnati del primo profilo: busto con il cappellino colorato (6 varianti, dalla bozza G3)
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export const AVATAR_LOOK: { skin: string; cap: string }[] = [
  { skin: '#F1E7FF', cap: '#D8402B' },
  { skin: '#FFE9D6', cap: '#1BA6CF' },
  { skin: '#F5E1C8', cap: '#3FD483' },
  { skin: '#E7C7A6', cap: '#F2C81E' },
  { skin: '#FFE9D6', cap: '#7A4FB5' },
  { skin: '#D9B38C', cap: '#13202A' },
];

/** disegnato su 64 px e scalato: testa, spalle, calotta e visiera del cappellino */
export function DrawnAvatar({ i, size }: { i: number; size: number }) {
  const a = AVATAR_LOOK[i] ?? AVATAR_LOOK[0];
  const k = size / 64;
  const box = (l: number, t: number, w: number, h: number, extra: object) => ({ position: 'absolute' as const, left: l * k, top: t * k, width: w * k, height: h * k, ...extra });
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#DCEBF1' }} accessibilityRole="image" accessibilityLabel={'Avatar ' + (i + 1)}>
      <LinearGradient colors={['rgba(255,255,255,0.6)', 'rgba(255,255,255,0)']} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <View style={box(20.48, 14.08, 23.04, 23.04, { borderRadius: 11.52 * k, backgroundColor: a.skin })} />
      <View style={box(8.96, 39.68, 46.08, 38.4, { borderTopLeftRadius: 23.04 * k, borderTopRightRadius: 23.04 * k, backgroundColor: a.skin })} />
      <View style={box(16.64, 8.96, 30.72, 12.8, { borderTopLeftRadius: 11.52 * k, borderTopRightRadius: 11.52 * k, borderBottomLeftRadius: 2.56 * k, borderBottomRightRadius: 2.56 * k, backgroundColor: a.cap })} />
      <View style={box(12.8, 17.92, 23.04, 4.48, { borderRadius: 2.56 * k, backgroundColor: a.cap })} />
    </View>
  );
}
