import type { Photo } from './trainer';

/**
 * misure dell'immagine dentro una cornice larga d e alta h (cerchio: h = d): la copre tutta a zoom 1,
 * anche quando è ruotata di 90°. La usano l'editor della foto, la tessera e il ritratto, così si vede ovunque
 * l'inquadratura scelta nell'editor (posizione x/y in larghezze della cornice, zoom z, rotazione r).
 */
export function photoFrame(p: Photo, d: number, h = d) {
  const turned = p.r % 180 !== 0;
  const k = Math.max(d / (turned ? p.h : p.w), h / (turned ? p.w : p.h));
  return { w: p.w * k, h: p.h * k };
}
