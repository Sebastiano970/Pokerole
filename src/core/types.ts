// Tipi dei dati del manuale e delle schede

export type TypeName =
  | 'Normal' | 'Fire' | 'Water' | 'Electric' | 'Grass' | 'Ice' | 'Fight' | 'Poison' | 'Ground'
  | 'Flying' | 'Psychic' | 'Bug' | 'Rock' | 'Ghost' | 'Dragon' | 'Dark' | 'Steel' | 'Fairy';

export type StatKey = 'strength' | 'dexterity' | 'vitality' | 'special' | 'insight';

/** Pokémon del Pokédex (dati compatti come nell'HTML) */
export interface Pokemon {
  i: number;          // indice
  d: number;          // numero Pokédex
  n: string;          // nome
  f: string | null;   // forma
  t: string[];        // tipi
  s: Partial<Record<StatKey, [number, number]>>; // [base, limite]
  h: number | null;   // PS base
  r: string;          // rank suggerito
  ht?: string;
  w?: string;
  c?: string;         // categoria (inglese, dal manuale)
  ci?: string;        // categoria in italiano
  pd?: string;        // descrizione del Pokédex del manuale, in italiano
  pde?: string;       // descrizione del Pokédex del manuale, in inglese
  a: string[];        // abilità
  e?: string;         // testo evoluzione
  m: [string, string, string][]; // [mossa, tipo, rank]
}

export interface Move {
  n: string;
  t: string;
  c: string;   // Physical / Special / Support
  pw: string;
  ac: string;
  dm: string;
  e: string;
  d: string;
  ei?: string;
  di?: string;
  ci?: string;   // icona categoria
  ii?: string;   // icona effetti (immagine unica)
  ig?: string[]; // icone effetti (gruppo)
}

export interface Ability {
  n: string;
  e: string;
  d: string;
  ei?: string;
  di?: string;
}

export interface Item {
  id: string;
  en: string;
  it: string;
  fx: string;
  cat: string;
}

export interface Nature {
  id: string;
  it: string;
  keys: string;
  desc: string;
}

export type AttrKey = 'str' | 'dex' | 'vit' | 'spe' | 'ins';
export type SocialKey = 'tough' | 'cool' | 'beauty' | 'cute' | 'clever';
export type SkillKey =
  | 'brawl' | 'channel' | 'clash' | 'evasion'
  | 'alert' | 'athletic' | 'nature' | 'stealth'
  | 'charm' | 'etiquette' | 'intimidate' | 'perform';
/** attributo usabile in un tiro (anche sociali e Will) */
export type RollAttr = AttrKey | SocialKey | 'will';

export type MoveCat = 'phys' | 'spec' | 'sup';

export interface SheetMove {
  n: string;
  t: string;
  c: MoveCat;
  pw: number;
  aa: RollAttr;
  as: SkillKey | '';
  ac?: string;
  ex?: string;
}

export interface Sheet {
  id: string;
  sk: string;          // chiave specie "dex|nome|forma"
  name: string;
  species: string;
  types: string[];
  rank: number;
  baseHP: number;
  attrs: Record<AttrKey, { v: number; l: number }>;
  social: Record<SocialKey, number>;
  skills: Record<SkillKey, number>;
  happiness: number;
  loyalty: number;
  ability: string;
  base: Record<AttrKey, number>;
  moves: SheetMove[];
  hp: number;
  wp: number;
  /** Volontà in più decisa dal Master (Pokémon degli NPC e avversari): si somma al massimo */
  wpPlus?: number;
  ignored: number;
  notes: string;
  team?: boolean;
  /** posto nel Box quando non è in squadra (Box da 0, posto da 0 a 29) */
  box?: number;
  slot?: number;
  cond?: Record<string, boolean>;
  item?: string;
  gender?: '' | 'm' | 'f';
  nature?: string;
  tp?: number;
  /** evoluzione chiesta al Master (in lobby): PA già spesi, la specie cambia quando il Master preme «Evolvi» */
  evoReq?: { pi: number; cost: number; at: number };
  /** evoluzione fatta dal Master: il telefono del giocatore mostra la scena una volta e poi lo toglie */
  /** PA spesi dal giocatore per la richiesta (per la scena) */
  evoDone?: { from: string; fromSk: string; pi: number; cost?: number };
  /** salita di Rank fatta dal Master dalla scheda del giocatore: il dispositivo del giocatore mostra la scena e poi lo toglie */
  rankDone?: { from: number; cost: number; left: number };
  /** id dell'allenatore a cui appartiene (ogni allenatore ha la sua campagna) */
  owner?: string;
  /** incontro casuale: generato ma non ancora catturato */
  wild?: boolean;
  /** taglia e peso (testo libero, es. «0,3 m», «4 kg») */
  size?: string;
  weight?: string;
  /** skill aggiuntiva a piacere (nome e punti 0-5) */
  extra?: { name: string; v: number };
  /** accessori: 5 posti */
  acc?: string[];
  /** cromatico ✦ (catturato cromatico o segnato a mano) */
  sh?: boolean;
}
