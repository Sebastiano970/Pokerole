// Da elementi react-native-svg a testo SVG (per disegnarli con Skia nell'app). Le funzioni-componente senza stato
// (Ink, Blossom…) vengono chiamate per leggerne il disegno.
import { Fragment, isValidElement } from 'react';

const KEEP = new Set(['gradientUnits', 'gradientTransform', 'viewBox', 'clipPathUnits', 'patternUnits']);
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const attr = (k: string) => (KEEP.has(k) ? k : k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()));
export function svgSer(node: unknown, TAG: Map<unknown, string>): string {
  const ser = (n: unknown) => svgSer(n, TAG);
  if (node == null || node === false || node === true) return '';
  if (Array.isArray(node)) return node.map(ser).join('');
  if (typeof node === 'string' || typeof node === 'number') return esc(String(node));
  if (!isValidElement(node)) return '';
  const type = node.type as unknown;
  const props = (node.props || {}) as Record<string, unknown>;
  if (type === Fragment) return ser(props.children);
  const tag = TAG.get(type);
  if (!tag) return typeof type === 'function' ? ser((type as (p: unknown) => unknown)(props)) : '';
  let a = '';
  for (const k of Object.keys(props)) {
    if (k === 'children' || k === 'key' || k === 'ref') continue;
    const v = props[k];
    if (v == null || v === '') continue;
    a += ' ' + attr(k) + '="' + esc(Array.isArray(v) ? v.join(' ') : String(v)) + '"';
  }
  return '<' + tag + a + '>' + ser(props.children) + '</' + tag + '>';
}
