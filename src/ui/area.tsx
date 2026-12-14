// Larghezza dello spazio a disposizione: sul telefono è lo schermo, nella versione per PC è il pannello che contiene la pagina
import { createContext, type ReactNode, useContext, useState } from 'react';
import { type StyleProp, useWindowDimensions, View, type ViewStyle } from 'react-native';

/**
 * Impaginazioni: sotto i 700 px quella del telefono (barra in basso, pagine sopra);
 * da 700 a 1199 quella del tablet (barra laterale stretta, un pannello alla volta);
 * da 1200 in su quella del PC (elenco e pagina affiancati).
 */
export const DESK_MIN = 700;
export const SPLIT_MIN = 1200;

/**
 * Sul sito: telefono vero (iPhone, Android) anche quando è girato in orizzontale.
 * Schermo touch con il lato corto sotto i 600 px → sempre l'impaginazione del telefono, come nella 3.0.
 */
export const PHONE_DEVICE = (() => {
  const g = globalThis as { matchMedia?: (q: string) => { matches: boolean }; screen?: { width: number; height: number }; document?: unknown };
  if (!g.document || !g.matchMedia || !g.screen) return false;
  return g.matchMedia('(pointer: coarse)').matches && Math.min(g.screen.width, g.screen.height) < 600;
})();

const Ctx = createContext<{ width: number; height: number } | null>(null);

export function useArea() {
  const win = useWindowDimensions();
  return useContext(Ctx) ?? { width: win.width, height: win.height };
}

/** pannello che misura sé stesso e passa la sua larghezza alle pagine dentro */
export function Area({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const win = useWindowDimensions();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  return (
    <View style={[{ overflow: 'hidden' }, style]} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <Ctx.Provider value={size ?? { width: Math.min(win.width, 480), height: win.height }}>{size ? children : null}</Ctx.Provider>
    </View>
  );
}
