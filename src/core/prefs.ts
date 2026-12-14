// Preferenze del telefono (fase 5.2): suoni, volume, vibrazione, tocco per saltare, qualità delle foto.
// Si salvano sul telefono (AsyncStorage, una sola chiave). I moduli senza React (suoni, vibrazione, foto)
// leggono quelle attive da qui.

export interface Prefs {
  /** tutti i suoni (spenti: le scelte sotto restano salvate) */
  sound: boolean;
  /** volume 0–100 */
  vol: number;
  /** musica e fanfare delle animazioni (cattura, evoluzione, salita di rank, scambi) */
  sAnim: boolean;
  /** versi dei Pokémon (quando entrano in lotta o si evolvono) */
  sCry: boolean;
  /** vibrazione (funziona anche con i suoni spenti) */
  vib: boolean;
  /** un tocco chiude subito l'animazione d'ingresso */
  skip: boolean;
  /** qualità delle foto: leggera (600 px) o normale (900 px) */
  qual: 'light' | 'normal';
  /** dimensione del testo dell'app (si somma a quella del telefono) */
  text: 'small' | 'normal' | 'big';
  /** colore della scocca (SHELLS): guscio del dispositivo, pulsante Poké Ball della barra e Roto */
  shell: number;
}

/** scocche della bozza P0 (più quattro): [nome, colore del guscio, colore di Roto (più chiaro), luce, ombra] */
export const SHELLS: [string, string, string, string, string][] = [
  ['Rosso Rotom', '#D8402B', '#ff5f57', '#F2735A', '#A92D1B'],
  ['Arancio', '#E2792B', '#ff9a45', '#F59A55', '#A9561A'],
  ['Giallo', '#D9A514', '#ffcf3f', '#F2C443', '#9C760B'],
  ['Verde', '#2E9E62', '#4fd68f', '#4FC283', '#1E6F43'],
  ['Acqua', '#1BA6CF', '#5fd6f5', '#4CC3E6', '#117695'],
  ['Blu', '#2F6FD6', '#5f9bff', '#5B8FE8', '#1F4E9C'],
  ['Viola', '#7A4FB5', '#a77ef0', '#9A73D0', '#553582'],
  ['Rosa', '#D94F8A', '#ff7ab5', '#EE79AA', '#A0345F'],
  ['Grafite', '#3A4652', '#8f9dab', '#5A6876', '#252E37'],
  ['Perla', '#AEB9C4', '#e8eef3', '#D3DCE4', '#7F8B97'],
];
export const shellOf = (p: Prefs = live) => SHELLS[p.shell] ?? SHELLS[0];

export const PREFS0: Prefs = { sound: true, vol: 70, sAnim: true, sCry: true, vib: true, skip: true, qual: 'normal', text: 'normal', shell: 0 };

export function parsePrefs(raw: string | null | undefined): Prefs {
  let x: Record<string, unknown> = {};
  try {
    x = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    x = {};
  }
  const b = (k: keyof Prefs) => (typeof x[k] === 'boolean' ? (x[k] as boolean) : (PREFS0[k] as boolean));
  const v = typeof x.vol === 'number' && isFinite(x.vol) ? Math.max(0, Math.min(100, Math.round(x.vol))) : PREFS0.vol;
  return { sound: b('sound'), vol: v, sAnim: b('sAnim'), sCry: b('sCry'), vib: b('vib'), skip: b('skip'), qual: x.qual === 'light' ? 'light' : 'normal', text: x.text === 'small' || x.text === 'big' ? x.text : 'normal', shell: typeof x.shell === 'number' && x.shell >= 0 && x.shell < 10 ? Math.floor(x.shell) : 0 };
}

let live: Prefs = PREFS0;
const textSubs = new Set<() => void>();
export const setLivePrefs = (p: Prefs) => {
  const changed = p.text !== live.text;
  live = p;
  if (changed) textSubs.forEach((f) => f());
};
/** quanto ingrandire il testo: A− 0,9 · Normale 1 · A+ 1,15 */
export const textScale = (p: Prefs = live) => (p.text === 'small' ? 0.9 : p.text === 'big' ? 1.15 : 1);
/** per i componenti Testo: si ridisegnano quando cambia la dimensione */
export const subscribeText = (f: () => void) => {
  textSubs.add(f);
  return () => {
    textSubs.delete(f);
  };
};
export const livePrefs = () => live;

/** volume da usare per un suono delle animazioni (0 = non suonare) */
export const animVolume = (p: Prefs, base: number) => (p.sound && p.sAnim ? base * (p.vol / 100) : 0);
/** volume dei versi dei Pokémon (0 = non suonare) */
export const cryVolume = (p: Prefs, base: number) => (p.sound && p.sCry ? base * (p.vol / 100) : 0);

/** misure delle foto per la qualità scelta */
export const photoSize = (p: Prefs) => (p.qual === 'light' ? { max: 600, q: 0.6 } : { max: 900, q: 0.75 });
