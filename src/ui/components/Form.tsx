// Campi: etichetta, testo, numero, menu a tendina
import React, { useEffect, useState } from 'react';
import { Pressable, type StyleProp, StyleSheet, Text, TextInput, type TextStyle, View, type ViewStyle } from 'react-native';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { type Option, useOverlay } from '../overlay';
import { IconChevron } from '../icons';

/* ---------- campo con etichetta ---------- */
export function Field({ label, children, style }: { label: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ flex: 1, minWidth: 130 }, style]}>
      <Text style={[st.fLabel, { color: c.muted }]}>{label}</Text>
      {children}
    </View>
  );
}

export function Input(p: React.ComponentProps<typeof TextInput>) {
  const c = useColors();
  return (
    <TextInput
      placeholderTextColor={c.muted}
      {...p}
      style={[st.input, { backgroundColor: c.soft, color: c.ink }, p.style]}
    />
  );
}

/** campo numerico che salva quando si finisce di scrivere */
export function NumInput({ value, onChange, min, max, editable, style }: { value: number; onChange: (v: number) => void; min: number; max: number; editable?: boolean; style?: StyleProp<TextStyle> }) {
  const [t, setT] = useState(String(value));
  useEffect(() => setT(String(value)), [value]);
  const done = () => {
    const n = parseInt(t, 10);
    const v = isNaN(n) ? value : Math.max(min, Math.min(max, n));
    setT(String(v));
    if (v !== value) onChange(v);
  };
  return <Input value={t} onChangeText={setT} onEndEditing={done} onBlur={done} keyboardType="number-pad" editable={editable} style={style} selectTextOnFocus />;
}

/** menu a tendina che apre la lista in basso */
export function Select<V extends string | number>({ value, options, onChange, title, placeholder, style, icon }: {
  /** disegno a sinistra della scelta (sfera del rango, simbolo del tipo) */
  icon?: React.ReactNode;
  value: V | null;
  options: Option<V>[];
  onChange: (v: V) => void;
  title: string;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const ov = useOverlay();
  const cur = options.find((o) => o.value === value);
  return (
    <Pressable
      onPress={() => ov.select(title, options, value, onChange)}
      style={({ pressed }) => [st.input, st.select, { backgroundColor: pressed ? c.line : c.soft }, style]}
      accessibilityRole="button"
      accessibilityLabel={title + ': ' + (cur?.label || placeholder || '')}
    >
      {icon}
      <Text style={{ flex: 1, color: cur ? c.ink : c.muted, fontFamily: F.bodyBold, fontSize: 16.5 }} numberOfLines={1}>
        {cur?.label || placeholder || '—'}
      </Text>
      <IconChevron dir="right" size={18} color={c.muted} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  fLabel: { fontFamily: F.bodySemi, fontSize: 13.5, marginBottom: 8 },
  input: { height: 54, borderRadius: 20, paddingHorizontal: 16, fontFamily: F.bodyBold, fontSize: 16.5 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
