// PC · tutorial delle novità (bozze PCG11 giocatore e PC11 Master): introduzione con i capitoli,
// passi con la luce sul punto giusto (si apre davvero l'app sotto), fine con «Non mostrarlo più all'avvio».
// Frecce ← → e Invio per muoversi, Esc per saltare.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { F } from '../../../ui/theme';
import { P, measureTarget } from './pcTheme';
import type { PcKey } from './PcShell';

const KEY = 'pokerole-pc-tutorial';
const W0 = 1440;
const H0 = 900;
const CW = 380;
const SLOW = 1.7;

interface Step {
  app: PcKey;
  /** riquadri veri da illuminare (il primo che si trova); se nessuno c'è, la posizione della bozza in proporzione */
  ids: string[];
  r: [number, number, number, number];
  c: string;
  t: string;
  d: string;
  p: string[];
}

const PLAYER: Step[] = [
  { ids: ['rail'], app: 'team', r: [0, 64, 76, 806], c: 'COME TI MUOVI', t: 'Le tue app', d: 'Squadra, Incontri, Lobby, Box, Zaino e il resto: tutte a un clic, tasti 1–9.', p: [] },
  { ids: ['team-sheet'], app: 'team', r: [355, 78, 727, 776], c: 'SQUADRA', t: 'La scheda completa', d: 'PS e Volontà con − e +, attributi, abilità e mosse.', p: ['Le mosse qui si consultano: si usano solo in lotta.'] },
  { ids: ['team-pa'], app: 'team', r: [1096, 78, 330, 238], c: 'NOVITÀ', t: 'Punti allenamento, rank ed evoluzione', d: 'Spendi i PA da solo: il rank sale subito con l’animazione. L’evoluzione la attivi tu, ma la fa partire il Master.', p: [] },
  { ids: ['enc-turn', 'enc-main'], app: 'enc', r: [90, 420, 960, 60], c: 'NOVITÀ', t: 'In lotta sai cosa ti serve', d: 'Ogni azione del turno chiede un successo in più: 1, poi 2, poi 3. Tiri e l’app ti dice subito se hai colpito.', p: ['Poi tiri il danno: i PS li toglie il Master.'] },
  { ids: ['enc-rx', 'enc-side'], app: 'enc', r: [1066, 400, 360, 210], c: 'LOTTA', t: 'Reazioni, oggetti e cambio', d: 'Puoi reagire anche nel turno degli altri. Oggetto o cambio: uno solo per round, senza conferma.', p: [] },
  { ids: ['lobby-notices'], app: 'lobby', r: [1016, 70, 414, 540], c: 'NOVITÀ', t: 'Gli Avvisi del Master', d: 'Annunci, ricompense già nello Zaino e richieste di tiro. Nei tiri chiesti dal Master non vedi quanti successi servono: l’esito lo dice lui.', p: [] },
  { ids: ['lobby-chat'], app: 'lobby', r: [390, 70, 614, 790], c: 'LOBBY', t: 'Chat e messaggi privati', d: 'Scrivi al gruppo o solo al Master. I privati arrivano come notifica della chat.', p: [] },
  { ids: ['bag-grid'], app: 'bag', r: [90, 70, 940, 790], c: 'ZAINO', t: 'Lo Zaino con le icone di sempre', d: 'Usa gli oggetti fuori dalla lotta senza conferma; in lotta uno per round, al posto del cambio.', p: [] },
  { ids: ['dex-seg'], app: 'dex', r: [200, 78, 230, 40], c: 'NOVITÀ', t: 'Due Pokédex', d: '«Completo» per cercare e scegliere; «Del personaggio» mostra solo chi hai visto o catturato, gli altri sono sagome.', p: [] },
  { ids: ['set-tiri'], app: 'settings', r: [540, 78, 436, 200], c: 'IMPOSTAZIONI', t: 'Tiri nell’app o dal vivo', d: 'Se tirate al tavolo, l’app non tira e ti dice solo quanti dadi servono.', p: [] },
];
const PLAYER_CH: [string, number][] = [['Come ti muovi', 1], ['La scheda', 2], ['PA e rank', 3], ['La lotta', 4], ['Avvisi e chat', 6], ['Zaino', 8], ['Pokédex', 9], ['Tiri', 10]];

const MASTER: Step[] = [
  { ids: ['rail'], app: 'plancia', r: [0, 64, 76, 806], c: 'COME TI MUOVI', t: 'Le app sono tutte qui', d: 'Il binario a sinistra apre ogni app senza chiudere le altre. Sul PC comandi tu: se usi anche il telefono, vale il PC.', p: ['Tasti 1–9 per saltare da un’app all’altra.', 'In fondo trovi le Impostazioni.'] },
  { ids: ['ses-group'], app: 'plancia', r: [78, 70, 334, 790], c: 'SESSIONE', t: 'Il gruppo, sempre sott’occhio', d: 'PS dei Pokémon con − e +, stati come Scottato, chi è collegato.', p: ['Chi è assente non gioca e non prende PA: inventi tu il perché.', 'I PS cambiati qui arrivano subito sui telefoni.'] },
  { ids: ['ses-fight'], app: 'plancia', r: [415, 78, 648, 150], c: 'SESSIONE', t: 'Turni e meteo in un punto', d: 'L’ordine di iniziativa e chi deve agire. «Ha agito · avanti» o la barra spaziatrice fanno girare il turno.', p: ['Il meteo si sceglie qui e vale per tutti.', 'R apre un nuovo round.'] },
  { ids: ['ses-fight'], app: 'plancia', r: [745, 240, 318, 615], c: 'NOVITÀ', t: 'Le richieste dei giocatori', d: 'Cattura, cambio, reazioni e danni arrivano qui. Il danno ti arriva già calcolato: devi solo confermare.', p: ['Successi − Difesa ± efficacia = PS da togliere.', 'Correggi con − e + se serve, poi «Togli N PS».', 'Il giocatore vede solo l’animazione del colpo.'] },
  { ids: ['ses-side'], app: 'plancia', r: [1076, 235, 350, 620], c: 'NOVITÀ', t: 'Registro dei tiri, chat e appunti', d: 'Ogni tiro resta nel registro, anche quelli fatti dal vivo e quelli segreti (li vedi solo tu).', p: ['T fa un tiro nascosto.'] },
  { ids: ['tav-main'], app: 'tavolo', r: [90, 126, 960, 64], c: 'NOVITÀ', t: 'Le evoluzioni le fai partire tu', d: 'Il giocatore attiva l’evoluzione spendendo i PA, ma il Pokémon cambia solo quando premi «Evolvi»: è un momento della storia.', p: ['L’animazione parte sul telefono del giocatore.'] },
  { ids: ['tav-pa'], app: 'tavolo', r: [1066, 74, 354, 776], c: 'NOVITÀ', t: 'Punti allenamento a fine lotta', d: 'Scegli i PA con i pulsanti: vittoria, sconfitta, più avversari. I giocatori vedono solo il risultato.', p: ['I PA spesi per mosse e rank li gestisce il giocatore.'] },
  { ids: ['avv'], app: 'avvisi', r: [90, 80, 400, 770], c: 'NOVITÀ', t: 'Avvisi: annunci, ricompense, tiri', d: 'Mandi alla lobby annunci, ricompense (soldi e oggetti finiscono nello Zaino) e richieste di tiro.', p: ['I successi necessari li vedi solo tu.', 'Tiro segreto: gli altri non sanno cosa tira il giocatore.', 'Chi tira dal vivo te lo segni con Riuscito o Fallito.'] },
  { ids: ['enc-prep'], app: 'enc', r: [78, 70, 312, 780], c: 'INCONTRI', t: 'Genera i Pokémon selvatici', d: 'Habitat, rank, tipi: premi Genera e scegli chi portare in lotta. Puoi segnare un cromatico.', p: ['Gli allenatori NPC li sfidi dalla colonna a destra.'] },
  { ids: ['npc-side'], app: 'npc', r: [986, 76, 438, 784], c: 'NPC', t: 'Segreti da rivelare un po’ alla volta', d: 'Ogni NPC ha informazioni che i giocatori conoscono solo quando le spunti. Il segreto resta tuo.', p: [] },
  { ids: ['dex-right'], app: 'dex', r: [1000, 70, 430, 790], c: 'POKÉDEX', t: 'Tutto il Pokédex, in italiano', d: 'Le 1025 specie con forme regionali e Mega dentro la voce. Vedi chi le ha già incontrate.', p: [] },
  { ids: ['set-tiri', 'set-suoni'], app: 'settings', r: [540, 78, 436, 650], c: 'IMPOSTAZIONI', t: 'Tiri e suoni come preferisci', d: 'Scegli se i tuoi tiri li fa l’app o li tiri al tavolo. I suoni si regolano uno per uno.', p: ['Ogni giocatore sceglie la sua modalità di tiro.'] },
  { ids: ['set-net'], app: 'settings', r: [990, 380, 436, 170], c: 'IMPOSTAZIONI', t: 'PC e telefono insieme', d: 'Se tocchi lo stesso dato da tutti e due, vale il PC. Il database si aggiorna solo quando qualcosa cambia.', p: [] },
];
const MASTER_CH: [string, number][] = [['Come ti muovi', 1], ['Sessione e richieste', 2], ['Danno calcolato', 4], ['Evoluzioni e PA', 6], ['Avvisi', 8], ['Incontri e NPC', 9], ['Pokédex', 11], ['Impostazioni', 12]];

const TXT = {
  pl: { introT: 'Tallgrass su PC', introD: 'Le stesse cose del telefono, tutte affiancate. Ti mostro le novità in un minuto.', startT: 'Fammi vedere →', endT: 'Buon gioco!', endD: 'Il tutorial lo ritrovi in Impostazioni quando vuoi.', homeT: 'Apri la Squadra' },
  gm: { introT: 'Bentornato, Master!', introD: 'Rispetto alla vecchia versione è cambiato parecchio: ora hai una plancia su PC, il danno calcolato, gli Avvisi e molto altro. Ti faccio fare un giro di due minuti.', startT: 'Inizia il giro →', endT: 'Sei pronto!', endD: 'Questo era il giro delle novità. Se ti serve ancora, lo ritrovi in Impostazioni.', homeT: 'Apri la Sessione' },
};

/** il tutorial si mostra all'avvio finché non scegli «Non mostrarlo più» */
export async function tutorialWanted() {
  try {
    return (await AsyncStorage.getItem(KEY)) !== 'no';
  } catch {
    return true;
  }
}

/** comparsa della scheda (bozza tuIn .35 s × 1,7) */
function CardIn({ k, children, style }: { k: string | number; children: React.ReactNode; style: object }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 350 * SLOW, easing: Easing.bezier(0.2, 0.9, 0.3, 1.15), useNativeDriver: true }).start();
  }, [k, a]);
  return (
    <Animated.View style={[style, { opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function PcTutorial({ master, visible, onClose, go, home }: { master: boolean; visible: boolean; onClose: () => void; go: (k: PcKey) => void; home: () => void }) {
  const { width: WW, height: HH } = useWindowDimensions();
  const S = master ? MASTER : PLAYER;
  const CH = master ? MASTER_CH : PLAYER_CH;
  const T = master ? TXT.gm : TXT.pl;
  const n = S.length;
  const [i, setI] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [never, setNever] = useState(false);
  const st0 = S[i - 1];
  const sx = WW / W0;
  const sy = HH / H0;
  // la luce si sposta da un punto all'altro (bozza .45 s × 1,7)
  const L = useRef(new Animated.Value(0)).current;
  const Tp = useRef(new Animated.Value(0)).current;
  const Wd = useRef(new Animated.Value(0)).current;
  const Ht = useRef(new Animated.Value(0)).current;
  const spot = { x: L, y: Tp };
  const size = { x: Wd, y: Ht };
  const first = useRef(true);
  useEffect(() => {
    if (visible) {
      setI(0);
      setSkipped(false);
      first.current = true;
    }
  }, [visible]);
  // la luce va sul riquadro vero: si apre l'app, si aspetta che sia disegnata e si misura
  const [box, setBox] = useState<[number, number, number, number] | null>(null);
  useEffect(() => {
    if (!visible || !st0) return;
    go(st0.app);
    let dead = false;
    const fall: [number, number, number, number] = [st0.r[0] * sx, st0.r[1] * sy, st0.r[2] * sx, st0.r[3] * sy];
    const place = (r: [number, number, number, number]) => {
      if (dead) return;
      setBox(r);
      const pad = 6;
      const pairs: [Animated.Value, number][] = [
        [L, r[0] - pad],
        [Tp, r[1] - pad],
        [Wd, r[2] + pad * 2],
        [Ht, r[3] + pad * 2],
      ];
      if (first.current) {
        pairs.forEach(([v, x]) => v.setValue(x));
        first.current = false;
        return;
      }
      const e = Easing.bezier(0.2, 0.8, 0.2, 1);
      Animated.parallel(pairs.map(([v, x]) => Animated.timing(v, { toValue: x, duration: 450 * SLOW, easing: e, useNativeDriver: false }))).start();
    };
    const tryMeasure = async (left: number) => {
      // se quella parte non c'è (es. nessuna lotta in corso) si illumina la pagina intera
      for (const id of left > 0 ? st0.ids : [...st0.ids, 'page']) {
        const m = await measureTarget(id);
        if (m) return place([m.x, m.y, m.w, m.h]);
      }
      if (left > 0) setTimeout(() => void tryMeasure(left - 1), 160);
      else place(fall);
    };
    const t = setTimeout(() => void tryMeasure(3), 120);
    return () => {
      dead = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, visible, WW, HH]);
  const finish = () => {
    if (never) AsyncStorage.setItem(KEY, 'no').catch(() => {});
    onClose();
  };
  // tasti: frecce, Invio, Esc
  useEffect(() => {
    if (!visible) return;
    const doc = (globalThis as { document?: { addEventListener: Function; removeEventListener: Function } }).document;
    if (!doc) return;
    const h = (e: { key: string; preventDefault: () => void; stopPropagation: () => void }) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') setI((x) => Math.min(n + 1, x + 1));
      else if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      else if (e.key === 'Escape') {
        setSkipped(true);
        setI(n + 1);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    doc.addEventListener('keydown', h, true);
    return () => doc.removeEventListener('keydown', h, true);
  }, [visible, n]);
  if (!visible) return null;

  // posizione della scheda accanto alla luce (stessa regola della bozza)
  let cx = WW / 2 - CW / 2;
  let cy = HH / 2 - 150;
  if (st0) {
    const r = box ?? [st0.r[0] * sx, st0.r[1] * sy, st0.r[2] * sx, st0.r[3] * sy];
    const ch = Math.min(330, HH - 40);
    if (r[0] + r[2] + CW + 40 < WW) cx = r[0] + r[2] + 24;
    else if (r[0] - CW - 24 > 0) cx = r[0] - CW - 24;
    else cx = Math.max(12, Math.min(WW - CW - 12, r[0] + r[2] / 2 - CW / 2));
    if (cx === r[0] + r[2] + 24 || cx === r[0] - CW - 24) cy = Math.max(70, Math.min(HH - ch - 20, r[1]));
    else cy = r[1] + r[3] + 20 + ch < HH ? r[1] + r[3] + 20 : Math.max(16, r[1] - ch - 20);
    // su schermi piccoli la scheda resta sempre dentro la finestra
    cx = Math.max(12, Math.min(WW - CW - 12, cx));
    cy = Math.max(12, Math.min(HH - ch - 12, cy));
  }
  const dim = 'rgba(19,32,42,0.66)';
  const right = Animated.add(spot.x, size.x);
  const bottom = Animated.add(spot.y, size.y);
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000 }]}>
      {st0 ? (
        <>
          {/* quattro riquadri scuri intorno alla luce e l'anello giallo */}
          <Animated.View style={[st.dim, { backgroundColor: dim, left: 0, top: 0, right: 0, height: spot.y }]} />
          <Animated.View style={[st.dim, { backgroundColor: dim, left: 0, top: bottom, right: 0, bottom: 0 }]} />
          <Animated.View style={[st.dim, { backgroundColor: dim, left: 0, top: spot.y, width: spot.x, height: size.y }]} />
          <Animated.View style={[st.dim, { backgroundColor: dim, left: right, top: spot.y, right: 0, height: size.y }]} />
          <Animated.View pointerEvents="none" style={[st.ring, { left: spot.x, top: spot.y, width: size.x, height: size.y }]} />
          <Pressable
            onPress={() => {
              setSkipped(true);
              setI(n + 1);
            }}
            style={st.skip}
            accessibilityRole="button"
          >
            <Text style={st.skipT}>Salta il tutorial</Text>
            <Text style={st.skipK}>ESC</Text>
          </Pressable>
          <CardIn k={i} style={[st.card, { left: cx, top: cy }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={st.roto}>
                <Text style={st.rotoT}>ROTO</Text>
              </View>
              <Text style={st.chap}>{st0.c}</Text>
              <Text style={st.pos}>{i + ' / ' + n}</Text>
            </View>
            <Text style={st.t}>{st0.t}</Text>
            <Text style={st.d}>{st0.d}</Text>
            {st0.p.length ? (
              <View style={{ gap: 5 }}>
                {st0.p.map((p, k) => (
                  <View key={k} style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={st.pN}>
                      <Text style={st.pNT}>{k + 1}</Text>
                    </View>
                    <Text style={st.pT}>{p}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={st.dots}>
              {S.map((_, k) => (
                <View key={k} style={{ width: k === i - 1 ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: k < i ? P.ink : P.line }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {i > 1 ? (
                <Pressable onPress={() => setI(i - 1)} style={st.prev} accessibilityRole="button">
                  <Text style={st.prevT}>Indietro</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setI(i + 1)} style={st.next} accessibilityRole="button">
                <Text style={st.nextT}>{i === n ? 'Fine' : 'Avanti →'}</Text>
              </Pressable>
            </View>
          </CardIn>
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(19,32,42,0.78)', alignItems: 'center', justifyContent: 'center' }]}>
          {i === 0 ? (
            <CardIn k="intro" style={[st.big, { width: 560 }]}>
              <View style={[st.roto, { alignSelf: 'flex-start', height: 24 }]}>
                <Text style={[st.rotoT, { fontSize: 10 }]}>ROTO · NOVITÀ</Text>
              </View>
              <Text style={st.introT}>{T.introT}</Text>
              <Text style={[st.d, { fontSize: 14 }]}>{T.introD}</Text>
              <View style={st.chs}>
                {CH.map(([t, to], k) => (
                  <Pressable key={t} onPress={() => setI(to)} style={st.ch} accessibilityRole="button">
                    <View style={st.chN}>
                      <Text style={st.chNT}>{k + 1}</Text>
                    </View>
                    <Text style={st.chT}>{t}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Pressable
                  onPress={() => {
                    setSkipped(true);
                    setI(n + 1);
                  }}
                  style={[st.prev, { height: 46, paddingHorizontal: 18 }]}
                  accessibilityRole="button"
                >
                  <Text style={[st.prevT, { fontSize: 14 }]}>Salta</Text>
                </Pressable>
                <Pressable onPress={() => setI(1)} style={[st.next, { height: 46, backgroundColor: P.yellow }]} accessibilityRole="button">
                  <Text style={[st.nextT, { color: P.ink, fontSize: 15 }]}>{T.startT}</Text>
                </Pressable>
              </View>
              <Text style={st.foot}>Puoi rivederlo quando vuoi da Impostazioni → «Rivedi il tutorial».</Text>
            </CardIn>
          ) : (
            <CardIn k="end" style={[st.big, { width: 460, alignItems: 'center' }]}>
              <Text style={{ fontSize: 40, color: P.ink }}>✦</Text>
              <Text style={[st.introT, { fontSize: 24, textAlign: 'center' }]}>{skipped ? 'Tutorial saltato' : T.endT}</Text>
              <Text style={[st.d, { fontSize: 14, textAlign: 'center' }]}>{skipped ? 'Nessun problema: lo ritrovi in Impostazioni → «Rivedi il tutorial».' : T.endD}</Text>
              <Pressable onPress={() => setNever(!never)} style={st.never} accessibilityRole="switch" accessibilityState={{ checked: never }}>
                <View style={[st.box, { backgroundColor: never ? P.ink : '#FFFFFF' }]}>
                  <Text style={st.boxT}>{never ? '✓' : ''}</Text>
                </View>
                <Text style={st.pT}>Non mostrarlo più all’avvio</Text>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
                <Pressable
                  onPress={() => {
                    setSkipped(false);
                    setI(0);
                    first.current = true;
                  }}
                  style={[st.prev, { height: 44 }]}
                  accessibilityRole="button"
                >
                  <Text style={st.prevT}>Ricomincia</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    home();
                    finish();
                  }}
                  style={[st.next, { height: 44 }]}
                  accessibilityRole="button"
                >
                  <Text style={[st.nextT, { fontSize: 14 }]}>{T.homeT}</Text>
                </Pressable>
              </View>
            </CardIn>
          )}
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  dim: { position: 'absolute' },
  ring: { position: 'absolute', borderRadius: 18, borderWidth: 3, borderColor: P.yellow },
  skip: { position: 'absolute', top: 18, right: 22, height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 6 },
  skipT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
  skipK: { fontFamily: F.mono, fontSize: 9.5, color: 'rgba(255,255,255,0.7)' },
  card: { position: 'absolute', width: CW, backgroundColor: '#FFFFFF', borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18, gap: 9, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 25, shadowOffset: { width: 0, height: 18 } },
  roto: { height: 22, paddingHorizontal: 9, borderTopLeftRadius: 6, borderTopRightRadius: 11, borderBottomRightRadius: 11, borderBottomLeftRadius: 3, backgroundColor: P.cyan, justifyContent: 'center' },
  rotoT: { fontFamily: F.monoBold, fontSize: 9, letterSpacing: 0.9, color: '#FFFFFF' },
  chap: { flex: 1, fontFamily: F.mono, fontSize: 10, letterSpacing: 0.8, color: P.muted },
  pos: { fontFamily: F.mono, fontSize: 10, color: '#93A7B2' },
  t: { fontFamily: F.display, fontSize: 20, lineHeight: 24, color: P.ink },
  d: { fontFamily: F.body, fontSize: 13.5, lineHeight: 20, color: P.body },
  pN: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFF3D1', alignItems: 'center', justifyContent: 'center' },
  pNT: { fontFamily: F.bodyBold, fontSize: 10, color: '#8A6400' },
  pT: { flex: 1, fontFamily: F.body, fontSize: 12.5, lineHeight: 17.5, color: P.ink },
  dots: { flexDirection: 'row', gap: 4, justifyContent: 'center', paddingVertical: 2 },
  prev: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1.5, borderColor: P.line, justifyContent: 'center' },
  prevT: { fontFamily: F.bodyBold, fontSize: 13.5, color: P.ink },
  next: { flex: 1, height: 40, borderRadius: 20, backgroundColor: P.ink, alignItems: 'center', justifyContent: 'center' },
  nextT: { fontFamily: F.bodyBold, fontSize: 13.5, color: '#FFFFFF' },
  big: { backgroundColor: '#FFFFFF', borderRadius: 28, padding: 28, gap: 12, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 35, shadowOffset: { width: 0, height: 24 } },
  introT: { fontFamily: F.display, fontSize: 30, lineHeight: 33, color: P.ink },
  chs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ch: { width: '49.3%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, backgroundColor: P.soft },
  chN: { width: 22, height: 22, borderRadius: 11, backgroundColor: P.ink, alignItems: 'center', justifyContent: 'center' },
  chNT: { fontFamily: F.monoBold, fontSize: 10, color: '#FFFFFF' },
  chT: { fontFamily: F.bodyBold, fontSize: 13, color: P.ink },
  foot: { fontFamily: F.body, fontSize: 12, color: P.muted, textAlign: 'center' },
  never: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: P.ink, alignItems: 'center', justifyContent: 'center' },
  boxT: { fontFamily: F.bodyBold, fontSize: 12, color: '#FFFFFF' },
});
