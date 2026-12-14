// PC · pagine del Master (bozze PC1–PC5): stessa logica del telefono, impaginata a colonne.
// Sessione (PC1): Plancia a sinistra, lotta e richieste al centro, registro tiri / chat / appunti a destra.
// Incontri (PC2): il generatore a tutta larghezza. Tavolo (PC3), Avvisi (PC4), NPC (PC5).
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../../state/store';
import { useMasterLobby } from '../../../state/lobbyRows';
import { Incontri } from '../../master/Incontri';
import { Tavolo } from '../../master/Tavolo';
import { NpcApp } from '../../master/Npc';
import { NoticesScreen } from '../../lobby/NoticesScreen';
import { F } from '../../../ui/theme';
import { pc, TutTarget } from './pcTheme';

function Col({ children, w, flex }: { children: React.ReactNode; w?: number; flex?: boolean }) {
  const c = useColors();
  return <View style={[st.col, { backgroundColor: c.surface }, w ? { width: w } : null, flex ? { flex: 1, minWidth: 0 } : null]}>{children}</View>;
}

export function PcEncPrep() {
  return (
    <View style={pc.page}>
      <TutTarget id="enc-prep" style={{ flex: 1 }}>
        <Col flex>
          <Incontri view="prep" />
        </Col>
      </TutTarget>
    </View>
  );
}

export function PcTable() {
  return (
    <TutTarget id="tav-main" style={{ flex: 1 }}>
      <Tavolo embedded />
    </TutTarget>
  );
}

export function PcNotices() {
  const c = useColors();
  const [lobby] = useMasterLobby();
  return lobby ? (
    <TutTarget id="avv" style={{ flex: 1 }}>
      <NoticesScreen id={lobby.id} embedded />
    </TutTarget>
  ) : <Text style={{ margin: 20, color: c.muted }}>Crea una lobby dall’app Lobby.</Text>;
}

export function PcNpc() {
  return <NpcApp embedded />;
}

const st = StyleSheet.create({
  col: { borderRadius: 20, overflow: 'hidden', minHeight: 0 },
  tabs: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 22 },
  tab: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabT: { fontFamily: F.bodyBold, fontSize: 13 },
  qn: { minHeight: 120, borderRadius: 16, padding: 14, fontFamily: F.body, fontSize: 14, lineHeight: 20, textAlignVertical: 'top' },
  btn: { height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 13.5, color: '#FFFFFF' },
  nt: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18 },
});
