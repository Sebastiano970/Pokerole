// Appunti: copia e incolla (telefono con expo-clipboard, nel browser con gli appunti del sistema)
import * as Clipboard from 'expo-clipboard';

/** copia; false se non si può */
export async function copyText(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

/** testo negli appunti ('' se vuoti o se il browser non lo permette) */
export async function pasteText(): Promise<string> {
  try {
    return (await Clipboard.getStringAsync()) || '';
  } catch {
    return '';
  }
}
