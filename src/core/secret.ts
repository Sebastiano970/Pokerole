// Memoria protetta: sul telefono usa quella cifrata di Android (Keystore), nel sito quella normale del browser.
// Ci teniamo solo la sessione del cloud (mai la password).
import * as SecureStore from 'expo-secure-store';

export const secret = {
  get: (k: string) => SecureStore.getItemAsync(k).catch(() => null),
  set: (k: string, v: string) => SecureStore.setItemAsync(k, v).catch(() => {}),
  del: (k: string) => SecureStore.deleteItemAsync(k).catch(() => {}),
};
