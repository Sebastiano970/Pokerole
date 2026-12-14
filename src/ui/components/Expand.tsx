// Riga che apre e chiude un contenuto: la freccia ruota, il contenuto scende e sfuma (anche quando si chiude)
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../state/store';
import { IconChevron } from '../icons';
import { EASE_OUT } from '../motion';
import { F } from '../theme';

/** heading: titolo grande come quello di una card (per una card intera che si apre e chiude) */
export function Expand({ title, children, heading, trail }: { title: string; children: React.ReactNode; heading?: boolean; /** freccia a destra, come le righe del prototipo */ trail?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (open) {
      setShown(true);
      Animated.timing(a, { toValue: 1, duration: 300, easing: EASE_OUT, useNativeDriver: true }).start();
    } else {
      Animated.timing(a, { toValue: 0, duration: 200, easing: EASE_OUT, useNativeDriver: true }).start(({ finished }) => finished && setShown(false));
    }
  }, [open, a]);
  return (
    <View style={{ marginTop: heading || trail ? 0 : 10 }}>
      <Pressable onPress={() => setOpen(!open)} style={st.expH} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        {trail ? <Text style={[st.expT, { color: c.ink, flex: 1 }]}>{title}</Text> : null}
        <Animated.View style={{ transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }] }}>
          <IconChevron dir="right" size={heading ? 20 : 16} color={c.muted} />
        </Animated.View>
        {trail ? null : <Text style={[heading ? st.expTH : st.expT, { color: c.ink, flex: 1 }]}>{title}</Text>}
      </Pressable>
      {shown ? (
        <Animated.View style={{ marginTop: heading ? 10 : 6, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }}>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  expH: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  expT: { fontFamily: F.bodyBold, fontSize: 15 },
  expTH: { fontFamily: F.display, fontSize: 18 },
});
