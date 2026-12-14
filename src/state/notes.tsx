// Note di campo: appunti del giocatore, salvati sul telefono. Anche l'appunto veloce di Strumenti finisce qui
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KEYS, debouncedWriter } from './storage';

export interface FieldNote {
  id: string;
  text: string;
  /** millisecondi */
  at: number;
  /** scritta da Strumenti (appunto veloce) */
  quick?: boolean;
  /** titolo (PC); senza titolo si mostra la prima riga */
  title?: string;
  /** categoria: personaggio, sessione, indizi, png */
  tag?: NoteTag;
  /** fissata in cima */
  pin?: boolean;
  /** collegamenti a NPC o sessioni */
  links?: NoteLink[];
}

export type NoteTag = 'pg' | 'sess' | 'clue' | 'npc';
export const NOTE_TAGS: [NoteTag, string][] = [
  ['pg', 'Personaggio'],
  ['sess', 'Sessione'],
  ['clue', 'Indizi'],
  ['npc', 'Png'],
];
export interface NoteLink {
  k: 'npc' | 'sess';
  id: string;
  label: string;
}
const TAGS = new Set(NOTE_TAGS.map((x) => x[0]));
/** titolo da mostrare: quello scritto, altrimenti la prima riga del testo */
export const noteTitle = (n: FieldNote) => n.title?.trim() || n.text.split('\n')[0].slice(0, 60) || 'Senza titolo';

interface NotesApi {
  notes: FieldNote[];
  add: (text: string, quick?: boolean) => void;
  edit: (id: string, text: string) => void;
  /** cambia titolo, categoria, fissata o collegamenti (anche il testo) */
  patch: (id: string, p: Partial<Omit<FieldNote, 'id'>>) => void;
  /** nota nuova vuota (PC): ne restituisce l'id */
  create: (p?: Partial<Omit<FieldNote, 'id'>>) => string;
  remove: (id: string) => void;
}

const Ctx = createContext<NotesApi | null>(null);
const save = debouncedWriter(KEYS.notes, 300);

export function parseNotes(raw: string | null): FieldNote[] {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v)
      ? v
          .filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string')
          .map((n) => ({
            id: n.id,
            text: n.text,
            at: Number(n.at) || 0,
            quick: !!n.quick,
            ...(typeof n.title === 'string' && n.title ? { title: n.title } : {}),
            ...(TAGS.has(n.tag) ? { tag: n.tag as NoteTag } : {}),
            ...(n.pin ? { pin: true } : {}),
            ...(Array.isArray(n.links) ? { links: (n.links as NoteLink[]).filter((l) => l && (l.k === 'npc' || l.k === 'sess') && typeof l.id === 'string').map((l) => ({ k: l.k, id: l.id, label: String(l.label || '') })) } : {}),
          }))
      : [];
  } catch {
    return [];
  }
}

export function NotesProvider({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState<FieldNote[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEYS.notes)
      .then((r) => setNotes(parseNotes(r)))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    if (loaded) save(() => JSON.stringify(notes));
  }, [notes, loaded]);
  const api = useMemo<NotesApi>(
    () => ({
      notes,
      add: (text, quick) => {
        const t = text.trim();
        if (!t) return;
        setNotes((l) => [{ id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t, at: Date.now(), quick }, ...l]);
      },
      edit: (id, text) => setNotes((l) => l.map((n) => (n.id === id ? { ...n, text, at: Date.now() } : n))),
      remove: (id) => setNotes((l) => l.filter((n) => n.id !== id)),
      patch: (id, p) => setNotes((l) => l.map((n) => (n.id === id ? { ...n, ...p, at: Date.now() } : n))),
      create: (p) => {
        const id = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        setNotes((l) => [{ id, text: '', at: Date.now(), ...p }, ...l]);
        return id;
      },
    }),
    [notes],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useNotes(): NotesApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('NotesProvider mancante');
  return v;
}
