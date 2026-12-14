// Tessera dell'allenatore in cima alla scheda: la disegna LookCard con l'aspetto scelto nello Studio.
// Toccando il ritratto si vede (o si aggiunge) la foto; sotto c'è l'unico tasto «Studio della tessera».
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '../../state/store';
import { useNav } from '../../state/nav';
import type { Sheet } from '../../core/types';
import type { Trainer } from '../../core/trainer';
import { lookOf } from '../../core/look';
import { useArea } from '../../ui/area';
import { LookCard } from '../../ui/LookCard';
import { F } from '../../ui/theme';

export const CARD_GRADS: [string, string, string, boolean][] = [
  ['Menta', '#7FE3D2', '#7B8CF7', false],
  ['Rosa', '#FFB3D1', '#C4A4F7', false],
  ['Pesca', '#FFD27F', '#FF9A86', false],
  ['Prato', '#CDF29F', '#7FDCC4', false],
  ['Cielo', '#C7B3FF', '#8CC4FF', false],
  ['Sole', '#FFF183', '#FFC063', false],
  ['Notte', '#3A3F52', '#15161C', true],
  ['Perla', '#F2F3F6', '#D8DAE2', false],
  // stili del primo profilo
  ['Viola', '#A685DD', '#4E2F80', true],
  ['Mare', '#6FD3F0', '#0B6F8F', true],
  ['Bosco', '#8FE3B0', '#1D6B42', true],
  ['Brace', '#FFB37A', '#B0441B', true],
];

export function TrainerScene({ t, comps, remote, onPhoto, round }: { t: Trainer; comps: Sheet[]; remote?: boolean; onPhoto: () => void; round?: boolean }) {
  const c = useColors();
  const nav = useNav();
  const { width: AW } = useArea();
  const w = Math.min(round ? 420 : AW - 32, 520);
  // la tessera è verticale (tipo profilo): non serve tutta la larghezza
  const cw = Math.min(w, 340);
  return (
    <View style={[st.wrap, round ? { paddingHorizontal: 0 } : null]}>
      <LookCard L={lookOf(t)} t={t} comps={comps} width={cw} live onPortrait={onPhoto} />
      {remote ? null : (
        <Pressable onPress={() => nav.push({ name: 'studio' })} style={({ pressed }) => [{ width: w, opacity: pressed ? 0.8 : 1 }]} accessibilityRole="button" accessibilityLabel="Apri lo Studio della tessera">
          <LinearGradient colors={c.dark ? ['#3A2230', '#16303C'] : ['#FFE3EE', '#E3F4FA']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={st.row}>
            <View style={[st.ic, { backgroundColor: '#FF5C8A' }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 013 3L8 18.5z" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[st.t, { color: c.ink }]}>Studio della tessera</Text>
              <Text style={[st.s, { color: c.muted }]}>Sfondo, foto, lamine, cornici, adesivi, carattere</Text>
            </View>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M9 5 L16 12 L9 19" />
            </Svg>
          </LinearGradient>
        </Pressable>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 12 },
  ic: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  t: { fontFamily: F.bodyBold, fontSize: 14.5 },
  s: { fontFamily: F.body, fontSize: 12.5 },
});
