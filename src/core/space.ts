// Impostazioni → Dati e spazio: quanto occupano sul telefono foto, illustrazioni e schede
import AsyncStorage from '@react-native-async-storage/async-storage';
import { artBytes } from '../ui/artCache';

export interface Space {
  photos: number;
  art: number;
  /** schede, allenatori, note e copie delle chat */
  sheets: number;
}

const strBytes = (s: string | null) => (s ? s.length : 0);

export async function measureSpace(): Promise<Space> {
  let photos = 0;
  let sheets = 0;
  try {
    const keys = ((await AsyncStorage.getAllKeys?.()) ?? []) as readonly string[];
    for (const k of keys) {
      if (k.startsWith('pokerole-foto:')) photos += strBytes(await AsyncStorage.getItem(k));
      else if (k === 'pokerole-schede-v1' || k === 'pokerole-allenatore' || k === 'pokerole-note-campo' || k.startsWith('pokerole-chat-')) sheets += strBytes(await AsyncStorage.getItem(k));
    }
  } catch {
    /* misura non disponibile */
  }
  return { photos, art: artBytes(), sheets };
}

export { mb } from './bytes';
