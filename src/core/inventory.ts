// Catalogo degli oggetti per lo zaino: quelli del manuale (cap. Items for the Journey) più gli strumenti tenuti
import catalog from '../data/trainerItems.json';
import { ITEMS } from './db';
import { norm } from './db';

export interface CatItem {
  id: string;
  it: string;
  en: string;
  cat: string;
  price: number;
  fx: string;
  /** unità per flacone (pozioni e medicine), 0 se non si dosa */
  units: number;
  /** nome dell'icona */
  img: string;
  /** strumento tenuto (icona dalla cartella degli strumenti) */
  held?: boolean;
}

const DATA = catalog as { cats: { id: string; it: string }[]; items: Omit<CatItem, 'held'>[] };
export const INV_CATS: { id: string; it: string }[] = [...DATA.cats, { id: 'tenuti', it: 'Strumenti tenuti' }];
export const CATALOG: CatItem[] = [
  ...DATA.items,
  ...ITEMS.filter((x) => !DATA.items.some((y) => y.id === x.id)).map((x) => ({
    id: x.id, it: x.it, en: x.en, cat: 'tenuti', price: 0, fx: x.fx, units: 0, img: x.id, held: true,
  })),
];
export const CAT_BY: Record<string, CatItem> = Object.fromEntries(CATALOG.map((x) => [x.id, x]));

/** oggetti del catalogo che corrispondono alla ricerca (nome italiano o inglese) */
export function searchCatalog(q: string, cat: string): CatItem[] {
  const n = norm(q);
  return CATALOG.filter((x) => (!cat || x.cat === cat) && (!n || norm(x.it).includes(n) || norm(x.en).includes(n)));
}

/** oggetti che si possono usare in battaglia (vanno nella tasca piccola) */
const BATTLE_CATS = new Set(['pozioni', 'stato', 'bacche', 'erbe', 'revive', 'ball', 'tenuti']);
export const usableInBattle = (x: CatItem) => BATTLE_CATS.has(x.cat);

/** importo scritto a mano (solo cifre, massimo 8) */
export function parseAmount(s: string): number {
  const n = parseInt(String(s).replace(/[^0-9]/g, '').slice(0, 8), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** aggiunge o toglie Pokédollari: il saldo resta tra 0 e 99.999.999; togliere più del saldo non è permesso */
export function moveMoney(money: number, amount: number, sign: 1 | -1): { ok: boolean; money: number } {
  if (!(amount > 0)) return { ok: false, money };
  if (sign < 0 && amount > money) return { ok: false, money };
  return { ok: true, money: Math.max(0, Math.min(99999999, money + sign * amount)) };
}
