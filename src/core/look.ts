// Aspetto della tessera allenatore (Studio, fase 3.6): salvato nell'allenatore (trainer.data.look),
// così la tessera è identica su ogni telefono della lobby. Tutti i valori vengono controllati alla lettura.
import type { Trainer } from './trainer';

export type BgMode = 'grad' | 'custom' | 'solid' | 'photo';
export type AvMode = 'sagoma' | 'compagno' | 'foto';

export interface Look {
  bgMode: BgMode;
  grad: number;
  c1: string;
  c2: string;
  angle: number;
  pat: number;
  motif: string;
  mSize: number;
  mPos: number;
  mOp: number;
  phZoom: number;
  phX: number;
  phY: number;
  phRot: number;
  phDark: number;
  foil: number;
  frame: number;
  shape: number;
  ring: number;
  avBg: string;
  avMode: AvMode;
  /** compagno: id della scheda (un Pokémon dell'allenatore) */
  comp: string;
  avZoom: number;
  avRot: number;
  stickers: number[];
  peek: boolean;
  peekComp: string;
  title: string;
  font: number;
  ncol: number;
  layout: number;
  /** decorazione attorno alla tessera (DECOS) */
  deco: number;
  /** versione degli indici di ring e deco */
  v: number;
}

/** [nome, colore 1, colore 2, scritte chiare] */
export const GRADS: [string, string, string, boolean][] = [
  ['Menta', '#7FE3D2', '#7B8CF7', false],
  ['Rosa', '#FFB3D1', '#C4A4F7', false],
  ['Pesca', '#FFD27F', '#FF9A86', false],
  ['Prato', '#CDF29F', '#7FDCC4', false],
  ['Cielo', '#C7B3FF', '#8CC4FF', false],
  ['Sole', '#FFF183', '#FFC063', false],
  ['Notte', '#3A3F52', '#15161C', true],
  ['Perla', '#F2F3F6', '#D8DAE2', false],
  ['Lava', '#FF7A45', '#B3123E', true],
  ['Abisso', '#1B79B8', '#0B1F3A', true],
  ['Aurora', '#7CF5C9', '#B07CFF', false],
  ['Tramonto', '#FFB36B', '#7A3FA0', true],
  // stili del primo profilo
  ['Viola', '#A685DD', '#4E2F80', true],
  ['Mare', '#6FD3F0', '#0B6F8F', true],
  ['Bosco', '#8FE3B0', '#1D6B42', true],
  ['Brace', '#FFB37A', '#B0441B', true],
];
export const PAL = ['#FFFFFF', '#F2F3F6', '#13202A', '#3A3F52', '#D8402B', '#FF7A45', '#FFB800', '#FFF183', '#7AC74C', '#2E9E62', '#1BA6CF', '#1B79B8', '#7B8CF7', '#B07CFF', '#FFB3D1', '#E0569A'];
export const PATS = ['Nessuno', 'Righe', 'Pois', 'Griglia', 'Onde', 'Raggi', 'Scanner', 'Scacchi'];
export const FOILS = ['Nessuna', 'Olografica', 'Oro', 'Arcobaleno', 'Brillantini'];
export const FRAMES = ['Nessuna', 'Sottile', 'Oro', 'Doppia', 'Scanner', 'Neon'];
export const SHAPES = ['Cerchio', 'Esagono', 'Scudo', 'Quadrato', 'Stella', 'Goccia'];
/** decorazioni attorno al ritratto tondo (disegnate in ui/RingFx). [nome, colore del tratto semplice: non più usato] */
export const RINGS: [string, string][] = [
  ['Nessuno', ''],
  ['Scanner', ''],
  ['Neon', ''],
  ['Ensō', ''],
  ['Scintille', ''],
  ['Fuoco e ghiaccio', ''],
  ['Luna e fiori', ''],
  ['Aura magica', ''],
  ['Polvere di stelle', ''],
  ['Sakura', ''],
  ['Galassia', ''],
];
/** decorazioni che abbracciano la tessera (disegnate in ui/CardDeco) */
export const DECOS = ['Nessuna', 'Fulmini', 'Gattino', 'Nuvole e luna', 'Sumi-e', 'Costellazioni', 'Acquerello', 'Aurora', 'Sakura'];
/** aspetti salvati prima della versione 2: vecchio indice → nuovo (le decorazioni tolte passano alla più simile) */
const RING_V1 = [1, 1, 4, 3, 0, 2, 3, 4, 5, 2, 6, 1, 8, 7, 8];
/** versione 2: «Nessuno» era in fondo, ora è il primo */
const RING_V2 = [1, 2, 3, 4, 5, 6, 7, 8, 0];
const DECO_V1 = [0, 0, 0, 1, 2, 3, 0, 4];
/** [nome, colore, tracciato 24×24] */
export const STICKERS: [string, string, string][] = [
  ['Stella', '#FFD23F', 'M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'],
  ['Fulmine', '#F7D02C', 'M13.5 2L5 13.2h5L9 22l8.5-11.2h-5z'],
  ['Cuore', '#FF5C8A', 'M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z'],
  ['Corona', '#FFB800', 'M3 8l4.5 3.5L12 4l4.5 7.5L21 8l-2 11H5z'],
  ['Fiamma', '#FF7A2F', 'M12.5 2c.6 4 5.5 6 5.5 12a6 6 0 0 1-12 0c0-3 2-4.2 2.2-7 2 1 2.8 2.8 2.8 4.6 1.2-2 2-5 1.5-9.6z'],
  ['Goccia', '#4FA3FF', 'M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z'],
  ['Foglia', '#5CC46B', 'M4 20C4 10 10 4 20 4c0 10-6 16-16 16z'],
  ['Luna', '#C9B6FF', 'M15.5 2.5a9.5 9.5 0 1 0 6 13.2A8 8 0 0 1 15.5 2.5z'],
  ['Scintilla', '#7FE3FF', 'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z'],
  ['Poké Ball', '#E3350D', 'M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21zm0 7.1a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8z'],
];
/** posti degli adesivi sulla tessera (358×214) */
export const SPOTS = [
  { x: 300, y: 18, r: 14, s: 34 },
  { x: 98, y: 114, r: -12, s: 28 },
  { x: 262, y: 120, r: 9, s: 30 },
];
/** [nome, carattere, dimensione del nome] */
export const FONTS: [string, string, number][] = [
  ['Bricolage', 'BricolageGrotesque-ExtraBold', 30],
  ['Bungee', 'Bungee-Regular', 24],
  ['A mano', 'Caveat-Bold', 36],
  ['Tecnico', 'JetBrainsMono-Bold', 28],
  ['Elegante', 'InstrumentSerif-Regular', 34],
];
export const NCOL: [string, string][] = [
  ['Auto', ''],
  ['Bianco', '#FFFFFF'],
  ['Inchiostro', '#13202A'],
  ['Oro', '#E5B53A'],
  ['Rosso', '#D8402B'],
];
export const MOTIFS = ['none', 'Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fight', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

export const LOOK0: Look = {
  bgMode: 'grad',
  grad: 0,
  c1: '#7FE3D2',
  c2: '#7B8CF7',
  angle: 150,
  pat: 0,
  motif: 'Electric',
  mSize: 1,
  mPos: 0,
  mOp: 34,
  phZoom: 120,
  phX: 0,
  phY: 0,
  phRot: 0,
  phDark: 35,
  foil: 1,
  frame: 0,
  shape: 0,
  ring: 1,
  avBg: '#FFFFFF',
  avMode: 'foto',
  comp: '',
  avZoom: 100,
  avRot: 0,
  stickers: [],
  peek: false,
  peekComp: '',
  title: '',
  font: 0,
  ncol: 0,
  layout: 0,
  deco: 0,
  v: 3,
};

const int = (v: unknown, min: number, max: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : d);
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v) ? v.toUpperCase() : d);
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

/** legge un aspetto salvato (anche rotto o di un'altra versione) */
export function parseLook(raw: unknown): Look {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Look, unknown>>;
  return {
    bgMode: (['grad', 'custom', 'solid', 'photo'] as const).includes(r.bgMode as BgMode) ? (r.bgMode as BgMode) : 'grad',
    grad: int(r.grad, 0, GRADS.length - 1, 0),
    c1: hex(r.c1, LOOK0.c1),
    c2: hex(r.c2, LOOK0.c2),
    angle: int(r.angle, 0, 360, 150),
    pat: int(r.pat, 0, PATS.length - 1, 0),
    motif: MOTIFS.includes(r.motif as string) ? (r.motif as string) : 'Electric',
    mSize: int(r.mSize, 0, 2, 1),
    mPos: int(r.mPos, 0, 2, 0),
    mOp: int(r.mOp, 5, 80, 34),
    phZoom: int(r.phZoom, 100, 250, 120),
    phX: int(r.phX, -80, 80, 0),
    phY: int(r.phY, -60, 60, 0),
    phRot: int(r.phRot, -30, 30, 0),
    phDark: int(r.phDark, 0, 80, 35),
    foil: int(r.foil, 0, FOILS.length - 1, 1),
    frame: int(r.frame, 0, FRAMES.length - 1, 0),
    shape: int(r.shape, 0, SHAPES.length - 1, 0),
    ring: r.v === 3 ? int(r.ring, 0, RINGS.length - 1, 1) : r.v === 2 ? (RING_V2[int(r.ring, 0, RING_V2.length - 1, 0)] ?? 1) : (RING_V1[int(r.ring, 0, RING_V1.length - 1, 0)] ?? 1),
    avBg: hex(r.avBg, '#FFFFFF'),
    avMode: (['sagoma', 'compagno', 'foto'] as const).includes(r.avMode as AvMode) ? (r.avMode as AvMode) : 'foto',
    comp: str(r.comp, 40),
    avZoom: int(r.avZoom, 60, 180, 100),
    avRot: int(r.avRot, -45, 45, 0),
    stickers: Array.isArray(r.stickers) ? [...new Set(r.stickers.filter((x): x is number => typeof x === 'number' && x >= 0 && x < STICKERS.length).map(Math.round))].slice(0, 3) : [],
    peek: r.peek === true,
    peekComp: str(r.peekComp, 40),
    title: str(r.title, 28),
    font: int(r.font, 0, FONTS.length - 1, 0),
    ncol: int(r.ncol, 0, NCOL.length - 1, 0),
    layout: int(r.layout, 0, 1, 0),
    deco: r.v === 2 || r.v === 3 ? int(r.deco, 0, DECOS.length - 1, 0) : (DECO_V1[int(r.deco, 0, DECO_V1.length - 1, 0)] ?? 0),
    v: 3,
  };
}

/** colori della tessera della 3.0 (8) + stili del primo profilo (4): stesso ordine di GRADS */
const CARD_TO_GRAD = [0, 1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15];

/** aspetto dell'allenatore: quello dello Studio, oppure ricavato dalla tessera della 3.0 */
export function lookOf(t: Trainer): Look {
  if (t.look) return parseLook(t.look);
  const cd = t.card;
  return parseLook({
    ...LOOK0,
    grad: CARD_TO_GRAD[cd?.col ?? 0] ?? 0,
    motif: cd?.motif ?? 'Electric',
    bgMode: cd?.bg ? 'photo' : 'grad',
    avMode: t.photo || t.avatar != null ? 'foto' : 'sagoma',
  });
}

const luma = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
};
/** sfondo scuro → scritte chiare */
export function lookDark(L: Look): boolean {
  if (L.bgMode === 'grad') return GRADS[L.grad][3];
  if (L.bgMode === 'custom') return luma(L.c1) <= 150 && luma(L.c2) <= 150;
  if (L.bgMode === 'solid') return luma(L.c1) <= 150;
  return true;
}
export const lookInk = (L: Look) => NCOL[L.ncol][1] || (lookDark(L) ? '#FFFFFF' : '#13202A');

/** tessera a caso (tasto «dadi» dello Studio); `comps` = id delle schede dell'allenatore */
export function shuffleLook(L: Look, comps: string[], rnd: () => number = Math.random): Look {
  const r = (n: number) => Math.floor(rnd() * n);
  const st: number[] = [];
  const n = r(4);
  for (let k = 0; st.length < n && k < 40; k++) {
    const q = r(STICKERS.length);
    if (!st.includes(q)) st.push(q);
  }
  const pick = () => (comps.length ? comps[r(comps.length)] : '');
  return parseLook({
    ...L,
    bgMode: (['grad', 'grad', 'custom', 'solid'] as const)[r(4)],
    grad: r(GRADS.length),
    c1: PAL[r(PAL.length)],
    c2: PAL[r(PAL.length)],
    angle: r(360),
    pat: r(PATS.length),
    motif: MOTIFS[1 + r(MOTIFS.length - 1)],
    mSize: r(3),
    mPos: r(3),
    foil: r(FOILS.length),
    frame: r(FRAMES.length),
    ring: r(RINGS.length),
    avMode: comps.length && r(2) ? 'compagno' : L.avMode,
    comp: pick(),
    stickers: st,
    peek: comps.length > 0 && !r(3),
    peekComp: pick(),
    font: r(FONTS.length),
    layout: r(2),
    deco: r(DECOS.length),
  });
}
