// Lobby nel menu ⋮: elenco delle tue lobby, crea (Master), entra con un codice, esci / chiudi
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useCloud, useSettings, useTrainer } from '../../state/store';
import type { Lobby } from '../../state/cloud';
import { useNav } from '../../state/nav';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Btn, Muted } from '../../ui/kit';
import { F } from '../../ui/theme';
import { Avatar } from '../trainer/PhotoEditor';
import { CreatePanel, JoinPanel, RequestRows } from './LobbyEntry';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** copia negli appunti dove si può (nel browser); altrimenti false */
async function copy(text: string): Promise<boolean> {
  const nav = (globalThis as { navigator?: { clipboard?: { writeText: (t: string) => Promise<void> } } }).navigator;
  if (!nav?.clipboard) return false;
  try {
    await nav.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** il codice d'invito, grande, con Copia e (per il Master) Nuovo codice */
export function LobbyCode({ lobby }: { lobby: Lobby }) {
  const { c } = useSettings();
  const cloud = useCloud();
  const ov = useOverlay();
  return (
    <View style={[st.code, { backgroundColor: c.dark ? '#24232B' : '#1B1A20' }]}>
      <View style={{ flex: 1 }}>
        <Text style={[st.codeL, { color: '#C9CBD3' }]}>Codice d'invito</Text>
        <Text style={[st.codeT, { color: '#FFFFFF' }]} selectable>{lobby.code}</Text>
      </View>
      <Btn
        small
        label="Copia"
        style={{ backgroundColor: c.dark ? 'rgba(255,255,255,0.14)' : '#FFFFFF' }}
        onPress={async () => ov.toast((await copy(lobby.code)) ? 'Codice copiato' : 'Tieni premuto il codice per copiarlo')}
      />
      {lobby.role === 'gm' ? (
        <Btn
          small
          label="Nuovo codice"
          style={{ backgroundColor: c.dark ? 'rgba(255,255,255,0.14)' : '#FFFFFF' }}
          onPress={() =>
            ov.confirm('Generare un codice nuovo?', 'Quello vecchio smette di funzionare: serve se è finito in mano sbagliata. Chi è già nella lobby resta dentro.', 'Nuovo codice', () =>
              cloud.newCode(lobby.id).then(
                (k) => ov.toast('Nuovo codice: ' + k),
                (e) => ov.toast(msg(e)),
              ),
            )
          }
        />
      ) : null}
    </View>
  );
}

/** scelta dell'allenatore da portare */
export function TrainerChips({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const { c } = useSettings();
  const { list } = useTrainer();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {list.map((t) => {
        const on = t.id === value;
        return (
          <Pressable
            key={t.id}
            onPress={() => onChange(t.id)}
            style={[st.chip, { backgroundColor: on ? c.ink : c.soft, borderColor: on ? c.ink : c.line }]}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
          >
            <Avatar photo={t.photo} avatar={t.avatar} size={28} />
            <Text style={[st.chipT, { color: on ? c.bg : c.ink }]} numberOfLines={1}>{t.name || 'Senza nome'}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Master: il suo personaggio è nascosto ai giocatori finché non sceglie di mostrarlo
 * (nome e foto nella pagina della lobby, per presentarlo). «Nessuno» lo nasconde di nuovo.
 */
export function GmShowcase({ lobby }: { lobby: Lobby }) {
  const { c } = useSettings();
  const cloud = useCloud();
  const ov = useOverlay();
  const { list } = useTrainer();
  const shown = list.find((t) => t.lobby === lobby.id);
  return (
    <View style={[st.show, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Text style={[st.h, { color: c.ink }]}>Mostra un personaggio</Text>
      <Muted style={{ marginTop: 4, marginBottom: 10 }}>
        {shown
          ? 'I giocatori vedono «' + (shown.name || 'Senza nome') + '» (nome e foto) nella pagina della lobby. Le sue schede restano private.'
          : 'Nessun personaggio visibile. Scegline uno per presentarlo ai giocatori: vedranno il nome e la foto.'}
      </Muted>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Pressable
          onPress={() => {
            if (!shown) return;
            cloud.bringTrainer(lobby.id, null);
            ov.toast('Personaggio nascosto ai giocatori');
          }}
          style={[st.chip, { paddingLeft: 14, backgroundColor: !shown ? c.ink : c.soft, borderColor: !shown ? c.ink : c.line }]}
          accessibilityRole="radio"
          accessibilityState={{ checked: !shown }}
        >
          <Text style={[st.chipT, { color: !shown ? c.bg : c.ink }]}>Nessuno</Text>
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <TrainerChips
            value={shown?.id ?? null}
            onChange={(tid) => {
              cloud.bringTrainer(lobby.id, tid);
              ov.toast('Ora i giocatori vedono ' + (list.find((t) => t.id === tid)?.name || 'questo personaggio'));
            }}
          />
        </View>
      </View>
    </View>
  );
}

/** entra con il codice (foglio, su PC e nel menu) */
export function JoinLobby({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const nav = useNav();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Entra in una lobby">
      <JoinPanel
        onDone={(l) => {
          onClose();
          if (l.id) nav.push({ name: 'plobby', id: l.id });
        }}
      />
    </BottomSheet>
  );
}

/** crea una lobby (Master; foglio, su PC e nel menu) */
export function CreateLobby({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (l: Lobby) => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Crea una lobby">
      <CreatePanel
        onOpen={(l) => {
          onClose();
          onCreated(l);
        }}
      />
    </BottomSheet>
  );
}

/** sezione «Lobby» nel menu */
export function LobbySection({ onJoin, onCreate, close }: { onJoin: () => void; onCreate: () => void; close: () => void }) {
  const { c, master } = useSettings();
  const cloud = useCloud();
  const nav = useNav();
  const ov = useOverlay();
  const { list } = useTrainer();
  const [pick, setPick] = useState<Lobby | null>(null);
  if (!cloud.user) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={[st.h, { color: c.ink }]}>Lobby</Text>
      {!cloud.lobbyReady ? (
        <Muted>Le lobby non sono ancora attive sul database: va eseguito il file lobby.sql su Supabase.</Muted>
      ) : (
        <>
          {!cloud.lobbies.length ? <Muted>{master ? 'Crea una lobby per la tua campagna, oppure entra in quella di un altro Master.' : 'Entra nella lobby del tuo Master con il codice che ti ha dato.'}</Muted> : null}
          {cloud.lobbies.map((l) => {
            const gm = l.role === 'gm';
            const mine = list.filter((t) => t.lobby === l.id);
            const players = l.members.filter((m) => m.role !== 'gm').length;
            return (
              <View key={l.id} style={[st.lobby, { backgroundColor: c.soft }]}>
                <View style={st.lHead}>
                  <Text style={[st.lName, { color: c.ink }]} numberOfLines={1}>{l.name}</Text>
                  <View style={[st.badge, { backgroundColor: gm ? c.ink : c.surface }]}>
                    <Text style={[st.badgeT, { color: gm ? c.bg : c.ink }]}>{gm ? 'Master' : 'Giocatore'}</Text>
                  </View>
                </View>
                <Text style={[st.lSub, { color: c.muted }]}>
                  {gm
                    ? 'Codice ' + l.code + ' · ' + (players === 1 ? '1 giocatore' : players + ' giocatori')
                    : 'Porti: ' + (mine.length ? mine.map((t) => t.name || 'Senza nome').join(', ') : 'nessun allenatore') + ' · Master: ' + (l.members.find((m) => m.role === 'gm')?.name || '—')}
                </Text>
                <View style={st.acts}>
                  {gm ? (
                    <>
                      <Btn
                        small
                        kind="primary"
                        label="Apri il pannello"
                        onPress={() => {
                          close();
                          nav.push({ name: 'lobby', id: l.id });
                        }}
                      />
                      <Btn
                        small
                        kind="danger"
                        label="Chiudi la lobby"
                        onPress={() =>
                          ov.confirm('Chiudere «' + l.name + '»?', 'Tutti i giocatori escono e i loro allenatori tornano privati. Il codice smette di funzionare. Le schede non vengono cancellate.', 'Chiudi la lobby', () =>
                            cloud.closeLobby(l.id).then(
                              () => ov.toast('Lobby chiusa'),
                              (e) => ov.toast(msg(e)),
                            ),
                          )
                        }
                      />
                    </>
                  ) : (
                    <>
                      <Btn
                        small
                        kind="primary"
                        label="Apri"
                        onPress={() => {
                          close();
                          nav.push({ name: 'plobby', id: l.id });
                        }}
                      />
                      <Btn small label="Cambia allenatore" style={{ backgroundColor: c.surface }} onPress={() => setPick(l)} />
                      <Btn
                        small
                        kind="danger"
                        label="Esci dalla lobby"
                        onPress={() =>
                          ov.confirm('Uscire da «' + l.name + '»?', 'Il Master non vedrà più i tuoi allenatori e i tuoi Pokémon. Le schede restano tue. Per rientrare servirà di nuovo il codice.', 'Esci', () =>
                            cloud.leaveLobby(l.id).then(
                              () => ov.toast('Sei uscito dalla lobby'),
                              (e) => ov.toast(msg(e)),
                            ),
                          )
                        }
                      />
                    </>
                  )}
                </View>
                {pick?.id === l.id ? (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    <Muted>Quale allenatore porti in questa lobby?</Muted>
                    <TrainerChips
                      value={mine[0]?.id ?? null}
                      onChange={(id) => {
                        cloud.bringTrainer(l.id, id);
                        setPick(null);
                        ov.toast('Allenatore cambiato');
                      }}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
          <RequestRows />
          <View style={st.acts}>
            <Btn small label="Entra con un codice" style={{ backgroundColor: c.soft }} onPress={onJoin} />
            {master ? <Btn small label="Crea una lobby" style={{ backgroundColor: c.soft }} onPress={onCreate} /> : null}
          </View>
        </>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  h: { fontFamily: F.display, fontSize: 18 },
  show: { borderWidth: 0, borderRadius: 26, padding: 16, marginTop: 14 },
  code: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 28, paddingVertical: 16, paddingLeft: 20, paddingRight: 14, flexWrap: 'wrap' },
  codeL: { fontFamily: F.bodySemi, fontSize: 12 },
  codeT: { fontFamily: F.display, fontSize: 28, letterSpacing: 3 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 0, borderRadius: 999, paddingLeft: 5, paddingRight: 14, height: 40, maxWidth: 200 },
  chipT: { fontFamily: F.bodyBold, fontSize: 14, flexShrink: 1 },
  err: { color: '#d0453a', fontFamily: F.bodySemi, fontSize: 14, marginTop: 10 },
  lobby: { borderRadius: 22, padding: 14 },
  lHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lName: { flex: 1, fontFamily: F.bodyBold, fontSize: 16 },
  lSub: { fontFamily: F.body, fontSize: 13, lineHeight: 18, marginTop: 3 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeT: { fontFamily: F.bodyBold, fontSize: 12 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
});
