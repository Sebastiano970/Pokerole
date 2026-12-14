// Salvataggio sul telefono: chiavi e lettura/scrittura (formato compatibile con la vecchia app web)
import AsyncStorage from '@react-native-async-storage/async-storage';

export const KEYS = {
  sheets: 'pokerole-schede-v1',
  lang: 'pokerole-lang',
  theme: 'pokerole-tema',
  battle: 'pokerole-battaglia',
  trainer: 'pokerole-allenatore',
  master: 'pokerole-narratore',
  cloud: 'pokerole-cloud',
  cloudSync: 'pokerole-cloud-sync',
  /** come si tirano i dadi: nell'app o dal vivo */
  rolls: 'pokerole-tiri',
  /** Note di campo (anche gli appunti veloci di Strumenti) */
  notes: 'pokerole-note-campo',
  /** animazioni: complete, ridotte o saltate */
  motion: 'pokerole-animazioni',
  /** accensione: sempre, una volta al giorno o mai; e il giorno dell'ultima */
  boot: 'pokerole-accensione',
  bootDay: 'pokerole-accensione-giorno',
  /** quale allenatore portare quando il Master accetta una richiesta d'ingresso */
  joinWho: 'pokerole-ingressi-allenatore',
  /** preferenze del telefono: suoni, volume, vibrazione, tocco per saltare, qualità foto */
  prefs: 'pokerole-preferenze',
} as const;

export async function readAll() {
  const [sheets, lang, theme, battle, trainer, master, rolls, motion, boot, bootDay, prefs] = await Promise.all([
    AsyncStorage.getItem(KEYS.sheets),
    AsyncStorage.getItem(KEYS.lang),
    AsyncStorage.getItem(KEYS.theme),
    AsyncStorage.getItem(KEYS.battle),
    AsyncStorage.getItem(KEYS.trainer),
    AsyncStorage.getItem(KEYS.master),
    AsyncStorage.getItem(KEYS.rolls),
    AsyncStorage.getItem(KEYS.motion),
    AsyncStorage.getItem(KEYS.boot),
    AsyncStorage.getItem(KEYS.bootDay),
    AsyncStorage.getItem(KEYS.prefs),
  ]);
  return { sheets, lang, theme, battle, trainer, master, rolls, motion, boot, bootDay, prefs };
}

export function write(key: string, value: string) {
  AsyncStorage.setItem(key, value).catch(() => {});
}

/** scrittura ritardata: molte modifiche di fila producono un solo salvataggio */
export function debouncedWriter(key: string, ms = 250) {
  let t: ReturnType<typeof setTimeout> | null = null;
  return (value: () => string) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => write(key, value()), ms);
  };
}
