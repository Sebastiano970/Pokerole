// Le nove app dell'Hub: nome, colore della tessera, icona e ingresso (Concept, Tappe 12–13)
export type AppId = 'team' | 'box' | 'dex' | 'enc' | 'trainer' | 'bag' | 'lobby' | 'rules' | 'notes' | 'settings' | 'plancia' | 'tavolo' | 'npc' | 'ann';

/** ingressi scelti nel Concept; «fade» è la dissolvenza delle animazioni ridotte */
export type EntryFx = 'ball' | 'crt' | 'dex' | 'battle' | 'trainer' | 'zip' | 'radio' | 'page' | 'fade' | 'table' | 'cards' | 'notebook';

export interface AppDef {
  id: AppId;
  label: string;
  color: string;
  /** percorso dell'icona (24×24, tratto bianco) */
  icon: string;
  fx: EntryFx;
}

export const APPS: AppDef[] = [
  { id: 'team', label: 'Squadra', color: '#D8402B', icon: 'M8 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M16 11a3 3 0 1 0 0-6 M2 20c0-3 3-5 6-5s6 2 6 5 M15 15c3 0 6 2 6 5', fx: 'ball' },
  { id: 'box', label: 'Box', color: '#5A62C8', icon: 'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10', fx: 'crt' },
  { id: 'dex', label: 'Pokédex', color: '#1BA6CF', icon: 'M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M9 8h6 M9 12h4', fx: 'dex' },
  { id: 'enc', label: 'Incontri', color: '#2E9E62', icon: 'M4 20 L12 4 L20 20 M8 14h8', fx: 'battle' },
  { id: 'trainer', label: 'Allenatore', color: '#7A4FB5', icon: 'M4 6h16v12H4z M8 10h.01 M11 10h5 M8 14h8', fx: 'trainer' },
  { id: 'bag', label: 'Zaino', color: '#B07A12', icon: 'M7 8V6a5 5 0 0 1 10 0v2 M5 8h14v12H5z M9 13h6', fx: 'zip' },
  { id: 'lobby', label: 'Lobby', color: '#0B6F8F', icon: 'M5 12a7 7 0 0 1 14 0 M8 12a4 4 0 0 1 8 0 M12 12v8', fx: 'radio' },
  { id: 'rules', label: 'Regole', color: '#4D5C67', icon: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14 M20 20l-4-4', fx: 'page' },
  { id: 'notes', label: 'Note di campo', color: '#C9477A', icon: 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z M9 3v18 M12.5 8h3.5 M12.5 12h3.5', fx: 'notebook' },
];

/** Impostazioni: non è nella griglia, si apre dall'ingranaggio dell'Hub (pannello laterale → pagina completa) */
export const SETTINGS_APP: AppDef = { id: 'settings', label: 'Impostazioni', color: '#4D5C67', icon: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M12 2v3 M12 19v3 M2 12h3 M19 12h3', fx: 'fade' };

/** app del Master (fase 9): non stanno nella griglia; la Plancia si apre dal riquadro dell'Hub, il Tavolo dalla Plancia */
export const MASTER_APPS: AppDef[] = [
  { id: 'plancia', label: 'Plancia', color: '#0B1620', icon: 'M4 5h16v10H4z M8 19h8 M12 15v4 M7 9h4 M7 12h7', fx: 'fade' },
  { id: 'tavolo', label: 'Tavolo', color: '#2E6F8E', icon: 'M4 6h16v12H4z M8 10h3 M8 14h8 M14 10h2', fx: 'table' },
  { id: 'npc', label: 'NPC', color: '#7A4FB5', icon: 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8 M5 20c1-4 4-6 7-6s6 2 7 6', fx: 'cards' },
  // Annunci: annuncio, ricompensa, richiesta di tiro, sessione, messaggi, registro dei tiri (entra come la radio: trasmette alla lobby)
  { id: 'ann', label: 'Annunci', color: '#E2792B', icon: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z M15 9a4 4 0 0 1 0 6 M18 6a8 8 0 0 1 0 12', fx: 'radio' },
];

export const appById = (id: AppId) => (id === 'settings' ? SETTINGS_APP : APPS.find((a) => a.id === id) ?? MASTER_APPS.find((a) => a.id === id)!);

/** quante app tiene in memoria «Recenti» */
export const MAX_RECENT = 5;
