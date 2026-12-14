// Immagini della chat (fase 9.5): le manda solo il Master, ridotte a 1280 px; le vedono quelli della lobby.
// Si scaricano quando servono; sul telefono restano salvate.
import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { useCloud } from './cloud';
import type { CloudApi } from './cloudTypes';
import { Directory, File, Paths } from 'expo-file-system';
import { CloudError } from '../core/cloud';
import { CLOUD } from '../core/cloudConfig';
import { shrinkTo } from '../core/photos';

export interface Picked {
  data: string;
  w: number;
  h: number;
  /** peso in KB */
  kb: number;
}

/** sceglie un'immagine dalla galleria e la riduce (la fotocamera non c'è: il permesso è spento) */
export async function pickImage(max = 1280): Promise<Picked | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Serve il permesso per le foto');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (r.canceled || !r.assets?.length) return null;
  const a = r.assets[0];
  const s = await shrinkTo(a.uri, a.width || max, a.height || max, max);
  return { ...s, kb: Math.round((s.data.length * 3) / 4 / 1024) };
}

// Le immagini stanno nello Storage di Supabase (bucket privato «chat-images»), non nel database:
// percorso «<id lobby>/<id>.jpg». Sul telefono, una volta scaricate, restano salvate (cartella chat-img).
const mem = new Map<string, string>();
const busy = new Map<string, Promise<string | null>>();
const BUCKET = 'chat-images';
const WEB = typeof document !== 'undefined';

function bytesOf(dataUri: string): { bytes: Uint8Array; type: string } {
  const m = /^data:([^;]+);base64,(.*)$/.exec(dataUri);
  const type = m ? m[1] : 'image/jpeg';
  const bin = atob(m ? m[2] : dataUri);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, type };
}
function dataOf(buf: ArrayBuffer, type: string): string {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return 'data:' + type + ';base64,' + btoa(s);
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/** file salvato sul telefono per quell'immagine (non sul sito) */
function diskFile(path: string): File | null {
  if (WEB) return null;
  try {
    const dir = new Directory(Paths.document, 'chat-img');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    return new File(dir, path.replace(/[^A-Za-z0-9._-]/g, '_'));
  } catch {
    return null;
  }
}

/** carica l'immagine nello Storage e ritorna il suo percorso (va nel messaggio come extra.img) */
export async function uploadImage(cloud: CloudApi, lobby: string, data: string): Promise<string> {
  const { bytes, type } = bytesOf(data);
  const path = lobby + '/' + newId() + (type === 'image/png' ? '.png' : '.jpg');
  const tok = await cloud.token();
  let r: Response;
  try {
    r = await fetch(CLOUD.url + '/storage/v1/object/' + BUCKET + '/' + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, apikey: CLOUD.key, 'Content-Type': type, 'x-upsert': 'false' },
      body: bytes as unknown as BodyInit,
    });
  } catch {
    throw new Error('Nessuna connessione: riprova quando sei in rete');
  }
  if (!r.ok) {
    if (r.status === 404 || r.status === 400) throw new Error('Per le immagini serve aggiorna-v4.sql nel database (bucket chat-images)');
    if (r.status === 403) throw new Error('Solo il Master può mandare immagini');
    throw new CloudError('Immagine non caricata (' + r.status + ')', r.status);
  }
  mem.set(path, data);
  const f = diskFile(path);
  if (f) {
    try {
      if (!f.exists) f.write(bytes);
      mem.set(path, f.uri);
    } catch {
      /* resta in memoria */
    }
  }
  return path;
}

export function loadImage(cloud: CloudApi, id: string): Promise<string | null> {
  const m = mem.get(id);
  if (m) return Promise.resolve(m);
  const f = diskFile(id);
  if (f?.exists) {
    mem.set(id, f.uri);
    return Promise.resolve(f.uri);
  }
  const b = busy.get(id);
  if (b) return b;
  const p = (async () => {
    try {
      const r = await fetch(CLOUD.url + '/storage/v1/object/authenticated/' + BUCKET + '/' + id, {
        headers: { Authorization: 'Bearer ' + (await cloud.token()), apikey: CLOUD.key },
      });
      if (!r.ok) return null;
      const buf = await r.arrayBuffer();
      const type = r.headers.get('content-type') || 'image/jpeg';
      let d = dataOf(buf, type);
      if (f) {
        try {
          f.write(new Uint8Array(buf));
          d = f.uri; // sul telefono: dal file, non in memoria come testo
        } catch {
          /* resta in memoria */
        }
      }
      mem.set(id, d);
      return d;
    } catch {
      return null;
    } finally {
      busy.delete(id);
    }
  })();
  busy.set(id, p);
  return p;
}

/** l'immagine di un messaggio: null mentre arriva, '' se non si trova */
export function useLobbyImage(id: string | null | undefined): string | null {
  const cloud = useCloud();
  const [src, setSrc] = useState<string | null>(id ? (mem.get(id) ?? null) : '');
  useEffect(() => {
    if (!id) return setSrc('');
    if (mem.has(id)) return setSrc(mem.get(id)!);
    let dead = false;
    setSrc(null);
    loadImage(cloud, id).then((d) => !dead && setSrc(d ?? ''));
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return src;
}
