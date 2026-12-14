// Illustrazioni dei Pokémon sul telefono: non stanno nell'APK, arrivano dal sito.
// Il sito le tiene in 25 pacchetti (hi/p0.webp … hi/p24.webp, gli stessi che usa il sito per sé):
// la prima volta che serve un Pokémon si scarica il suo pacchetto (circa 1 MB, una cinquantina di
// illustrazioni), si taglia nelle singole immagini e si salvano tutte sul telefono. Da lì in poi niente rete.
import { Directory, File, Paths } from 'expo-file-system';
import IDX from '../data/artIndex.json';
import { CLOUD } from '../core/cloudConfig';

/** per ogni illustrazione: [pacchetto, inizio, lunghezza] */
const INDEX = IDX as ([number, number, number] | null)[];
const known: Record<number, string> = {};
const packs: Record<number, Promise<void>> = {};
let dir: Directory | null = null;

function folder(): Directory {
  if (!dir) {
    dir = new Directory(Paths.document, 'art');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}
const fileOf = (i: number) => new File(folder(), i + '.webp');

/** indirizzo già pronto (senza aspettare), se l'illustrazione è salvata */
export function artNow(i: number): string | null {
  if (known[i]) return known[i];
  try {
    const f = fileOf(i);
    if (f.exists) return (known[i] = f.uri);
  } catch {
    // file system non disponibile: resta la miniatura
  }
  return null;
}

/** scarica (una volta sola) il pacchetto e salva tutte le illustrazioni che contiene */
function loadPack(k: number): Promise<void> {
  if (!packs[k]) {
    packs[k] = fetch(CLOUD.site + 'hi/p' + k + '.webp')
      .then((r) => {
        if (!r.ok) throw new Error('pacchetto ' + k + ': ' + r.status);
        return r.arrayBuffer();
      })
      .then((buf) => {
        INDEX.forEach((e, i) => {
          if (!e || e[0] !== k || known[i]) return;
          const f = fileOf(i);
          if (!f.exists) f.write(new Uint8Array(buf, e[1], e[2]));
          known[i] = f.uri;
        });
      })
      .catch((err) => {
        // senza rete si riprova la prossima volta
        delete packs[k];
        throw err;
      });
  }
  return packs[k];
}

/** indirizzo del file dell'illustrazione, scaricandola se serve; null se non si può */
export async function artUri(i: number): Promise<string | null> {
  const now = artNow(i);
  if (now) return now;
  const e = INDEX[i];
  if (!e) return null;
  try {
    await loadPack(e[0]);
  } catch {
    return null;
  }
  return known[i] ?? null;
}

/** quanti pacchetti di illustrazioni esistono sul sito */
const PACKS = INDEX.reduce((n, e) => (e ? Math.max(n, e[0] + 1) : n), 0);
/** stato del download completo, condiviso: il Menu lo mostra anche se lo chiudi e lo riapri */
let allState: { running: boolean; done: number; total: number } = { running: false, done: 0, total: PACKS };
const allLs = new Set<() => void>();
const setAll = (v: Partial<typeof allState>) => {
  allState = { ...allState, ...v };
  allLs.forEach((f) => f());
};
export const allArtState = () => allState;
export const onAllArt = (f: () => void) => {
  allLs.add(f);
  return () => {
    allLs.delete(f);
  };
};

/** indici delle illustrazioni di ogni pacchetto */
const BY_PACK: number[][] = [];
INDEX.forEach((e, i) => e && (BY_PACK[e[0]] = BY_PACK[e[0]] || []).push(i));
/** un pacchetto si salva tutto insieme: basta guardare la prima e l'ultima immagine */
const packSaved = (k: number) => {
  const ids = BY_PACK[k] || [];
  return !ids.length || (!!artNow(ids[0]) && !!artNow(ids[ids.length - 1]));
};

/** quante illustrazioni sono già salvate sul telefono */
export function artSaved(): { saved: number; total: number } {
  let saved = 0, total = 0;
  BY_PACK.forEach((ids, k) => {
    total += ids.length;
    if (packSaved(k)) saved += ids.length;
  });
  return { saved, total };
}

/**
 * Scarica tutte le illustrazioni (circa 25 MB), un pacchetto alla volta, per giocare senza rete.
 * Ritorna true se le ha salvate tutte; se cade la rete si ferma e si può riprendere: quelle già salvate restano.
 */
export async function downloadAllArt(): Promise<boolean> {
  if (allState.running) return false;
  setAll({ running: true, done: 0 });
  let okAll = true;
  for (let k = 0; k < PACKS; k++) {
    // pacchetto già tutto salvato: non si riscarica
    if (!packSaved(k)) {
      try {
        await loadPack(k);
      } catch {
        okAll = false;
        break;
      }
    }
    setAll({ done: k + 1 });
  }
  setAll({ running: false });
  return okAll;
}

/** spazio occupato dalle illustrazioni salvate (byte); 0 se non ce ne sono o sul sito */
export function artBytes(): number {
  try {
    const d = new Directory(Paths.document, 'art');
    return d.exists ? (d.size ?? 0) : 0;
  } catch {
    return 0;
  }
}

/** svuota le illustrazioni salvate: si riscaricano da sole quando servono */
export function clearArt(): boolean {
  if (allState.running) return false;
  try {
    const d = new Directory(Paths.document, 'art');
    if (d.exists) d.delete();
  } catch {
    return false;
  }
  dir = null;
  for (const k of Object.keys(known)) delete known[Number(k)];
  for (const k of Object.keys(packs)) delete packs[Number(k)];
  setAll({ done: 0 });
  return true;
}
