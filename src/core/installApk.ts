// Aggiornamento dentro l'app (solo Android): scarica l'APK nella memoria dell'app e apre la schermata
// di installazione di Android. Il file ha sempre lo stesso nome e viene sovrascritto: niente «pokerole (1).apk»
// nei Download. Se qualcosa va storto chi chiama ripiega sul browser, come prima.
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';

const NAME = 'tallgrass-aggiornamento.apk';
/** FLAG_GRANT_READ_URI_PERMISSION: l'installatore di Android può leggere il file */
const GRANT_READ = 1;

/**
 * Scarica l'APK e apre l'installazione.
 * onProgress riceve 0…1 quando la grandezza del file è nota (campo «size» di versione.json), altrimenti non viene chiamato.
 */
export async function downloadAndInstall(url: string, size: number | undefined, onProgress: (f: number) => void): Promise<void> {
  const dest = new File(Paths.cache, NAME);
  if (dest.exists) dest.delete();
  // l'avanzamento si legge dalla grandezza del file che cresce
  const tick = size
    ? setInterval(() => {
        try {
          const f = new File(Paths.cache, NAME);
          if (f.exists && typeof f.size === 'number') onProgress(Math.min(0.99, f.size / size));
        } catch {
          // il file non è ancora leggibile: si riprova al prossimo giro
        }
      }, 400)
    : null;
  let file: File;
  try {
    file = await File.downloadFileAsync(url, dest, { idempotent: true });
  } finally {
    if (tick) clearInterval(tick);
  }
  if (!file.exists || (size && typeof file.size === 'number' && file.size < size * 0.9)) throw new Error('Download incompleto');
  onProgress(1);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: file.contentUri,
    flags: GRANT_READ,
    type: 'application/vnd.android.package-archive',
  });
}
