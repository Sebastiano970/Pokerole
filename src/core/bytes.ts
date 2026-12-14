// misure leggibili dei byte (Impostazioni → Dati e spazio)
/** 3,2 MB · 640 KB */
export function mb(bytes: number): string {
  if (bytes < 1024 * 1024) return Math.max(bytes ? 1 : 0, Math.round(bytes / 1024)) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
}
