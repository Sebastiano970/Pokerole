// Telefono: le lobby a un tocco dalla barra in basso (pulsante «Lobby»), senza passare dal menu ⋮
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCloud, useSettings, useTrainer } from '../../state/store';
import { useNav } from '../../state/nav';
import { BottomSheet } from '../../ui/overlay';
import { Muted } from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconPlus } from '../../ui/icons';
import { Avatar } from '../trainer/PhotoEditor';
import { CreateLobby, JoinLobby } from './LobbyParts';

/** colore delle lobby: il blu della sfumatura del marchio */
export const LOBBY_COLOR = '#6B7CF0';

export function LobbyQuick({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c, master } = useSettings();
  const cloud = useCloud();
  const nav = useNav();
  const { list, t: cur, select } = useTrainer();
  const [create, setCreate] = useState(false);
  const [join, setJoin] = useState(false);
  // prima si chiude questa finestra, poi si apre la pagina (o l'altra finestra)
  const then = (f: () => void) => {
    onClose();
    setTimeout(f, 260);
  };
  const gmL = cloud.lobbies.filter((l) => l.role === 'gm');
  const playL = cloud.lobbies.filter((l) => l.role !== 'gm');
  return (
    <>
      <BottomSheet visible={visible} onClose={onClose} title="Lobby">
        {!cloud.lobbies.length ? (
          <Muted style={{ marginBottom: 12 }}>
            {master ? 'Crea una lobby per la tua campagna, oppure entra in quella di un altro Master.' : 'Entra nella lobby del tuo Master con il codice che ti ha dato.'}
          </Muted>
        ) : null}
        <View style={{ gap: 8 }}>
          {gmL.map((l) => {
            const n = l.members.filter((m) => m.role !== 'gm').length;
            return (
              <Pressable key={l.id} onPress={() => then(() => nav.push({ name: 'lobby', id: l.id }))} style={[st.row, { backgroundColor: c.soft }]} accessibilityLabel={'Apri il pannello della lobby ' + l.name}>
                <View style={[st.ic, { backgroundColor: LOBBY_COLOR }]}>
                  <Text style={st.icT}>{(l.name.trim()[0] || 'L').toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.n, { color: c.ink }]} numberOfLines={1}>{l.name}</Text>
                  <Text style={[st.s, { color: c.muted }]} numberOfLines={1}>{'Narri tu · ' + (n === 1 ? '1 giocatore' : n + ' giocatori') + ' · codice ' + l.code}</Text>
                </View>
              </Pressable>
            );
          })}
          {playL.map((l) => {
            const tr = list.find((x) => x.lobby === l.id);
            const gm = l.members.find((m) => m.role === 'gm')?.name || '—';
            const here = !!tr && tr.id === cur.id;
            return (
              <Pressable
                key={l.id}
                onPress={() =>
                  then(() => {
                    if (tr) select(tr.id);
                    nav.push({ name: 'plobby', id: l.id });
                  })
                }
                style={[st.row, { backgroundColor: c.soft }]}
                accessibilityLabel={'Lobby ' + l.name + (tr ? ': gioca con ' + (tr.name || 'il tuo allenatore') : '')}
              >
                <View>
                  <Avatar photo={tr?.photo} avatar={tr?.avatar} size={44} />
                  <View style={[st.dot, { backgroundColor: LOBBY_COLOR, borderColor: c.soft }]}>
                    <Text style={st.dotT}>{(l.name.trim()[0] || 'L').toUpperCase()}</Text>
                  </View>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.n, { color: c.ink }]} numberOfLines={1}>{l.name}</Text>
                  <Text style={[st.s, { color: c.muted }]} numberOfLines={1}>{(tr ? (tr.name || 'Senza nome') + (here ? ' (in gioco)' : '') : 'Nessun allenatore') + ' · Master: ' + gm}</Text>
                </View>
              </Pressable>
            );
          })}
          <View style={st.acts}>
            {master ? (
              <Pressable onPress={() => then(() => setCreate(true))} style={[st.act, { borderColor: c.line }]} accessibilityRole="button">
                <IconPlus color={c.ink} size={16} />
                <Text style={[st.actT, { color: c.ink }]}>Crea una lobby</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => then(() => setJoin(true))} style={[st.act, { borderColor: c.line }]} accessibilityRole="button">
              <Text style={[st.actT, { color: c.ink }]}># Entra con un codice</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>
      <CreateLobby visible={create} onClose={() => setCreate(false)} onCreated={(l) => nav.push({ name: 'lobby', id: l.id })} />
      <JoinLobby visible={join} onClose={() => setJoin(false)} />
    </>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, padding: 12 },
  ic: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  icT: { color: '#fff', fontFamily: F.display, fontSize: 20 },
  n: { fontFamily: F.bodyBold, fontSize: 16 },
  s: { fontFamily: F.body, fontSize: 13 },
  dot: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dotT: { color: '#fff', fontFamily: F.bodyBold, fontSize: 11 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, height: 42 },
  actT: { fontFamily: F.bodyBold, fontSize: 14 },
});
