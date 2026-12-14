// Punti Allenamento a fine lotta (fase 9.3, manuale p. 104). Funzione pura: il Master sceglie con i pulsanti,
// i giocatori ricevono solo il risultato.
//   punti comuni = valore del Master (anche 0) + lotta vinta 2 / persa 1 + più avversari insieme 2
//   si dividono tra i Pokémon dell'allenatore rimasti in campo almeno un round intero; il resto va a chi sceglie il Master
//   poi ogni Pokémon aggiunge il bonus di Rank contro l'avversario più forte:
//   0 se il Pokémon ha un Rank più alto, 1 se uguale, 2 se è un Rank sotto, 3 se due o più sotto

export interface PaMon {
  id: string;
  /** Rank del Pokémon (0 Starter … 5 Ace o oltre) */
  rank: number;
  /** in campo almeno un round intero */
  inField: boolean;
}

export interface PaInput {
  /** punti del Master (0 o più) */
  master: number;
  won: boolean;
  multi: boolean;
  /** Rank dell'avversario più forte */
  foeRank: number;
  mons: PaMon[];
  /** a chi va il resto della divisione (deve essere in campo); se manca, al primo in campo */
  restTo?: string | null;
}

export interface PaResult {
  /** punti comuni prima della divisione */
  common: number;
  /** Pokémon in campo */
  n: number;
  /** quota di ciascuno */
  share: number;
  /** resto della divisione */
  rest: number;
  /** chi prende il resto ('' se non c'è resto o nessuno in campo) */
  restTo: string;
  /** PA guadagnati da ogni Pokémon in campo (quota + eventuale resto + bonus di Rank) */
  gains: Record<string, number>;
  /** bonus di Rank di ogni Pokémon in campo */
  bonus: Record<string, number>;
}

/** bonus di Rank contro l'avversario più forte */
export function rankBonus(rank: number, foeRank: number): number {
  const d = foeRank - rank;
  return d < 0 ? 0 : d === 0 ? 1 : d === 1 ? 2 : 3;
}

const int0 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0);

export function awardPA(i: PaInput): PaResult {
  const common = int0(i.master) + (i.won ? 2 : 1) + (i.multi ? 2 : 0);
  const field = i.mons.filter((m) => m.inField);
  const n = field.length;
  const out: PaResult = { common, n, share: 0, rest: 0, restTo: '', gains: {}, bonus: {} };
  if (!n) return out;
  out.share = Math.floor(common / n);
  out.rest = common % n;
  out.restTo = out.rest ? (field.find((m) => m.id === i.restTo) ?? field[0]).id : '';
  for (const m of field) {
    const b = rankBonus(int0(m.rank), int0(i.foeRank));
    out.bonus[m.id] = b;
    out.gains[m.id] = out.share + (m.id === out.restTo ? out.rest : 0) + b;
  }
  return out;
}
