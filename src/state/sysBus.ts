// Chi vuole aprire una schermata speciale (offline, errore, manutenzione) lo chiede qui: la capsula, Roto, le Impostazioni.
// Il guscio registra anche «torna all'Hub», così le schermate speciali (montate sopra a tutto) possono usarlo.
export type SysKind = 'offline' | 'error' | 'maintenance' | 'outdated';

const ls = new Set<(k: SysKind) => void>();
export const onSysOpen = (f: (k: SysKind) => void) => {
  ls.add(f);
  return () => {
    ls.delete(f);
  };
};
export const openSys = (k: SysKind) => ls.forEach((f) => f(k));

let hub: (() => void) | null = null;
export const setHubJump = (f: (() => void) | null) => {
  hub = f;
};
export const jumpToHub = () => hub?.();
