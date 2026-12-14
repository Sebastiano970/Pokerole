// Colori, caratteri e misure dell'app (giorno / notte)
export interface Palette {
  /** tasti e riquadri scuri (di giorno l'inchiostro, di notte un blu che si stacca dalle schede) */
  deep: string;
  dark: boolean;
  bg: string;
  bg2: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  soft: string;
  accent: string;
  accent2: string;
  accentInk: string;
  ok: string;
  okSoft: string;
  warn: string;
  warnSoft: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  shadow: string;
}

export const LIGHT: Palette = {
  deep: '#13202A',
  dark: false,
  // «dispositivo»: azzurro ghiaccio, superfici bianche, inchiostro blu notte; il colore lo portano le app e i tipi
  bg: '#EEF5F8', bg2: '#E3EDF2', surface: '#FFFFFF', ink: '#13202A', muted: '#4D5C67', line: '#D5E2E8', soft: '#E3EDF2',
  accent: '#13202A', accent2: '#2B3B47', accentInk: '#FFFFFF',
  ok: '#2E9E62', okSoft: '#DFF5E8', warn: '#B07A12', warnSoft: '#FFF2CF', danger: '#D93A4A', dangerSoft: '#FDE4E7',
  overlay: 'rgba(19,32,42,0.5)', shadow: '#13202A',
};

/** notte (fase 6.1): sfondo #0B1620, schede #14242F, testo #E6F0F4, secondario #8FA6B2, bordi #23394A, luna #C9D6E8.
 *  I colori delle app e dei tipi restano uguali di giorno e di notte. */
export const DARK: Palette = {
  dark: true,
  deep: '#2B4659',
  bg: '#0B1620', bg2: '#10202B', surface: '#14242F', ink: '#E6F0F4', muted: '#8FA6B2', line: '#23394A', soft: '#1B2F3C',
  accent: '#C9D6E8', accent2: '#A9BACF', accentInk: '#0B1620',
  ok: '#7DDBA3', okSoft: '#16301F', warn: '#F5C866', warnSoft: '#36290E', danger: '#FF8A93', dangerSoft: '#3A1A20',
  overlay: 'rgba(3,8,12,0.66)', shadow: '#000000',
};

/** colori fissi del guscio: tasto Hub, scanner, LED */
export const SHELL = { red: '#D8402B', redHi: '#F2735A', redLo: '#A92D1B', cyan: '#1BA6CF', led: '#3FD483', pill: '#13202A', pillSub: '#93A7B2' } as const;

/** nomi dei font incorporati nell'APK (vedi app.json) */
export const F = {
  display: 'BricolageGrotesque-ExtraBold',
  displaySemi: 'BricolageGrotesque-Bold',
  displayBold: 'BricolageGrotesque-ExtraBold',
  body: 'InstrumentSans-Regular',
  bodySemi: 'InstrumentSans-Medium',
  bodyBold: 'InstrumentSans-Bold',
  /** etichette, numeri e codici */
  mono: 'JetBrainsMono-Medium',
  monoBold: 'JetBrainsMono-Bold',
};

/** raggi degli angoli */
export const R = { sm: 12, md: 18, lg: 24, xl: 30, pill: 999 };
/** margine laterale delle pagine */
export const GUTTER = 16;
/** spaziature: usa sempre questi valori per avere un ritmo uguale */
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** ombre morbide (il colore lo dà shadowColor: c.shadow) */
export const SHADOW = {
  soft: { shadowOpacity: 0.07, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  float: { shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  high: { shadowOpacity: 0.16, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
} as const;


/** schiarisce o scurisce un colore esadecimale (t tra -1 e 1) */
export function shade(hex: string, t: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const to = t < 0 ? 0 : 255, k = Math.abs(t);
  r = Math.round(r + (to - r) * k);
  g = Math.round(g + (to - g) * k);
  b = Math.round(b + (to - b) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** mescola due colori (t = quota del secondo) */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => { const x = parseInt(h.replace('#', ''), 16); return [(x >> 16) & 255, (x >> 8) & 255, x & 255]; };
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
/** versione pastello del colore di un tipo, per sfondi e testate */
export function pastel(col: string, dark: boolean, t = 0): string {
  return dark ? mix(col, '#16141F', 0.62 - t) : mix(col, '#FFFFFF', 0.7 - t);
}
/** testo sopra il pastello: il colore del tipo molto scurito (o schiarito di notte) */
export function deepInk(col: string, dark: boolean): string {
  return dark ? mix(col, '#FFFFFF', 0.82) : mix(col, '#1A1530', 0.72);
}
