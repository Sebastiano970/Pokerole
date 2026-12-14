// Testo con la «Dimensione del testo» delle Impostazioni (A− / Normale / A+): moltiplica fontSize e lineHeight.
// Lo usa tutta l'app al posto del Text di React Native (metro.config.js lo mette al suo posto).
// React 19: il ref arriva come prop normale e passa insieme alle altre.
import { type ComponentProps, useSyncExternalStore } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import { subscribeText, textScale } from '../../core/prefs';

const useScale = () => useSyncExternalStore(subscribeText, () => textScale());

function scaled<S>(style: S, k: number): S {
  if (k === 1 || !style) return style;
  const f = StyleSheet.flatten(style as never) as { fontSize?: number; lineHeight?: number } | undefined;
  if (!f || (f.fontSize == null && f.lineHeight == null)) return style;
  return [style, { ...(f.fontSize != null ? { fontSize: f.fontSize * k } : {}), ...(f.lineHeight != null ? { lineHeight: f.lineHeight * k } : {}) }] as unknown as S;
}

export function Text(p: ComponentProps<typeof RNText>) {
  const k = useScale();
  return <RNText {...p} style={scaled(p.style, k)} />;
}

export function TextInput(p: ComponentProps<typeof RNTextInput>) {
  const k = useScale();
  return <RNTextInput {...p} style={scaled(p.style, k)} />;
}
