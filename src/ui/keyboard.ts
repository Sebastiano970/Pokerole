// Altezza della tastiera del telefono (0 quando è chiusa), per tenere le finestre sopra la tastiera.
// App: eventi della tastiera di React Native. Sito: la parte di schermo che il browser lascia visibile (visualViewport).
import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

type VV = { height: number; offsetTop: number; addEventListener: (e: string, f: () => void) => void; removeEventListener: (e: string, f: () => void) => void };

export function useKeyboardHeight(): number {
  const [h, setH] = useState(0);
  useEffect(() => {
    const g = globalThis as { visualViewport?: VV; innerHeight?: number };
    if (g.visualViewport) {
      const vv = g.visualViewport;
      const upd = () => {
        const k = Math.max(0, Math.round((g.innerHeight ?? 0) - vv.height - vv.offsetTop));
        // sotto i 80 px non è una tastiera (barre del browser che compaiono e spariscono)
        setH(k > 80 ? k : 0);
      };
      upd();
      vv.addEventListener('resize', upd);
      vv.addEventListener('scroll', upd);
      return () => {
        vv.removeEventListener('resize', upd);
        vv.removeEventListener('scroll', upd);
      };
    }
    const a = Keyboard.addListener('keyboardDidShow', (e) => setH(e.endCoordinates.height));
    const b = Keyboard.addListener('keyboardDidHide', () => setH(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return h;
}
