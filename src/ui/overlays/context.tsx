// Contratto del livello sopra l'app: useOverlay() dà toast, select, confirm, loader e spiegazioni
import { createContext, useContext } from 'react';

export interface Option<T extends string | number> {
  value: T;
  label: string;
  sub?: string;
}

export interface SelectReq {
  title: string;
  options: Option<string | number>[];
  value: string | number | null;
  onPick: (v: string | number) => void;
}

export interface Overlay {
  toast: (msg: string) => void;
  showLoader: (ms?: number) => void;
  showKeyword: (kw: string) => void;
  select: <T extends string | number>(title: string, options: Option<T>[], value: T | null, onPick: (v: T) => void) => void;
  confirm: (title: string, text: string, ok: string, onOk: () => void, danger?: boolean) => void;
}

export const Ctx = createContext<Overlay | null>(null);

export function useOverlay(): Overlay {
  const o = useContext(Ctx);
  if (!o) throw new Error('OverlayProvider mancante');
  return o;
}
