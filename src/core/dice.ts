// Tiro libero di dadi (Strumenti): da 1 a 10 dadi a sei facce, ogni 4, 5 o 6 è un successo

export const DICE_MIN = 1;
export const DICE_MAX = 10;

export interface FreeRoll {
  dice: number[];
  successes: number;
}

/** tira `n` dadi (limitati tra 1 e 10); `rnd` si può sostituire nei test */
export function rollFree(n: number, rnd: () => number = Math.random): FreeRoll {
  const k = Math.max(DICE_MIN, Math.min(DICE_MAX, Math.round(n) || DICE_MIN));
  const dice = Array.from({ length: k }, () => 1 + Math.min(5, Math.floor(rnd() * 6)));
  return { dice, successes: dice.filter((d) => d >= 4).length };
}
