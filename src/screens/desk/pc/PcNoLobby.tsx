// PC · giocatore senza lobby: pagine pensate per lo schermo largo (non la versione del telefono allargata).
// Lobby: a sinistra cosa serve e come si entra, a destra il modulo Entra / Crea (lo stesso del telefono, senza «indietro»).
// Incontri: la pagina vuota spiega da dove arrivano le lotte e porta alla Lobby.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useColors } from '../../../state/store';
import { useShellMaybe } from '../../shell/ShellCtx';
import { HideBackCtx } from '../../shell/Capsule';
import { Body } from '../../shell/AppFrame';
import { F } from '../../../ui/theme';
import { Lab, P, PcCard, pc } from './pcTheme';

const STEPS: [string, string][] = [
  ['Chiedi il codice al Master', 'Sono tre lettere e quattro cifre, per esempio NOT-27C6.'],
  ['Inseriscilo qui accanto', 'Vedi subito il nome della lobby e chi la guida.'],
  ['Aspetta che ti faccia entrare', 'Se la lobby è libera entri subito, altrimenti il Master ti accetta.'],
];

const STEPS_GM: [string, string][] = [
  ['Crea la lobby qui accanto', 'Scegli il nome della campagna e quanti giocatori può avere.'],
  ['Dai il codice ai giocatori', 'Lo trovi nella Lobby, sotto «Codice»: tre lettere e quattro cifre.'],
  ['Accetta chi entra', 'Puoi chiudere la lobby ai nuovi o approvare uno per uno.'],
];

function Steps({ gm }: { gm?: boolean }) {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      {(gm ? STEPS_GM : STEPS).map(([t, s], i) => (
        <View key={t} style={st.step}>
          <View style={[st.num, { backgroundColor: c.dark ? '#FFFFFF' : P.ink }]}>
            <Text style={[st.numT, { color: c.dark ? P.ink : '#FFFFFF' }]}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[st.stepT, { color: c.ink }]}>{t}</Text>
            <Text style={[st.stepS, { color: c.muted }]}>{s}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** il codice d'esempio, come appare al Master */
function CodeMock() {
  return (
    <View style={st.mock}>
      <Text style={st.mockK}>CODICE DELLA LOBBY</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {'NOT'.split('').map((ch, i) => (
          <View key={'a' + i} style={st.cell}>
            <Text style={st.cellT}>{ch}</Text>
          </View>
        ))}
        <Text style={st.dash}>–</Text>
        {'27C6'.split('').map((ch, i) => (
          <View key={'b' + i} style={st.cell}>
            <Text style={st.cellT}>{ch}</Text>
          </View>
        ))}
      </View>
      <Text style={st.mockS}>Il Master lo trova nella sua Lobby, sotto «Codice».</Text>
    </View>
  );
}

export function PcNoLobby({ master }: { master?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  return (
    <View style={pc.page}>
      <PcCard style={{ flex: 1, minWidth: 0, padding: 28, gap: 22, justifyContent: 'center' }}>
        <Lab>LOBBY · GIOCA CON IL TUO GRUPPO</Lab>
        <Text style={[st.h, { color: c.ink }]}>{!cloud.user ? 'Accedi per giocare in gruppo' : master ? 'Crea la lobby della tua campagna' : 'Entra nella lobby del tuo Master'}</Text>
        <Text style={[st.p, { color: c.muted }]}>
          {master
            ? 'La lobby è il tavolo del gruppo: chat, lotte guidate, avvisi, ricompense e tiri. Vedi le schede dei giocatori mentre sono dentro e le modifiche arrivano subito a loro.'
            : 'Nella lobby trovi la chat del gruppo, le lotte guidate dal Master, gli scambi di Pokémon e le tessere degli altri giocatori. Le tue schede restano sempre tue: il Master le vede solo mentre sei nella lobby.'}
        </Text>
        <CodeMock />
        <Steps gm={master} />
      </PcCard>
      <View style={[st.form, { backgroundColor: c.bg, borderColor: c.line }]}>
        {/* il modulo del telefono, senza la freccia «indietro» (sul PC si cambia pagina dal binario) */}
        <HideBackCtx.Provider value>
          <Body id="lobby" />
        </HideBackCtx.Provider>
      </View>
    </View>
  );
}

export function PcNoLobbyEnc() {
  const c = useColors();
  const sh = useShellMaybe();
  return (
    <View style={[pc.page, { alignItems: 'center', justifyContent: 'center' }]}>
      <PcCard style={{ width: 620, maxWidth: '100%', padding: 32, gap: 18, alignItems: 'flex-start' }}>
        <View style={[st.icon, { backgroundColor: c.dark ? '#1E3A2C' : '#E3F6EA' }]}>
          <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke="#2E9E62" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2" />
          </Svg>
        </View>
        <Lab>INCONTRI · NESSUNA LOBBY</Lab>
        <Text style={[st.h, { color: c.ink }]}>Le lotte arrivano dal Master</Text>
        <Text style={[st.p, { color: c.muted }]}>
          Quando il Master apre una lotta nella tua lobby, qui vedi gli avversari, l'ordine dei turni e il tuo Pokémon in campo: scegli la mossa, tiri i dadi, catturi o cambi Pokémon. Prima però devi
          entrare nella sua lobby.
        </Text>
        <Steps />
        <Pressable
          onPress={() => sh?.open('lobby')}
          style={(ps) => [st.go, { backgroundColor: c.dark ? '#FFFFFF' : P.ink, opacity: (ps as { hovered?: boolean }).hovered ? 0.88 : 1 }]}
          accessibilityRole="button"
        >
          <Text style={[st.goT, { color: c.dark ? P.ink : '#FFFFFF' }]}>Vai alla Lobby ›</Text>
        </Pressable>
      </PcCard>
    </View>
  );
}

const st = StyleSheet.create({
  h: { fontFamily: F.display, fontSize: 30, lineHeight: 36 },
  p: { fontFamily: F.body, fontSize: 15, lineHeight: 22, maxWidth: 620 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  numT: { fontFamily: F.bodyBold, fontSize: 13 },
  stepT: { fontFamily: F.bodyBold, fontSize: 15 },
  stepS: { fontFamily: F.body, fontSize: 13, marginTop: 2 },
  mock: { alignSelf: 'flex-start', backgroundColor: P.ink, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 18, gap: 10 },
  mockK: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.2, color: '#9FB3BF' },
  mockS: { fontFamily: F.body, fontSize: 12, color: '#9FB3BF' },
  cell: { width: 38, height: 46, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  cellT: { fontFamily: F.monoBold, fontSize: 22, color: '#FFFFFF' },
  dash: { fontFamily: F.monoBold, fontSize: 22, color: '#9FB3BF', marginHorizontal: 2 },
  form: { width: 520, borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  icon: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  go: { height: 46, paddingHorizontal: 22, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  goT: { fontFamily: F.bodyBold, fontSize: 15 },
});
