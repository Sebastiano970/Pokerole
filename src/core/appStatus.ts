// Stato dell'app dal cloud (fase 7.4): manutenzione e versione minima, nella tabella app_status.
// Si legge senza accesso (chiave pubblica). Funzioni pure per i test.

export interface AppStatus {
  /** ms: fino a quando dura la manutenzione (null = nessuna) */
  maintenanceUntil: number | null;
  minVersion: string;
  message: string;
}

export const STATUS0: AppStatus = { maintenanceUntil: null, minVersion: '0.0.0', message: '' };

export function parseAppStatus(raw: unknown): AppStatus {
  const r = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | undefined;
  if (!r || typeof r !== 'object') return STATUS0;
  const until = typeof r.maintenance_until === 'string' ? Date.parse(r.maintenance_until) : NaN;
  return {
    maintenanceUntil: isFinite(until) ? until : null,
    minVersion: typeof r.min_version === 'string' && /^\d+(\.\d+){0,2}$/.test(r.min_version.trim()) ? r.min_version.trim() : '0.0.0',
    message: typeof r.message === 'string' ? r.message.slice(0, 300) : '',
  };
}

/** confronto di versioni «3.1.0»: -1, 0, 1 */
export function cmpVersion(a: string, b: string): number {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export const inMaintenance = (s: AppStatus, now: number) => s.maintenanceUntil != null && s.maintenanceUntil > now;
export const tooOld = (s: AppStatus, version: string) => cmpVersion(version, s.minVersion) < 0;

/** ore, minuti, secondi che mancano */
export function countdown(ms: number): [string, string, string] {
  const t = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((x) => String(Math.min(99, x)).padStart(2, '0')) as [string, string, string];
}

/** codice leggibile di un errore di salvataggio: ERR · SCHEDA_NON_SALVATA, ERR · RETE … */
export function errCode(status: number, msg: string): string {
  const m = msg.toLowerCase();
  if (status === 0) return 'RETE';
  if (status === 401 || status === 403) return 'ACCESSO_SCADUTO';
  if (status === 409) return 'SCHEDA_NON_SALVATA';
  if (status === 413 || m.includes('troppo grande') || m.includes('too large')) return 'DATI_TROPPO_GRANDI';
  if (status === 404) return 'TABELLA_MANCANTE';
  if (status === 429) return 'TROPPE_RICHIESTE';
  if (status >= 500) return 'SERVER';
  return 'SALVATAGGIO_' + (status || 'SCONOSCIUTO');
}
