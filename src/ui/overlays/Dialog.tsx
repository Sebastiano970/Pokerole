// Finestra di conferma al centro
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../state/store';
import { F, R } from '../theme';
import { EASE_OUT } from '../motion';

/* ---------- finestra centrale di conferma ---------- */
export function Dialog({
  visible, title, text, okLabel, danger, onOk, onClose,
}: { visible: boolean; title: string; text: string; okLabel: string; danger?: boolean; onOk: () => void; onClose: () => void }) {
  const c = useColors();
  const [mounted, setMounted] = useState(visible);
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(a, { toValue: 1, duration: 260, easing: EASE_OUT, useNativeDriver: true }).start();
    } else if (mounted) Animated.timing(a, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setMounted(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  if (!mounted) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, st.center, { backgroundColor: c.overlay, opacity: a }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          style={[
            st.dialog,
            { backgroundColor: c.surface, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] },
          ]}
        >
          <Text style={[st.title, { color: c.ink, marginBottom: 6 }]}>{title}</Text>
          <Text style={[st.body, { color: c.muted }]}>{text}</Text>
          <View style={st.dlgBtns}>
            <Pressable onPress={onClose} style={[st.dlgBtn, { backgroundColor: c.soft }]}>
              <Text style={[st.dlgTxt, { color: c.ink }]}>Annulla</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onClose();
                onOk();
              }}
              style={[st.dlgBtn, { backgroundColor: danger ? c.danger : c.accent }]}
            >
              <Text style={[st.dlgTxt, { color: danger ? '#fff' : c.bg }]}>{okLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  title: { fontFamily: F.display, fontSize: 20 },
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 23 },
  center: { alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '86%', maxWidth: 420, borderRadius: R.xl, padding: 20 },
  dlgBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  dlgBtn: { paddingHorizontal: 18, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dlgTxt: { fontFamily: F.bodyBold, fontSize: 16 },
});
