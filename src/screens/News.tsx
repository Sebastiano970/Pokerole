// Novità della 4.0 (bozza G5): chi aggiorna dalla 3.0 e ha già i suoi dati vede una volta sola cosa è cambiato.
// Chi installa da zero non la vede (ha il Benvenuto); si può rivedere da Impostazioni → Informazioni.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useSettings, useStore, useTrainer } from '../state/store';
import { F } from '../ui/theme';
import { Roto } from '../ui/Roto';
import { CrtBox } from '../ui/CrtBox';
import { SLOW } from '../ui/fx/kf';
import { APPS } from './shell/apps';
import { AppIcon } from './shell/AppFrame';
import { useShellMaybe } from './shell/ShellCtx';
import type { AppId } from './shell/apps';
import type { RollMode } from '../state/settings';
import { useRole } from '../state/lobbyRows';

const KEY = 'pokerole-novita-4';
const INK = '#13202A';

// apertura a mano (Impostazioni → Informazioni)
let forced = false;
const ls = new Set<() => void>();
export const openNews = () => {
  forced = true;
  ls.forEach((f) => f());
};
/** sul PC il tutorial è un altro (bozze PCG11/PC11): si apre dallo stesso pulsante delle Impostazioni */
export const onOpenNews = (f: () => void) => {
  const g = () => {
    forced = false;
    f();
  };
  ls.add(g);
  return () => {
    ls.delete(g);
  };
};
const useForced = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f);
      return () => {
        ls.delete(f);
      };
    },
    () => forced,
  );

const SAY = [
  'Bzzt! Ho già messo tutto al suo posto: allenatori, Pokémon, Box e Zaino. Non devi fare niente.',
  'Nove app come su un telefono. Il Box è un’app a sé, e c’è «Note di campo» per i tuoi appunti.',
  '«Strumenti» apre dadi e appunto veloce sopra qualsiasi app. La Poké Ball ti riporta all’Hub.',
  'Annunci, ricompense e richieste di tiro del Master arrivano nella sua Lobby, e i tiri finiscono nel Registro tiri.',
  'Scegli ora: lo puoi cambiare quando vuoi in Impostazioni → Tiri.',
  'Se ti serve, questa guida la ritrovi in Impostazioni → Informazioni.',
];
// Novità per il Master (bozza G6): un capitolo per volta, con quello che fa davvero l'app
const M_STEPS: [string, string, string, string][] = [
  ['PLANCIA', 'Apri la sessione da qui', 'Luogo, momento e meteo, poi «Apri la sessione»: ai giocatori arriva l’avviso.', 'M4 5h16v10H4z M8 19h8 M12 15v4 M7 9h4 M7 12h7'],
  ['PLANCIA', 'Il gruppo a colpo d’occhio', 'Chi è collegato e come stanno i Pokémon dei giocatori, in una sola pagina.', 'M8 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M16 11a3 3 0 1 0 0-6 M2 20c0-3 3-5 6-5s6 2 6 5 M15 15c3 0 6 2 6 5'],
  ['NOVITÀ', 'Le evoluzioni le fai partire tu', 'Il giocatore spende i PA, ma il Pokémon cambia solo quando premi «Evolvi»: le trovi in Plancia.', 'M12 3l2.5 5 5.5.8-4 3.9 1 5.5L12 15.6 7 18.2l1-5.5-4-3.9 5.5-.8z'],
  ['NOVITÀ', 'Punti allenamento', 'A fine lotta scegli i PA dal Tavolo; i giocatori vedono il risultato.', 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2'],
  ['NOVITÀ', 'Il danno arriva già calcolato', 'Successi − Difesa ± efficacia: premi «Colpito · −N PS». Correggi con − e + se serve.', 'M13 2L4 14h7l-1 8 9-12h-7z'],
  ['NOVITÀ', 'Avvisi alla lobby', 'Annunci, ricompense nello Zaino e richieste di tiro, anche segrete. Le risposte finiscono nel Registro tiri.', 'M4 10v4h3l6 4V6L7 10z M16 9a4 4 0 0 1 0 6'],
  ['NPC', 'Segreti da rivelare', 'Ogni NPC ha informazioni che i giocatori scoprono quando le spunti.', 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8 M5 20c1-4 4-6 7-6s6 2 7 6'],
];
const M_CH: [string, number][] = [
  ['Plancia', 1],
  ['Evoluzioni e PA', 3],
  ['Danno calcolato', 5],
  ['Avvisi', 6],
  ['NPC', 7],
];

const KICK = ['BENTORNATO', 'NOVITÀ 1 DI 4', 'NOVITÀ 2 DI 4', 'NOVITÀ 3 DI 4', 'NOVITÀ 4 DI 4', 'TUTTO PRONTO'];
const TITLE = ['Ora si chiama Tallgrass!', 'La Home ora è l’Hub', 'La barra in basso', 'Gli Avvisi del Master', 'Come tirate i dadi?', 'Buon gioco!'];

export function News() {
  const { ready, sheets } = useStore();
  const { masterShown: master } = useSettings();
  const cloud = useCloud();
  const role = useRole();
  const tr = useTrainer();
  const force = useForced();
  const [need, setNeed] = useState<boolean | null>(null);
  useEffect(() => {
    if (!ready || need != null) return;
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === '1') return setNeed(false);
        // dati della 3.0 sul telefono: si mostra; installazione nuova: non serve
        const old = sheets.length > 0 || master;
        if (!old) AsyncStorage.setItem(KEY, '1').catch(() => {});
        setNeed(old);
      })
      .catch(() => setNeed(false));
  }, [ready, need, sheets.length, master]);
  if (!(force || need)) return null;
  const close = () => {
    forced = false;
    ls.forEach((f) => f());
    setNeed(false);
    AsyncStorage.setItem(KEY, '1').catch(() => {});
  };
  const items = tr.list.reduce((n, t) => n + [...(t.bigPocket ?? []), ...(t.smallPocket ?? [])].reduce((k, b) => k + Math.max(0, b.qty || 0), 0), 0);
  const mine = sheets.filter((s) => !s.wild);
  if (master || role.master) return <MasterTour onClose={close} />;
  return <Tour counts={[tr.list.length, mine.length, mine.filter((s) => !s.team).length, items]} onClose={close} />;
}

function Tour({ counts, onClose }: { counts: number[]; onClose: () => void }) {
  const { c, rollMode, setRollMode } = useSettings();
  const ins = useSafeAreaInsets();
  const sh = useShellMaybe();
  const [i, setI] = useState(0);
  const inV = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    inV.setValue(0);
    Animated.timing(inV, { toValue: 1, duration: 450 * SLOW, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [i, inV]);
  const last = i === SAY.length - 1;
  const done = () => {
    onClose();
    sh?.toHub();
  };
  const step = (
    <Animated.View style={{ gap: 14, opacity: inV, transform: [{ translateY: inV.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text style={st.kick}>{KICK[i]}</Text>
        <Text style={[st.h, { color: c.ink }]}>{TITLE[i]}</Text>
      </View>
      {i === 0 ? (
        <View style={st.tiles}>
          {(['ALLENATORI', 'POKÉMON', 'NEI BOX', 'OGGETTI'] as const).map((k, n) => (
            <View key={k} style={[st.tile, { backgroundColor: c.surface }]}>
              <Text style={[st.tileK, { color: c.muted }]}>{k}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[st.tileN, { color: c.ink }]}>{counts[n]}</Text>
                <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#2E9E62" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M5 12l5 5 9-10" />
                </Svg>
              </View>
            </View>
          ))}
        </View>
      ) : i === 1 ? (
        <View style={st.apps}>
          {APPS.map((a) => (
            <View key={a.id} style={[st.app, { backgroundColor: a.color }]} accessibilityLabel={a.label}>
              <AppIcon id={a.id} size={22} />
            </View>
          ))}
        </View>
      ) : i === 2 ? (
        <View style={[st.bar, { backgroundColor: c.surface, borderColor: c.line }]}>
          {(
            [
              ['Indietro', 'M15 5 L8 12 L15 19'],
              ['Strumenti', 'M4 3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M6.5 6.5h.01 M10.5 10.5h.01 M19 13.5l2.5 2.5-5.5 5.5H13.5V19z'],
              ['', ''],
              ['Recenti', 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z'],
              ['Roto', ''],
            ] as [string, string][]
          ).map(([l, d], k) =>
            k === 2 ? (
              <View key={k} style={st.ball} />
            ) : (
              <View key={k} style={st.key}>
                {l === 'Roto' ? (
                  <Roto size={24} still />
                ) : (
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d={d} />
                  </Svg>
                )}
                <Text style={[st.keyT, { color: c.ink }]}>{l}</Text>
              </View>
            ),
          )}
        </View>
      ) : i === 3 ? (
        <View style={{ gap: 8 }}>
          {(
            [
              ['Annuncio del Master', '#1BA6CF', 'M4 10v4h3l6 4V6L7 10z M16 9a4 4 0 0 1 0 6'],
              ['Ricompensa da ritirare', '#B07A12', 'M4 8h16v4H4z M6 12v8h12v-8 M12 8v12 M12 8c-2-4-6-3-5 0 M12 8c2-4 6-3 5 0'],
              ['Richiesta di tiro', '#1BA6CF', 'M5 4h14v16H5z M9 8h.01 M15 8h.01 M12 12h.01 M9 16h.01 M15 16h.01'],
            ] as [string, string, string][]
          ).map(([t, col, d]) => (
            <View key={t} style={st.av}>
              <View style={[st.avI, { backgroundColor: col }]}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d={d} />
                </Svg>
              </View>
              <Text style={st.avT}>{t}</Text>
            </View>
          ))}
        </View>
      ) : i === 4 ? (
        <View style={{ gap: 10 }}>
          <View style={[st.seg, { backgroundColor: c.surface }]} accessibilityRole="radiogroup">
            {(
              [
                ['app', 'Nell’app'],
                ['live', 'Dal vivo'],
              ] as [RollMode, string][]
            ).map(([m, l]) => {
              const on = rollMode === m;
              return (
                <Pressable key={m} onPress={() => setRollMode(m)} style={[st.segB, on && { backgroundColor: INK }]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Text style={[st.segT, { color: on ? '#FFFFFF' : c.ink }]}>{l}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[st.note, { color: c.muted }]}>{rollMode === 'live' ? 'Dal vivo: tirate i dadi veri al tavolo, l’app vi dice solo quanti.' : 'Nell’app: il telefono tira e conta i successi per te.'}</Text>
        </View>
      ) : (
        <View style={st.ok}>
          <Svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12l5 5 9-10" />
          </Svg>
        </View>
      )}
      <View style={st.dots}>
        {SAY.map((_, k) => (
          <View key={k} style={[st.dot, k === i ? { width: 22, backgroundColor: INK } : { backgroundColor: '#B7D4E0' }]} />
        ))}
      </View>
      {i === 0 ? (
        <Pressable onPress={() => setI(1)} style={[st.cta, { backgroundColor: INK }]} accessibilityRole="button">
          <Text style={st.ctaT}>Vediamo cosa c’è di nuovo</Text>
        </Pressable>
      ) : last ? (
        <Pressable onPress={done} style={[st.cta, { backgroundColor: INK }]} accessibilityRole="button">
          <Text style={st.ctaT}>Vai all’Hub</Text>
        </Pressable>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={() => setI(i - 1)} style={[st.cta, { flex: 0.6, backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]} accessibilityRole="button">
            <Text style={[st.ctaT, { color: c.ink }]}>Indietro</Text>
          </Pressable>
          <Pressable onPress={() => setI(i + 1)} style={[st.cta, { flex: 1, backgroundColor: INK }]} accessibilityRole="button">
            <Text style={st.ctaT}>Avanti</Text>
          </Pressable>
        </View>
      )}
    </Animated.View>
  );

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 59, backgroundColor: c.bg }]}>
      <View style={{ flex: 1, width: '100%', maxWidth: 460, alignSelf: 'center', paddingHorizontal: 16, paddingTop: ins.top + 10, paddingBottom: ins.bottom + 20, gap: 16 }}>
        <View style={st.head}>
          <View style={st.pill}>
            <View style={st.led} />
            <Text style={st.pillT}>Novità</Text>
            <Text style={st.pillS}>VERSIONE 4.0</Text>
          </View>
          <Pressable onPress={last ? done : onClose} style={[st.skip, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button">
            <Text style={[st.skipT, { color: c.ink }]}>{last ? 'Fine' : 'Salta'}</Text>
          </Pressable>
        </View>
        <View style={st.roto}>
          <Roto size={70} mood={last ? 'happy' : 'curious'} />
          <CrtBox key={i} text={SAY[i]} style={{ flex: 1 }} />
        </View>
        {step}
      </View>
    </View>
  );
}

// apps sotto il tutorial: si apre quella di cui si parla, il riquadro resta sopra
const M_APP: (AppId | null)[] = [null, 'plancia', 'plancia', 'plancia', 'tavolo', 'enc', 'lobby', 'npc', null];

function MasterTour({ onClose }: { onClose: () => void }) {
  const { c } = useSettings();
  const ins = useSafeAreaInsets();
  const sh = useShellMaybe();
  const [i, setI] = useState(0);
  const n = M_STEPS.length;
  const inV = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    inV.setValue(0);
    Animated.timing(inV, { toValue: 1, duration: 450 * SLOW, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
    const app = M_APP[i];
    if (app && sh) sh.open(app);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, inV]);
  const step = M_STEPS[i - 1];
  const end = i === n + 1;
  const done = () => {
    onClose();
    sh?.toHub();
  };
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 59, backgroundColor: 'rgba(19,32,42,0.62)', justifyContent: i === 0 || end ? 'center' : 'flex-end' }]}>
      {!end ? (
        <Pressable onPress={() => setI(n + 1)} style={[st.skipTop, { top: ins.top + 14 }]} accessibilityRole="button">
          <Text style={st.skipTopT}>Salta il tutorial</Text>
        </Pressable>
      ) : null}
      <Animated.View
        style={[
          st.coach,
          { backgroundColor: c.surface, marginBottom: i === 0 || end ? 0 : (sh?.barH ?? 0) + ins.bottom + 16, opacity: inV, transform: [{ translateY: inV.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={st.tagC}>
            <Text style={st.tagCT}>{i === 0 ? 'ROTO · NOVITÀ' : 'ROTO'}</Text>
          </View>
          {step ? <Text style={[st.kick, { flex: 1 }]}>{step[0]}</Text> : <View style={{ flex: 1 }} />}
          {step ? <Text style={[st.kick, { color: c.muted }]}>{i + ' / ' + n}</Text> : null}
        </View>
        <Text style={[st.h, { color: c.ink, textAlign: 'left', fontSize: 21 }]}>{i === 0 ? 'Bentornato, Master!' : end ? 'Sei pronto!' : step[1]}</Text>
        <Text style={[st.note, { color: c.muted, textAlign: 'left', fontSize: 13.5, lineHeight: 19 }]}>
          {i === 0 ? 'Ti mostro in un minuto cosa è cambiato rispetto alla vecchia versione.' : end ? 'Lo ritrovi in Impostazioni → Informazioni.' : step[2]}
        </Text>
        {i === 0 ? (
          <View style={{ gap: 6 }}>
            {M_CH.map(([t, to], k) => (
              <Pressable key={t} onPress={() => setI(to)} style={[st.ch, { backgroundColor: c.soft, height: 40 }]} accessibilityRole="button">
                <View style={[st.chN, { width: 22, height: 22 }]}>
                  <Text style={[st.chNT, { fontSize: 11 }]}>{k + 1}</Text>
                </View>
                <Text style={[st.chT, { color: c.ink, fontSize: 14 }]}>{t}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {step ? (
          <View style={[st.dots, { justifyContent: 'flex-start' }]}>
            {M_STEPS.map((_, k) => (
              <View key={k} style={[st.dot, k === i - 1 ? { width: 18, backgroundColor: INK } : { backgroundColor: k < i ? INK : '#D5E2E8' }]} />
            ))}
          </View>
        ) : null}
        {i === 0 ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setI(n + 1)} style={[st.cta, { flex: 0.45, backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]} accessibilityRole="button">
              <Text style={[st.ctaT, { color: c.ink }]}>Salta</Text>
            </Pressable>
            <Pressable onPress={() => setI(1)} style={[st.cta, { flex: 1, backgroundColor: '#F2C81E' }]} accessibilityRole="button">
              <Text style={[st.ctaT, { color: INK }]}>Inizia →</Text>
            </Pressable>
          </View>
        ) : end ? (
          <Pressable onPress={done} style={[st.cta, { backgroundColor: INK }]} accessibilityRole="button">
            <Text style={st.ctaT}>Vai alla Plancia</Text>
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setI(i - 1)} style={[st.cta, { flex: 0.5, backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]} accessibilityRole="button">
              <Text style={[st.ctaT, { color: c.ink }]}>Indietro</Text>
            </Pressable>
            <Pressable onPress={() => setI(i + 1)} style={[st.cta, { flex: 1, backgroundColor: INK }]} accessibilityRole="button">
              <Text style={st.ctaT}>{i === n ? 'Fine' : 'Avanti →'}</Text>
            </Pressable>
          </View>
        )}
        {i === 0 ? <Text style={[st.note, { color: c.muted, fontSize: 12 }]}>Puoi rivederlo quando vuoi da Impostazioni → Informazioni.</Text> : null}
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  ch: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingHorizontal: 14, height: 52 },
  chN: { width: 28, height: 28, borderRadius: 14, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
  chNT: { fontFamily: F.monoBold, fontSize: 12, color: '#FFB800' },
  chT: { fontFamily: F.bodyBold, fontSize: 15, flex: 1 },
  coach: { marginHorizontal: 12, borderRadius: 24, padding: 18, gap: 10, maxWidth: 440, alignSelf: 'center', width: '94%' },
  tagC: { height: 22, paddingHorizontal: 9, borderRadius: 11, backgroundColor: '#1BA6CF', justifyContent: 'center' },
  tagCT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFFFFF', letterSpacing: 0.6 },
  skipTop: { position: 'absolute', right: 14, height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.9)', justifyContent: 'center' },
  skipTopT: { fontFamily: F.bodyBold, fontSize: 13, color: INK },
  mCard: { borderRadius: 24, padding: 20, gap: 8, alignItems: 'center' },
  mIc: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  head: { height: 40, alignItems: 'center', justifyContent: 'center' },
  pill: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: INK, flexDirection: 'row', alignItems: 'center', gap: 10 },
  led: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#3FD483' },
  pillT: { fontFamily: F.display, fontSize: 15, color: '#FFFFFF' },
  pillS: { fontFamily: F.mono, fontSize: 10.5, color: '#9FB3BF' },
  skip: { position: 'absolute', right: 0, top: 4, height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
  skipT: { fontFamily: F.bodyBold, fontSize: 13 },
  roto: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 10 },
  kick: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1.2, color: '#0B6F8F' },
  h: { fontFamily: F.display, fontSize: 24, textAlign: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48%', flexGrow: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  tileK: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.6 },
  tileN: { fontFamily: F.display, fontSize: 24 },
  apps: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center', width: 3 * 54 + 2 * 14, alignSelf: 'center' },
  app: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, borderWidth: 1, paddingHorizontal: 6, height: 70 },
  key: { flex: 1, alignItems: 'center', gap: 3 },
  keyT: { fontFamily: F.bodyBold, fontSize: 9.5 },
  ball: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#E04A3A', borderWidth: 3, borderColor: '#F7D9D4' },
  av: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: INK, borderRadius: 16, paddingHorizontal: 12, height: 50 },
  avI: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.bodyBold, fontSize: 14, color: '#FFFFFF' },
  seg: { flexDirection: 'row', borderRadius: 24, padding: 4 },
  segB: { flex: 1, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  segT: { fontFamily: F.bodyBold, fontSize: 14 },
  note: { fontFamily: F.body, fontSize: 13, textAlign: 'center' },
  ok: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#3FD483', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  cta: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  ctaT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
});
