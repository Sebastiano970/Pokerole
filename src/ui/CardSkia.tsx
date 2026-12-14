// Sito: niente Skia (nel browser la tessera normale è già fluida e Skia peserebbe ~3 MB).
// Nell'app si usa CardSkia.native.tsx, con le stesse firme.
export const SKIA = false;

export type SkiaBg = { kind: 'solid'; c: string } | { kind: 'grad'; colors: string[]; start: { x: number; y: number }; end: { x: number; y: number } } | null;

export function SkiaFoil(_: { i: number; run: boolean; w: number; h: number; bg: SkiaBg; dots: string }): null {
  return null;
}

export function SkiaNeon(_: { run: boolean; w: number; h: number }): null {
  return null;
}
