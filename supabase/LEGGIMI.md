# PASSAGGIO DALLA 3.0 ALLA 4 (fai solo questo)

Sul database che usate oggi con la 3.0 basta **un file: `aggiorna-v4.sql`**. Contiene tutte le fasi qui sotto
(1, 4a, 4b, 4c, 7, 9, 10, 11) più i cromatici negli scambi, nell'ordine giusto. Non eseguire anche i singoli `fase*.sql`.

1. **Prova sulla copia.** Crea un secondo progetto Supabase gratuito (il piano free ne permette 2):
   SQL Editor → incolla `database.sql` **della 3.0** (C:\Pv3t\supabase) → Run; poi incolla `aggiorna-v4.sql` → Run.
   Deve dire «Success. No rows returned». Se vuoi, punta una build di prova a quel progetto (`src/core/cloudConfig.ts`).
2. **Backup del vero.** Supabase → Database → Backups (sul piano free: Table Editor → esporta in CSV le tabelle
   profiles, lobbies, lobby_members, trainers, sheets, photos, trades, notes).
3. **Database vero.** SQL Editor → New query → incolla tutto `aggiorna-v4.sql` → Run. Rieseguirlo non fa danni.
4. **Eliminazione account.** Pubblica la Edge Function (sezione «Fase 5.4» qui sotto).
5. **Prova.** Con la 3.0 entra e salva una scheda (deve funzionare come prima); con la 4 entra: chi aveva già un
   nickname non rifà il primo profilo.

**Ottimizzazioni già dentro `aggiorna-v4.sql`:**
- Le immagini della chat del Master vanno nello **Storage** (bucket privato `chat-images`, creato dal file), non nel
  database: il database resta leggero. Le vede solo chi è nella lobby, le carica solo il Master.
- Pulizia automatica dei messaggi **fuori gioco** più vecchi di 6 mesi, una volta al mese. Parte solo se attivi
  `pg_cron` (Database → Extensions → pg_cron → Enable) e poi riesegui `aggiorna-v4.sql`. Senza, non succede niente.

Cosa NON cambia: nessuna tabella o colonna della 3.0 viene tolta o rinominata, nessun dato viene cancellato.
Le lobby esistenti diventano «aperte, senza approvazione, max 6 giocatori» (si cambia dalla 4).

# Database (Supabase)

## Rifare il database da zero (progetto Supabase nuovo)

1. Crea il progetto su Supabase.
2. **SQL Editor → New query**: incolla **tutto** `database.sql` e premi **Run** («Success. No rows returned»).
3. **Authentication → Sign In / Providers → Email**: attivo, «Confirm email» spento, password minima 8 con lettere e numeri.
4. **Authentication → URL Configuration**: Site URL `https://pokerole.pages.dev` (quello della 3.0), Redirect URLs `https://pokerole-k7x2q9.pages.dev/**` (3.0) e `https://pokerole4.sebastianoc970.workers.dev/**` (sito della 4, su Cloudflare Workers).
5. Copia **Project URL** e **publishable key** in `src/core/cloudConfig.ts` (e l'indirizzo in `web/build.mjs`, riga `SUPABASE`).
6. Il "ping" su cron-job.org va aggiornato con il nuovo indirizzo.

`database.sql` si può rieseguire senza problemi: crea solo quello che manca e aggiorna le funzioni.

## Gli altri file

`schema.sql`, `lobby.sql`, `fix-codice.sql`, `consegna.sql`, `nickname.sql`, `foto.sql`, `scambi.sql` sono i pezzi aggiunti nel tempo,
nell'ordine in cui li hai eseguiti. Sul database attuale sono già tutti applicati; restano come storico.
`database.sql` li contiene tutti.

Mai mettere nel codice la **secret key** o la password del database: solo la publishable key.

## Appunti privati

`appunti.sql` va eseguito **una volta** sul database attuale (SQL Editor → New query → Run): crea la tabella degli appunti privati. Senza, gli appunti si salvano solo sul dispositivo. È già dentro `database.sql`.

## Fase 4.1–4.2 · Ingressi nella lobby

`fase4a-ingressi.sql` va eseguito **una volta** sul database attuale (SQL Editor → New query → Run), dopo averlo provato su una copia.
Aggiunge: lobby aperta o chiusa, numero massimo di giocatori, approvazione degli ingressi, richieste d'ingresso
(tabella `join_requests`, anche in tempo reale) e le funzioni `peek_lobby`, `request_join`, `answer_join`,
`drop_request`, `my_requests`, `set_lobby_rules`. Aggiorna `join_lobby` e `my_lobbies`. Si può rieseguire senza danni.
Senza questo file l'app funziona come prima: si entra col codice e basta. È già dentro `database.sql`.

## Fase 4.3–4.5 · Sessione, registro e poteri del Master

`fase4b-sessione.sql` va eseguito **una volta**, **dopo** `fase4a-ingressi.sql`, prima su una copia del progetto.
Aggiunge la sessione della lobby (`lobbies.session`: numero, aperta, pausa, tempo, meteo, luogo, riepilogo dell'ultima),
il registro della sessione (`session_log`, lo legge solo il Master), gli avvisi del Master (`lobby_notices`, anche in tempo
reale) con le ricevute (`notice_receipts`: letto, ricompensa ritirata una volta sola) e le funzioni `start_session`,
`pause_session`, `set_scene`, `end_session`, `log_session`, `send_notice`, `mark_notice`, `lobby_feed`, `session_log_of`.
Le stesse tabelle degli avvisi serviranno all'app Avvisi (fase 15). Si può rieseguire senza danni. È già dentro `database.sql`.

## Fase 4.6–4.9 · Chat della lobby

`fase4c-chat.sql` va eseguito **una volta**, **dopo** `fase4b-sessione.sql`, prima su una copia del progetto.
Sostituisce il vecchio `chat.sql` (non serve eseguirlo; se l'avevi già eseguito va bene lo stesso).
Crea i messaggi (gruppo, privati a due, gruppi segreti), i gruppi segreti (`chat_threads` e i loro membri: li leggono
solo loro, nemmeno via API gli altri), l'impostazione `gm_reads_private` (il Master legge anche le chat tra giocatori,
e i giocatori lo vedono) e le funzioni `send_message`, `chat_since`, `create_thread`, `my_threads`, `delete_message`,
`set_gm_reads_private`. I messaggi restano per tutta la campagna: niente pulizia a 30 giorni, si cancellano con la lobby.
Sul telefono la chat ha la sua copia e scarica solo i messaggi nuovi. È già dentro `database.sql`.

## Fase 5.4 · Eliminare l'account (Edge Function)

L'eliminazione non si può fare dall'app: serve la chiave di servizio, che esiste solo dentro Supabase.
`functions/delete-account/index.ts` è la Edge Function che la usa. Si pubblica una volta, dalla cartella del progetto:

    supabase functions deploy delete-account

(oppure da Supabase → Edge Functions → Deploy a new function → incolla il file). Non serve impostare nulla:
`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` le mette Supabase da solo. **Non copiare mai la
service role key nel codice dell'app o in questo progetto.** La funzione elimina solo l'utente che la chiama (lo
legge dal suo token) e solo se nella richiesta c'è la parola ELIMINA; il database cancella da solo profilo,
allenatori, schede, foto, lobby di cui era Master e messaggi. Finché non è pubblicata, l'app dice
«Eliminazione non ancora attiva». Nessun file SQL nuovo per la fase 5.

## Fase 7 · Stato dell'app, segnalazioni e codici più sicuri

Sul database che hai già esegui **`fase7-sistema.sql`** (una volta; rieseguirlo non fa danni). Su un progetto nuovo
basta `database.sql`, che lo contiene già. Cosa aggiunge:

- `app_status` (una riga sola): **manutenzione** e **versione minima**. Si cambia solo dal pannello di Supabase
  (Table Editor → app_status):
  - `maintenance_until` = data e ora di fine (per esempio `2026-12-01 22:30+01`): le app mostrano il conto alla
    rovescia, mettono in pausa il cloud e si continua offline. Rimetti vuoto (NULL) per finire prima.
  - `min_version` = per esempio `3.1.0`: le app più vecchie smettono di salvare nel cloud e chiedono di aggiornare
    (squadra e schede restano sul telefono). Lascia `0.0.0` per non bloccare nessuno.
  - `message` = una frase facoltativa mostrata nella schermata della manutenzione.
- `bug_reports`: quello che arriva da «Segnala» nella schermata d'errore (codice, ora, versione, dettagli). Lo leggi
  solo tu dal pannello; dall'app nessuno può leggerlo. Al massimo 20 segnalazioni l'ora per account.
- Codici delle lobby: un solo messaggio («codice non valido») sia per i codici che non esistono sia per quelli
  sbagliati; dopo 5 tentativi falliti in un minuto si aspetta un minuto. I codici nuovi non usano lettere che si
  confondono (niente I, O, 0, 1). I codici vecchi continuano a funzionare, e anche la 3.0 continua a entrare.

## Fase 9 · Plancia, Tavolo e NPC del Master

Sul database che hai già esegui **`fase9-master.sql`** (una volta; rieseguirlo non fa danni). Su un progetto nuovo
basta `database.sql`. Contiene tutto il SQL della fase 9, anche quello che useranno l'archivio degli NPC e le
immagini in chat. Se l'avevi già eseguito prima della 9b, rieseguilo una volta: `lobby_npcs` ora dà ai giocatori
anche i soli Pokémon che hanno visto (la squadra vera resta nascosta):

- `set_moment`: il momento della giornata della sessione (Alba, Giorno, Tramonto, Notte), come meteo e luogo.
- `npcs` e `npc_facts`: l'archivio degli NPC. Li vede e li cambia solo il Master. I giocatori li leggono solo con
  `lobby_npcs()`, che dà gli NPC mostrati e le sole informazioni scoperte da loro: un NPC «segreto» e le note
  segrete non escono mai dal database. `show_npc` e `reveal_fact` mostrano o scoprono, con avviso facoltativo.
- `lobby_images`: le immagini della chat (ridotte a ~1280 px, come le foto). Le manda solo il Master e le vedono solo
  quelli della lobby. Nuovo tipo di messaggio `img`, sempre a tutta la lobby.
- I PS, gli stati e i Punti allenamento che il Master cambia dal Tavolo usano le regole che c'erano già (il Master
  modifica le schede della sua lobby): non serve altro.
- «Chi è collegato» usa la Presence di Supabase Realtime: nessuna tabella, nessun dato salvato.

## Fase 10 · Lotta guidata in lobby

Sul database che hai già esegui **`fase10-lotta.sql`** (una volta; rieseguirlo non fa danni). Su un progetto nuovo
basta `database.sql`. Solo aggiunte: la versione 3.0 continua a funzionare.

- `lobby_fights`: una lotta per lobby. La scrive e la legge per intero solo il Master (PS veri, schede degli
  avversari). I giocatori la leggono solo con `fight_view()`, che dà la parte pubblica (ordine, azioni, PS avversari
  come li ha scelti il Master: numeri, solo barra o niente) e il proprio riepilogo di fine lotta.
- `fight_ticks`: un contatore che sale a ogni salvataggio del Master. I telefoni dei giocatori lo ascoltano in tempo
  reale e rileggono la vista: nessun dato nascosto passa dal tempo reale.
- `fight_requests`: le richieste dei giocatori (cattura, cambio, fuga, reazione, oggetto, mossa). Le manda solo chi
  è nella lobby e non è il Master, solo durante una lotta, al massimo 30 al minuto. Ognuno vede le sue; il Master
  le vede tutte e risponde con `answer_request` (una volta sola). `clear_requests` le toglie a fine lotta.
- La cattura riuscita consegna il Pokémon con la consegna che c'era già (`give_sheet`).
- Fase 10b (schermo del giocatore): nessun SQL nuovo, usa le stesse tabelle di `fase10-lotta.sql`.

## Inquadratura delle foto degli NPC (dicembre 2026)

Sul database che hai già esegui **`npc-inquadratura.sql`** (una volta; rieseguirlo non fa danni). Su un progetto
nuovo basta `database.sql` (o `aggiorna-v4.sql`). Solo una modifica a `lobby_npcs`: ai giocatori arriva anche
l'inquadratura della foto (posizione, zoom, rotazione) che il Master sceglie nell'editor. Prima di eseguirlo i
giocatori vedono la foto centrata come prima; il Master la vede già inquadrata.

## Tessere dei giocatori nella lobby (dicembre 2026)

Sul database che hai già esegui **`tessere-lobby.sql`** (una volta; rieseguirlo non fa danni). Su un progetto
nuovo basta `database.sql` (o `aggiorna-v4.sql`). Aggiunge solo la funzione `lobby_cards`: in «Chi c'è» ogni
giocatore vede la tessera completa degli altri (nome, rank, soldi, medaglie, foto, aspetto e i Pokémon della
tessera), mai zaino, note, obiettivi o statistiche. `lobby_roster` (usata dalla 3.0) non cambia. Finché non la
esegui, l'app mostra l'elenco di prima.

## Nome del profilo (dicembre 2026)

Sul database che hai già esegui **`nome-profilo.sql`** (si può rieseguire). Con la registrazione della v4 il
nickname veniva salvato, ma il nome visualizzato (`display_name`) restava vuoto. Ora un account nuovo prende la parte
dell'email prima della @, scegliendo il nickname un nome vuoto diventa uguale al nickname, e i profili già creati con
il nome vuoto prendono il loro nickname. Solo correzioni: la 3.0 continua a funzionare.
