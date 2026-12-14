# Tallgrass (Pokérole)

App compagna per il gioco di ruolo Pokérole: schede, Pokédex, lobby con il Master, lotte guidate. Telefono (Android), sito e PC dallo stesso codice.

**Per riprendere il lavoro (persone o IA): leggi prima `PASSAGGIO.md`, poi `CLAUDE.md` e `ARCHITECTURE.md`.**

---

*Storico (README della versione 2):*

# Pokérole 2 — nuovo stile (app Android)

> Versione sperimentale con grafica nuova (pastello, minimal, più animazioni).
> Si installa **accanto** all'app attuale (pacchetto `com.portaschede.pokerole.v2`), quindi le schede sono separate:
> per portarle qui usa Esporta / Importa backup dal menu ⋮.
> Caratteri: Bricolage Grotesque e Instrument Sans (licenza SIL OFL, file in `assets/fonts`).
> Mappa del codice: **ARCHITECTURE.md**.

App per tenere le schede dei Pokémon di **Pokérole 3.0.1**, con Pokédex, mosse e abilità (in italiano o inglese).
Scritta in **React Native + Expo (SDK 58)**. Le schede restano salvate sul telefono.

## Cosa c'è dentro
- **Le mie schede**: squadra (max 6) e PC, tieni premuta una miniatura per spostarla, Centro Pokémon per curare la squadra.
- **Aggiungi**: cerca per nome o numero, filtri per tipo 1, tipo 2, rango e ordine, selezione multipla.
- **Scheda**: nome, sesso, strumento tenuto, natura, abilità, PS e Will, dolore, condizioni, note;
  attributi, attributi sociali e skill con i punti del Rank; mosse con tiri di precisione e danno;
  tiratore di dadi, round e scene; punti allenamento, salita di Rank, evoluzione e leggenda.
  Si passa da una scheda all'altra con la barra in basso o scorrendo col dito.
- **Pokédex**: 1194 Pokémon con filtri, info, statistiche, linea evolutiva, mosse per Rank; pagine di mosse e abilità.
- Debolezze e resistenze, parole chiave degli effetti toccabili con la spiegazione, tema giorno/notte, IT/EN.
- **Backup** (menu ⋮ in alto): esporta un file .json, importalo, oppure incolla il testo copiato dalla vecchia app web
  (pulsante «Copia backup delle schede» in fondo alle tue schede).

## Compilare l'APK

### Sul computer (Android Studio installato, JDK 17)
```bash
npm install
npx expo install --fix        # allinea le versioni dei pacchetti all'SDK di Expo
npx tsc --noEmit              # controllo dei tipi (facoltativo)
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease     # su Windows: gradlew.bat assembleRelease
```
L'APK è in `android/app/build/outputs/apk/release/app-release.apk`.

La build "release" è firmata con la chiave di debug del computer: va benissimo per te e i tuoi amici.
Se ricompili da un altro computer la firma cambia e bisogna disinstallare la versione vecchia prima di installare la nuova
(le schede si perdono: fai prima un backup dal menu ⋮).

### Nel cloud di Expo (gratis, serve un account expo.dev)
```bash
npm install
npx eas-cli build --platform android --profile preview
```
Alla fine Expo dà il link per scaricare l'APK.

### Prova veloce senza compilare
`npx expo start` e apri il QR con l'app **Expo Go** sul telefono (i caratteri personalizzati lì non si vedono, nell'APK sì).

## Struttura
La mappa completa del codice, con le istruzioni per aggiungere funzioni, è in **ARCHITECTURE.md**.

I dati del manuale sono solo per uso personale: tieni il progetto privato.
