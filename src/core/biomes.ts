// Biomi: dove vivono i Pokémon selvatici. Base per il generatore di incontri.
// Ogni Pokémon ha biomi CASA (ci vive, esce spesso) ed ESPANSIONE (ci è arrivato per nutrirsi o ripopolarsi, esce di rado).
// Le assegnazioni stanno in data/biomes.json, generate da scripts/gen_biomes.py intrecciando concetto (scripts/concepts.py),
// tipo e modo di vivere letto dalla voce del Pokédex. Le correzioni a mano vanno in data/biomes_overrides.json, poi si rigenera.
import biomesJson from '../data/biomes.json';
import type { Pokemon } from './types';
import { P } from './db';

export type BiomeId =
  | 'prateria' | 'foresta' | 'giungla' | 'montagna' | 'grotta' | 'deserto' | 'costa' | 'mare' | 'abissi'
  | 'acquedolci' | 'palude' | 'tundra' | 'vulcano' | 'citta' | 'rovine' | 'industriale';

export interface Biome {
  id: BiomeId;
  label: string;
  color: string;
  ink: string;
  desc: string;
}

export const BIOMES: Biome[] = [
  { id: 'prateria', label: 'Prateria', color: '#C5E59A', ink: '#26340f', desc: 'Erba alta, campi e colline aperte' },
  { id: 'foresta', label: 'Foresta', color: '#8FD0A0', ink: '#10301a', desc: 'Boschi fitti, sottobosco e radure' },
  { id: 'giungla', label: 'Giungla', color: '#5DBE95', ink: '#08291c', desc: 'Foresta tropicale, umida e intricata' },
  { id: 'montagna', label: 'Montagna', color: '#C9B9A3', ink: '#33281a', desc: 'Pendii, picchi e pareti di roccia' },
  { id: 'grotta', label: 'Grotta', color: '#A39DAF', ink: '#211d29', desc: 'Caverne, gallerie e sottosuolo' },
  { id: 'deserto', label: 'Deserto', color: '#F0D493', ink: '#3a2b07', desc: 'Dune, sabbia e terre aride' },
  { id: 'costa', label: 'Costa', color: '#F5DFB3', ink: '#3a2b10', desc: 'Spiagge, scogliere e pozze di marea' },
  { id: 'mare', label: 'Mare aperto', color: '#86C0EC', ink: '#0b2a44', desc: 'Onde e acque al largo' },
  { id: 'abissi', label: 'Abissi', color: '#5E6FB8', ink: '#ffffff', desc: 'Fondali profondi e senza luce' },
  { id: 'acquedolci', label: 'Laghi e fiumi', color: '#9FDAE6', ink: '#0b2f36', desc: 'Acque dolci, stagni e cascate' },
  { id: 'palude', label: 'Palude', color: '#A3B27D', ink: '#232b10', desc: 'Acquitrini, fango e nebbia' },
  { id: 'tundra', label: 'Tundra', color: '#D9ECF6', ink: '#14303d', desc: 'Neve, ghiacci e vento gelido' },
  { id: 'vulcano', label: 'Vulcano', color: '#F39A72', ink: '#3a1305', desc: 'Lava, crateri e rocce roventi' },
  { id: 'citta', label: 'Città', color: '#C6C3D8', ink: '#25233a', desc: 'Strade, parchi e case' },
  { id: 'rovine', label: 'Rovine', color: '#B8A4D6', ink: '#2a1a40', desc: 'Antiche rovine, cimiteri e luoghi infestati' },
  { id: 'industriale', label: 'Zona industriale', color: '#AEB6C0', ink: '#1f262e', desc: 'Centrali, fabbriche e discariche' },
];
export const BIOME_BY: Record<string, Biome> = Object.fromEntries(BIOMES.map((b) => [b.id, b]));

const DATA = biomesJson as { by: Record<string, string[]>; ex?: Record<string, string[]> };
const idx = (p: Pokemon | number) => String(typeof p === 'number' ? p : p.i);

/** biomi dove il Pokémon vive (vuoto per le Mega, che non si incontrano allo stato selvatico) */
export const homeOf = (p: Pokemon | number): BiomeId[] => (DATA.by[idx(p)] || []) as BiomeId[];
/** biomi dove si è espanso: ci si trova, ma di rado */
export const expansionOf = (p: Pokemon | number): BiomeId[] => (DATA.ex?.[idx(p)] || []) as BiomeId[];
/** tutti i biomi dove si può incontrare */
export const biomesOf = (p: Pokemon | number): BiomeId[] => [...homeOf(p), ...expansionOf(p)];
/** quanto spesso esce in questi biomi: 3 se è casa sua, 1 se si è espanso, 0 se non c'è */
export function biomeWeight(p: Pokemon | number, list: BiomeId[]): number {
  if (homeOf(p).some((b) => list.indexOf(b) >= 0)) return 3;
  return expansionOf(p).some((b) => list.indexOf(b) >= 0) ? 1 : 0;
}

/** tutti i Pokémon che vivono in un bioma */
export function pokemonIn(b: BiomeId): Pokemon[] {
  return P.filter((p) => biomesOf(p).indexOf(b) >= 0);
}
