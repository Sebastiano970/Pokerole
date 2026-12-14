// Avvisa quando l'accesso (o la registrazione) è appena riuscito: parte il caricamento «Bentornato» della bozza P0
type Kind = 'in' | 'up';
const subs = new Set<(k: Kind) => void>();
export const emitLogin = (k: Kind) => subs.forEach((f) => f(k));
export function onLogin(fn: (k: Kind) => void) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}
