// Pannello del Master · riquadro «Campagna» (bozza L1): nome, lobby aperta o chiusa, codice a caselle con
// Copia / Invia, posti e approvazione, richieste d'ingresso da accettare o rifiutare, chiusura della lobby.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useCloud, useColors } from '../../state/store';
import type { Lobby } from '../../state/cloud';
import { useNav } from '../../state/nav';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { FadeIn } from '../../ui/components/FadeIn';
import { copyText } from '../../ui/clip';
import { PulseDot } from './LobbyEntry';

const GREEN = '#2E9E62';
const RED = '#D8402B';
const SCAN = '#1BA6CF';
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const MAXP = [1, 2, 3, 4, 5, 6, 8, 10, 12];

function Press({ onPress, style, children, label, disabled, role = 'button', selected }: { onPress: () => void; style?: object; children: React.ReactNode; label?: string; disabled?: boolean; role?: 'button' | 'switch' | 'radio'; selected?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled, checked: role === 'button' ? undefined : selected }}
      style={({ pressed }) => [style, pressed && !disabled ? { transform: [{ scale: 0.96 }] } : null]}
    >
      {children}
    </Pressable>
  );
}

function Switch({ on }: { on: boolean }) {
  const k = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(k, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [on, k]);
  return (
    <View style={[st.sw, { backgroundColor: on ? GREEN : '#C8D6DD' }]}>
      <Animated.View style={[st.swK, { transform: [{ translateX: k.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />
    </View>
  );
}

/** foglio «Ingressi»: aperta/chiusa, posti, approvazione, nuovo codice, chiudi la lobby */
function EntrySheet({ lobby, visible, onClose }: { lobby: Lobby; visible: boolean; onClose: () => void }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const nav = useNav();
  const players = lobby.members.filter((m) => m.role !== 'gm').length;
  const save = (p: Partial<{ locked: boolean; max_players: number; require_approval: boolean }>) =>
    cloud.setLobbyRules(lobby.id, { locked: lobby.locked, max_players: lobby.max_players, require_approval: lobby.require_approval, ...p }).catch((e) => ov.toast(msg(e)));
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ingressi">
      <View style={{ gap: 14 }}>
        <Press onPress={() => save({ locked: !lobby.locked })} role="switch" selected={!lobby.locked} style={st.row} label="Lobby aperta">
          <Switch on={!lobby.locked} />
          <View style={{ flex: 1 }}>
            <Text style={[st.rowT, { color: c.ink }]}>Lobby aperta</Text>
            <Text style={[st.rowS, { color: c.muted }]}>{lobby.locked ? 'Chiusa: chi ha il codice può solo chiedere di entrare.' : 'Si entra con il codice.'}</Text>
          </View>
        </Press>
        <Press onPress={() => save({ require_approval: !lobby.require_approval })} role="switch" selected={lobby.require_approval} style={st.row} label="Approva tu chi entra">
          <Switch on={lobby.require_approval} />
          <View style={{ flex: 1 }}>
            <Text style={[st.rowT, { color: c.ink }]}>Approva tu chi entra</Text>
            <Text style={[st.rowS, { color: c.muted }]}>Senza il tuo sì, il codice da solo non basta.</Text>
          </View>
        </Press>
        <View style={{ gap: 6 }}>
          <Text style={[st.mono, { color: c.muted }]}>
            GIOCATORI AL MASSIMO · ORA {players}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {MAXP.map((n) => {
              const on = lobby.max_players === n;
              return (
                <Press key={n} onPress={() => save({ max_players: n })} role="radio" selected={on} style={[st.num, { backgroundColor: on ? c.ink : c.soft }]} label={n + ' giocatori al massimo'}>
                  <Text style={[st.numT, { color: on ? c.bg : c.ink }]}>{n}</Text>
                </Press>
              );
            })}
          </View>
          {players > lobby.max_players ? <Text style={[st.rowS, { color: c.muted }]}>Chi è già dentro resta: i posti valgono per i prossimi ingressi.</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Press
            onPress={() =>
              ov.confirm('Generare un codice nuovo?', 'Quello vecchio smette di funzionare: serve se è finito in mano sbagliata. Chi è già nella lobby resta dentro.', 'Nuovo codice', () =>
                cloud.newCode(lobby.id).then(
                  (k) => ov.toast('Nuovo codice: ' + k),
                  (e) => ov.toast(msg(e)),
                ),
              )
            }
            style={[st.wide, { backgroundColor: c.soft }]}
          >
            <Text style={[st.wideT, { color: c.ink }]}>Nuovo codice</Text>
          </Press>
          <Press
            onPress={() =>
              ov.confirm('Chiudere «' + lobby.name + '»?', 'Tutti i giocatori escono e i loro allenatori tornano privati. Il codice smette di funzionare. Le schede non vengono cancellate.', 'Chiudi la lobby', () =>
                cloud.closeLobby(lobby.id).then(
                  () => {
                    onClose();
                    ov.toast('Lobby chiusa');
                    nav.pop();
                  },
                  (e) => ov.toast(msg(e)),
                ),
              )
            }
            style={[st.wide, { backgroundColor: '#FDE5E1' }]}
          >
            <Text style={[st.wideT, { color: '#9E1F2D' }]}>Chiudi la lobby</Text>
          </Press>
        </View>
      </View>
    </BottomSheet>
  );
}

/** richieste d'ingresso in attesa: Accetta / Rifiuta */
export function JoinRequests({ lobby }: { lobby: Lobby }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const [busy, setBusy] = useState<string | null>(null);
  if (!lobby.requests.length) return null;
  const answer = (u: string, name: string, ok: boolean) => {
    setBusy(u);
    cloud
      .answerJoin(lobby.id, u, ok)
      .then(
        () => ov.toast(ok ? name + ' è entrato nella lobby' : 'Richiesta di ' + name + ' rifiutata'),
        (e) => ov.toast(msg(e)),
      )
      .finally(() => setBusy(null));
  };
  return (
    <FadeIn dy={10}>
      <View style={[st.reqCard, { backgroundColor: c.surface }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PulseDot color="#F2C81E" />
          <Text style={[st.h3, { color: c.ink, flex: 1 }]}>{lobby.requests.length === 1 ? '1 richiesta d’ingresso' : lobby.requests.length + ' richieste d’ingresso'}</Text>
        </View>
        {lobby.requests.map((r) => {
          const name = r.name || 'Un giocatore';
          return (
            <View key={r.id} style={[st.req, { borderTopColor: c.line }]}>
              <View style={[st.reqAv, { backgroundColor: c.soft }]}>
                <Text style={[st.reqAvT, { color: c.ink }]}>{name.slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.rowT, { color: c.ink }]} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={[st.rowS, { color: c.muted }]}>Chiede di entrare</Text>
              </View>
              <Press onPress={() => answer(r.id, name, false)} disabled={busy === r.id} style={[st.ans, { backgroundColor: c.soft }]} label={'Rifiuta ' + name}>
                <Text style={[st.ansT, { color: c.ink }]}>Rifiuta</Text>
              </Press>
              <Press onPress={() => answer(r.id, name, true)} disabled={busy === r.id} style={[st.ans, { backgroundColor: GREEN }]} label={'Accetta ' + name}>
                <Text style={[st.ansT, { color: '#FFFFFF' }]}>Accetta</Text>
              </Press>
            </View>
          );
        })}
      </View>
    </FadeIn>
  );
}

/** il riquadro scuro della campagna, in cima al pannello del Master */
export function GmCampaign({ lobby }: { lobby: Lobby }) {
  const cloud = useCloud();
  const ov = useOverlay();
  const [sheet, setSheet] = useState(false);
  const players = lobby.members.filter((m) => m.role !== 'gm').length;
  const chars = lobby.code.replace('-', '').split('');
  const toggle = () =>
    cloud
      .setLobbyRules(lobby.id, { locked: !lobby.locked, max_players: lobby.max_players, require_approval: lobby.require_approval })
      .then(
        () => ov.toast(lobby.locked ? 'Lobby riaperta: si entra con il codice.' : 'Lobby chiusa: nessun nuovo ingresso.'),
        (e) => ov.toast(msg(e)),
      );
  const hint = lobby.locked
    ? 'Lobby chiusa: chi ha il codice non può entrare finché non la riapri. Può chiederti di entrare.'
    : lobby.require_approval
      ? 'Chi scrive il codice ti manda una richiesta: entra quando la accetti.'
      : 'I giocatori lo scrivono in «Lobby → Entra con un codice» e scelgono quale allenatore portare.';
  return (
    <View style={{ gap: 12 }}>
      <View style={st.card}>
        <LinearGradient colors={['#13202A', '#1D3240']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ position: 'relative', gap: 12 }}>
          <View style={st.head}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.kick}>CAMPAGNA</Text>
              <Text style={st.name} numberOfLines={1}>
                {lobby.name}
              </Text>
            </View>
            <Press onPress={toggle} style={[st.lock, { backgroundColor: lobby.locked ? RED : 'rgba(255,255,255,0.12)' }]} label={lobby.locked ? 'Riapri la lobby' : 'Chiudi la lobby agli ingressi'} role="switch" selected={lobby.locked}>
              {lobby.locked ? <View style={[st.dot, { backgroundColor: '#FFFFFF' }]} /> : <PulseDot color="#3FD483" size={7} />}
              <Text style={st.lockT}>{lobby.locked ? 'Chiusa' : 'Aperta'}</Text>
            </Press>
          </View>
          <View style={st.code} accessible accessibilityLabel={'Codice ' + lobby.code}>
            {chars.map((ch, i) => (
              <View key={i} style={[st.ch, i === 3 ? { marginLeft: 8 } : null]}>
                <Text style={[st.chT, { color: lobby.locked ? '#7FA4B3' : '#BFF0FF' }]}>{ch}</Text>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Press onPress={async () => ov.toast((await copyText(lobby.code)) ? 'Codice copiato' : 'Tieni premuto il codice per copiarlo')} style={[st.cBtn, { backgroundColor: SCAN }]} label="Copia il codice">
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinejoin="round"><Path d="M9 9h11v11H9z M5 15H4V4h11v1" /></Svg>
              <Text style={st.cBtnT}>Copia</Text>
            </Press>
            <Press
              onPress={() => Share.share({ message: 'Entra nella mia lobby su Tallgrass «' + lobby.name + '» con il codice ' + lobby.code, title: lobby.name }).catch(() => {})}
              style={[st.cBtn, { backgroundColor: 'rgba(255,255,255,0.12)' }]}
              label="Invia il codice"
            >
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M12 15V3 M7 8l5-5 5 5 M5 13v7h14v-7" /></Svg>
              <Text style={st.cBtnT}>Invia</Text>
            </Press>
            <Press onPress={() => setSheet(true)} style={st.rBtn} label="Ingressi: posti e approvazione">
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round"><Path d="M4 7h10 M18 7h2 M4 17h4 M12 17h8 M16 5v4 M10 15v4" /></Svg>
            </Press>
            <Press
              onPress={() =>
                ov.confirm('Generare un codice nuovo?', 'Quello vecchio smette di funzionare: serve se è finito in mano sbagliata. Chi è già nella lobby resta dentro.', 'Nuovo codice', () =>
                  cloud.newCode(lobby.id).then(
                    (k) => ov.toast('Nuovo codice: ' + k),
                    (e) => ov.toast(msg(e)),
                  ),
                )
              }
              style={st.rBtn}
              label="Genera un codice nuovo"
            >
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M4 12a8 8 0 1 0 3-6.2 M4 4v5h5" /></Svg>
            </Press>
          </View>
          <Press
            onPress={() =>
              cloud.setGmReads(lobby.id, !lobby.gm_reads_private).then(
                () => ov.toast(lobby.gm_reads_private ? 'Le chat private restano dei giocatori' : 'Ora leggi anche le chat private: i giocatori lo vedono'),
                (e) => ov.toast(msg(e)),
              )
            }
            role="switch"
            selected={lobby.gm_reads_private}
            style={st.readRow}
            label="Leggi le chat private"
          >
            <View style={st.readI}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#7FE3FF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M3 3l18 18 M10.6 10.6a2 2 0 0 0 2.8 2.8 M9.9 5.1A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.3 3.1 M6.1 6.1A17 17 0 0 0 2.5 12S6 19 12 19a9.6 9.6 0 0 0 4-.9" /></Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.readT}>Leggi le chat private</Text>
              <Text style={[st.hint, { fontSize: 11.5, color: '#93A7B2' }]}>{lobby.gm_reads_private ? 'Acceso: i giocatori vedono «Il Master può leggere».' : 'Le chat tra giocatori restano solo loro. Tu vedi solo quelle con te.'}</Text>
            </View>
            <Switch on={lobby.gm_reads_private} />
          </Press>
          <Text style={st.hint}>{hint}</Text>
          <View style={st.stats}>
            <Text style={st.stat}>
              POSTI {players}/{lobby.max_players}
            </Text>
            <Text style={st.stat}>{lobby.require_approval ? 'APPROVI TU' : 'INGRESSO LIBERO'}</Text>
            {players >= lobby.max_players ? <Text style={[st.stat, { color: '#FFB3A6' }]}>PIENA</Text> : null}
          </View>
        </View>
      </View>
      <JoinRequests lobby={lobby} />
      <EntrySheet lobby={lobby} visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 26, padding: 14, gap: 12, overflow: 'hidden', backgroundColor: '#172A36' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kick: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1.4, color: '#7FB6C9' },
  name: { fontFamily: F.display, fontSize: 20, color: '#FFFFFF', marginTop: 2 },
  lock: { height: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6 },
  lockT: { fontFamily: F.bodyBold, fontSize: 12, color: '#FFFFFF' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  code: { flexDirection: 'row', gap: 5 },
  ch: { flex: 1, height: 48, borderRadius: 12, backgroundColor: 'rgba(127,227,255,0.08)', borderWidth: 1.5, borderColor: 'rgba(127,227,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  chT: { fontFamily: F.monoBold, fontSize: 22, textShadowColor: 'rgba(127,227,255,0.7)', textShadowRadius: 10 },
  cBtn: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  cBtnT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
  hint: { fontFamily: F.body, fontSize: 12, lineHeight: 17, color: '#9FB3BF' },
  stats: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  readI: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(127,227,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  rBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  readT: { fontFamily: F.bodyBold, fontSize: 13.5, color: '#FFFFFF' },
  stat: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 0.8, color: '#7FB6C9' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowT: { fontFamily: F.bodyBold, fontSize: 14.5 },
  rowS: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  mono: { fontFamily: F.monoBold, fontSize: 10.5, letterSpacing: 0.6 },
  sw: { width: 46, height: 28, borderRadius: 14, padding: 3 },
  swK: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  num: { minWidth: 44, height: 40, paddingHorizontal: 10, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  numT: { fontFamily: F.bodyBold, fontSize: 14 },
  wide: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  wideT: { fontFamily: F.bodyBold, fontSize: 14 },
  reqCard: { borderRadius: 24, padding: 14, gap: 4 },
  h3: { fontFamily: F.display, fontSize: 16 },
  req: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, marginTop: 6, borderTopWidth: 1 },
  reqAv: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  reqAvT: { fontFamily: F.display, fontSize: 16 },
  ans: { height: 36, paddingHorizontal: 12, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  ansT: { fontFamily: F.bodyBold, fontSize: 13 },
});
