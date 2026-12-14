// Incontro casuale: come è finito? Catturato (passa all'allenatore), scappato o sconfitto (la scheda se ne va)
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RANKS, TYPE_IT } from '../../core/constants';
import { CaptureAnim } from '../../ui/fx/CaptureAnim';
import { TITEM_IMG } from '../../data/trainerItemImages';
import { useColors, useMySheets, useSheetActions } from '../../state/store';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import type { Sheet } from '../../core/types';
import { teamCount } from '../../core/rules';
import { Press } from '../../ui/kit';
import { PokeBall } from '../../ui/icons';
import { F } from '../../ui/theme';

export function EncounterBar({ s }: { s: Sheet }) {
  const c = useColors();
  const mine = useMySheets();
  const { updateSheet, deleteSheet } = useSheetActions();
  const nav = useNav();
  const ov = useOverlay();
  const who = s.name || s.species || 'Il Pokémon';

  const [scene, setScene] = useState<string | null>(null);
  const caught = () => setScene(teamCount(mine) < 6 ? 'Va in squadra (posto ' + (teamCount(mine) + 1) + ')' : 'Va nel Box');
  const finish = () => {
    const team = teamCount(mine) < 6;
    setScene(null);
    updateSheet(s.id, (x) => {
      x.wild = false;
      x.team = team;
    });
  };
  const gone = (how: 'fled' | 'ko') =>
    ov.confirm(
      how === 'fled' ? who + ' è scappato?' : who + ' è stato sconfitto?',
      'L\'incontro finisce e la sua scheda viene cancellata.',
      how === 'fled' ? 'È scappato' : 'È stato sconfitto',
      () => {
        nav.pop();
        setTimeout(() => deleteSheet(s.id), 360);
        ov.toast(how === 'fled' ? who + ' è scappato.' : who + ' è stato sconfitto.');
      },
      how === 'ko',
    );

  return (
    <View style={[st.box, { backgroundColor: c.soft }]}>
      <Text style={[st.t, { color: c.ink }]}>Incontro casuale</Text>
      <Text style={[st.s, { color: c.muted }]}>Com'è finita?</Text>
      <View style={st.row}>
        <Press onPress={caught} style={[st.b, { backgroundColor: c.ink }]} accessibilityLabel={'Catturato: ' + who + ' passa ai tuoi Pokémon'}>
          <PokeBall size={18} />
          <Text style={[st.bt, { color: c.bg }]}>Catturato</Text>
        </Press>
        <Press onPress={() => gone('fled')} style={[st.b, { backgroundColor: c.surface }]} accessibilityLabel="Scappato">
          <Text style={[st.bt, { color: c.ink }]}>Scappato</Text>
        </Press>
        <Press onPress={() => gone('ko')} style={[st.b, { backgroundColor: c.dangerSoft }]} accessibilityLabel="Sconfitto">
          <Text style={[st.bt, { color: c.danger }]}>Sconfitto</Text>
        </Press>
      </View>
      {/* bozza V3: la sfera cade, tre scossoni, «Preso!» */}
      <CaptureAnim
        phase={scene != null ? 'ok' : null}
        info={{
          ball: 'Poké Ball',
          ballImg: TITEM_IMG['poke-ball'],
          sk: s.sk,
          name: who,
          sub: [RANKS[s.rank]?.toUpperCase(), ...s.types.map((x) => (TYPE_IT[x] ?? x).toUpperCase()), (scene || '').toUpperCase()].filter(Boolean).join(' · '),
        }}
        onClose={finish}
      />
    </View>
  );
}

const st = StyleSheet.create({
  box: { borderRadius: 24, padding: 16, marginBottom: 18 },
  t: { fontFamily: F.display, fontSize: 18 },
  s: { fontFamily: F.body, fontSize: 14, marginTop: 2, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 8 },
  b: { flex: 1, height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  bt: { fontFamily: F.bodyBold, fontSize: 15 },
});
