// Scheda dell'allenatore (Licenza da Allenatore): dati e regole del manuale (Trainer Character Sheet, p. 30-31, 40-43, 118)
import { RANK_POINTS, RANKS, SKILL_LIMIT } from './constants';
import { rid } from './rules';
import { fixKey } from './db';

export type TAttr = 'str' | 'dex' | 'vit' | 'ins';
export type TSocial = 'tough' | 'cool' | 'beauty' | 'cute' | 'clever';
export type TSkill =
  | 'brawl' | 'throw' | 'weapons' | 'evasion'
  | 'alert' | 'athletic' | 'nature' | 'stealth'
  | 'empathy' | 'etiquette' | 'intimidate' | 'perform'
  | 'crafts' | 'lore' | 'medicine' | 'science';
export type Age = 'child' | 'teen' | 'adult' | 'senior';

export const T_ATTRS: [TAttr, string][] = [['str', 'Forza'], ['dex', 'Destrezza'], ['vit', 'Vitalità'], ['ins', 'Percezione']];
export const T_SOCIAL: [TSocial, string][] = [['tough', 'Grinta'], ['cool', 'Classe'], ['beauty', 'Bellezza'], ['cute', 'Grazia'], ['clever', 'Acume']];
export const T_SKILL_GROUPS: [string, [TSkill, string][]][] = [
  ['Combattimento', [['brawl', 'Rissa'], ['throw', 'Lancio'], ['weapons', 'Armi'], ['evasion', 'Evasione']]],
  ['Sopravvivenza', [['alert', 'Allerta'], ['athletic', 'Atletica'], ['nature', 'Natura'], ['stealth', 'Furtività']]],
  ['Sociali', [['empathy', 'Empatia'], ['etiquette', 'Etichetta'], ['intimidate', 'Intimidire'], ['perform', 'Esibire']]],
  ['Competenza', [['crafts', 'Artigianato'], ['lore', 'Storia'], ['medicine', 'Medicina'], ['science', 'Scienza']]],
];
export const T_SKILLS: TSkill[] = T_SKILL_GROUPS.flatMap((g) => g[1].map((x) => x[0]));

/** punti dati dall'età: [attributi, sociali] */
export const AGES: [Age, string, [number, number]][] = [
  ['child', 'Bambino', [0, 0]], ['teen', 'Ragazzo', [2, 2]], ['adult', 'Adulto', [4, 4]], ['senior', 'Anziano', [3, 6]],
];

/** pozioni: unità per flacone (ogni unità cura 1 danno, 2 unità per un danno Letale) */
export const POTIONS: ['potion' | 'super' | 'hyper', string, number][] = [
  ['potion', 'Pozione', 2], ['super', 'Superpozione', 4], ['hyper', 'Iperpozione', 14],
];

/** traguardi suggeriti dal manuale per OTTENERE ciascun rango */
export const SUGGESTED_GOALS: string[][] = [
  ['Fare amicizia con un Pokémon', 'Leggere libri sui Pokémon', 'Guardare i tornei Pokémon in TV'],
  ['Ottenere la Licenza da Allenatore', 'Ottenere il primo Pokémon', 'Partire per un viaggio nel mondo Pokémon'],
  ['Far evolvere uno dei tuoi Pokémon', 'Vincere la prima Medaglia', 'Portare al massimo la Lealtà o la Felicità di un Pokémon'],
  ['Arrivare tra i primi 3 in un torneo', 'Vincere almeno 4 Medaglie', 'Vedere almeno 30 specie diverse di Pokémon'],
  ['Vincere 8 Medaglie', 'Avere almeno 6 Pokémon completamente evoluti', 'Vedere almeno 50 specie diverse di Pokémon'],
  ['Arrivare tra i primi 8 al torneo della Lega', 'Catturare un Pokémon di rango Ace', 'Vedere almeno 80 specie diverse di Pokémon'],
  ['Superare la Via Vittoria', 'Sconfiggere il tuo rivale', 'Trovare e studiare almeno 150 specie di Pokémon'],
  ['Sconfiggere tutti i Superquattro', 'Sconfiggere il Campione nella sfida della Lega'],
];

/** oggetto nello zaino: ref = id nel catalogo (oggetti del manuale o strumenti tenuti), name per quelli scritti a mano; left = unità rimaste nel flacone aperto */
export interface BagItem { id: string; name: string; qty: number; ref?: string; left?: number; /** arrivato dal Master (ricompensa): «NUOVO · DAGLI AVVISI» finché non lo tocchi */ isNew?: boolean }
/**
 * Foto del personaggio: l'immagine intera più come è inquadrata nel cerchio (non si ritaglia il file).
 * x e y sono lo spostamento in frazioni del diametro del cerchio, z lo zoom (1 = l'immagine copre il cerchio), r la rotazione in gradi.
 */
export interface Photo { uri: string; w: number; h: number; x: number; y: number; z: number; r: number }
/** motivo sullo sfondo della tessera: il simbolo di un tipo, o niente */
export const CARD_MOTIFS = ['none', 'Electric', 'Fire', 'Water', 'Grass', 'Fairy', 'Dark'] as const;
export type CardMotif = (typeof CARD_MOTIFS)[number];
/** quanti colori ha la tessera (la tavolozza è nella grafica) */
export const CARD_COLORS = 12;
/** avatar disegnati del primo profilo (0..5) */
export const AVATARS = 6;
export interface Trainer {
  id: string;
  name: string;
  player: string;
  age: Age;
  rank: number;
  money: number;
  attrs: Record<TAttr, number>;
  social: Record<TSocial, number>;
  skills: Record<TSkill, number>;
  /** due skill a scelta del giocatore (nome e punti) */
  extra: { name: string; v: number }[];
  nature: string;
  concept: string;
  goals: { id: string; text: string; done: boolean }[];
  hp: number;
  wp: number;
  /** tasca grande: oggetti che non si usano in battaglia */
  bigPocket: BagItem[];
  /** tasca piccola: oggetti usabili in battaglia */
  smallPocket: BagItem[];
  /** pozioni: quante ne hai e quante unità restano in quella aperta */
  potions: Record<'potion' | 'super' | 'hyper', { qty: number; left: number }>;
  badges: boolean[];
  notes: string;
  photo?: Photo;
  /** immagine del profilo nella chat della lobby (come su WhatsApp): diversa dalla foto della tessera */
  chatPic?: Photo;
  /** aspetto della tessera dallo Studio (si legge con lookOf / parseLook) */
  look?: unknown;
  /** nomi dei Box (il primo è «Box 1» se vuoto) */
  boxes?: string[];
  /** avatar disegnato (0..5), usato quando non c'è la foto */
  avatar?: number;
  /** aspetto della tessera: colore (indice), motivo e foto di sfondo */
  card?: { col: number; motif: CardMotif; bg?: Photo };
  /** lobby (campagna) in cui è stato portato: il Master di quella lobby lo vede */
  lobby?: string;
  /** Pokédex del personaggio: specie viste in lotta (chiavi sk). Le catturate si ricavano dalle schede */
  dexSeen?: string[];
  /** specie preferite nel Pokédex (stella) */
  dexFav?: string[];
  /** false = gli altri giocatori non possono aprire la foto a tutto schermo (Impostazioni → Lobby e chat) */
  photoFull?: boolean;
}

/** limite degli attributi (5; il Campione può superarlo di 2) */
export const attrLimit = (t: Trainer) => (t.rank >= 7 ? 7 : 5);
/** bonus del Master e del Campione: +3 a PS e Volontà */
const masterBonus = (t: Trainer) => (t.rank >= 6 ? 3 : 0);
export const trainerHpMax = (t: Trainer) => 4 + t.attrs.vit + masterBonus(t);
export const trainerWpMax = (t: Trainer) => t.attrs.ins + 3 + masterBonus(t);
export const skillLimit = (t: Trainer) => SKILL_LIMIT[t.rank];

/** punti spesi e disponibili: attributi e sociali (età + rango), skill (rango) */
export function trainerPoints(t: Trainer) {
  const age = AGES.find((a) => a[0] === t.age)?.[2] ?? [2, 2];
  const rp = RANK_POINTS[t.rank];
  const a = T_ATTRS.reduce((s, [k]) => s + t.attrs[k] - 1, 0);
  const so = T_SOCIAL.reduce((s, [k]) => s + t.social[k] - 1, 0);
  const k = T_SKILLS.reduce((s, x) => s + t.skills[x], 0) + t.extra.reduce((s, x) => s + x.v, 0);
  return { a: [a, age[0] + rp[0]] as [number, number], s: [so, age[1] + rp[1]] as [number, number], k: [k, rp[2]] as [number, number] };
}

export function newTrainer(): Trainer {
  const t: Trainer = {
    id: rid(), name: '', player: '', age: 'teen', rank: 1, money: 2000,
    attrs: { str: 1, dex: 1, vit: 1, ins: 1 },
    social: { tough: 1, cool: 1, beauty: 1, cute: 1, clever: 1 },
    skills: Object.fromEntries(T_SKILLS.map((k) => [k, 0])) as Record<TSkill, number>,
    extra: [{ name: '', v: 0 }, { name: '', v: 0 }],
    nature: '', concept: '',
    goals: SUGGESTED_GOALS[2].map((text) => ({ id: rid(), text, done: false })),
    hp: 0, wp: 0,
    bigPocket: [], smallPocket: [],
    potions: { potion: { qty: 0, left: 2 }, super: { qty: 0, left: 4 }, hyper: { qty: 0, left: 14 } },
    badges: Array(8).fill(false),
    notes: '',
  };
  t.hp = trainerHpMax(t);
  t.wp = trainerWpMax(t);
  return t;
}

const num = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : d);

/** una foto con la sua inquadratura (null se non è valida) */
export function parsePhoto(x: unknown): Photo | null {
  const ph = (x && typeof x === 'object' ? x : null) as Partial<Photo> | null;
  if (!ph || typeof ph.uri !== 'string' || !ph.uri) return null;
  return { uri: ph.uri, w: num(ph.w, 1, 100000, 1000), h: num(ph.h, 1, 100000, 1000), x: Number(ph.x) || 0, y: Number(ph.y) || 0, z: Math.max(1, Math.min(5, Number(ph.z) || 1)), r: ((Math.round((Number(ph.r) || 0) / 90) * 90) % 360 + 360) % 360 };
}

/** legge una scheda salvata o importata, sistemando i campi mancanti */
export function repairTrainer(raw: unknown): Trainer {
  const t = newTrainer();
  if (!raw || typeof raw !== 'object') return t;
  const r = raw as Partial<Trainer>;
  t.id = typeof r.id === 'string' ? r.id : t.id;
  t.name = typeof r.name === 'string' ? r.name : '';
  t.player = typeof r.player === 'string' ? r.player : '';
  t.age = AGES.some((a) => a[0] === r.age) ? (r.age as Age) : 'teen';
  t.rank = num(r.rank, 0, RANKS.length - 1, 1);
  t.money = num(r.money, 0, 99999999, 2000);
  T_ATTRS.forEach(([k]) => (t.attrs[k] = num(r.attrs?.[k], 1, 7, 1)));
  T_SOCIAL.forEach(([k]) => (t.social[k] = num(r.social?.[k], 1, 7, 1)));
  T_SKILLS.forEach((k) => (t.skills[k] = num(r.skills?.[k], 0, 5, 0)));
  if (Array.isArray(r.extra)) t.extra = [0, 1].map((i) => ({ name: String(r.extra?.[i]?.name ?? ''), v: num(r.extra?.[i]?.v, 0, 5, 0) }));
  t.nature = typeof r.nature === 'string' ? r.nature : '';
  t.concept = typeof r.concept === 'string' ? r.concept : '';
  if (Array.isArray(r.goals)) t.goals = r.goals.filter(Boolean).map((g) => ({ id: g.id || rid(), text: String(g.text ?? ''), done: !!g.done }));
  const items = (l: unknown): BagItem[] =>
    Array.isArray(l)
      ? l.filter(Boolean).map((x) => ({
          id: x.id || rid(), name: String(x.name ?? ''), qty: num(x.qty, 0, 999, 1),
          ...(typeof x.ref === 'string' ? { ref: x.ref } : {}),
          ...(typeof x.left === 'number' ? { left: num(x.left, 0, 99, 0) } : {}),
          ...(x.isNew === true ? { isNew: true } : {}),
        }))
      : [];
  t.bigPocket = items(r.bigPocket);
  t.smallPocket = items(r.smallPocket);
  // vecchia tasca delle pozioni: diventano oggetti della tasca piccola
  POTIONS.forEach(([k, , units]) => {
    const q = num(r.potions?.[k]?.qty, 0, 99, 0);
    if (!q) return;
    const ref = k === 'potion' ? 'potion' : k + '-potion';
    if (!t.smallPocket.some((x) => x.ref === ref)) t.smallPocket.push({ id: rid(), name: '', qty: q, ref, left: num(r.potions?.[k]?.left, 0, units, units) });
  });
  if (Array.isArray(r.badges)) t.badges = Array.from({ length: 8 }, (_, i) => !!r.badges?.[i]);
  t.notes = typeof r.notes === 'string' ? r.notes : '';
  if (typeof r.lobby === 'string' && r.lobby) t.lobby = r.lobby;
  // Pokédex del personaggio: specie viste e preferite (chiavi specie, senza doppioni)
  const keys = (l: unknown) => (Array.isArray(l) ? [...new Set(l.filter((x): x is string => typeof x === 'string' && x.length < 80).map(fixKey))].slice(0, 3000) : undefined);
  const seen = keys(r.dexSeen);
  if (seen) t.dexSeen = seen;
  const fav = keys(r.dexFav);
  if (fav) t.dexFav = fav;
  const ph = parsePhoto(r.photo);
  if (ph) t.photo = ph;
  const cp = parsePhoto(r.chatPic);
  if (cp) t.chatPic = cp;
  if (r.look && typeof r.look === 'object') t.look = r.look;
  if (r.photoFull === false) t.photoFull = false;
  if (Array.isArray(r.boxes)) t.boxes = r.boxes.slice(0, 40).map((x) => (typeof x === 'string' ? x.slice(0, 20) : ''));
  if (typeof r.avatar === 'number' && r.avatar >= 0 && r.avatar < AVATARS) t.avatar = Math.round(r.avatar);
  const cd = r.card;
  if (cd && typeof cd === 'object') {
    t.card = { col: num(cd.col, 0, CARD_COLORS - 1, 0), motif: CARD_MOTIFS.includes(cd.motif as CardMotif) ? (cd.motif as CardMotif) : 'Electric' };
    const bg = cd.bg;
    // l'inquadratura scelta nell'editor (posizione, zoom, rotazione) si tiene: prima veniva azzerata a ogni lettura
    if (bg && typeof bg.uri === 'string' && bg.uri) t.card.bg = { uri: bg.uri, w: num(bg.w, 1, 100000, 1000), h: num(bg.h, 1, 100000, 1000), x: Number(bg.x) || 0, y: Number(bg.y) || 0, z: Math.max(1, Math.min(5, Number(bg.z) || 1)), r: ((Math.round((Number(bg.r) || 0) / 90) * 90) % 360 + 360) % 360 };
  }
  t.hp = num(r.hp, 0, trainerHpMax(t), trainerHpMax(t));
  t.wp = num(r.wp, 0, trainerWpMax(t), trainerWpMax(t));
  return t;
}
