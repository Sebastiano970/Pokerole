// Collegamento al cloud (Supabase). Indirizzo e chiave PUBBLICA: si possono tenere nel codice,
// la sicurezza la fanno le regole del database (supabase/schema.sql). Mai mettere qui la secret key.
export const CLOUD = {
  url: 'https://hbywfovvdnuazfslghqu.supabase.co',
  key: 'sb_publishable_JPHDnj4IcZZIqkn_WzoXRg_yMl5elld',
  /** indirizzo del sito: dall'app il link di «Password dimenticata» apre questo (nel sito si usa l'indirizzo attuale) */
  site: 'https://pokerole4.sebastianoc970.workers.dev/',
  /**
   * versi dei Pokémon (1.mp3 … 1025.mp3). Per ora stanno DENTRO il sito, nella cartella cr/ (come prima).
   * Per spostarli in un sito a parte più avanti basta mettere qui il suo indirizzo (es. 'https://tallgrass-versi.pages.dev/'):
   * web/build.mjs allora li prepara in web/versi invece di copiarli nel sito.
   */
  cries: 'https://pokerole4.sebastianoc970.workers.dev/cr/',
  /**
   * aggiornamenti dell'app: versione.json dell'ultima release su GitHub (vuoto = nessun controllo).
   * Forma: https://github.com/<utente>/<progetto>/releases/latest/download/versione.json
   */
  update: 'https://github.com/Sebastiano970/Pokerole/releases/latest/download/versione.json',
};
