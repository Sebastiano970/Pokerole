// Scelta dello strumento tenuto
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from '../ui/Img';
import { useColors } from '../state/store';
import { BottomSheet } from '../ui/overlay';
import { F } from '../ui/theme';
import { IconSearch } from '../ui/icons';
import { ITEMS, norm } from '../core/db';
import { ITEM_IMG } from '../data/images';

export default function ItemPicker({ visible, current, onPick, onClose }: { visible: boolean; current?: string; onPick: (id: string) => void; onClose: () => void }) {
  const c = useColors();
  const [q, setQ] = useState('');
  useEffect(() => {
    if (visible) setQ('');
  }, [visible]);
  const list = useMemo(() => {
    const n = norm(q);
    return ITEMS.filter((x) => !n || norm(x.en + ' ' + x.it + ' ' + x.fx).indexOf(n) >= 0);
  }, [q]);
  let last = '';
  return (
    <BottomSheet visible={visible} onClose={onClose} full title="Strumento tenuto">
      <View style={[st.search, { backgroundColor: c.soft }]}>
        <IconSearch color={c.muted} size={18} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Cerca uno strumento, in italiano o inglese"
          placeholderTextColor={c.muted}
          style={[st.in, { color: c.ink }]}
        />
      </View>
      {!q ? (
        <Pressable onPress={() => onPick('')} style={[st.row, { backgroundColor: !current ? c.soft : 'transparent', borderColor: c.line }]}>
          <View style={[st.ic, { backgroundColor: c.soft }]}>
            <Text style={{ color: c.muted, fontSize: 20 }}>–</Text>
          </View>
          <Text style={[st.nm, { color: c.ink }]}>Nessuno strumento</Text>
        </Pressable>
      ) : null}
      {list.map((x) => {
        const head = x.cat !== last ? x.cat : null;
        last = x.cat;
        const on = current === x.id;
        return (
          <View key={x.id}>
            {head ? <Text style={[st.cat, { color: c.muted }]}>{head}</Text> : null}
            <Pressable
              onPress={() => onPick(x.id)}
              style={({ pressed }) => [st.row, { backgroundColor: on ? c.soft : pressed ? c.soft : 'transparent', borderColor: on ? c.accent : c.line }]}
            >
              <View style={[st.ic, { backgroundColor: c.soft }]}>
                {ITEM_IMG[x.id] ? <Image source={ITEM_IMG[x.id]} style={{ width: 30, height: 30 }} contentFit="contain" /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.nm, { color: c.ink }]}>
                  {x.it} <Text style={{ color: c.muted, fontFamily: F.body }}>{x.en}</Text>
                </Text>
                <Text style={[st.fx, { color: c.muted }]}>{x.fx}</Text>
              </View>
            </Pressable>
          </View>
        );
      })}
      {!list.length ? <Text style={[st.fx, { color: c.muted, textAlign: 'center', marginTop: 20 }]}>Nessuno strumento trovato.</Text> : null}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  search: { height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginBottom: 10 },
  in: { flex: 1, fontFamily: F.bodySemi, fontSize: 16, paddingVertical: 0 },
  cat: { fontFamily: F.bodyBold, fontSize: 14, marginTop: 16, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1, padding: 10, marginBottom: 6 },
  ic: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nm: { fontFamily: F.bodyBold, fontSize: 16 },
  fx: { fontFamily: F.body, fontSize: 14, lineHeight: 19 },
});
