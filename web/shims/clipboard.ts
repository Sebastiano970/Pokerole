// expo-clipboard nel browser: gli appunti del sistema (se il browser lo permette)
type Clip = { writeText: (t: string) => Promise<void>; readText: () => Promise<string> };
const clip = () => (globalThis as { navigator?: { clipboard?: Clip } }).navigator?.clipboard;
export const setStringAsync = async (t: string) => {
  const c = clip();
  if (!c) return false;
  await c.writeText(t);
  return true;
};
export const getStringAsync = async () => (await clip()?.readText()) ?? '';
export const hasStringAsync = async () => !!clip();
