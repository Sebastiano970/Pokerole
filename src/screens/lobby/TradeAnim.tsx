// Istantanea del Pokémon di uno scambio (nome, specie, tipi, Rank) e aiuti per mostrarla.
// L'animazione dello scambio è in ui/fx/TradeFx.tsx (bozza V4).
import { spByKey } from '../../core/db';
import { ART, SPRITES } from '../../data/images';

export interface Snap {
  name?: string | null;
  species?: string | null;
  sk?: string | null;
  types?: string[] | null;
  rank?: number | null;
  gender?: string | null;
}
export const snapName = (s: Snap | null | undefined) => (s?.name || s?.species || 'Pokémon') as string;
export function snapArt(s: Snap | null | undefined) {
  const i = s?.sk != null ? spByKey[s.sk] : undefined;
  return i != null ? ART[i] || SPRITES[i] : null;
}
