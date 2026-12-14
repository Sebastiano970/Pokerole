// Riquadro dello strumento tenuto, nella testata della scheda
import { Pressable, StyleSheet, Text } from 'react-native';
import { F } from '../../ui/theme';
import { Image } from '../../ui/Img';
import type { Item } from '../../core/types';
import { ITEM_IMG } from '../../data/images';
import { useHeroInk } from '../../ui/Hero';
import { alpha } from '../../ui/theme';
import { IconPlus } from '../../ui/icons';

export function ItemSlot({ item, onPress, small }: { item: Item | null; onPress: () => void; small?: boolean }) {
  const ink = useHeroInk();
  if (small)
    // pillola sotto i tipi (testata della bozza S2)
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [st.pill, { borderColor: alpha(ink, 0.55), opacity: pressed ? 0.7 : 1 }, item ? { borderStyle: 'solid', backgroundColor: 'rgba(255,255,255,0.6)' } : null]}
        accessibilityLabel={item ? 'Strumento tenuto: ' + item.it + '. Tocca per cambiarlo' : 'Nessuno strumento tenuto. Tocca per sceglierlo'}
      >
        {item && ITEM_IMG[item.id] ? <Image source={ITEM_IMG[item.id]} style={{ width: 18, height: 18 }} contentFit="contain" /> : <IconPlus color={ink} size={12} />}
        <Text style={[st.pillT, { color: ink }]} numberOfLines={1}>
          {item ? item.it : 'Strumento'}
        </Text>
      </Pressable>
    );
  return (
    <Pressable
      onPress={onPress}
      style={[st.item, { borderColor: alpha(ink, 0.7) }, item && { borderStyle: 'solid', backgroundColor: 'rgba(255,255,255,0.3)' }]}
      accessibilityLabel={item ? 'Strumento tenuto: ' + item.it + '. Tocca per cambiarlo' : 'Nessuno strumento tenuto. Tocca per sceglierlo'}
    >
      {item && ITEM_IMG[item.id] ? <Image source={ITEM_IMG[item.id]} style={{ width: 34, height: 34 }} contentFit="contain" /> : <IconPlus color={ink} />}
    </Pressable>
  );
}

const st = StyleSheet.create({
  pill: { height: 24, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 170 },
  pillT: { fontFamily: F.bodyBold, fontSize: 11.5, flexShrink: 1 },
  item: { width: 52, height: 52, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
});
