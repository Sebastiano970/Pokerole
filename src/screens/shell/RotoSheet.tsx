// Roto: consiglio sull'app in cui sei e stato del dispositivo, nel riquadro CRT azzurro (RotoSay)
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useColors, useMySheets, useScocca } from '../../state/store';
import { useNotes } from '../../state/notes';
import { BottomSheet } from '../../ui/overlay';
import { F, SHELL } from '../../ui/theme';
import { Roto } from '../../ui/Roto';
import { statusText } from '../home/CloudSection';
import { useSysState } from './Capsule';
import { openSys } from '../../state/sysBus';
import type { AppId } from './apps';

const TIPS: Record<AppId | 'hub', string> = {
  hub: 'Tocca una tessera per aprire un’app. Con Recenti torni dove eri, con il tasto Hub torni qui da ovunque.',
  team: 'Tieni premuta una miniatura per spostarla. Fino a 6 Pokémon in squadra: gli altri restano nel Box.',
  box: 'Qui ci sono i Pokémon che non porti in squadra. Dalla scheda puoi rimetterli in squadra.',
  dex: 'Cerca per nome o per numero. Toccando una voce vedi mosse, abilità ed evoluzioni.',
  enc: 'Con «Genera» crei i selvatici del bioma; con «Turni» tiri l’Iniziativa e segui chi agisce.',
  trainer: 'Qui c’è la scheda dell’allenatore: PS, Volontà, statistiche e la foto del personaggio.',
  bag: 'Tasca piccola per quello che si usa in lotta, tasca grande per tutto il resto.',
  lobby: 'Entra nella lobby del tuo Master con il codice che ti ha dato: vedrà il tuo allenatore e i tuoi Pokémon.',
  rules: 'Scrivi una parola: cerco insieme regole, mosse e abilità, anche in inglese.',
  notes: 'Gli appunti veloci scritti da Strumenti arrivano qui, con data e ora.',
  plancia: 'La tua console da Master: apri la sessione, guarda come sta il gruppo e manda annunci e ricompense.',
  npc: 'I personaggi della tua storia: decidi tu cosa scoprono i giocatori, a tutti o solo ad alcuni.',
  tavolo: 'PS e stati di tutti i Pokémon del gruppo: le modifiche arrivano subito alle schede, senza avvisi.',
  ann: 'Da qui mandi alla lobby annunci, ricompense e richieste di tiro; nel registro dici tu com’è andato ogni tiro.',
  settings: 'Qui scegli tema, animazioni, tiri, suoni e vibrazione. In «Dati e spazio» vedi quanto occupa l’app sul telefono.',
};

/** riquadro CRT di Roto: azzurro, righe, vignetta, cursore che lampeggia, etichetta ROTO rossa */
export function RotoSay({ text, tag = 'ROTO' }: { text: string; tag?: string }) {
  const [on2, setOn2] = useState(true);
  const sc = useScocca();
  const on = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    on.setValue(0);
    Animated.timing(on, { toValue: 1, duration: 550, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
    const b = setInterval(() => setOn2((v) => !v), 500);
    return () => clearInterval(b);
  }, [text, on]);
  return (
    <Animated.View
      style={[
        st.crt,
        {
          transform: [{ scaleX: on.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.02, 1, 1] }) }, { scaleY: on.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [0.01, 0.02, 1.04, 1] }) }],
        },
      ]}
    >
      <LinearGradient colors={['#1BA6CF', '#13809F']} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
        <Svg width={600} height={240}>
          <Path d={Array.from({ length: 80 }, (_, i) => `M0 ${i * 3 + 0.5}H600`).join(' ')} stroke="rgba(0,0,0,0.16)" strokeWidth={1} />
        </Svg>
      </View>
      <View style={[st.tag, { backgroundColor: sc.main }]}>
        <Text style={st.tagT}>{tag}</Text>
      </View>
      <Text style={st.say}>
        {text}
        <Text style={{ opacity: on2 ? 1 : 0 }}> ▌</Text>
      </Text>
    </Animated.View>
  );
}

export function RotoSheet({ visible, onClose, app }: { visible: boolean; onClose: () => void; app: AppId | null }) {
  const c = useColors();
  const cloud = useCloud();
  const sheets = useMySheets();
  const { notes } = useNotes();
  const sys = useSysState();
  const rows: [string, string][] = [
    ['Cloud', cloud.user ? statusText(cloud.status, cloud.last, cloud.error, cloud.live) : 'Senza account: tutto resta su questo telefono'],
    ['Lobby', cloud.lobbies.length ? cloud.lobbies.map((l) => l.name).join(', ') : 'Nessuna'],
    ['Schede', sheets.length + (sheets.length === 1 ? ' Pokémon' : ' Pokémon') + ' · ' + sheets.filter((s) => s.team).length + ' in squadra'],
    ['Note di campo', notes.length + (notes.length === 1 ? ' appunto' : ' appunti')],
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Roto">
      <View style={st.top}>
        <Roto size={86} mood={cloud.user && cloud.status === 'offline' ? 'sleep' : cloud.status === 'error' ? 'warning' : 'curious'} />
        <View style={{ flex: 1 }}>
          <RotoSay text={TIPS[app ?? 'hub']} />
        </View>
      </View>
      <View style={[st.box, { backgroundColor: c.soft }]}>
        {rows.map(([k, v]) => (
          <View key={k} style={[st.row, { borderBottomColor: c.line }]}>
            <Text style={[st.k, { color: c.muted }]}>{k.toUpperCase()}</Text>
            <Text style={[st.v, { color: c.ink }]}>{v}</Text>
          </View>
        ))}
      </View>
      {sys ? (
        <Pressable
          onPress={() => {
            onClose();
            setTimeout(() => openSys(sys.kind), 420);
          }}
          style={[st.more, { backgroundColor: c.ink }]}
          accessibilityRole="button"
        >
          <Text style={[st.moreT, { color: c.bg }]}>{sys.kind === 'offline' ? 'Cosa è in attesa' : sys.kind === 'error' ? 'Vedi l’errore' : sys.kind === 'maintenance' ? 'Quanto manca' : 'Aggiorna l’app'}</Text>
        </Pressable>
      ) : null}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  crt: { borderRadius: 18, padding: 14, paddingTop: 26, overflow: 'hidden', minHeight: 90 },
  tag: { position: 'absolute', left: 12, top: 8, backgroundColor: SHELL.red, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  tagT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFFFFF', letterSpacing: 1 },
  say: { position: 'relative', zIndex: 1, fontFamily: F.body, fontSize: 14, lineHeight: 20, color: '#FFFFFF', textShadowColor: 'rgba(160,235,255,0.55)', textShadowRadius: 6 },
  more: { marginTop: 12, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  moreT: { fontFamily: F.bodyBold, fontSize: 15 },
  box: { borderRadius: 20, paddingHorizontal: 14 },
  row: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  k: { fontFamily: F.mono, fontSize: 10 },
  v: { fontFamily: F.body, fontSize: 14 },
});
