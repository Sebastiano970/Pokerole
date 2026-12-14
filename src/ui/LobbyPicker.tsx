// Selettore unico delle lobby (telefono e PC): tutte quelle in cui sei Master e quelle in cui giochi, insieme.
// Scegliere una lobby cambia anche il ruolo con cui usi l'app (al posto del vecchio interruttore Master · Giocatore).
// In fondo «Aggiungi una lobby»: entra con il codice del Master oppure creane una tua.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useColors } from '../state/store';
import { useMasterLobby, usePlayerLobby, useRole } from '../state/lobbyRows';
import type { Lobby } from '../state/cloud';
import { BottomSheet } from './overlays/BottomSheet';
import { useOverlay } from './overlay';
import { CreatePanel, JoinPanel } from '../screens/lobby/LobbyEntry';
import { F } from './theme';
export { Chevron } from './Chevron';

const GM = '#E2792B';
const PL = '#2E9E62';
const tint = (name: string) => {
  const cols = ['#2E6F8E', '#7A4FB5', '#C9477A', '#B07A12', '#0B6F8F', '#4D5C67', '#2E9E62'];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return cols[h % cols.length];
};

/** passa a una lobby con il suo ruolo (Master o giocatore) */
export function useSwitchLobby() {
  const role = useRole();
  const [, pickGm] = useMasterLobby();
  const [, pickPl] = usePlayerLobby();
  const ov = useOverlay();
  return (l: { id: string; name: string }, gm: boolean) => {
    role.setMaster(gm);
    (gm ? pickGm : pickPl)(l.id);
    ov.toast((gm ? 'Master · ' : 'Giocatore · ') + l.name);
  };
}

/** la lobby attiva adesso e il ruolo con cui la usi */
export function useCurrentLobby(): { lobby: Lobby | null; gm: boolean } {
  const role = useRole();
  const [gm] = useMasterLobby();
  const [pl] = usePlayerLobby();
  return role.master ? { lobby: gm, gm: true } : { lobby: pl, gm: false };
}

export function LobbyPicker({ visible, onClose, onAdded }: { visible: boolean; onClose: () => void; onAdded?: (l: { id: string; name: string }, gm: boolean) => void }) {
  const c = useColors();
  const cloud = useCloud();
  const cur = useCurrentLobby();
  const go = useSwitchLobby();
  const [step, setStep] = useState<'list' | 'add' | 'join' | 'new'>('list');
  const close = () => {
    setStep('list');
    onClose();
  };
  const gms = cloud.lobbies.filter((l) => l.role === 'gm');
  const pls = cloud.lobbies.filter((l) => l.role !== 'gm');
  const row = (l: Lobby, gm: boolean) => {
    const on = cur.lobby?.id === l.id && cur.gm === gm;
    const s = l.session;
    return (
      <Pressable
        key={l.id}
        onPress={() => {
          if (!on) go(l, gm);
          close();
        }}
        style={[st.row, { backgroundColor: on ? (c.dark ? 'rgba(255,255,255,0.08)' : 'rgba(19,32,42,0.05)') : 'transparent', borderColor: on ? (gm ? GM : PL) : c.line }]}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={l.name + (gm ? ', sei Master' : ', giochi') + (on ? ', attiva' : '')}
      >
        <View style={[st.ab, { backgroundColor: tint(l.name) }]}>
          <Text style={st.abT}>{(l.name.trim()[0] || '?').toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.n, { color: c.ink }]} numberOfLines={1}>
            {l.name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {s?.active ? <View style={[st.led, { backgroundColor: s.paused ? '#E8A33D' : '#3FD483' }]} /> : null}
            <Text style={[st.s, { color: c.muted }]} numberOfLines={1}>
              {l.code + (s?.active ? ' · SESSIONE ' + s.no + (s.paused ? ' IN PAUSA' : ' IN CORSO') : s?.no ? ' · ' + s.no + (s.no === 1 ? ' SESSIONE' : ' SESSIONI') : ' · NESSUNA SESSIONE')}
            </Text>
          </View>
        </View>
        {on ? (
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={gm ? GM : PL} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 12.5l4.5 4.5L19 7.5" />
          </Svg>
        ) : null}
      </Pressable>
    );
  };
  const head = (t: string, col: string, sub: string) => (
    <View style={st.head}>
      <View style={[st.tag, { backgroundColor: col }]}>
        <Text style={st.tagT}>{t}</Text>
      </View>
      <Text style={[st.s, { color: c.muted, flex: 1 }]} numberOfLines={1}>
        {sub}
      </Text>
    </View>
  );
  const big = (label: string, sub: string, col: string, d: string, on: () => void) => (
    <Pressable onPress={on} style={[st.big, { borderColor: c.line, backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel={label}>
      <View style={[st.bigI, { backgroundColor: col }]}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d={d} />
        </Svg>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[st.n, { color: c.ink }]}>{label}</Text>
        <Text style={[st.p, { color: c.muted }]}>{sub}</Text>
      </View>
    </Pressable>
  );
  const title = step === 'list' ? 'Le tue lobby' : step === 'add' ? 'Aggiungi una lobby' : step === 'join' ? 'Entra con un codice' : 'Crea una lobby';
  const back =
    step === 'list' ? undefined : (
      <Pressable onPress={() => setStep(step === 'add' ? 'list' : 'add')} style={[st.back, { borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Indietro">
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 5 L8 12 L15 19" />
        </Svg>
      </Pressable>
    );
  return (
    <BottomSheet visible={visible} onClose={close} title={title} right={back}>
      <View style={{ paddingBottom: 12 }}>
        {step === 'list' ? (
          <>
            {!cloud.user ? (
              <Text style={[st.p, { color: c.muted, marginBottom: 12 }]}>Accedi con il tuo account (Impostazioni) per entrare in una lobby o crearne una.</Text>
            ) : gms.length + pls.length === 0 ? (
              <Text style={[st.p, { color: c.muted, marginBottom: 12 }]}>Non sei ancora in nessuna lobby. Entra con il codice del Master o creane una tua.</Text>
            ) : (
              <Text style={[st.p, { color: c.muted, marginBottom: 12 }]}>Scegli la lobby: l’app passa da sola a Master o Giocatore.</Text>
            )}
            {gms.length ? head('MASTER', GM, 'Le guidi tu: si apre la Plancia') : null}
            {gms.map((l) => row(l, true))}
            {pls.length ? head('GIOCATORE', PL, 'Ci giochi con il tuo allenatore') : null}
            {pls.map((l) => row(l, false))}
            {cloud.user ? (
              <Pressable onPress={() => setStep('add')} style={[st.add, { borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Aggiungi una lobby: entra con un codice o creane una">
                <Text style={[st.addP, { color: c.ink }]}>+</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[st.n, { color: c.ink }]}>Aggiungi una lobby</Text>
                  <Text style={[st.s, { color: c.muted }]}>ENTRA CON UN CODICE O CREANE UNA</Text>
                </View>
              </Pressable>
            ) : null}
          </>
        ) : step === 'add' ? (
          <View style={{ gap: 10 }}>
            {big('Entra con un codice', 'Il Master ti dà il codice della lobby: giochi con il tuo allenatore', PL, 'M10 17l5-5-5-5 M15 12H3 M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5', () => setStep('join'))}
            {big('Crea una lobby', 'Guidi tu una nuova campagna: sarai il Master', GM, 'M12 5v14 M5 12h14', () => setStep('new'))}
          </View>
        ) : step === 'join' ? (
          <JoinPanel
            onDone={(l) => {
              close();
              if (l.id) {
                go(l, false);
                onAdded?.(l, false);
              }
            }}
          />
        ) : (
          <CreatePanel
            onOpen={(l) => {
              close();
              go(l, true);
              onAdded?.(l, true);
            }}
          />
        )}
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1.5, marginBottom: 8 },
  ab: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  abT: { fontFamily: F.monoBold, color: '#FFFFFF', fontSize: 15 },
  n: { fontFamily: F.bodyBold, fontSize: 15 },
  s: { fontFamily: F.mono, fontSize: 10.5, letterSpacing: 0.4 },
  p: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
  led: { width: 7, height: 7, borderRadius: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, marginBottom: 8 },
  tag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  tagT: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 0.6, color: '#FFFFFF' },
  add: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', marginTop: 6 },
  addP: { width: 40, textAlign: 'center', fontFamily: F.bodyBold, fontSize: 26 },
  big: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, borderWidth: 1.5 },
  bigI: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  back: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
