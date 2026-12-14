// Dalle app del Master alle altre: sul telefono si apre l'app con il suo ingresso, su PC la sezione o la pagina giusta.
import type { useNav } from '../../state/nav';
import type { ShellApi } from '../shell/ShellCtx';

export type MasterDest = 'npc' | 'tavolo' | 'enc' | 'dex' | 'notes' | 'rules' | 'lobby' | 'chat' | 'plancia' | 'rolls' | 'notices';

/** su PC ci sono tutte tranne Note di campo e Regole (che hanno la loro app solo sul telefono) */
export const onDesk = (sh: ShellApi | null) => !sh;
export function canGo(sh: ShellApi | null, d: MasterDest) {
  return !!sh || (d !== 'notes' && d !== 'rules');
}

export function goTo(sh: ShellApi | null, nav: ReturnType<typeof useNav>, d: MasterDest, lobby: string) {
  if (d === 'lobby' && !lobby) return sh?.open('lobby');
  if (d === 'rolls') return lobby ? nav.push({ name: 'rolls', id: lobby }) : undefined;
  // Annunci: sul telefono è un'app del Master, su PC la pagina Avvisi
  if (d === 'notices') return sh ? sh.open('ann') : lobby ? nav.push({ name: 'notices', id: lobby }) : undefined;
  // la Plancia sul telefono è l'Hub del Master
  if (d === 'plancia' && sh) return sh.toHub();
  if (sh) {
    if (d === 'chat') return nav.push({ name: 'chat', id: lobby });
    if (d === 'lobby') return sh.open('lobby', { name: 'lobby', id: lobby });
    return sh.open(d);
  }
  if (d === 'tavolo') return nav.push({ name: 'tavolo' });
  if (d === 'npc') return nav.push({ name: 'npc' });
  if (d === 'plancia') return nav.push({ name: 'plancia' });
  if (d === 'enc') return nav.push({ name: 'incontri' });
  if (d === 'dex') {
    nav.popAll();
    return nav.setTab('pokedex');
  }
  if (d === 'chat') return nav.push({ name: 'chat', id: lobby });
  if (d === 'lobby') return nav.push({ name: 'lobby', id: lobby });
}
