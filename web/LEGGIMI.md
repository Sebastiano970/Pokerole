# Costruire il sito (web app) da solo

Il sito è la stessa app di `src/`, disegnata nel browser. Questa cartella contiene tutto quello che serve.

## Ogni volta che vuoi aggiornare il sito

1. Apri PowerShell nella cartella del progetto (per esempio `C:\Pv2`).
2. La prima volta (o dopo aver aggiornato il progetto) installa i pacchetti:
   ```
   npm install
   ```
3. Costruisci il sito:
   ```
   npm run sito
   ```
   Alla fine scrive: «Sito pronto in web/dist».
4. Vai su **Cloudflare → Workers & Pages → il tuo progetto → Create deployment** e trascina dentro la cartella **`web\dist`** (poi **Save and Deploy**).
   In alternativa, dalla cartella del progetto: `npm run carica-sito` (la prima volta si apre il browser per entrare in Cloudflare, poi scegli il progetto).

Fatto: in un minuto il sito è aggiornato.

## Cosa c'è qui dentro

| Cosa | A cosa serve |
|---|---|
| `build.mjs` | lo script di `npm run sito` |
| `entry.tsx` | il punto di partenza del sito |
| `shims/` | i "sostituti" per il browser dei pezzi che esistono solo su Android (memoria, file, foto, vibrazione…) |
| `dragscroll.ts` | trascinare col mouse per scorrere |
| `static/` | pagina HTML, immagini grandi dei Pokémon (`hi/`), icone |
| `dist/` | il risultato da caricare su Netlify (si rifà da zero ogni volta) |

Note:
- `hi/` (i pacchetti delle illustrazioni) serve anche all'app Android dalla 3.0: li scarica da qui la prima volta che servono, quindi il sito deve restare online;
- la musica dell'evoluzione (anche negli scambi) è nel sito, in `dist/sound/`: si scarica solo quando suona;
- le regole di sicurezza (`_headers`) permettono al sito di parlare solo con il tuo Supabase: se un giorno cambi progetto Supabase, cambia l'indirizzo anche in `build.mjs` (riga `SUPABASE`) e in `src/core/cloudConfig.ts`.
