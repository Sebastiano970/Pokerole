// Aggiornamenti dell'app (solo telefono): all'avvio si legge versione.json dall'ultima release su GitHub.
// Se c'è una versione più nuova si propone di scaricare l'APK. Il sito si aggiorna da solo e non lo usa.
import app from '../../app.json';
import { CLOUD } from './cloudConfig';

export const APP_VERSION: string = app.expo.version;
export const APP_CODE: number = app.expo.android.versionCode;
/** nel sito non serve: si aggiorna da solo */
export const CAN_UPDATE = typeof (globalThis as { document?: unknown }).document === 'undefined' && !!CLOUD.update;

export interface NewVersion {
  version: string;
  code: number;
  notes: string;
  /** indirizzo dell'APK da scaricare */
  apk: string;
  /** grandezza dell'APK in byte, se versione.json la dice (serve per mostrare l'avanzamento) */
  size?: number;
}

/** la versione più nuova, se ce n'è una; null se sei già aggiornato (o se non si riesce a controllare) */
export async function findUpdate(): Promise<NewVersion | null> {
  if (!CAN_UPDATE) return null;
  const r = await fetch(CLOUD.update + '?t=' + Date.now(), { headers: { 'Cache-Control': 'no-cache' } });
  if (!r.ok) throw new Error('Controllo non riuscito (' + r.status + ')');
  const j = (await r.json()) as { version?: string; code?: number; notes?: string; apk?: string; size?: number };
  if (typeof j.code !== 'number' || j.code <= APP_CODE) return null;
  const apk = /^https?:/.test(j.apk ?? '') ? j.apk! : CLOUD.update.replace(/[^/]*$/, '') + (j.apk || 'pokerole.apk');
  return { version: j.version || String(j.code), code: j.code, notes: j.notes || '', apk, size: typeof j.size === 'number' && j.size > 0 ? j.size : undefined };
}

/* chi vuole controllare a mano (menu) avvisa la finestra degli aggiornamenti */
const ls = new Set<() => void>();
export const onCheckRequest = (f: () => void) => {
  ls.add(f);
  return () => {
    ls.delete(f);
  };
};
export const checkNow = () => ls.forEach((f) => f());
