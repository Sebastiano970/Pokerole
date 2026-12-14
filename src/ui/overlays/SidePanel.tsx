// Pannello che entra da destra (ingranaggio dell'Hub → Impostazioni rapide); si chiude toccando fuori o trascinandolo a destra
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { EASE, EASE_OUT } from '../motion';

export function SidePanel({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const c = useColors();
  const ins = useSafeAreaInsets();
  const WW = Dimensions.get('window').width;
  const W = Math.min(380, Math.round(WW * 0.88));
  const [mounted, setMounted] = useState(visible);
  const x = useRef(new Animated.Value(W)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      x.setValue(W);
      requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(x, { toValue: 0, duration: 460, easing: EASE_OUT, useNativeDriver: true }),
          Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
        ]).start();
      });
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(x, { toValue: W, duration: 380, easing: EASE, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: 320, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dx)),
        onPanResponderRelease: (_, g) => {
          if (g.dx > 100 || g.vx > 1.1) onClose();
          else Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        },
      }),
    [drag, onClose],
  );

  if (!mounted) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay, opacity: fade }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Chiudi" />
      </Animated.View>
      <Animated.View
        {...pan.panHandlers}
        style={[st.panel, { width: W, backgroundColor: c.bg, paddingTop: ins.top + 12, paddingBottom: ins.bottom + 12, transform: [{ translateX: Animated.add(x, drag) }] }]}
        accessibilityViewIsModal
      >
        <View style={st.head}>
          <Text style={[st.title, { color: c.ink }]}>{title}</Text>
          <Pressable onPress={onClose} style={[st.x, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Chiudi">
            <Text style={[st.xT, { color: c.ink }]}>×</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20, gap: 10 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  panel: { position: 'absolute', top: 0, bottom: 0, right: 0, borderTopLeftRadius: 28, borderBottomLeftRadius: 28, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontFamily: F.display, fontSize: 24 },
  x: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  xT: { fontFamily: F.bodyBold, fontSize: 20, marginTop: -2 },
});
