import type { AttrKey, SkillKey, SocialKey, StatKey, TypeName } from './types';

export const RANKS = ['Starter', 'Rookie', 'Standard', 'Advanced', 'Expert', 'Ace', 'Master', 'Champion'] as const;

export const RANK_COLORS: Record<string, string> = {
  Starter: '#cfd5db', Rookie: '#d6342e', Standard: '#3b82d6', Advanced: '#e5b92a',
  Expert: '#3fa56a', Ace: '#8a1c1c', Master: '#7c4fc0', Champion: '#2aa7a0',
};

export const TYPES: TypeName[] = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fight', 'Poison', 'Ground',
  'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy',
];

export const TYPE_IT: Record<string, string> = {
  Normal: 'Normale', Fire: 'Fuoco', Water: 'Acqua', Electric: 'Elettro', Grass: 'Erba', Ice: 'Ghiaccio',
  Fight: 'Lotta', Poison: 'Veleno', Ground: 'Terra', Flying: 'Volante', Psychic: 'Psico', Bug: 'Coleottero',
  Rock: 'Roccia', Ghost: 'Spettro', Dragon: 'Drago', Dark: 'Buio', Steel: 'Acciaio', Fairy: 'Folletto',
};

/** colore del tipo e colore del testo sopra */
export const TYPE_COLORS: Record<string, [string, string]> = {
  Bug: ['#A6B91A', '#1B2000'], Dark: ['#705746', '#ffffff'], Dragon: ['#6F35FC', '#ffffff'],
  Electric: ['#F7D02C', '#241C00'], Fairy: ['#D685AD', '#2A0A1A'], Fight: ['#C22E28', '#ffffff'],
  Fire: ['#EE8130', '#1D0D00'], Flying: ['#A98FF3', '#150A3B'], Ghost: ['#735797', '#ffffff'],
  Grass: ['#7AC74C', '#0E2005'], Ground: ['#E2BF65', '#271D00'], Ice: ['#96D9D6', '#07211F'],
  Normal: ['#A8A77A', '#17160C'], Poison: ['#A33EA1', '#ffffff'], Psychic: ['#F95587', '#2D0212'],
  Rock: ['#B6A136', '#1F1B00'], Steel: ['#B7B7CE', '#16161F'], Water: ['#6390F0', '#06122E'],
};
export function typeColor(t?: string): string {
  return (t && TYPE_COLORS[t]?.[0]) || '#A8A77A';
}
export function typeInk(t?: string): string {
  return (t && TYPE_COLORS[t]?.[1]) || '#17160C';
}

export const GENS = [
  'Gen 1 · Kanto', 'Gen 2 · Johto', 'Gen 3 · Hoenn', 'Gen 4 · Sinnoh', 'Gen 5 · Unova',
  'Gen 6 · Kalos', 'Gen 7 · Alola', 'Gen 8 · Galar', 'Gen 9 · Paldea',
];
export function genOf(d: number): number {
  return d <= 151 ? 0 : d <= 251 ? 1 : d <= 386 ? 2 : d <= 493 ? 3 : d <= 649 ? 4 : d <= 721 ? 5 : d <= 809 ? 6 : d <= 905 ? 7 : 8;
}

export const STATS: [StatKey, string][] = [
  ['strength', 'Forza'], ['dexterity', 'Destrezza'], ['vitality', 'Vitalità'], ['special', 'Speciale'], ['insight', 'Percezione'],
];

/** [chiave scheda, nome inglese, chiave dati Pokédex] */
export const ATTRS: [AttrKey, string, StatKey][] = [
  ['str', 'Forza', 'strength'], ['dex', 'Destrezza', 'dexterity'], ['vit', 'Vitalità', 'vitality'],
  ['spe', 'Speciale', 'special'], ['ins', 'Percezione', 'insight'],
];
export const SOCIAL: [SocialKey, string][] = [
  ['tough', 'Grinta'], ['cool', 'Classe'], ['beauty', 'Bellezza'], ['cute', 'Grazia'], ['clever', 'Acume'],
];
export const SKILLS: [string, [SkillKey, string][]][] = [
  ['Lotta', [['brawl', 'Rissa'], ['channel', 'Incanalare'], ['clash', 'Contrasto'], ['evasion', 'Evasione']]],
  ['Sopravvivenza', [['alert', 'Allerta'], ['athletic', 'Atletica'], ['nature', 'Natura'], ['stealth', 'Furtività']]],
  ['Sociale', [['charm', 'Fascino'], ['etiquette', 'Etichetta'], ['intimidate', 'Intimidire'], ['perform', 'Esibire']]],
];
export const SKILL_KEYS: [SkillKey, string][] = SKILLS.flatMap((g) => g[1]);

/** limite skill per Rank */
export const SKILL_LIMIT = [1, 2, 3, 4, 5, 5, 5, 5];
/** punti del Rank: [attributi, sociali, skill] */
export const RANK_POINTS: [number, number, number][] = [
  [0, 0, 5], [2, 2, 10], [4, 4, 14], [6, 6, 17], [8, 8, 19], [10, 10, 20], [10, 10, 22], [14, 14, 25],
];
export const MAX_TARGETS = [1, 2, 3, 4, 5, 6, 8, 10];
/** costo in PA per salire di Rank */
export const RANKUP = [5, 15, 25, 30, 35, 40, 50];
export const RETRAIN = [1, 10, 20, 25, 30, 35, 40, 45];
export const EVO_TP: Record<string, number> = { Fast: 10, Medium: 30, Slow: 50 };
export const EVO_IT: Record<string, string> = { Fast: 'Rapido', Medium: 'Medio', Slow: 'Lento' };

/** condizioni: chiave, nome, colore, testo */
export const CONDS: [string, string, string, string][] = [
  ['par', 'Paralisi', '#f0db00', '#2a2500'], ['b1', 'Scottatura 1', '#e84e0e', '#fff'], ['b2', 'Scottatura 2', '#c22d0b', '#fff'],
  ['b3', 'Scottatura 3', '#9b1b0a', '#fff'], ['slp', 'Sonno', '#bfbd94', '#2a281a'], ['poi', 'Veleno', '#a06c9a', '#fff'],
  ['poi2', 'Iperveleno', '#814182', '#fff'], ['frz', 'Congelamento', '#96d2d4', '#0d2a2c'], ['fli', 'Tentennamento', '#5e626a', '#fff'],
  ['lov', 'Infatuazione', '#ea5179', '#fff'], ['cnf', 'Confusione', '#18a871', '#fff'],
];
/** condizioni che si escludono a vicenda */
export const COND_EXCLUDE: Record<string, string[]> = {
  b1: ['b2', 'b3'], b2: ['b1', 'b3'], b3: ['b1', 'b2'], poi: ['poi2'], poi2: ['poi'],
};

/** attributi che non subiscono la penalità del dolore */
export const NO_PAIN: Record<string, boolean> = { vit: true, will: true };

export const AMAP: Record<string, string> = {
  strength: 'str', dexterity: 'dex', vitality: 'vit', special: 'spe', insight: 'ins',
  tough: 'tough', cool: 'cool', beauty: 'beauty', cute: 'cute', clever: 'clever', will: 'will',
};

/** termini di gioco del manuale (inglese) e il loro nome in italiano: attributi, attributi sociali, skill */
export const ATTR_IT: Record<string, string> = {
  Strength: 'Forza', Dexterity: 'Destrezza', Vitality: 'Vitalità', Special: 'Speciale', Insight: 'Percezione', Will: 'Volontà',
  Tough: 'Grinta', Cool: 'Classe', Beauty: 'Bellezza', Cute: 'Grazia', Clever: 'Acume',
  Brawl: 'Rissa', Channel: 'Incanalare', Clash: 'Contrasto', Evasion: 'Evasione',
  Alert: 'Allerta', Athletic: 'Atletica', Nature: 'Natura', Stealth: 'Furtività',
  Charm: 'Fascino', Etiquette: 'Etichetta', Intimidate: 'Intimidire', Perform: 'Esibire',
};

export const CAT_IT: Record<string, string> = { phy: 'Fisica', spe: 'Speciale', sup: 'Supporto' };
export function catName(c?: string): string {
  return CAT_IT[(c || '').slice(0, 3).toLowerCase()] || c || '';
}

/** voce del glossario che spiega ogni condizione */
export const COND_GLOSS: Record<string, string> = {
  par: 'para', b1: 'burn', b2: 'burn', b3: 'burn', slp: 'sleep', poi: 'poison', poi2: 'poison',
  frz: 'freeze', fli: 'flinch', lov: 'love', cnf: 'confuse',
};
