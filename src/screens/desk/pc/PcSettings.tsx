// PC · Impostazioni (bozze PCG10 giocatore e PC10 Master): le stesse sezioni del telefono in tre colonne,
// più il tutorial, la connessione e le scorciatoie da tastiera.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCloud, useColors } from '../../../state/store';
import { useRollQueue } from '../../../state/rollReport';
import SettingsScreen from '../../settings/SettingsScreen';
import { openNews } from '../../News';
import { F } from '../../../ui/theme';
import { P, TutTarget } from './pcTheme';

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[st.box, { backgroundColor: c.surface }]}>
      <Text style={[st.h, { color: c.ink }]}>{title}</Text>
      {children}
    </View>
  );
}

export function PcSettings({ master }: { master: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const queue = useRollQueue();
  const keys: [string, string][] = master
    ? [
        ['1–9', 'Apri un’app del binario'],
        ['A', 'Avvisi'],
        ['/', 'Cerca nella pagina'],
        ['Esc', 'Chiudi o torna indietro'],
      ]
    : [
        ['1–9', 'Apri un’app del binario'],
        ['D', 'Dadi'],
        ['N', 'Appunto veloce'],
        ['/', 'Cerca nella pagina'],
        ['Esc', 'Chiudi o torna indietro'],
      ];
  const online = !!cloud.user && cloud.live;
  const extras = {
    tut: (
      <Pressable onPress={openNews} style={st.tut} accessibilityRole="button">
        <View style={st.roto}>
          <Text style={st.rotoT}>ROTO</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.tutT}>Rivedi il tutorial</Text>
          <Text style={st.tutS}>Il giro delle novità, saltabile in ogni momento.</Text>
        </View>
        <Text style={st.tutT}>›</Text>
      </Pressable>
    ),
    net: (
      <Box title="Connessione">
        <View style={[st.state, { backgroundColor: online ? '#E3F5EA' : c.bg }]}>
          <Text style={[st.stateT, { color: online ? '#1E7A47' : c.ink }]}>{!cloud.user ? 'Senza account' : online ? 'Online · tutto salvato' : 'Non in linea'}</Text>
          <Text style={[st.stateS, { color: online ? '#1E7A47' : c.muted }]}>{!cloud.user ? 'Le schede restano su questo computer.' : 'Ogni modifica parte solo quando cambia qualcosa.'}</Text>
        </View>
        <Text style={[st.mono, { color: c.muted }]}>{queue.length ? queue.length + (queue.length === 1 ? ' TIRO IN CODA' : ' TIRI IN CODA') : 'NIENTE IN CODA'}</Text>
        <Text style={[st.s, { color: c.muted }]}>
          {master ? 'Se usi insieme PC e telefono, vale il PC: le modifiche fatte qui vincono.' : 'Senza rete si gioca lo stesso: scheda, note, dadi nell’app, Pokédex e oggetti funzionano; i tiri da mandare al Master partono quando torna la linea.'}
        </Text>
      </Box>
    ),
    keys: (
      <Box title="Scorciatoie">
        {keys.map(([k, t]) => (
          <View key={k} style={st.key}>
            <View style={[st.kbd, { backgroundColor: c.bg }]}>
              <Text style={[st.kbdT, { color: c.ink }]}>{k}</Text>
            </View>
            <Text style={[st.s, { color: c.ink }]}>{t}</Text>
          </View>
        ))}
      </Box>
    ),
  };
  return (
    <SettingsScreen
      root
      extras={extras}
      wrap={(k, n) => (k === 'tiri' || k === 'net' || k === 'suoni' ? <TutTarget id={'set-' + k}>{n}</TutTarget> : n)}
      cols={[
        ['prof', 'tut', 'aspetto', 'movimento'],
        ['tiri', 'suoni', 'lobby'],
        ['net', 'keys', 'dati', 'info', 'account'],
      ]}
    />
  );
}

const st = StyleSheet.create({
  box: { borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18, gap: 8 },
  h: { fontFamily: F.display, fontSize: 18, marginBottom: 2 },
  tut: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 22, backgroundColor: '#FFF3D1' },
  roto: { height: 24, paddingHorizontal: 9, borderTopLeftRadius: 6, borderTopRightRadius: 12, borderBottomRightRadius: 12, borderBottomLeftRadius: 3, backgroundColor: P.cyan, justifyContent: 'center' },
  rotoT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFFFFF' },
  tutT: { fontFamily: F.bodyBold, fontSize: 14.5, color: P.ink },
  tutS: { fontFamily: F.body, fontSize: 12, color: P.muted },
  state: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  stateT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  stateS: { fontFamily: F.body, fontSize: 12 },
  mono: { fontFamily: F.mono, fontSize: 10 },
  s: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18, flex: 1 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2 },
  kbd: { minWidth: 44, height: 26, paddingHorizontal: 8, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  kbdT: { fontFamily: F.monoBold, fontSize: 11 },
});
