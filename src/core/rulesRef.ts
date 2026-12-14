// Regole a portata di mano: riassunto corto del manuale (pagine del manuale base) per consultarlo al tavolo.
// L'efficacia segue la regola del gruppo (vedi core/battle.ts). Meteo e campi vengono dagli stessi dati della lotta.
import { MAX_TARGETS, RANKS, RANKUP, EVO_TP, EVO_IT } from './constants';
import { WEATHERS } from './battle';
import { TERRAINS } from './abilities';
import { M, A, NIT, norm, tokens, matchTokens } from './db';

export interface RuleItem {
  t: string;
  d: string;
}
export interface RuleSection {
  k: string;
  title: string;
  /** pagine del manuale */
  p?: string;
  items: RuleItem[];
}

const RANK_LIST = (vals: (number | string)[]) => RANKS.map((r, i) => (vals[i] != null ? r + ' ' + vals[i] : null)).filter(Boolean).join(', ');

export const RULES: RuleSection[] = [
  {
    k: 'casa', title: 'Regole della casa',
    items: [
      { t: 'Efficacia', d: 'Superefficace +1/+2 dadi al danno; resistito −1/−2 danni (minimo 1 con le resistenze, 0 con l’immunità).' },
      { t: 'Mosse ripetibili', d: 'Le mosse si usano più volte nello stesso round finché ci sono azioni.' },
      { t: 'Cambio od oggetto', d: 'Una volta per round: o cambio Pokémon o oggetto, senza conferma del Master. Dopo un K.O. il cambio non spreca il turno.' },
      { t: 'Cattura', d: 'I dadi si tirano dal vivo; l’esito lo decide il Master. La sfera torna nello Zaino se fallisce, si rompe solo col critico.' },
      { t: 'Punti allenamento', d: 'Valore del Master + vinta 2 / persa 1 + più avversari 2, diviso tra i Pokémon in campo; il resto a chi ha fatto di più; poi a ognuno il bonus della differenza di Rank.' },
      { t: 'NPC', d: 'Non danno soldi. Cambiano Pokémon come i giocatori.' },
    ],
  },
  {
    k: 'turni', title: 'Turni e azioni', p: 'p. 56-59',
    items: [
      { t: 'Iniziativa', d: 'Destrezza + Allerta + 1 dado. Agisce prima chi ha il totale più alto; a parità passa chi ha il punteggio (senza dado) più alto, poi si ritira. Si tira una volta per lotta e quando entra qualcuno di nuovo.' },
      { t: 'Successi', d: 'Ogni dado che fa 4, 5 o 6 è un successo.' },
      { t: 'Azioni per round', d: 'Fino a 5 azioni per round. Ogni mossa si può usare una sola volta per round.' },
      { t: 'Azioni multiple', d: 'Successi richiesti: 1ª azione 1, 2ª azione 2, 3ª azione 3, 4ª azione 4, 5ª azione 5.' },
      { t: 'Reazioni', d: 'Si usano anche nel turno degli altri, una per turno, e consumano un’azione. La Reazione si risolve prima dell’attacco, la Reazione tardiva dopo; a una reazione si risponde solo con un numero più alto.' },
      { t: 'Fine del round', d: 'Scattano gli effetti di condizioni, meteo e campi. È il momento sicuro per cambiare Pokémon; poi si riparte con un nuovo round e le azioni si azzerano.' },
    ],
  },
  {
    k: 'tiri', title: 'Precisione e danno', p: 'p. 57, 60-61, 69',
    items: [
      { t: 'Tiro di Precisione', d: 'Attributo + abilità indicati dalla mossa. Consuma un’azione e deve raggiungere i successi richiesti dalle azioni multiple. Bassa precisione N toglie N successi.' },
      { t: 'Tiro di danno', d: 'Attributo + Potenza della mossa, +1 dado se la mossa è del tipo del Pokémon (STAB), meno la Difesa (mosse fisiche) o la Difesa Sp. (mosse speciali). Si tira sempre almeno 1 dado.' },
      { t: 'Danni', d: 'Ogni successo è 1 danno. Anche senza successi arriva 1 danno.' },
      { t: 'Colpo critico', d: '3 successi in più del richiesto sulla Precisione (2 con Brutto colpo facile): +2 dadi al danno.' },
      { t: 'Danno fisso', d: 'Niente dadi: infligge il numero indicato, ignora le difese, niente STAB né critico.' },
      { t: 'Più bersagli', d: 'Precisione una volta sola, danno tirato per ogni bersaglio con la sua difesa. Bersagli massimi per Rank: ' + RANK_LIST(MAX_TARGETS) + '.' },
    ],
  },
  {
    k: 'efficacia', title: 'Efficacia (regola del gruppo)',
    items: [
      { t: 'Super efficace', d: '+1 dado di danno.' },
      { t: 'Estremamente efficace', d: '+2 dadi di danno (due debolezze).' },
      { t: 'Non molto efficace', d: '−1 danno dal totale, ma almeno 1 danno arriva sempre.' },
      { t: 'Quasi per niente efficace', d: '−2 danni dal totale (due resistenze), ma almeno 1 danno arriva sempre.' },
      { t: 'Immune', d: 'Nessun danno.' },
    ],
  },
  {
    k: 'difesa', title: 'Evasione e Contrasto', p: 'p. 70',
    items: [
      { t: 'Evasione', d: 'Destrezza + Evasione: eguaglia o supera i successi di Precisione dell’attacco e non subisci né danni né effetti. Consuma un’azione anche se fallisce, ma non segue la tabella delle azioni multiple.' },
      { t: 'Non si evitano', d: 'Mosse con un attributo sociale nella Precisione, mosse «Mai a vuoto» e mosse che bersagliano il campo.' },
      { t: 'Contrasto', d: 'Forza o Speciale + Contrasto, usando una mossa fisica o speciale: eguaglia i successi dell’attacco e i colpi si scontrano. 1 danno a entrambi (contano debolezze e resistenze), niente effetti aggiuntivi; la mossa usata conta come usata nel round.' },
      { t: 'Non si contrastano', d: 'Mosse sociali, di supporto, a danno fisso o che ignorano le difese, manovre e mosse sul campo. Le mosse ad area si contrastano solo con un’altra mossa ad area.' },
    ],
  },
  {
    k: 'dolore', title: 'Dolore e svenimento', p: 'p. 62-63',
    items: [
      { t: 'Metà PS', d: 'Con metà PS (per difetto) o meno: −1 successo ai tiri.' },
      { t: '1 PS', d: 'Con 1 PS: −2 successi ai tiri.' },
      { t: 'Quali tiri', d: 'Tutti tranne quelli di Vitalità e Volontà. Si somma agli altri successi tolti. Con 1 Punto Volontà ignori 1 successo tolto per il resto della scena.' },
      { t: 'Svenuto', d: 'A 0 PS si sviene: niente azioni. Il danno si ferma a 0. Si resta fuori circa 8 ore, poi si recupera 1 PS.' },
      { t: 'Recupero', d: 'Si recupera 1 PS ogni 8 ore di gioco.' },
    ],
  },
  {
    k: 'stati', title: 'Condizioni', p: 'p. 84-85',
    items: [
      { t: 'Scottatura 1°', d: '1 danno a fine round. Si cura nel proprio turno con Destrezza + Atletica sommando 4 successi. Immune il tipo Fuoco.' },
      { t: 'Scottatura 2°', d: '2 danni a fine round. Cura: Destrezza + Atletica fino a 6 successi.' },
      { t: 'Scottatura 3°', d: '3 danni a fine round, che aumentano ogni round. Cura: Destrezza + Atletica fino a 8 successi.' },
      { t: 'Veleno', d: '2 danni a fine round, dura 8 ore. Immuni Veleno e Acciaio. In lotta si cura solo con oggetti, mosse o abilità.' },
      { t: 'Iperveleno', d: '2 danni a fine round, che aumentano ogni round. Immuni Veleno e Acciaio.' },
      { t: 'Paralisi', d: '−2 alla Destrezza (anche fino a 0), dura 12 ore. Immune il tipo Elettro. In lotta si cura solo con oggetti, mosse o abilità.' },
      { t: 'Sonno', d: 'Niente azioni. A inizio turno tira Percezione e somma i successi: a 5 si sveglia (il tiro conta come azione) e agisce dal turno dopo.' },
      { t: 'Congelamento', d: 'Niente azioni, chiuso in un blocco di ghiaccio da 5 PS con Difesa e Difesa Sp. 2. Prima della fine del round lui o un alleato possono colpirlo; Lotta, Fuoco, Roccia e Acciaio lo rompono subito. Immune il tipo Ghiaccio.' },
      { t: 'Confusione', d: 'Toglie successi a tutti i tiri: 1 (Starter–Standard), 2 (Advanced–Ace), 3 (Master e oltre). Se l’azione fallisce subisce 1 danno. A inizio round tira Percezione: con 2 successi agisce normalmente in quel round.' },
      { t: 'Tentennamento', d: 'Spreca l’azione del prossimo turno e fino ad allora non può usare reazioni. Uno solo per round.' },
      { t: 'Infatuazione', d: 'Contro l’amato e i suoi alleati si trattiene: metà danno, niente effetti, niente critico. A inizio turno tira Lealtà o Percezione: con 3 successi attacca normalmente.' },
      { t: 'Disabilitazione', d: 'Non può usare la mossa bloccata. Una sola mossa bloccata alla volta: se ne viene bloccata un’altra, la prima torna libera.' },
      { t: 'Più condizioni', d: 'Si possono avere più condizioni insieme. Scottatura e veleno inflitti di nuovo salgono di grado.' },
    ],
  },
  {
    k: 'meteo', title: 'Meteo e campi', p: 'p. 88-89',
    items: [
      ...WEATHERS.map((w) => ({ t: w.label, d: w.note + '.' })),
      ...TERRAINS.map((x) => ({ t: x.label, d: x.note + '.' })),
    ],
  },
  {
    k: 'cambio', title: 'Cambiare Pokémon', p: 'p. 64-65',
    items: [
      { t: 'Dall’area allenatore', d: 'Fino a 2 Pokémon richiamati o mandati in campo per round senza spendere azioni; ogni altro costa 1 azione.' },
      { t: 'A metà round', d: 'Chi entra a metà round è disorientato: non agisce fino al round dopo, quando tira l’iniziativa.' },
      { t: 'A fine round', d: 'Il modo sicuro: chi entra tira l’iniziativa all’inizio del nuovo round.' },
      { t: 'Allenatori', d: 'Anche gli allenatori hanno 5 azioni per round. Dare ordini dall’area allenatore non costa azioni; hanno un turno subito prima della fine del round.' },
    ],
  },
  {
    k: 'cattura', title: 'Cattura', p: 'p. 98-99',
    items: [
      { t: 'Dadi della ball', d: 'Poké Ball 4 dadi, Mega Ball 6, Ultra Ball 8.' },
      { t: 'Successi richiesti', d: 'Starter 3, Rookie 4, Standard 6, Advanced 8, Expert 9, Ace 10.' },
      { t: 'Successi bonus', d: 'Selvatico a metà PS +1, a 1 PS +2, +1 per ogni condizione. Si sommano.' },
      { t: 'Svenuto', d: 'Si può provare, ma senza nessun bonus; se riesce, Felicità e Lealtà partono da 0.' },
      { t: 'Esito', d: 'Con i successi richiesti è catturato (Felicità 2, Lealtà 1). Senza, esce dalla ball. Con 3 successi in meno del richiesto si libera e la ball si rompe.' },
    ],
  },
  {
    k: 'allenamento', title: 'Allenamento', p: 'p. 107-108',
    items: [
      { t: 'Salire di Rank', d: 'PA necessari: ' + RANKS.slice(1).map((r, i) => r + ' ' + RANKUP[i]).join(', ') + '.' },
      { t: 'Evolversi', d: 'PA necessari: ' + Object.keys(EVO_TP).map((k) => EVO_IT[k] + ' ' + EVO_TP[k]).join(', ') + '.' },
    ],
  },
];

export type FoundRule = { sec: RuleSection; item: RuleItem };
export type Found = { rules: FoundRule[]; moves: number[]; abils: number[] };

const ruleIdx = RULES.flatMap((sec) => sec.items.map((item) => ({ sec, item, sx: norm(sec.title + ' | ' + item.t + ' | ' + item.d), nx: norm(item.t) })));

/** cerca insieme regole, mosse e abilità (italiano e inglese); prima chi corrisponde nel nome */
export function searchRef(q: string, max = 25): Found {
  const tk = tokens(q);
  if (!tk.length) return { rules: [], moves: [], abils: [] };
  const rules = ruleIdx
    .filter((r) => matchTokens(r.sx, tk))
    .sort((a, b) => Number(matchTokens(b.nx, tk)) - Number(matchTokens(a.nx, tk)))
    .slice(0, max)
    .map(({ sec, item }) => ({ sec, item }));
  const byName = (names: string[]) => {
    const s = norm(names.join(' | '));
    if (!matchTokens(s, tk)) return 0;
    const first = names.map(norm).some((n) => n.startsWith(tk[0]));
    return first ? 2 : 1;
  };
  const pick = (n: number, name: (i: number) => string[], all: (i: number) => string) => {
    const hit: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const s = byName(name(i));
      if (s) hit.push([i, s + 10]);
      else if (matchTokens(norm(all(i)), tk)) hit.push([i, 0]);
    }
    return hit.sort((a, b) => b[1] - a[1]).slice(0, max).map((x) => x[0]);
  };
  const moves = pick(M.length, (i) => [M[i].n, NIT.m[M[i].n] || ''], (i) => [M[i].ei || M[i].e].join(' '));
  const abils = pick(A.length, (i) => [A[i].n, NIT.a[A[i].n] || ''], (i) => [A[i].ei || A[i].e].join(' '));
  return { rules, moves, abils };
}
