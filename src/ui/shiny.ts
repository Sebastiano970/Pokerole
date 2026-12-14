// Pokémon cromatici ✦: artwork ufficiale cromatico di PokeAPI (scaricato la prima volta, poi in cache).
// Per la versione normale restano le illustrazioni e le miniature dell'app.
import PK from '../data/pokeapiIds.json';
import { ART, SPRITES } from '../data/images';
import HS from '../data/shinyIndex.json';

/** sul sito le illustrazioni cromatiche stanno in pacchetti accanto alla pagina (web/static/hs), come le normali */
const WEB = typeof document !== 'undefined';
const HAS = HS as unknown[];

const IDS = PK as Record<string, number>;
const SHINY_ART = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/';

/** indirizzo dell'artwork cromatico, se esiste per quell'indice */
export function shinyUri(i: number | null | undefined): string | null {
  const id = i != null ? IDS[String(i)] : undefined;
  return id ? SHINY_ART + id + '.png' : null;
}

/** illustrazione grande (scheda, scambi, evoluzione…) */
export function artOf(i: number | null | undefined, sh?: boolean): any {
  if (i == null) return null;
  if (sh && WEB && HAS[i]) return { hs: i };
  const u = sh && !WEB && HAS[i] ? shinyUri(i) : null;
  return u ? { uri: u } : ART[i] || SPRITES[i];
}

/** miniatura (squadra, Box, liste) */
export function thumbOf(i: number | null | undefined, sh?: boolean): any {
  if (i == null) return null;
  if (sh && WEB && HAS[i]) return { hs: i };
  const u = sh && !WEB && HAS[i] ? shinyUri(i) : null;
  return u ? { uri: u } : SPRITES[i];
}

export const SHINY_GOLD = '#F2C81E';
