// Sito: niente Skia, le decorazioni restano Animated.View e Svg (nel browser sono già fluide).
// Nell'app si usa fxSkia.native.tsx, con le stesse firme.
import type { ReactNode } from 'react';

export const FX_SKIA = false;

export function SkiaFxHost(_: { w: number; h: number; run: boolean; children: ReactNode; style?: object }): null {
  return null;
}
export function SkFxView(_: { style?: unknown; children?: ReactNode }): null {
  return null;
}
export function SkFxSvg(_: { width: number; height: number; viewBox?: string; style?: unknown; children?: ReactNode }): null {
  return null;
}
