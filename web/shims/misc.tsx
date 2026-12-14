import React from 'react';
export function registerRootComponent() {}
export const StatusBar = () => null;
export const preventAutoHideAsync = async () => true;
export const hideAsync = async () => {};
export const setBackgroundColorAsync = async () => {};
export enum ImpactFeedbackStyle { Light = 'light', Medium = 'medium', Heavy = 'heavy' }
export const impactAsync = async () => {};
export enum NotificationFeedbackType { Success = 'success', Warning = 'warning', Error = 'error' }
export const notificationAsync = async () => {};
export const SafeAreaProvider = (p: any) => <>{p.children}</>;
// zone sicure dell'iPhone (notch, isola, barra home) lette dal CSS env(); minimo quello di prima (28 sopra, 16 sotto)
let insets: { top: number; bottom: number; left: number; right: number } | null = null;
function readInsets() {
  if (insets) return insets;
  let t = 0, b = 0, l = 0, r = 0;
  try {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(d);
    const cs = getComputedStyle(d);
    t = parseFloat(cs.paddingTop) || 0;
    b = parseFloat(cs.paddingBottom) || 0;
    l = parseFloat(cs.paddingLeft) || 0;
    r = parseFloat(cs.paddingRight) || 0;
    d.remove();
  } catch {
    // niente zone sicure
  }
  insets = { top: Math.max(t, 28), bottom: Math.max(b, 16), left: l, right: r };
  return insets;
}
if (typeof window !== 'undefined') window.addEventListener('orientationchange', () => (insets = null));
export const useSafeAreaInsets = () => readInsets();
/* ---------- file nel browser: i file scelti si leggono, quelli creati si scaricano ---------- */
const mem = new Map<string, { name: string; text?: string; file?: Blob }>();
let seq = 0;
export class Directory {}
export class File {
  uri: string;
  name: string;
  constructor(a?: any, b?: string) {
    if (typeof a === 'string' && mem.has(a)) {
      this.uri = a;
      this.name = mem.get(a)!.name;
    } else {
      this.name = b || 'file.json';
      this.uri = 'mem://' + ++seq + '/' + this.name;
    }
  }
  get exists() { return !!mem.get(this.uri)?.text; }
  create() { mem.set(this.uri, { name: this.name, text: '' }); }
  delete() { mem.delete(this.uri); }
  async write(t: string) { mem.set(this.uri, { name: this.name, text: t }); }
  async text() {
    const m = mem.get(this.uri);
    if (!m) return '';
    if (m.file) return await m.file.text();
    return m.text || '';
  }
}
export class Paths { static get cache() { return new Directory(); } static get document() { return new Directory(); } }
/** "condividere" nel browser = scaricare il file */
export const shareAsync = async (uri: string, o?: { mimeType?: string }) => {
  const m = mem.get(uri);
  if (!m) return;
  const url = URL.createObjectURL(m.file || new Blob([m.text || ''], { type: o?.mimeType || 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = m.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  mem.delete(uri);
  await new Promise((r) => setTimeout(r, 250));
};
/** scelta dei file dal dispositivo */
export const getDocumentAsync = (o?: { multiple?: boolean }) =>
  new Promise<{ canceled: boolean; assets: { uri: string; name: string; size: number; mimeType: string }[] | null }>((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json,text/plain';
    inp.multiple = !!o?.multiple;
    let done = false;
    const finish = (r: any) => { if (!done) { done = true; resolve(r); } };
    inp.onchange = () => {
      const fs = Array.from(inp.files || []);
      if (!fs.length) return finish({ canceled: true, assets: null });
      finish({
        canceled: false,
        assets: fs.map((f) => {
          const uri = 'mem://' + ++seq + '/' + f.name;
          mem.set(uri, { name: f.name, file: f });
          return { uri, name: f.name, size: f.size, mimeType: f.type };
        }),
      });
    };
    inp.addEventListener('cancel', () => finish({ canceled: true, assets: null }));
    inp.click();
  });
const AsyncStorage = { getItem: async (k: string) => localStorage.getItem(k), setItem: async (k: string, v: string) => localStorage.setItem(k, v), removeItem: async (k: string) => localStorage.removeItem(k), getAllKeys: async () => Object.keys(localStorage) };
export default AsyncStorage;

/* expo-secure-store nel browser: non esiste una memoria cifrata, si usa quella normale del sito */
export const getItemAsync = async (k: string) => localStorage.getItem(k);
export const setItemAsync = async (k: string, v: string) => localStorage.setItem(k, v);
export const deleteItemAsync = async (k: string) => localStorage.removeItem(k);
