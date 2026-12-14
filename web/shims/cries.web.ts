// Sito: i versi stanno nel sito dei versi (CLOUD.cries), uno per file; il service worker li salva dopo il primo ascolto.
import { CLOUD } from '../../src/core/cloudConfig';
// Sito: i versi dei Pokémon sono uno per file (cr/1.mp3 … cr/1025.mp3, copiati da assets/cries quando si costruisce il sito).
// Prima erano tutti in un solo file a pezzi (cries.mp3#t=inizio,fine), ma il browser a volte ignorava la fine del pezzo
// (soprattutto con il service worker) e partivano i versi di tutti i Pokémon uno dopo l'altro.
/** stesse funzioni della versione telefono (src/data/cries.ts): sul sito il verso è subito pronto */
// versi dentro il sito: indirizzo relativo (cr/N.mp3), così funziona con qualsiasi dominio del sito
const BASE = CLOUD.cries.startsWith(CLOUD.site) ? 'cr/' : CLOUD.cries;
export const cryNow = (n: number): string | null => (n >= 1 && n <= 1025 ? BASE + n + '.mp3' : null);
export const cryLoad = (n: number): Promise<string | null> => Promise.resolve(cryNow(n));
