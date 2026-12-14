// Dadi già calcolati per una prova (attributo + abilità), per l'allenatore o per un Pokémon. Serve soprattutto
// dal vivo: il Master chiede «Percezione + Allerta» e il telefono dice subito quanti dadi tirare, con il conto.
import type { Sheet } from './types';
import { ATTRS, SKILL_KEYS, SOCIAL } from './constants';
import { T_ATTRS, T_SKILL_GROUPS, T_SOCIAL, type Trainer } from './trainer';

export type Part = [string, number];
export interface Pool {
  pool: number;
  parts: Part[];
}

const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** il nome compare nel testo come parola intera (Allerta sì, «Allertato» no) */
const has = (text: string, name: string) => new RegExp('(^|[^a-z])' + norm(name) + '($|[^a-z])').test(norm(text));

function sum(text: string, rows: [string, number][]): Pool | null {
  const parts = rows.filter(([l]) => has(text, l)).map(([l, v]) => [l, v] as Part);
  if (!parts.length) return null;
  return { pool: parts.reduce((a, [, v]) => a + v, 0), parts };
}

/** i dadi dell'allenatore per il testo della richiesta (null se non c'è nessun attributo o abilità che conosce) */
export function trainerPool(t: Trainer, text: string): Pool | null {
  const rows: [string, number][] = [
    ...T_ATTRS.map(([k, l]) => [l, t.attrs[k]] as [string, number]),
    ...T_SOCIAL.map(([k, l]) => [l, t.social[k]] as [string, number]),
    ...T_SKILL_GROUPS.flatMap((g) => g[1]).map(([k, l]) => [l, t.skills[k] ?? 0] as [string, number]),
    ...t.extra.filter((e) => e.name.trim()).map((e) => [e.name.trim(), e.v] as [string, number]),
  ];
  return sum(text, rows);
}

/** i dadi di un Pokémon per il testo della richiesta */
export function monPool(s: Sheet, text: string): Pool | null {
  const rows: [string, number][] = [
    ...ATTRS.map(([k, l]) => [l, s.attrs[k]?.v ?? 0] as [string, number]),
    ...SOCIAL.map(([k, l]) => [l, s.social[k] ?? 0] as [string, number]),
    ...SKILL_KEYS.map(([k, l]) => [l, s.skills[k] ?? 0] as [string, number]),
    ...(s.extra?.name?.trim() ? [[s.extra.name.trim(), s.extra.v] as [string, number]] : []),
  ];
  return sum(text, rows);
}

export const partsText = (p: Pool) => p.parts.map(([l, v]) => l + ' ' + v).join(' + ');
