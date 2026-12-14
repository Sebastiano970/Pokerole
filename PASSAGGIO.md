# Tallgrass (ex Pokérole v4): documento di passaggio

Questo documento serve a un altro Claude per riprendere il lavoro sull'app senza ricominciare da capo. **Leggilo tutto prima di toccare il codice.**

Aggiornato al 14 dicembre 2026, ultima versione **4.0.12** (versionCode **58**).

Il codice sta su GitHub in `Sebastiano970/Pokerole` (privato). Sul PC dell'utente la cartella è `C:\pv4t`.

---

## 1. Che cos'è

È un'app compagna per il gioco di ruolo **Pokérole** (manuale «POKEROLE COREBOOK 3.0»). Contiene:
- schede dei Pokémon e degli allenatori;
- Pokédex;
- lobby con il **Master**: chat, avvisi, NPC, incontri e lotte guidate, punti allenamento (PA), registro dei tiri.

L'app si chiama **Tallgrass**; «Pokérole» resta solo il nome del gioco (manuale, regole, crediti). È privata, non in vendita, e la usa un gruppo di circa 6 persone. L'utente, Sebastianodomenico, è Master in una campagna e giocatore in un'altra, con lo stesso account.

**Tecnologie:** Expo SDK 58, React Native 0.88 (New Architecture), TypeScript, Supabase (piano gratuito). Dalla 4.0.3 ci sono anche Skia (`@shopify/react-native-skia` 2.14.0) e Reanimated (~4.7.1, con `react-native-worklets` 0.13.0).

**Un solo codice per tre versioni:**
- **telefono:** APK Android;
- **sito:** build web con esbuild e shim personalizzati;
- **PC:** il sito su schermo largo, con un'interfaccia propria in `src/screens/desk/pc`.

---

## 2. Regole fisse (da rispettare sempre)

- Rispondi **in italiano**, in modo conciso.
- **Ogni modifica va fatta sia sul telefono sia sul PC.**
- Le animazioni si prendono **solo dalle bozze** (file `*.dc.html` del progetto delle bozze), con tempi **×1.7**, usando `Animated` con il driver nativo. Non inventarne di nuove.
- Il ruolo si chiama **«Master»**, mai «Narratore» o «Narratrice».
- **Riusa** bozze e lavoro già fatto, non ricostruire da zero. All'utente non piace il lavoro abbozzato né rifatto.
- Procedi in modo proattivo. **Controlla anche le cose ovvie**: per esempio, che da una schermata nuova si possa tornare indietro, sia su PC sia su telefono.
- Quando l'utente rifiuta o interrompe una tua azione, **fermati e aspetta**.

**Sicurezza (testuali):**
- «Mai mettere nel codice la secret key». Non toccare le chiavi segrete di Supabase né la firma dell'app.
- «La versione release si firma con la chiave dell'utente… Non spostare né rigenerare la chiave e non metterla nel progetto.» La chiave sta in `C:\Progetto\firma` (`portaschede.jks` + `firma.properties`).
- «Se dopo prebuild il registro di Gradle dice «firma non trovata», fermati».
- Tieni in `app.json` i `plugins` e i `blockedPermissions`. Il permesso della fotocamera resta spento (solo galleria).

**Database:**
- Solo modifiche **additive**: l'app 3.0 deve continuare a funzionare.
- Le operazioni pericolose passano solo da Edge Functions.
- Prima **prova l'SQL su una copia** (pglite), poi **prepara solo il file**: lo esegue l'utente.
- La privacy dei Pokémon si gestisce solo nell'app, senza cambiare il database.

---

## 3. Dove stanno le cose

- **Progetto:** sul PC dell'utente in `C:\pv4t`. L'utente fa «copia e sostituisci» dello zip completo (senza `node_modules`, `web/dist`, `web/versi`, `.expo`).
- **Siti** (Cloudflare):
  - **sito v4:** `https://pokerole4.sebastianoc970.workers.dev/` (in `CLOUD.site`). Ha circa 1100 file (i 1025 versi sono in `cr/`): si carica come **zip** (`sito-dist.zip`), non trascinando la cartella (massimo 1000 file).
  - **versi:** per ora dentro il sito (`CLOUD.cries` = sito + `cr/`). Il sito dei versi a parte (`tallgrass-versi.pages.dev`) è rimandato: basta cambiare `CLOUD.cries` e `web/build.mjs` li prepara in `web/versi` invece di copiarli nel sito.
  - **sito della 3.0:** `pokerole-k7x2q9.pages.dev`. **Non toccarlo.**
- **Configurazione cloud:** `src/core/cloudConfig.ts` (indirizzo Supabase, chiave pubblica, `site`, `cries`, `update`).
- **Aggiornamenti dell'app:**
  - L'app legge `versione.json` dall'ultima release GitHub `Sebastiano970/Pokerole`.
  - Il file dell'APK si chiama `tallgrass.apk`: il nome lo legge `versione.json`.
  - Il changelog è in `NOVITA.txt`: **aggiornalo a ogni release**.
- **Firma:** `plugins/withReleaseSigning.js` legge la chiave da `C:\Progetto\firma`.
- **Architetture:** `plugins/withPhoneArchs.js` compila **solo arm64-v8a** (niente 32 bit, dal 13/12).
- **Istruzioni per Claude Code:** `CLAUDE.md` nel progetto.
- **SQL:** cartella `supabase/`.

---

## 4. Come si compila e si consegna

**APK** (sul PC dell'utente):
```
cd C:\pv4t
npm install          # solo se cambiano le librerie
npm run apk          # controllo, prebuild, gradle, crea rilascio\tallgrass.apk + versione.json
```

**Prima di ogni APK:**
- Alza `expo.android.versionCode` di 1 e `expo.version` in `app.json`. Ogni volta che l'utente ha installato una versione, quella dopo deve avere un numero più alto.
- Aggiorna `NOVITA.txt`.

**Sito:** `node web/build.mjs` crea `web/dist` (con i versi in `cr/`), che si carica su Cloudflare.

**Controlli prima di consegnare:**
- `npx tsc --noEmit` pulito;
- `npm test` deve dire «MANUALE: tutte e 45 le regole corrispondono»;
- build web ok;
- per le parti native, compila il bundle Android con `npx expo export --platform android` (verifica che compili, worklets compresi).

**GitHub:** a ogni consegna fai anche un commit su `Sebastiano970/Pokerole` (mai chiavi o firma: vedi `.gitignore`).

**Consegna:**
- `pv4t-completo.zip`: zip della cartella, escludendo `node_modules/*`, `web/dist/*`, `web/versi/*`, `.expo/*`;
- `sito-dist.zip`: il contenuto di `web/dist`;
- `versi-dist.zip`: solo se cambiano i versi;
- in più eventuali file SQL.

---

## 5. Architettura essenziale

**Shell del telefono** (`src/screens/shell/`)
- **Hub** con le app (griglia).
- **SysBar**: barra in basso con Indietro, Strumenti, Poké Ball (Hub), Recenti, Roto.
- **Roto**: assistente e mascotte, con il colore della «scocca» scelto nelle impostazioni.
- Ogni app è un `AppLayer` con la sua pila di schermate (`AppFrame.tsx`).
- **Chiusura «Spegnimento»** (bozza E5 x2): con **driver JS**, non nativo. Con il driver nativo su Android la vista restava schiacciata e invisibile e le app non si riaprivano dall'Hub. In `AppLayer` c'è anche `wasOut/keepOut`, e `exitT.setValue(0)` in `open` e `resume`.
- **Recenti** («Ultimi posti», `Recents.tsx`):
  - è una striscia di carte che sale dal basso;
  - ogni carta mostra il posto preciso, `nome\npagina`, calcolato in `AppFrame` (Stack → `onPlace`);
  - un tocco riapre quel punto; trascinando in alto la carta si chiude;
  - la prima carta è quella dell'app in cui sei, segnata «QUI».
- **Hub del Master** = la **Plancia** (`master/Plancia.tsx`, con `hub`). Le app del Master: Annunci (ex Tiri, con «Registro dei tiri»), Tavolo, NPC, Incontri, Lobby. La Chat si raggiunge dalla Lobby.
- **Cambio lobby e ruolo:** niente interruttore Master/Giocatore. Si tocca la capsula in alto (o la pillola sul PC) e si apre `src/ui/LobbyPicker.tsx`:
  - tutte le lobby, divise in MASTER e GIOCATORE;
  - scegliendo una lobby cambia anche il ruolo;
  - «Aggiungi una lobby» → entra con un codice / crea.

**Prestazioni della tessera allenatore** (`src/ui/LookCard.tsx`, `CardDeco.tsx`, `RingFx.tsx`)
- **Pausa delle animazioni:** `fxkit` ha `pauseFx` e `FxHiddenCtx`. Le app nascoste, l'Hub coperto e le tessere ferme fermano i loro cicli.
- **Android:**
  - i livelli animati usano `renderToHardwareTextureAndroid`, solo sulle viste «foglia», cioè senza animazioni dentro;
  - niente `mixBlendMode`;
  - le parti ferme della tessera stanno in due gruppi texture.
- **Skia, solo app:**
  - `CardSkia.native.tsx`: lamine e bordo Neon. Il sito usa lo stub `CardSkia.tsx`.
  - Motore comune per **tutte** le decorazioni e gli anelli del ritratto:
    - `fxPrim.tsx` dà `FxView` e `FxSvg`;
    - `fxSkia.native.tsx` contiene `SkiaFxHost`, `SkFxView`, `SkFxSvg` e un orologio Reanimated;
    - `svgSer.ts` trasforma gli elementi react-native-svg in testo SVG, che viene registrato in una `Picture`;
    - in `fxkit` i cicli diventano `FxVal`, cioè segmenti di tempo e interpolazioni calcolati in un worklet.
  - Nel sito `FxView` e `FxSvg` restano `Animated.View` e `Svg`.
- **Da verificare sul telefono:** che tutte le decorazioni e gli anelli in Skia si vedano come prima.

**Schede dei Pokémon degli NPC e degli avversari** (`src/screens/master/FoeSheet.tsx`, la stessa su telefono e PC)
- **Attributi** a pallini (`ui/AttrPips.tsx`: base, aggiunti, liberi); non si scende sotto `s.base`.
- **Contatori «Counter»** dei punti secondo il Rank, ripresi da `trainer/TrainerParts.tsx`.
- **Abilità d'azione** a pallini su due colonne, con il limite del Rank.
- **PS e Volontà:** attuali e massimo modificabili. Il massimo dei PS cambia `baseHP`; per la Volontà c'è il campo nuovo `Sheet.wpPlus`, che entra in `wpMax`.
- **Mosse:** quante se ne vogliono, con `modals/MovePicker` (della specie o tutto il Movedex, con ricerca).

**Incontri** (`master/Incontri.tsx`)
- **Generatore:** `core/wild.ts` con `WildOpts.upTo`. «Fino a [Rank]» dà a ognuno un Rank a caso tra quello della specie e quello scelto.
- **Incontri salvati:** `state/encounters.ts` usa la tabella `lobby_encounters`, che legge e scrive solo il Master.

**Versi:** `src/data/cries.ts` sul telefono scarica da `CLOUD.cries` e salva sul telefono; nel sito `web/shims/cries.web.ts`. Il service worker li salva dopo il primo ascolto, e la CSP permette quell'indirizzo.

---

## 6. In sospeso (da fare o da far fare all'utente)

Gli SQL della cartella `supabase/` sono **tutti già eseguiti** (14/12).

**Fatto il 14/12 (4.0.12), da verificare sul telefono e sul PC alla prossima sessione:**
1. **Linguetta Lotta** della scheda Pokémon (`src/screens/sheet/LottaSec.tsx`, e `PcTeam` sul PC): dadi già calcolati con `movePools` + contesto di `useBattle` (STAB, abilità, meteo, campo, efficacia, modificatori) e sotto il `BattleCard` («Campo di battaglia» come nella 3.0).
2. **Studio della tessera** sul telefono: pulsanti Ripristina / Salva sotto le opzioni (non più sopra), testi più grandi.
3. **Evoluzione e Rank decisi dal Master**: niente scena sul Master. La scheda riceve `evoDone` / `rankDone`; sul dispositivo del giocatore `EvoWatcher` mostra l'avviso `EvoNotice` («Cosa? … si sta evolvendo!») e, aprendolo, la scena. Le richieste di evoluzione compaiono anche nel **Tavolo** (PC e telefono).
4. **Regola evoluzione** (`core/evolution.ts`): restano statistiche, mosse, skill, nome, danni; base e massimi salgono a quelli della nuova specie (se il valore è sotto la nuova base sale alla base); rank sale se serve; abilità cambia solo se la nuova specie non ce l'ha.
5. **Lotte contro NPC** (`Incontri.tsx`, `PlayerEnc.tsx`, `core/fight.ts`): modalità 1 contro 1, **Doppia VGC** (1 giocatore contro 1 NPC, 4 Pokémon a testa, 2 in campo) e **In coppia** (2 giocatori contro 2 NPC, 2 a testa, 1 in campo). Prima la scelta delle squadre (`Fight.team`): il giocatore manda la squadra con una richiesta `switch` con `body.team` (nessun cambio al database); il Master la segna da solo e preme «Inizia la lotta». `Fight.roster` limita i cambi. **Soldi in palio** (`Fight.stake`): vinta = ricompensa da riscattare; persa = soldi tolti all'allenatore + annuncio; fuga = niente.
6. **Skia, Fulmini e Costellazioni** (`src/ui/fxSkia.native.tsx`): l'opacità di un gruppo Skia non si applica alle Picture; ora le opacità animate passano da un livello (`layer`) e a 0 il livello si salta. Da verificare la fluidità sul telefono; se scatta, idea: rasterizzare una volta i pezzi fermi.
7. **Versi** di nuovo dentro il sito (vedi sopra).

**Possibili lavori futuri** (da proporre, non da fare da soli):
- usare Skia anche per le animazioni degli eventi (evoluzione, cattura, scambio), l'effetto CRT, i dadi e l'editor delle foto;
- ottimizzare i consumi di Supabase (sincronizzazioni solo se il tempo reale è giù, invio solo delle differenze);
- sito dei versi a parte.

---

## 7. Regole del gruppo da ricordare (estratto)

**Punti allenamento e Rank**
- I PA vanno ai Pokémon. Il Master dà un valore, che si divide tra i Pokémon andati in campo, più i modificatori del manuale (differenza di Rank, più avversari).
- Il giocatore gestisce da solo i suoi PA, il rank up, Mega e il cambio forma.
- L'evoluzione la attiva il giocatore spendendo PA, ma la fa avvenire il Master.

**In lotta**
- Il round e il turno li fa avanzare il Master.
- Ogni Pokémon ha 5 azioni a round.
- Le mosse si possono ripetere nello stesso round.
- Il cambio di Pokémon oppure uno strumento: uno per round.

**Cattura e avversari**
- Cattura: decide il Master. La sfera si rompe solo con un fallimento critico.
- I giocatori degli avversari vedono solo la specie, e i tipi se li hanno già visti.

**Tiri**
- I tiri si fanno dal vivo o nell'app (impostazione), e possono essere segreti.
- Per le richieste di tiro il giocatore non sa quanti successi servono.

**Chat:** solo il Master manda immagini. Con «Leggi le chat private» acceso, il Master legge le chat private in sola lettura, e i giocatori lo sanno.
