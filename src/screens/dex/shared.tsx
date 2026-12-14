// Pezzi comuni alle pagine del Pokédex
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { Image } from '../../ui/Img';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { useNav } from '../../state/nav';
import { P, pname } from '../../core/db';
import { SPRITES } from '../../data/images';
import { Press } from '../../ui/kit';
import { F } from '../../ui/theme';

export function Page({ children }: { children: React.ReactNode }) {
  const c = useColors();
  const ins = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: ins.bottom + 30 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

/** griglia di mini Pokémon toccabili */
export function MiniPokes({ ids, sub }: { ids: number[]; sub: (i: number, k: number) => string }) {
  const c = useColors();
  const nav = useNav();
  const [n, setN] = useState(24);
  return (
    <View>
      <View style={st.mini}>
        {ids.slice(0, n).map((id, k) => {
          const p = P[id];
          return (
            <Press key={id + '-' + k} onPress={() => nav.push({ name: 'poke', i: id })} style={[st.miniP, { backgroundColor: c.soft }]}>
              <Image source={SPRITES[id]} style={{ width: 42, height: 42 }} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Text style={[st.miniN, { color: c.ink }]} numberOfLines={2}>{pname(p)}</Text>
                <Text style={[st.miniS, { color: c.muted }]}>{sub(id, k)}</Text>
              </View>
            </Press>
          );
        })}
      </View>
      {ids.length > n ? (
        <Pressable onPress={() => setN(n + 48)} style={[st.more, { backgroundColor: c.soft }]}>
          <Text style={{ fontFamily: F.bodyBold, color: c.ink }}>Mostra altri ({ids.length - n})</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ================= Pokémon ================= */
export type DexSec = 'info' | 'stats' | 'evo' | 'moves';

const st = StyleSheet.create({
  mini: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  miniP: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, padding: 6 },
  miniN: { fontFamily: F.bodyBold, fontSize: 14 },
  miniS: { fontFamily: F.body, fontSize: 12 },
  more: { marginTop: 10, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
