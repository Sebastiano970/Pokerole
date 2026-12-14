// Connessione (bozza O1): stato del cloud, cosa aspetta la rete e cosa funziona anche senza.
// Tutto quello che c'è scritto qui è come funziona davvero l'app (sync.ts, rollReport.ts, chat.ts).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ScrollView } from '../../ui/scroll';
import { useCloud, useColors } from '../../state/store';
import { useNav } from '../../state/nav';
import { useRollQueue } from '../../state/rollReport';
import { F } from '../../ui/theme';
import { Capsule } from '../shell/Capsule';
import { useShellMaybe } from '../shell/ShellCtx';

const OK: [string, string][] = [
  ['Squadra e schede', 'PS, Volontà, stati, mosse: salvati sul telefono, partono da soli'],
  ['Allenatore e Zaino', 'anche usare un oggetto fuori dalla lotta'],
  ['Note di campo', 'restano solo sul telefono'],
  ['Dadi nell’app', 'il tiro entra nel registro con l’ora vera quando torna la rete'],
  ['Pokédex e Regole', 'sono già nell’app'],
];
const WAIT: [string, string][] = [
  ['Chat', 'il messaggio non parte: riprova quando torna la rete'],
  ['Lotta e Incontri', 'si fermano finché la rete non torna'],
  ['Cattura e scambi', 'non vanno in coda: servono le risposte in quel momento'],
  ['Avvisi e ricompense', 'arrivano quando torna la rete'],
];
const RULES: [string, string][] = [
  ['Una per scheda.', 'Se cambi la stessa scheda tante volte senza rete parte solo l’ultima versione: meno scritture sul database.'],
  ['Vince questo telefono.', 'Se la stessa scheda è cambiata anche su un altro dispositivo, resta quella fatta qui.'],
  ['Niente si perde.', 'La coda resta sul telefono anche se chiudi l’app o lo spegni.'],
];

export function NetScreen() {
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const sh = useShellMaybe();
  const rolls = useRollQueue();
  const off = !cloud.user;
  const offline = !off && (!cloud.net || cloud.status === 'offline');
  const sending = !off && !offline && cloud.status === 'sync';
  const items: [string, string, string, string][] = [
    ...cloud.pendingList.map((x): [string, string, string, string] => (x.startsWith('Allenatore') ? ['ALL', '#7A4FB5', x, 'Allenatore'] : x.startsWith('Scheda') ? ['PKMN', '#D8402B', x, 'Scheda · solo l’ultima versione'] : ['VIA', '#4D5C67', x, 'Tolto qui, lo tolgo anche dal cloud'])),
    ...rolls.map((r): [string, string, string, string] => {
      const d = r.roll.dice;
      const k = d ? d.filter((x) => x >= 4).length : 0;
      return ['DADI', '#1BA6CF', 'Tiro: ' + (d ? d.join(' · ') + ' → ' + k + (k === 1 ? ' successo' : ' successi') : r.roll.pool + ' dadi al tavolo'), 'Registro tiri · «fatto offline» con l’ora vera'];
    }),
  ];
  const n = items.length;
  const [bg, fg, mark, title, text, led, sub] = off
    ? [c.soft, c.ink, '–', 'Senza account', 'Tutto resta solo su questo telefono. Con un account le schede si salvano anche nel cloud.', '#93A7B2', 'SOLO TELEFONO']
    : offline
      ? ['#F2C81E', '#13202A', '!', 'Sei offline' + (n ? ' · ' + n + (n === 1 ? ' modifica' : ' modifiche') + ' in attesa' : ''), 'Continua pure: salvo tutto sul telefono e lo mando appena torna la rete, anche se chiudi l’app.', '#FF8A78', 'OFFLINE']
      : sending
        ? ['#E0F3FA', '#0B4F66', '↻', 'Invio delle modifiche…', 'Le mando una per volta, appena possibile.', '#FFB800', 'INVIO IN CORSO']
        : cloud.status === 'error'
          ? ['#FFE9E3', '#C2311E', '!', 'Non riesco a salvare', 'Le modifiche sono ancora qui. Riprovo da solo; dalla capsula vedi i dettagli.', '#FF8A78', 'ERRORE']
          : ['#E3F5EA', '#1E7A47', '✓', 'Tutto sincronizzato', 'Ogni modifica parte da sola, una scrittura per scheda.', '#3FD483', 'ONLINE'];

  const back = (
    <Pressable onPress={() => nav.pop()} style={[st.round, { borderColor: c.line, backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel="Indietro">
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M15 6l-6 6 6 6" />
      </Svg>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Capsule title="Connessione" sub={sub} led={led} left={back} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: (sh?.barH ?? 0) + 40, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View style={[st.state, { backgroundColor: bg }]}>
          <View style={st.mark}>
            <Text style={[st.markT, { color: fg }]}>{mark}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[st.stT, { color: fg }]}>{title}</Text>
            <Text style={[st.stS, { color: fg }]}>{text}</Text>
          </View>
        </View>

        {off ? null : (
          <View style={[st.card, { backgroundColor: c.surface }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[st.h, { color: c.muted, flex: 1 }]}>{n ? 'DA MANDARE · ' + n : 'DA MANDARE'}</Text>
              <Text style={[st.hs, { color: c.muted }]}>SALVATA SUL TELEFONO</Text>
            </View>
            {n ? (
              items.slice(0, 12).map(([tag, col, t, s], i) => (
                <View key={i} style={[st.item, { backgroundColor: c.dark ? c.soft : '#F6FAFC' }]}>
                  <View style={[st.tag, { backgroundColor: col }]}>
                    <Text style={st.tagT}>{tag}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.itT, { color: c.ink }]} numberOfLines={1}>
                      {t}
                    </Text>
                    <Text style={[st.itS, { color: c.muted }]} numberOfLines={1}>
                      {s}
                    </Text>
                  </View>
                  <Text style={st.wait}>{sending ? 'INVIO…' : 'IN ATTESA'}</Text>
                </View>
              ))
            ) : (
              <Text style={[st.none, { color: c.muted }]}>Niente in coda: tutto è già sul server.</Text>
            )}
            {n > 12 ? <Text style={[st.none, { color: c.muted }]}>{'e altre ' + (n - 12)}</Text> : null}
          </View>
        )}

        <View style={[st.card, { backgroundColor: c.surface }]}>
          <Text style={[st.h, { color: c.muted }]}>FUNZIONA ANCHE OFFLINE</Text>
          {OK.map(([b, t]) => (
            <View key={b} style={st.li}>
              <Text style={[st.liM, { color: '#2E9E62' }]}>✓</Text>
              <Text style={[st.liT, { color: c.ink }]}>
                <Text style={{ fontFamily: F.bodyBold }}>{b}</Text>
                {' · ' + t}
              </Text>
            </View>
          ))}
        </View>
        <View style={[st.card, { backgroundColor: c.surface }]}>
          <Text style={[st.h, { color: c.muted }]}>ASPETTA LA RETE</Text>
          {WAIT.map(([b, t]) => (
            <View key={b} style={st.li}>
              <Text style={[st.liM, { color: '#C2311E' }]}>✕</Text>
              <Text style={[st.liT, { color: c.ink }]}>
                <Text style={{ fontFamily: F.bodyBold }}>{b}</Text>
                {' · ' + t}
              </Text>
            </View>
          ))}
        </View>
        <View style={[st.card, { backgroundColor: '#13202A' }]}>
          <Text style={[st.h, { color: '#7FE3FF' }]}>REGOLE DELLA CODA</Text>
          {RULES.map(([b, t]) => (
            <Text key={b} style={st.rule}>
              <Text style={{ fontFamily: F.bodyBold, color: '#FFFFFF' }}>{b}</Text>
              {' ' + t}
            </Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  state: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 },
  mark: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  markT: { fontFamily: F.display, fontSize: 16 },
  stT: { fontFamily: F.bodyBold, fontSize: 14.5 },
  stS: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17, opacity: 0.85 },
  card: { borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  h: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  hs: { fontFamily: F.mono, fontSize: 9.5 },
  none: { fontFamily: F.body, fontSize: 13, paddingVertical: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14 },
  tag: { width: 34, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tagT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFFFFF' },
  itT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  itS: { fontFamily: F.body, fontSize: 11.5 },
  wait: { fontFamily: F.monoBold, fontSize: 8.5, color: '#8A6400', width: 62, textAlign: 'right' },
  li: { flexDirection: 'row', gap: 8 },
  liM: { fontFamily: F.bodyBold, fontSize: 13, lineHeight: 18 },
  liT: { flex: 1, fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  rule: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18, color: '#E6F0F4' },
});
