// Colore guida (il tipo del Pokémon nella scheda) e colore del testo leggibile sopra un colore
import { createContext, useContext } from 'react';
import { useColors, useSettings } from '../../state/store';

/** testo leggibile sopra un colore: scuro sui colori chiari, bianco sugli altri */
export function inkOn(hex: string) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.62 ? '#111B2B' : '#fff';
}

/* ---------- colore guida: nella scheda è il colore del tipo del Pokémon ---------- */
export const AccentCtx = createContext<string | null>(null);

export function useAccent() {
  const c = useColors();
  return useContext(AccentCtx) || c.accent;
}

/** abbreviazione: legge il tema e la lingua */
export function useTheme() {
  const { c, lang } = useSettings();
  return { c, lang };
}
