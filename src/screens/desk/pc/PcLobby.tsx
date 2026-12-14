// PC · Lobby (bozze PCG3 giocatore e PC8 Master).
// Giocatore: il gruppo a sinistra, la chat al centro, gli Avvisi del Master a destra.
// Master: codice e regole della lobby, chat al centro, richieste d'ingresso e chi c'è a destra.
// Senza lobby (o senza account) resta la pagina del telefono per entrare o crearne una.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { ScrollView } from '../../../ui/scroll';
import { useCloud, useColors, useTrainer } from '../../../state/store';
import { useNav } from '../../../state/nav';
import { useMasterLobby, usePlayerLobby, useRoster } from '../../../state/lobbyRows';
import { useOverlay } from '../../../ui/overlay';
import type { Lobby, RosterEntry } from '../../../state/cloudTypes';
import ChatScreen from '../../lobby/ChatScreen';
import { NoticesScreen } from '../../lobby/NoticesScreen';
import { Body } from '../../shell/AppFrame';
import { PcNoLobby } from './PcNoLobby';
import { BecomeMaster } from '../../lobby/LobbyEntry';
import { RANKS } from '../../../core/constants';
import { F } from '../../../ui/theme';
import { Avatar } from '../../trainer/PhotoEditor';
import { Lab, P, memberColor, pc, TutTarget, usePcLobby } from './pcTheme';

function Face({ n, col, size = 34 }: { n: string; col: string; size?: number }) {
  return (
    <View style={[st.face, { width: size, height: size, borderRadius: size / 2, backgroundColor: col }]}>
      <Text style={[st.faceT, { fontSize: size * 0.42 }]}>{(n.trim()[0] || '?').toUpperCase()}</Text>
    </View>
  );
}

function Switch({ on, onPress, label, sub }: { on: boolean; onPress: () => void; label: string; sub?: string }) {
  return (
    <Pressable onPress={onPress} style={st.sw} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label}>
      <View style={{ flex: 1 }}>
        <Text style={st.swT}>{label}</Text>
        {sub ? <Text style={st.swS}>{sub}</Text> : null}
      </View>
      <View style={[st.swTrack, { backgroundColor: on ? P.green : 'rgba(255,255,255,0.2)' }]}>
        <View style={[st.swK, { transform: [{ translateX: on ? 18 : 0 }] }]} />
      </View>
    </Pressable>
  );
}

function PlayerLobby({ l }: { l: Lobby }) {
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const roster = useRoster(l.id, l.members.map((m) => m.id + m.name).join(','));
  const me = cloud.user?.id;
  const players = (roster?.length ? roster : l.members.map((m) => ({ user: m.id, role: m.role, nick: m.name, trainers: [] }) as RosterEntry))
    .slice()
    .sort((a, b) => (a.role === 'gm' ? 1 : b.role === 'gm' ? -1 : 0));
  return (
    <View style={pc.page}>
      <View style={[st.col, { width: 280, backgroundColor: c.surface }]}>
        <Lab>{'IL GRUPPO' + (l.session.no ? ' · SESSIONE ' + l.session.no : '')}</Lab>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
          {players.map((r, i) => {
            const tr = r.trainers
              .map((t) => t.name)
              .filter(Boolean)
              .join(', ');
            return (
              <View key={r.user} style={[st.mem, { backgroundColor: c.dark ? c.bg : P.soft }]}>
                {r.trainers[0]?.photo || r.trainers[0]?.card?.avatar != null ? (
                  <Avatar photo={r.trainers[0].photo ?? undefined} avatar={r.trainers[0].card?.avatar} size={34} />
                ) : (
                  <Face n={r.nick || '?'} col={r.role === 'gm' ? P.ink : memberColor(i)} />
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.memN, { color: c.ink }]} numberOfLines={1}>
                    {r.nick || 'Giocatore'}
                    <Text style={[st.memS, { color: c.muted }]}>{'  ' + (r.role === 'gm' ? 'Master' : tr + (r.user === me ? ' (tu)' : ''))}</Text>
                  </Text>
                  <Text style={[st.memK, { color: c.muted }]}>{r.role === 'gm' ? 'GUIDA LA SESSIONE' : r.trainers.length === 1 ? '1 ALLENATORE' : r.trainers.length + ' ALLENATORI'}</Text>
                </View>
              </View>
            );
          })}
        </ScrollView>
        <View style={[st.note, { backgroundColor: c.bg }]}>
          <Text style={[st.noteT, { color: c.muted }]}>Chi è assente non gioca: niente PA per la sessione. Il Master racconta perché il personaggio non c’è.</Text>
        </View>
        <Pressable onPress={() => nav.push({ name: 'plobby', id: l.id }, 'fade')} accessibilityRole="link">
          <Text style={[pc.link, { textAlign: 'center' }]}>SCAMBI, PERSONAGGI E SESSIONE ›</Text>
        </Pressable>
        <BecomeMaster compact />
      </View>
      <TutTarget id="lobby-chat" style={[st.col, { flex: 1, minWidth: 0, backgroundColor: c.surface, paddingHorizontal: 0, paddingVertical: 0 }]}>
        <ChatScreen id={l.id} embedded />
      </TutTarget>
      <TutTarget id="lobby-notices" style={{ width: 400, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={[st.h, { color: c.ink }]}>Avvisi</Text>
          <Text style={[pc.mono, { color: c.muted }]}>DAL MASTER</Text>
        </View>
        <View style={{ flex: 1 }}>
          <NoticesScreen id={l.id} embedded />
        </View>
      </TutTarget>
    </View>
  );
}

function MasterLobby({ l }: { l: Lobby }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const lob = usePcLobby();
  const roster = useRoster(l.id, l.members.map((m) => m.id + m.name).join(','));
  const [dm, setDm] = useState<{ id: string; n: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>, ok?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await f();
      await cloud.refreshLobbies();
      if (ok) ov.toast(ok);
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const players = (roster?.length ? roster : l.members.map((m) => ({ user: m.id, role: m.role, nick: m.name, trainers: [] }) as RosterEntry)).filter((r) => r.role !== 'gm');
  const monsOf = (u: string) => lob?.data.mons.filter((m) => m.owner === u).length ?? 0;
  const rankOf = (u: string) => {
    const t = lob?.data.tr.find((x) => x.owner === u)?.t;
    return t ? RANKS[t.rank]?.toUpperCase() : '';
  };
  return (
    <View style={pc.page}>
      <View style={{ width: 300, gap: 12 }}>
        <View style={st.code}>
          <Text style={st.codeK}>{'LOBBY · ' + l.name.toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={st.codeV}>{l.code}</Text>
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={() =>
                Clipboard.setStringAsync(l.code).then(
                  () => ov.toast('Codice copiato'),
                  () => ov.toast('Non sono riuscito a copiarlo'),
                )
              }
              style={st.copy}
              accessibilityRole="button"
            >
              <Text style={st.copyT}>Copia</Text>
            </Pressable>
          </View>
          <Switch
            on={l.locked}
            label="Lobby chiusa ai nuovi"
            sub={l.locked ? 'Col codice si può solo chiedere di entrare' : undefined}
            onPress={() => run(() => cloud.setLobbyRules(l.id, { locked: !l.locked, max_players: l.max_players, require_approval: l.require_approval }))}
          />
          <Switch
            on={l.require_approval}
            label="Approvo io chi entra"
            onPress={() => run(() => cloud.setLobbyRules(l.id, { locked: l.locked, max_players: l.max_players, require_approval: !l.require_approval }))}
          />
          <Switch on={l.gm_reads_private} label="Leggo le chat private" sub="I giocatori lo vedono" onPress={() => run(() => cloud.setGmReads(l.id, !l.gm_reads_private))} />
        </View>
        {l.requests.map((r) => (
          <View key={r.id} style={[st.col, st.req, { backgroundColor: c.surface }]}>
            <Lab>RICHIESTA D’INGRESSO</Lab>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Face n={r.name || '?'} col="#5A62C8" />
              <Text style={[st.memN, { color: c.ink, flex: 1 }]}>{r.name || 'Giocatore'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable
                disabled={busy}
                onPress={() => run(() => cloud.answerJoin(l.id, r.id, true), (r.name || 'Il giocatore') + ' è entrato')}
                style={[st.btn, { backgroundColor: '#2E9E62' }]}
                accessibilityRole="button"
              >
                <Text style={[st.btnT, { color: '#FFFFFF' }]}>Accetta</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => run(() => cloud.answerJoin(l.id, r.id, false), 'Richiesta rifiutata')} style={[st.btn, { backgroundColor: c.bg }]} accessibilityRole="button">
                <Text style={[st.btnT, { color: c.ink }]}>Rifiuta</Text>
              </Pressable>
            </View>
          </View>
        ))}
        <View style={[st.col, { flex: 1, backgroundColor: c.surface }]}>
          <Lab>{'CHI C’È · ' + players.length + (players.length === 1 ? ' GIOCATORE' : ' GIOCATORI') + ' · MAX ' + l.max_players}</Lab>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
            {players.map((r, i) => (
              <View key={r.user} style={[st.mem, { backgroundColor: c.dark ? c.bg : P.soft }]}>
                <Face n={r.nick || '?'} col={memberColor(i)} size={38} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.memN, { color: c.ink }]} numberOfLines={1}>
                    {r.trainers
                      .map((t) => t.name)
                      .filter(Boolean)
                      .join(', ') || r.nick}
                    <Text style={[st.memS, { color: c.muted }]}>{' · ' + r.nick}</Text>
                  </Text>
                  <Text style={[st.memK, { color: c.muted }]}>{[rankOf(r.user), monsOf(r.user) + ' POKÉMON'].filter(Boolean).join(' · ')}</Text>
                </View>
                <Pressable
                  onPress={() => setDm({ id: r.user, n: Date.now() })}
                  style={[st.write, { borderColor: c.line, backgroundColor: c.surface }]}
                  accessibilityRole="button"
                  accessibilityLabel={'Scrivi a ' + r.nick}
                >
                  <Text style={[st.writeT, { color: c.ink }]}>Scrivi</Text>
                </Pressable>
              </View>
            ))}
            {!players.length ? <Text style={[st.noteT, { color: c.muted }]}>Ancora nessun giocatore: manda il codice al gruppo.</Text> : null}
          </ScrollView>
        </View>
      </View>
      <View style={[st.col, { flex: 1, minWidth: 0, backgroundColor: c.surface, paddingHorizontal: 0, paddingVertical: 0 }]}>
        <ChatScreen id={l.id} embedded dmWith={dm} />
      </View>
    </View>
  );
}

export function PcLobby({ master }: { master: boolean }) {
  const cloud = useCloud();
  const c = useColors();
  const { t } = useTrainer();
  const [gm] = useMasterLobby();
  const [pl] = usePlayerLobby();
  const l = master ? gm : pl;
  if (!cloud.user || !l) {
    // pagina pensata per il PC: a sinistra cosa serve, a destra il modulo Entra / Crea
    return <PcNoLobby master={master} />;
  }
  return master ? <MasterLobby l={l} /> : <PlayerLobby l={l} />;
}

const st = StyleSheet.create({
  col: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 8, minHeight: 0, overflow: 'hidden' },
  h: { fontFamily: F.display, fontSize: 20 },
  face: { alignItems: 'center', justifyContent: 'center' },
  faceT: { fontFamily: F.display, color: '#FFFFFF' },
  mem: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14 },
  memN: { fontFamily: F.bodyBold, fontSize: 13.5 },
  memS: { fontFamily: F.body, fontSize: 12 },
  memK: { fontFamily: F.mono, fontSize: 9 },
  note: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  noteT: { fontFamily: F.body, fontSize: 12, lineHeight: 17.5 },
  code: { borderRadius: 20, backgroundColor: P.ink, paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  codeK: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.2, color: '#9FB3BF' },
  codeV: { fontFamily: F.monoBold, fontSize: 28, letterSpacing: 3.5, color: '#FFFFFF' },
  copy: { height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center' },
  copyT: { fontFamily: F.bodyBold, fontSize: 12, color: '#FFFFFF' },
  sw: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swT: { fontFamily: F.body, fontSize: 13, color: '#FFFFFF' },
  swS: { fontFamily: F.body, fontSize: 11, color: '#9FB3BF' },
  swTrack: { width: 44, height: 26, borderRadius: 13, padding: 3 },
  swK: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  req: { borderWidth: 2, borderColor: P.yellow },
  btn: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 13 },
  write: { height: 28, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
  writeT: { fontFamily: F.bodyBold, fontSize: 11.5 },
});
