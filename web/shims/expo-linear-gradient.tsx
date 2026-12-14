import React from 'react';
import { View } from './react-native';
export function LinearGradient(p: any) {
  const s = p.start || { x: 0.5, y: 0 }, e = p.end || { x: 0.5, y: 1 };
  const ang = Math.atan2(e.x - s.x, -(e.y - s.y)) * 180 / Math.PI;
  const stops = p.colors.map((c: string, i: number) => c + (p.locations ? ' ' + p.locations[i] * 100 + '%' : '')).join(',');
  return <View {...p} style={[p.style, { backgroundImage: `linear-gradient(${ang}deg, ${stops})` }]}>{p.children}</View>;
}
