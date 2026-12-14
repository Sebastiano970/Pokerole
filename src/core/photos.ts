// Foto dei personaggi: ridotte (max 900 px) e compresse in JPEG, identificate da un'impronta del contenuto.
// Nell'allenatore resta solo «pf:<id>»; la foto vera sta qui (sul dispositivo) e nel cloud (tabella photos),
// così la vedono anche gli altri dispositivi e chi gioca nella stessa lobby.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { hash } from './sync';
import { livePrefs, photoSize } from './prefs';

export const PF = 'pf:';
const KEY = 'pokerole-foto:';

const mem = new Map<string, string>();
const loading = new Map<string, Promise<string | null>>();
const listeners = new Set<() => void>();
let remote: ((id: string) => Promise<string | null>) | null = null;

/** il cloud dice come scaricare una foto che sul dispositivo non c'è */
export function bindPhotoFetch(fn: ((id: string) => Promise<string | null>) | null) {
  remote = fn;
  if (fn) listeners.forEach((l) => l());
}

export const isPf = (uri?: string) => !!uri && uri.startsWith(PF);
export const pfId = (uri: string) => uri.slice(PF.length);

/** riduce e comprime un'immagine; ritorna i dati (data:image/jpeg;base64,…) e le misure */
export async function shrink(uri: string, w: number, h: number): Promise<{ data: string; w: number; h: number }> {
  // Impostazioni → Dati e spazio: qualità Leggera (600 px) o Normale (900 px)
  const { max: MAX, q } = photoSize(livePrefs());
  const k = Math.min(1, MAX / Math.max(w || MAX, h || MAX));
  const ctx = ImageManipulator.manipulate(uri);
  if (k < 1 && w) ctx.resize({ width: Math.round(w * k) });
  const img = await ctx.renderAsync();
  const r = await img.saveAsync({ compress: q, format: SaveFormat.JPEG, base64: true });
  if (!r.base64) throw new Error('foto non leggibile');
  return { data: 'data:image/jpeg;base64,' + r.base64, w: r.width, h: r.height };
}

/** riduce un'immagine al lato lungo `max` (immagini della chat: 1280 px, circa 150 KB) */
export async function shrinkTo(uri: string, w: number, h: number, max = 1280, q = 0.7): Promise<{ data: string; w: number; h: number }> {
  const k = Math.min(1, max / Math.max(w || max, h || max));
  const ctx = ImageManipulator.manipulate(uri);
  if (k < 1 && w && h) ctx.resize(w >= h ? { width: Math.round(w * k) } : { height: Math.round(h * k) });
  const img = await ctx.renderAsync();
  const r = await img.saveAsync({ compress: q, format: SaveFormat.JPEG, base64: true });
  if (!r.base64) throw new Error('immagine non leggibile');
  return { data: 'data:image/jpeg;base64,' + r.base64, w: r.width, h: r.height };
}

/** salva una foto sul dispositivo (per sempre: è una foto tua) e ritorna il suo id */
export async function storePhoto(data: string): Promise<string> {
  const id = hash(data);
  mem.set(id, data);
  await AsyncStorage.setItem(KEY + id, data).catch(() => {});
  return id;
}

/** la foto: dalla memoria, dal dispositivo o (se c'è l'accesso) dal cloud */
const OTHERS = 'pokerole-foto-altri';
const MAX_OTHERS = 50;
/** foto degli altri salvate: si tengono le ultime 50, le più vecchie si tolgono */
async function keepOther(id: string) {
  try {
    const raw = await AsyncStorage.getItem(OTHERS);
    const list = (raw ? (JSON.parse(raw) as string[]) : []).filter((x) => x !== id);
    list.push(id);
    const drop = list.splice(0, Math.max(0, list.length - MAX_OTHERS));
    await AsyncStorage.setItem(OTHERS, JSON.stringify(list));
    if (drop.length) await AsyncStorage.multiRemove(drop.map((x) => KEY + x));
  } catch {
    /* spazio pieno o lettura non riuscita: resta solo in memoria */
  }
}

export function loadPhoto(id: string, keep = false): Promise<string | null> {
  const m = mem.get(id);
  if (m) return Promise.resolve(m);
  const busy = loading.get(id);
  if (busy) return busy;
  const p = (async () => {
    const local = await AsyncStorage.getItem(KEY + id).catch(() => null);
    if (local) return local;
    if (!remote) return null;
    const r = await remote(id).catch(() => null);
    // le tue (keep) restano sul dispositivo; quelle degli altri pure, ma al massimo le ultime 50
    // (la foto non cambia mai: l'id è l'impronta del contenuto, quindi non serve riscaricarla)
    if (r) await AsyncStorage.setItem(KEY + id, r).catch(() => {});
    if (r && !keep) await keepOther(id);
    return r;
  })().then((d) => {
    loading.delete(id);
    if (d) mem.set(id, d);
    return d;
  });
  loading.set(id, p);
  return p;
}

/** indirizzo da mostrare per una foto (anche «pf:…»); null finché non è pronta */
export function usePhotoSrc(uri?: string): string | null {
  const pf = isPf(uri);
  const [src, setSrc] = useState<string | null>(() => (!uri ? null : pf ? (mem.get(pfId(uri)) ?? null) : uri));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((x) => x + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  useEffect(() => {
    if (!uri) return setSrc(null);
    if (!pf) return setSrc(uri);
    let alive = true;
    const id = pfId(uri);
    const m = mem.get(id);
    if (m) setSrc(m);
    else
      loadPhoto(id).then((d) => {
        if (alive) setSrc(d);
      });
    return () => {
      alive = false;
    };
  }, [uri, pf, tick]);
  return src;
}
