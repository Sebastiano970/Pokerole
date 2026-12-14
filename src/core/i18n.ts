// Nomi ed effetti in italiano o inglese secondo lo switch IT/EN
import type { Ability, Move } from './types';
import { ATTR_IT } from './constants';
import { NIT } from './db';
import glossaryJson from '../data/glossary.json';

export type Lang = 'it' | 'en';

export const mvName = (n: string, l: Lang) => (l === 'it' && NIT.m[n] ? NIT.m[n] : n);
export const abName = (n: string, l: Lang) => (l === 'it' && NIT.a[n] ? NIT.a[n] : n);
/** il nome nell'altra lingua, se diverso */
export function altName(n: string, isAbility: boolean, l: Lang): string {
  const o = isAbility ? NIT.a[n] : NIT.m[n];
  return o && o !== n ? (l === 'it' ? n : o) : '';
}
export const mvEffect = (m: Move, l: Lang) => (l === 'it' && m.ei ? m.ei : m.e);
export const mvDesc = (m: Move, l: Lang) => (l === 'it' && m.di ? m.di : m.d);
export const abEffect = (a: Ability, l: Lang) => (l === 'it' && a.ei ? a.ei : a.e);
export const abDesc = (a: Ability, l: Lang) => (l === 'it' && a.di ? a.di : a.d);
const TERM_RX = new RegExp('\\b(' + Object.keys(ATTR_IT).join('|') + ')\\b', 'g');
/** traduce attributi e skill in precisione e danni (es. «Vitality + Channel» → «Vitalità + Canalizzare») */
export function attrText(s: string | undefined | null, l: Lang): string {
  const t = s == null ? '' : String(s);
  return l === 'it' ? t.replace(TERM_RX, (w) => ATTR_IT[w]) : t;
}

/* ---------- glossario delle parole chiave negli effetti ---------- */
const G = glossaryJson as unknown as { kw: Record<string, [string, string]>; re: [string, string][] };
export const GLOSSARY = G.kw;
const KWX = new RegExp('(' + G.re.map((r) => '(?:' + r[0] + ')').join('|') + ')', 'g');
const KWR: [RegExp, string][] = G.re.map((r) => [new RegExp('^(?:' + r[0] + ')$'), r[1]]);

export interface TextPart {
  text: string;
  kw?: string;
}
/** divide un effetto in pezzi di testo e parole chiave toccabili */
export function splitKeywords(s: string): TextPart[] {
  const out: TextPart[] = [];
  let last = 0;
  KWX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = KWX.exec(s))) {
    if (m[0].length === 0) {
      KWX.lastIndex++;
      continue;
    }
    const hit = KWR.find((r) => r[0].test(m![0]));
    if (!hit || !GLOSSARY[hit[1]]) continue;
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[0], kw: hit[1] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
