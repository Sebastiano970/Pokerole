// Pulsante: normale, principale (sfumato nel colore guida), pericolo, contorno
import React from 'react';
import { type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { Press } from './Press';
import { inkOn, useAccent } from './accent';

/* ---------- pulsante ---------- */
export function Btn({
  label, onPress, kind = 'plain', small, disabled, style, icon,
}: {
  label: string;
  onPress?: () => void;
  kind?: 'plain' | 'primary' | 'danger' | 'ghost';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: React.ReactNode;
}) {
  const c = useColors();
  const acc = useAccent();
  const bg = kind === 'primary' ? acc : kind === 'danger' ? c.dangerSoft : kind === 'ghost' ? 'transparent' : c.soft;
  const fg = kind === 'primary' ? inkOn(acc) : kind === 'danger' ? c.danger : c.ink;
  return (
    <Press
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={[
        st.btn,
        small && st.btnSm,
        { backgroundColor: bg, opacity: disabled ? 0.45 : 1, borderColor: kind === 'ghost' ? c.line : 'transparent' },
        style,
      ]}
    >
      {icon}
      <Text style={[st.btnTxt, small && { fontSize: 14 }, { color: fg, position: 'relative' }]}>{label}</Text>
    </Press>
  );
}

const st = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 50, paddingHorizontal: 18, borderRadius: 25, borderWidth: 1 },
  btnSm: { height: 40, paddingHorizontal: 14, borderRadius: 20 },
  btnTxt: { fontFamily: F.bodyBold, fontSize: 16 },
});
