// Scena del tipo (stile Poster): sfumatura, simbolo del tipo grande e tagliato dai bordi, alone di luce, ombra a terra
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useColors } from '../state/store';
import { typeGrad } from './poster';
import { TypeGlyph } from './components/TypeGlyph';

/** sfondo sfumato con il simbolo: riempie il contenitore (che deve avere overflow hidden) */
export function SceneBg({ type, glyph = 560, gx = 60, gy = -190, angle = 165 }: { type: string; glyph?: number; gx?: number; gy?: number; angle?: number }) {
  const c = useColors();
  const [c1, c2] = typeGrad(type, c.dark);
  const a = (angle * Math.PI) / 180;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[c1, c2]} start={{ x: 0.5 - Math.sin(a) / 2, y: 0.5 + Math.cos(a) / 2 }} end={{ x: 0.5 + Math.sin(a) / 2, y: 0.5 - Math.cos(a) / 2 }} style={StyleSheet.absoluteFill} />
      <View style={{ position: 'absolute', left: gx, top: gy }}>
        <TypeGlyph t={type} size={glyph} color="#FFFFFF" opacity={c.dark ? 0.13 : 0.36} />
      </View>
    </View>
  );
}

/** macchia sfumata: alone chiaro dietro al Pokémon oppure ombra a terra */
export function Blur({ w, h, color, opacity = 1 }: { w: number; h: number; color: string; opacity?: number }) {
  const id = 'bl' + color.replace('#', '') + w;
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} opacity={opacity}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={1} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${id})`} />
    </Svg>
  );
}
