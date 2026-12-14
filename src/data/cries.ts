// Versi dei Pokémon sul telefono: non stanno più dentro l'app (≈8 MB in meno).
// Stanno in CLOUD.cries (per ora la cartella cr/ del sito; più avanti forse un sito a parte):
// la prima volta che serve un verso si scarica e si salva sul telefono. Da lì in poi niente rete.
import { Directory, File, Paths } from 'expo-file-system';
import { CLOUD } from '../core/cloudConfig';

let dir: Directory | null = null;
const known: Record<number, string> = {};
const loading: Record<number, Promise<string | null>> = {};

function folder(): Directory {
  if (!dir) {
    dir = new Directory(Paths.document, 'cries');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

/** verso già salvato (senza aspettare), altrimenti null */
export function cryNow(n: number): string | null {
  if (known[n]) return known[n];
  try {
    const f = new File(folder(), n + '.mp3');
    if (f.exists) return (known[n] = f.uri);
  } catch {
    // file system non disponibile
  }
  return null;
}

/** scarica (una volta sola) il verso e lo salva */
export function cryLoad(n: number): Promise<string | null> {
  const now = cryNow(n);
  if (now) return Promise.resolve(now);
  if (!loading[n]) {
    loading[n] = fetch(CLOUD.cries + n + '.mp3')
      .then((r) => {
        if (!r.ok) throw new Error('verso ' + n + ': ' + r.status);
        return r.arrayBuffer();
      })
      .then((buf) => {
        const f = new File(folder(), n + '.mp3');
        if (!f.exists) f.write(new Uint8Array(buf));
        return (known[n] = f.uri);
      })
      .catch(() => {
        delete loading[n]; // senza rete si riprova la prossima volta
        return null;
      });
  }
  return loading[n];
}
