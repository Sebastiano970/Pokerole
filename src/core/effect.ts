// Calcolatore di efficacia con la regola del gruppo (al posto del manuale, p. 46):
//   super efficace (×2) +1 dado di danno · estremamente efficace (×4) +2 dadi
//   non molto efficace (×½) −1 danno · quasi per niente (×¼) −2 danni · con le resistenze arriva almeno 1 danno
//   immune (×0) 0 danni
import chart from '../data/typechart.json';
import type { Effectiveness } from './battle';

const C = chart as Record<string, Record<string, number>>;

export interface EffectResult {
  /** moltiplicatore dei videogiochi (0, ¼, ½, 1, 2, 4) */
  mult: number;
  level: Effectiveness | 'immune';
  /** dadi di danno in più */
  dice: number;
  /** danni tolti dal totale */
  minus: number;
}

export function typeEffect(atk: string, def: string[]): EffectResult {
  const mult = def.filter(Boolean).reduce((m, d) => m * (C[atk]?.[d] ?? 1), 1);
  if (mult === 0) return { mult, level: 'immune', dice: 0, minus: 0 };
  if (mult >= 4) return { mult, level: 'ultra', dice: 2, minus: 0 };
  if (mult >= 2) return { mult, level: 'super', dice: 1, minus: 0 };
  if (mult <= 0.25) return { mult, level: 'barely', dice: 0, minus: 2 };
  if (mult <= 0.5) return { mult, level: 'weak', dice: 0, minus: 1 };
  return { mult, level: '', dice: 0, minus: 0 };
}

/** danni finali da un totale già tirato: le resistenze tolgono ma ne arriva almeno 1; immune = 0 */
export function finalDamage(total: number, e: EffectResult): number {
  if (e.level === 'immune') return 0;
  const d = Math.max(0, total) - e.minus;
  return e.minus ? Math.max(1, d) : Math.max(0, d);
}
