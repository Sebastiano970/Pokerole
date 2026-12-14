// Codici delle lobby: tre lettere, trattino, quattro cifre o lettere A–F (es. NOT-27C6)

/** il codice com'è scritto, mentre lo si digita o incolla (maiuscole, trattino dopo la terza) */
export const tidyCode = (v: string) => {
  const a = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
  return a.length > 3 ? a.slice(0, 3) + '-' + a.slice(3) : a;
};

/** codice completo e ben fatto */
export const fullCode = (v: string) => /^[A-Z]{3}-[0-9A-F]{4}$/.test(v);
