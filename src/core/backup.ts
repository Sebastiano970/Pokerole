// Esporta e importa le schede: tutte in un file di backup, oppure una per file (da passare agli altri giocatori)
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import type { Sheet } from './types';
import { repairSheet, rid, teamCount } from './rules';

/** callback impostato dallo store per aggiungere le schede importate */
let addFn: ((list: Sheet[]) => void) | null = null;
let currentFn: (() => Sheet[]) | null = null;
export function bindBackup(add: (list: Sheet[]) => void, current: () => Sheet[]) {
  addFn = add;
  currentFn = current;
}

export async function exportBackup(sheets: Sheet[]): Promise<void> {
  const d = new Date();
  const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const f = new File(Paths.cache, 'schede-pokerole-' + stamp + '.json');
  if (f.exists) f.delete();
  f.create();
  await f.write(JSON.stringify({ app: 'porta-schede', version: 1, sheets }, null, 1));
  await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: 'Salva il backup delle schede' });
}

/** nome del file di una scheda: «Pikachu (Sparky).json», senza caratteri vietati */
function sheetFileName(s: Sheet, used: Set<string>): string {
  const base = ((s.name && s.name !== s.species ? s.species + ' (' + s.name + ')' : s.species || s.name || 'Pokemon') as string)
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'Pokemon';
  let name = base + '.json';
  for (let k = 2; used.has(name.toLowerCase()); k++) name = base + ' ' + k + '.json';
  used.add(name.toLowerCase());
  return name;
}
const sheetJson = (s: Sheet) => JSON.stringify({ app: 'pokerole', version: 1, kind: 'scheda', sheet: s }, null, 1);

/**
 * esporta ogni scheda in un file a sé.
 * Una sola: si apre la condivisione (WhatsApp, Drive, e-mail…).
 * Più di una: si sceglie una cartella e ci finiscono tutti i file; dove non si può scegliere una cartella
 * si apre la condivisione una scheda alla volta.
 * Ritorna quanti file ha scritto, o null se annullato.
 */
export async function exportSheets(list: Sheet[]): Promise<number | null> {
  if (!list.length) return 0;
  const used = new Set<string>();
  const pick = (Directory as unknown as { pickDirectoryAsync?: () => Promise<Directory> }).pickDirectoryAsync;
  if (list.length > 1 && typeof pick === 'function') {
    let dir: Directory;
    try {
      dir = await pick.call(Directory);
    } catch {
      return null; // scelta annullata
    }
    if (!dir) return null;
    for (const s of list) {
      const f = (dir as unknown as { createFile: (n: string, m: string | null) => File }).createFile(sheetFileName(s, used), 'application/json');
      await f.write(sheetJson(s));
    }
    return list.length;
  }
  for (const s of list) {
    const f = new File(Paths.cache, sheetFileName(s, used));
    if (f.exists) f.delete();
    f.create();
    await f.write(sheetJson(s));
    await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: 'Invia la scheda di ' + (s.name || s.species) });
  }
  return list.length;
}

/** file più grandi di così non si importano (un backup di centinaia di schede pesa meno di 1 MB) */
const MAX_BYTES = 5 * 1024 * 1024;
function tooBig(a: { size?: number | null; name?: string }) {
  if (a.size != null && a.size > MAX_BYTES) throw new Error('il file «' + (a.name || 'scelto') + '» è troppo grande (massimo 5 MB): non sembra un file di Tallgrass');
}

/** importa un file di backup (tutte le schede). Ritorna quante schede sono state aggiunte, o null se annullato */
export async function importBackup(): Promise<number | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return null;
  tooBig(r.assets[0]);
  const txt = await new File(r.assets[0].uri).text();
  return importFromText(txt);
}

/** importa uno o più file di schede singole (vanno bene anche i backup). Ritorna quante schede sono state aggiunte */
export async function importSheetFiles(): Promise<{ added: number; failed: number } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: true });
  if (r.canceled || !r.assets?.length) return null;
  let added = 0, failed = 0;
  for (const a of r.assets) {
    try {
      tooBig(a);
      added += importFromText(await new File(a.uri).text());
    } catch {
      failed++;
    }
  }
  return { added, failed };
}

/** importa le schede da un testo JSON (file o testo incollato) */
export function importFromText(txt: string): number {
  if (txt.length > MAX_BYTES) throw new Error('il testo è troppo lungo (massimo 5 MB)');
  let data: unknown;
  try {
    data = JSON.parse(txt.trim());
  } catch {
    throw new Error('questo file non è di Tallgrass (non contiene schede leggibili)');
  }
  // backup ({ sheets: [...] }), elenco ([...]) o scheda singola ({ sheet: {...} } oppure la scheda da sola)
  const obj = data as { sheets?: unknown[]; sheet?: unknown; attrs?: unknown } | unknown[];
  const list: unknown[] = Array.isArray(obj)
    ? obj
    : Array.isArray(obj?.sheets)
      ? obj.sheets
      : obj?.sheet
        ? [obj.sheet]
        : obj?.attrs
          ? [obj]
          : [];
  if (!list.length) throw new Error('questo file non è di Tallgrass: non ci sono schede');
  const have = new Set((currentFn ? currentFn() : []).map((s) => s.id));
  const out: Sheet[] = [];
  let team = teamCount(currentFn ? currentFn() : []);
  list.forEach((x) => {
    const s = repairSheet(x as Partial<Sheet>, team);
    if (!s) return;
    if (have.has(s.id)) s.id = rid();
    if (s.team) {
      if (team >= 6) s.team = false;
      else team++;
    }
    out.push(s);
  });
  if (!out.length) throw new Error('questo file non è di Tallgrass: nessuna scheda valida');
  addFn?.(out);
  return out.length;
}
