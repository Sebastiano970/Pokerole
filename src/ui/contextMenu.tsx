// Menu del tasto destro (versione per PC): compare dove clicchi, si chiude con Esc o cliccando fuori
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, type PressableStateCallbackType, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useColors } from '../state/store';
import { alpha, F } from './theme';

export interface MenuItem {
  label: string;
  onPress: () => void;
  danger?: boolean;
  /** riga separatrice prima di questa voce */
  sep?: boolean;
}
type Open = (e: { nativeEvent: { pageX: number; pageY: number } }, items: MenuItem[]) => void;
const Ctx = createContext<Open | null>(null);

/** clic col tasto destro (solo nel browser; sul telefono la proprietà viene ignorata) */
export const onRightClick = (fn: (e: { nativeEvent: { pageX: number; pageY: number } }) => void) => ({ onContextMenu: fn }) as object;

/** apre il menu; null dove non c'è (telefono) */
export const useContextMenu = () => useContext(Ctx);

const W = 230;
const ROW = 38;

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const [m, setM] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  const open: Open = (e, items) => {
    const h = items.length * ROW + items.filter((i) => i.sep).length * 9 + 12;
    setM({ x: Math.min(e.nativeEvent.pageX, width - W - 8), y: Math.min(e.nativeEvent.pageY, height - h - 8), items });
  };
  useEffect(() => {
    if (!m) return;
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 120, useNativeDriver: true }).start();
    const doc = (globalThis as { document?: { addEventListener: Function; removeEventListener: Function } }).document;
    if (!doc) return;
    const k = (e: { key: string }) => e.key === 'Escape' && setM(null);
    doc.addEventListener('keydown', k);
    return () => doc.removeEventListener('keydown', k);
  }, [m, a]);
  return (
    <Ctx.Provider value={open}>
      {children}
      {m ? (
        <View style={StyleSheet.absoluteFill}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setM(null)} {...onRightClick(() => setM(null))} accessibilityLabel="Chiudi il menu" />
          <Animated.View
            style={[
              st.menu,
              { left: m.x, top: m.y, backgroundColor: c.surface, borderColor: c.line, opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] },
            ]}
          >
            {m.items.map((it, i) => (
              <View key={i}>
                {it.sep ? <View style={[st.sep, { backgroundColor: c.line }]} /> : null}
                <Pressable
                  onPress={() => {
                    setM(null);
                    it.onPress();
                  }}
                  style={(ps: PressableStateCallbackType) => [st.row, { backgroundColor: (ps as { hovered?: boolean }).hovered || ps.pressed ? alpha(it.danger ? c.danger : c.ink, 0.09) : 'transparent' }]}
                >
                  <Text style={[st.t, { color: it.danger ? c.danger : c.ink }]} numberOfLines={1}>{it.label}</Text>
                </Pressable>
              </View>
            ))}
          </Animated.View>
        </View>
      ) : null}
    </Ctx.Provider>
  );
}

const st = StyleSheet.create({
  menu: { position: 'absolute', width: W, borderRadius: 14, borderWidth: 1, padding: 6, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
  row: { height: ROW, borderRadius: 9, paddingHorizontal: 12, justifyContent: 'center' },
  t: { fontFamily: F.bodySemi, fontSize: 14 },
  sep: { height: 1, marginVertical: 4, marginHorizontal: 6 },
});
