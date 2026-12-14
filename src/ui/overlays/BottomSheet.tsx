// Finestra che sale dal basso, si chiude trascinandola giù
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DESK_MIN, PHONE_DEVICE } from '../area';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { EASE, EASE_OUT } from '../motion';
import { useKeyboardHeight } from '../keyboard';

/* ---------- finestra che sale dal basso ---------- */
export function BottomSheet({
  visible, onClose, children, full, title, right, scroll = true,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  full?: boolean;
  title?: string;
  right?: React.ReactNode;
  scroll?: boolean;
}) {
  const c = useColors();
  const ins = useSafeAreaInsets();
  const H = Dimensions.get('window').height;
  const WW = Dimensions.get('window').width;
  // su PC: finestra centrata e larga al massimo 620 px invece di un foglio da bordo a bordo
  const desk = WW >= DESK_MIN && !PHONE_DEVICE;
  const deskBox = desk ? { left: (WW - Math.min(620, WW - 80)) / 2, right: (WW - Math.min(620, WW - 80)) / 2, bottom: 32, borderRadius: 28 } : null;
  // tastiera aperta: la finestra sale sopra la tastiera e si accorcia (il contenuto si scorre)
  const kb = useKeyboardHeight();
  const [mounted, setMounted] = useState(visible);
  const y = useRef(new Animated.Value(H)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      y.setValue(H);
      requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(y, { toValue: 0, duration: 460, easing: EASE_OUT, useNativeDriver: true }),
          Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
        ]).start();
      });
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(y, { toValue: H, duration: 380, easing: EASE, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: 320, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6,
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 110 || g.vy > 1.2) onClose();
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
        style={[
          st.sheet,
          { backgroundColor: c.surface, paddingBottom: kb ? 8 : ins.bottom + 8, transform: [{ translateY: Animated.add(y, drag) }] },
          full ? { top: desk ? 32 : ins.top + 10 } : { maxHeight: kb ? H - kb - ins.top - 16 : H * 0.86 },
          deskBox,
          kb ? { bottom: kb + (deskBox ? 12 : 0) } : null,
        ]}
      >
        <View {...pan.panHandlers} style={st.grabZone}>
          <View style={[st.grab, { backgroundColor: c.line }]} />
          {title || right ? (
            <View style={st.head}>
              {title ? <Text style={[st.title, { color: c.ink }]}>{title}</Text> : <View />}
              {right}
            </View>
          ) : null}
        </View>
        {scroll ? (
          <ScrollView style={full ? { flex: 1 } : { flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}>
            {children}
          </ScrollView>
        ) : (
          <View style={{ flex: full ? 1 : undefined }}>{children}</View>
        )}
      </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: 'hidden' },
  grabZone: { paddingTop: 10, paddingBottom: 6, paddingHorizontal: 16 },
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  title: { fontFamily: F.display, fontSize: 20 },
});
