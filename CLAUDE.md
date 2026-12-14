Prima di tutto leggi `PASSAGGIO.md` (stato del progetto, regole fisse, cose in sospeso) e aggiornalo quando finisci un lavoro.

# Note per Claude Code — Pokérole 2 (stile nuovo, cartella separata dall'app attuale)

Progetto Expo SDK 58 (React Native 0.88), solo Android, TypeScript strict. Leggi README.md per lo scopo e **ARCHITECTURE.md per la mappa del codice e come aggiungere funzioni**.

## Build dell'APK
1. `npm install` e poi `npx expo install --fix` (mette le versioni giuste per l'SDK)
2. `npm run apk`: fa in fila controlli, prebuild, build e file per la release, e si ferma al primo errore.
   A mano sarebbero: `npm run check` → `npx expo prebuild --platform android --clean` → `cd android && ./gradlew assembleRelease` → `npm run rilascio`.
3. Risultato in `rilascio/`: `pokerole.apk` e `versione.json`, da caricare in una release di GitHub.
- `npm run rilascio` si rifiuta di proseguire se l'APK ha un numero diverso da `app.json`, è più vecchio del codice o è firmato con la chiave di prova.
- L'APK contiene solo i processori dei telefoni (`plugins/withPhoneArchs.js`).
- Aggiornamento: l'app scarica l'APK e apre l'installazione (`src/core/installApk.ts`, permesso REQUEST_INSTALL_PACKAGES); se fallisce apre il link nel browser.

## Firma e aggiornamenti
- La versione release si firma con la chiave dell'utente, non con quella di prova: `plugins/withReleaseSigning.js` la legge da `C:\Progetto\firma` (o dalla cartella nella variabile `POKEROLE_FIRMA`): file `.jks` + `firma.properties` (storeFile, storePassword, keyAlias, keyPassword). Non spostare né rigenerare la chiave e non metterla nel progetto.
- Prima di ogni nuovo APK alza `expo.android.versionCode` (+1) e `expo.version` in `app.json`: Android installa sopra solo con stessa chiave, stesso pacchetto (`com.portaschede.pokerole`, lo stesso della v1: la v2 la sostituisce come aggiornamento) e versionCode più alto (la v1 installata è alla 1.1.0, versionCode 2; la v2 parte da 2.0.0, versionCode 3).
- Prima di ogni release aggiorna `NOVITA.txt` (una riga per novità): è il changelog che l'app mostra quando propone l'aggiornamento.
- Mantieni il plugin, i `blockedPermissions` di `app.json` e questa sezione quando arriva uno zip nuovo.
- Se dopo `prebuild` il registro di Gradle dice «firma non trovata», fermati: l'APK sarebbe firmato con la chiave di prova e non si installerebbe sopra.

## Regole
- Nessuna libreria di navigazione: la pila di pagine è in `src/state/nav.tsx`, le animazioni in `src/screens/Root.tsx`.
- Componenti grafici: importa da `src/ui/kit` (e `src/ui/overlay`), non dai singoli file; un componente nuovo va in `src/ui/components/` + una riga in `kit.ts`.
- Logica di gioco solo in `src/core/` (niente React lì dentro), con un test in `tests/logic.test.ts`.
- Colori, spazi, ombre e curve: usa i token di `src/ui/theme.ts` e `src/ui/motion.tsx`.
- Stato: `useColors`/`useSettings` per tema e lingua, `useSheets`/`useSheetActions` per le schede.
- Animazioni solo con `Animated` di React Native e `useNativeDriver: true` dove si animano transform/opacity.
- Le schede si salvano con AsyncStorage (chiave `pokerole-schede-v1`), formato compatibile con la vecchia app web.
- `src/data/*.json` e `src/data/images.ts` sono generati: non modificarli a mano.
- Testi dell'interfaccia in italiano.

## Sito e database (da soli)
- Sito: `npm run sito` → cartella `web/dist` da trascinare su Netlify. Dettagli in `web/LEGGIMI.md`.
  I sostituti per il browser stanno in `web/shims` (la cartella `web/` è esclusa dal controllo dei tipi dell'app).
- Illustrazioni dei Pokémon: **non sono nell'APK**. L'app scarica dal sito i pacchetti `hi/p<n>.webp` (gli stessi del sito, indice in `src/data/artIndex.json`), li taglia e salva le immagini sul telefono (`src/ui/artCache.ts`); intanto mostra la miniatura. Per le immagini usa sempre `Image` di `src/ui/Img.tsx`.
- Prove: `npm run check` (tipi, calcoli, regole del manuale); `npm run test:ui` prova l'interfaccia sul sito costruito (facoltativa, serve Playwright).
- Database: `supabase/database.sql` contiene tutto (rieseguibile). Dettagli in `supabase/LEGGIMI.md`.
