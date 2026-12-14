# Architettura di Pokérole 2

Questa è la mappa del codice: dove sta ogni cosa e come si aggiunge una funzione nuova.
Regola d'oro: **la logica del gioco sta in `core/`, lo stato in `state/`, la grafica in `ui/`, le pagine in `screens/`**.
Le frecce vanno sempre in un verso: `screens → ui → state → core` (core non importa mai niente di React).

```
src/
├─ App.tsx                 avvio: caratteri, splash, provider (stato + livello sopra l'app)
├─ core/                   logica pura di Pokérole, senza React: si può testare con `npm test`
│  ├─ types.ts             tipi: Sheet, Pokemon, Move, ...
│  ├─ constants.ts         tipi, rank, condizioni, colori dei tipi
│  ├─ db.ts                indici dei dati (Pokédex, mosse, abilità, strumenti)
│  ├─ rules.ts             regole (si importano tutte da qui), divise in:
│  │    sheetRules.ts      nuova scheda, PS, Volontà, dolore, punti, debolezze
│  │    evolution.ts       stadio, costo, metodo, specie e linea evolutiva
│  │    rolls.ts           tiri di dado, dadi delle mosse e danni
│  ├─ battle.ts            battaglia: meteo, campi, efficacia e modificatori temporanei
│  ├─ wild.ts              generatore di selvatici: filtri, specie speciali, punti, mosse, strumento
│  ├─ biomes.ts            biomi e chi ci vive (base del generatore di incontri)
│  ├─ abilities.ts         abilità che cambiano statistiche o dadi (permanenti, condizionate, da attivare, sulle mosse)
│  ├─ search.ts            ricerca e filtri del Pokédex
│  ├─ i18n.ts              nomi ed effetti in italiano / inglese, parole chiave
│  ├─ saved.ts             lettura e riparazione delle schede salvate
│  └─ backup.ts            esporta / importa il file di backup
├─ data/                   dati GENERATI (json, immagini): non modificarli a mano
├─ state/                  stato dell'app
│  ├─ storage.ts           chiavi di AsyncStorage, lettura/scrittura
│  ├─ settings.tsx         lingua, tema  → useSettings(), useColors()
│  ├─ sheets.tsx           schede + azioni               → useSheets(), useSheetActions(), useSheet(id)
│  ├─ store.tsx            carica tutto all'avvio; useStore() unisce i due (comodo ma meno efficiente)
│  └─ nav.tsx              pila di pagine e linguette     → useNav()
├─ ui/                     grafica riutilizzabile
│  ├─ theme.ts             token: colori (LIGHT/DARK), caratteri F, raggi R, spazi S, ombre SHADOW, pastel()
│  ├─ motion.tsx           curve EASE/EASE_OUT, durate DUR, Float, usePopOnChange, useRunOnChange
│  ├─ kit.ts               ★ punto d'accesso ai componenti (Btn, Card, Dots, Tabs, Segmented, ...)
│  ├─ components/          un file per componente
│  ├─ overlay.ts           ★ punto d'accesso a useOverlay() e BottomSheet
│  ├─ overlays/            toast, finestre dal basso, conferme, caricamento
│  ├─ Hero.tsx             testata colorata delle pagine (scheda, Pokédex)
│  └─ icons.tsx            icone SVG
├─ audio/sound.ts         suoni: play(SOUNDS.x) e i tempi del brano dell'evoluzione (EVOLUTION_CUE)
├─ modals/                 finestre grandi: aggiungi Pokémon, scegli mosse/strumenti, debolezze
└─ screens/
   ├─ Root.tsx             la home sotto, le pagine aperte sopra con la loro animazione
   ├─ home/                Home, intestazione (lingua, tema), TabBar, MineList (con MineParts e MineMenu), SheetTile, DexList
   ├─ sheet/               SheetScreen + sezioni (MainSec, StatsSec, MovesSec, TrainSec) e pezzi
   └─ dex/                 pagine del Pokédex: Pokémon, mossa, abilità, linea evolutiva
```

## Come si fa a...

**Aggiungere un componente grafico** → nuovo file in `ui/components/NomeComponente.tsx`,
poi una riga in `ui/kit.ts` (`export * from './components/NomeComponente';`). Usa i token di `ui/theme.ts`
(colori da `useColors()`, mai esadecimali scritti a mano per sfondi/testi) e `useAccent()` se deve prendere
il colore del Pokémon.

**Aggiungere un campo alla scheda** → 1) `core/types.ts` (tipo `Sheet`), 2) valore iniziale in `newSheet`
e correzione dei vecchi salvataggi in `repairSheet` (`core/sheetRules.ts`), 3) la grafica nella sezione giusta di
`screens/sheet/`. Si modifica sempre con `updateSheet(id, (x) => { x.campo = ... })`: salva da solo.

**Aggiungere un'abilità** → una riga in `ABILITY_FX` (statistiche) o un caso in `abilityMoveFx` (mosse) in `core/abilities.ts`, più un controllo nei test. **Meteo e campi** → `moveBattle` in `core/battle.ts`; lo stato (meteo, round, modificatori per scheda) è in `state/battle.tsx`, la grafica in `sheet/BattleCard.tsx`.

**Aggiungere una regola di gioco** → funzione pura nel file giusto tra `core/sheetRules.ts`, `core/evolution.ts` e `core/rolls.ts` (si importa sempre da `core/rules.ts`) + un controllo in `tests/logic.test.ts`.

**Aggiungere una pagina** → componente in `screens/<area>/`, una voce nel tipo `Route` di `state/nav.tsx`
e un caso in `screens/Root.tsx`. Si apre con `nav.push({ name: '...' })`.

**Aggiungere un'impostazione** → `state/settings.tsx` (stato + chiave in `state/storage.ts`).

**Aggiungere un'animazione** → prima guarda `ui/motion.tsx`: spesso basta `usePopOnChange(valore)`
(rimbalzo quando cambia) o `useRunOnChange(valore, ms)` (0→1 quando cambia). Anima solo transform e opacity
con `useNativeDriver: true`.

## Prestazioni
- Componenti che mostrano solo colori: `useColors()`, non `useStore()` (così un tocco sui PS non li ridisegna).
- Componenti che modificano le schede senza mostrarle: `useSheetActions()` (non si ridisegna mai).
- Liste lunghe: `FlatList` con `getItemLayout` e righe in `memo` (vedi `screens/home/DexList.tsx`).

## Controlli prima di consegnare
`npm run check` (tipi + test della logica), poi l'APK come in CLAUDE.md.


**Biomi** → elenco e colori in `core/biomes.ts`; le assegnazioni in `data/biomes.json` (casa ed espansione) le crea `scripts/gen_biomes.py` intrecciando il concetto di ogni specie (`scripts/concepts.py`), il tipo e il modo di vivere letto dalla voce del Pokédex. Per correggere un Pokémon aggiungilo a `data/biomes_overrides.json` (`{"Zubat": ["grotta"], "Vulpix Alola": ["tundra", "montagna"]}`) e rilancia lo script.

**Generatore di selvatici** → logica in `core/wild.ts` (`generateWild(opts)` restituisce una scheda completa), pagina in `screens/wild/WildPanel.tsx` (terza scheda in basso). Leggendari, Misteriosi, Paradosso e Ultracreature sono elenchi di numeri di Pokédex in `wild.ts`.

**Esporta / importa** → `core/backup.ts`: `exportSheets(list)` scrive una scheda per file (`{kind: "scheda", sheet}`; con più schede chiede una cartella con `Directory.pickDirectoryAsync`, altrimenti condivide un file alla volta), `exportBackup` tutte in un file; `importSheetFiles` (più file insieme) e `importBackup`. Menu in `screens/home/BackupMenu.tsx`.

**Scheda allenatore** → regole in `core/trainer.ts` (PS = 4 + Vitalità, Volontà = Percezione + 3, punti da età e rango, traguardi suggeriti, pozioni 2/4/14 unità), stato in `state/trainer.tsx` (più allenatori con quello aperto, chiave `pokerole-allenatore`), foto con editor (zoom, rotazione, posizione) in `screens/trainer/PhotoEditor.tsx`, pagina in `screens/trainer/TrainerPanel.tsx` (seconda sezione in basso).

**Zaino dell'allenatore** → catalogo in `data/trainerItems.json` (94 oggetti del manuale, nomi ufficiali italiani da PokeAPI) + strumenti tenuti, logica in `core/inventory.ts`, icone in `assets/titems/` 128 px in stile illustrato moderno (Dream World e 8ª-9ª gen da PokeAPI, più quelle disegnate in SVG con `scripts/item_icons/icons.py` e `render.js`), pagina in `screens/trainer/Inventory.tsx`.

## File divisi (3.0)
I file più lunghi sono stati divisi in pezzi, senza cambiare il comportamento:
- `screens/home/MineList.tsx` → `MineParts.tsx` (tasti rapidi, barra della selezione, incontri, pannello del Box), `MineMenu.ts` (menu delle miniature, cura della squadra) e `MineDrag.ts` (trascinamento delle miniature).
- `state/cloud.tsx` → `cloudTypes.ts` (forma dei dati) e `cloudLobby.ts` (azioni sulle lobby).
- `screens/desk/Desk.tsx` → `DeskSidebar.tsx` (barra laterale del PC).
- `screens/wild/WildPanel.tsx` → `WildParts.tsx`; `screens/trainer/TrainerPanel.tsx` → `TrainerParts.tsx`.
- Immagini: importa `Image` da `ui/Img.tsx` (non da `expo-image`): le illustrazioni dei Pokémon si scaricano dal sito a pacchetti e restano salvate (`ui/artCache.ts`), con la miniatura intanto.

## Prove automatiche
- `npm test`: `tests/logic.test.ts` (calcoli) e `tests/manual.test.ts` (regole confrontate col manuale, con la pagina).
- `npm run test:ui`: `tests/ui.smoke.mjs` apre il sito costruito in un browser senza finestra e ripete i gesti principali
  (telefono giorno e notte, PC con trascinamento). Serve `npm run sito` prima, e una volta sola `npm i -D playwright` e `npx playwright install chromium`.

## Aggiunte della 3.0.4
- `core/turns.ts` + `state/turns.ts` + `screens/wild/TurnOrder.tsx` + `TurnWindow.tsx`: ordine dei turni del Narratore. Si apre da Selvatici e dal «⋯» della Squadra; scelti i combattenti, i turni si scorrono in una finestra montata in `Root.tsx` sopra a tutte le pagine (trascinabile, si abbassa o si chiude; round e totali modificabili). Lotta e posizione si salvano in `pokerole-turni`.
- `core/rulesRef.ts` + `screens/wild/RulesSheet.tsx`: «Regole e ricerca» (Narratore): riassunto delle regole con le pagine del manuale e ricerca insieme di regole, mosse e abilità. Si apre da Selvatici e dalla finestra dei turni; montato in `Root.tsx`.
- `screens/lobby/LobbyNotes.tsx`: appunti privati di ognuno nella lobby (dispositivo + tabella `notes`, vedi `supabase/appunti.sql`).
- `screens/sheet/ShareCard.tsx`: scheda come immagine (solo telefono, usa `react-native-view-shot` e `expo-sharing`).
- `ui/artCache.ts` → `downloadAllArt`: tutte le illustrazioni in una volta (riga nel Menu, solo telefono).
- `audio/sound.ts` → `playFanfare`: le trombe dell'evoluzione per cattura e salita di Rank.
- `core/installApk.ts`: aggiornamento scaricato e installato dentro l'app.

