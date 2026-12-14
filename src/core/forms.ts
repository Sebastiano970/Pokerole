// Mega e cambio forma in lotta (bozza I3): il giocatore cambia forma da solo; «Forma base» torna com'era.
// La forma vale per la lotta: prima del cambio si salva la scheda di prima (formBack) e si rimette tutta.
import { P, pname, spByKey, speciesKey } from './db';
import { ATTRS } from './constants';
import { hpMax, wpMax } from './sheetRules';
import type { Sheet } from './types';

/** forme che si prendono in lotta (non le forme regionali, che sono specie a sé) */
const BATTLE_FORM = /^(Mega( X| Y)?|Forma \d|Core)$/;

export interface FormBack {
  sk: string;
  species: string;
  name: string;
  types: string[];
  baseHP: number;
  ability: string;
  attrs: Sheet['attrs'];
  base: Sheet['base'];
}
type WithForm = Sheet & { formBack?: FormBack };

/** la specie «di partenza» della scheda (quella salvata se è già in un'altra forma) */
export function baseIndex(s: Sheet): number | null {
  const k = (s as WithForm).formBack?.sk ?? s.sk;
  const i = spByKey[k];
  return i == null ? null : i;
}

/** le forme in cui può cambiare in lotta (indici del Pokédex), senza quella base */
export function battleForms(s: Sheet): number[] {
  const bi = baseIndex(s);
  if (bi == null) return [];
  const d = P[bi].d;
  return P.filter((p) => p.d === d && p.f && BATTLE_FORM.test(p.f)).map((p) => p.i);
}

export const inForm = (s: Sheet) => !!(s as WithForm).formBack;

/** cambia forma (modifica s): attributi e massimi salgono a quelli della forma se più alti, i danni restano */
export function changeForm(s: Sheet, pi: number): boolean {
  const p = P[pi];
  const w = s as WithForm;
  if (!p || !battleForms(s).includes(pi)) return false;
  const dmg = Math.max(0, hpMax(s) - s.hp);
  if (!w.formBack) {
    w.formBack = {
      sk: s.sk,
      species: s.species,
      name: s.name,
      types: s.types.slice(),
      baseHP: s.baseHP,
      ability: s.ability,
      attrs: JSON.parse(JSON.stringify(s.attrs)),
      base: JSON.parse(JSON.stringify(s.base)),
    };
  } else {
    // da una forma all'altra: si riparte dalla scheda di prima
    restore(w);
  }
  ATTRS.forEach(([k, , dk]) => {
    const o = p.s[dk];
    if (!o) return;
    const a = s.attrs[k];
    a.l = Math.max(a.l, o[1]);
    a.v = Math.min(a.l, Math.max(a.v, o[0]));
  });
  s.sk = speciesKey(p);
  s.species = pname(p);
  s.types = p.t.slice();
  if (p.h != null) s.baseHP = Math.max(p.h, s.baseHP);
  if (p.a.length && p.a.indexOf(s.ability) < 0) s.ability = p.a[0];
  s.hp = Math.max(0, hpMax(s) - dmg);
  s.wp = Math.min(s.wp, wpMax(s));
  return true;
}

function restore(w: WithForm) {
  const b = w.formBack!;
  w.sk = b.sk;
  w.species = b.species;
  w.name = b.name;
  w.types = b.types.slice();
  w.baseHP = b.baseHP;
  w.ability = b.ability;
  w.attrs = JSON.parse(JSON.stringify(b.attrs));
  w.base = JSON.parse(JSON.stringify(b.base));
}

/** torna alla forma base: tutto come prima del cambio, i danni restano */
export function revertForm(s: Sheet): boolean {
  const w = s as WithForm;
  if (!w.formBack) return false;
  const dmg = Math.max(0, hpMax(s) - s.hp);
  restore(w);
  delete w.formBack;
  s.hp = Math.max(0, hpMax(s) - dmg);
  s.wp = Math.min(s.wp, wpMax(s));
  return true;
}
