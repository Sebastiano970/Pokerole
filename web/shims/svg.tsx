import React from 'react';
const conv = (p: any) => { const o: any = {}; for (const k in p) { if (k === 'children') continue; o[k] = p[k]; } return o; };
const flat = (s: any): any => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s && typeof s === 'object' ? s : {});
export default function Svg(p: any) {
  const { style, pointerEvents, ...rest } = conv(p);
  const css: any = { display: 'block', flexShrink: 0, ...flat(style) };
  if (pointerEvents === 'none' || pointerEvents === 'box-none') css.pointerEvents = 'none';
  return <svg {...rest} style={css}>{p.children}</svg>;
}
export const Image = (p: any) => {
  const { href, ...rest } = conv(p);
  const h = typeof href === 'string' ? href : href && typeof href === 'object' ? href.uri : undefined;
  return <image {...rest} href={h} />;
};
export const Path = (p: any) => <path {...conv(p)} />;
export const Circle = (p: any) => <circle {...conv(p)} />;
export const Rect = (p: any) => <rect {...conv(p)} />;
export const G = (p: any) => <g {...conv(p)}>{p.children}</g>;
export const Defs = (p: any) => <defs>{p.children}</defs>;
export const LinearGradient = (p: any) => <linearGradient {...conv(p)}>{p.children}</linearGradient>;
export const Stop = (p: any) => <stop {...conv(p)} />;

export const ClipPath = (p: any) => <clipPath {...conv(p)}>{p.children}</clipPath>;
export const Polygon = (p: any) => <polygon {...conv(p)} />;
export const Ellipse = (p: any) => <ellipse {...conv(p)} />;
export const RadialGradient = (p: any) => <radialGradient {...conv(p)}>{p.children}</radialGradient>;
export const Text = (p: any) => <text {...conv(p)}>{p.children}</text>;
