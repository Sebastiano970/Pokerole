// PC · Master · Sessione (bozza PC1): il gruppo con i PS a sinistra, la lotta al centro,
// azioni rapide (Annuncio, Ricompensa, Chiedi un tiro, Tiro nascosto) e registro / chat / appunti a destra.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../../ui/scroll';
import { useCloud, useColors } from '../../../state/store';
import { useMasterLobby } from '../../../state/lobbyRows';
import { useNotes } from '../../../state/notes';
import { useOverlay } from '../../../ui/overlay';
import { useShell } from '../../shell/ShellCtx';
import { hpMax } from '../../../core/rules';
import { MOMENTS, PLACES, WX } from '../../../core/session';
import type { Lobby } from '../../../state/cloudTypes';
import type { Sheet } from '../../../core/types';
import { useNav } from '../../../state/nav';
import { activeConds, healGroup, hpCol, initial, patchMon, playerColor, teamOf, withChanges } from '../../master/common';
import { MonImg } from '../../master/encParts';
import { Incontri } from '../../master/Incontri';
import { RollLogScreen, AskSheet } from '../../lobby/RollLogScreen';
import ChatScreen from '../../lobby/ChatScreen';
import { AnnSheet, applyScene, DiceSheet, RewardSheet } from '../../lobby/Session';
import { F } from '../../../ui/theme';
import { ICON_PATHS, P, RailIcon, pc, TutTarget, usePaneShown, usePcLobby } from './pcTheme';

const QUICK: [string, string, string, string, string][] = [
  ['ann', 'Annuncio', 'TASTO A', '#0B6F8F', ICON_PATHS.avvisi],
  ['rew', 'Ricompensa', 'DAGLI AVVISI', '#B07A12', 'M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7c-2-4-6-3-5 0 M12 7c2-4 6-3 5 0'],
  ['ask', 'Chiedi un tiro', 'DAGLI AVVISI', '#1BA6CF', 'M5 5h14v14H5z M9 9h.01 M15 15h.01 M12 12h.01'],
  ['dice', 'Tiro nascosto', 'TASTO T', '#7A4FB5', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6'],
];

function Group({ lobby }: { lobby: Lobby }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const sh = useShell();
  const lob = usePcLobby();
  const rows = lob?.rows ?? null;
  const players = lobby.members.filter((m) => m.role !== 'gm');
  const mons = lob?.data.mons ?? [];
  const nav = useNav();
  const open = (m: (typeof mons)[number]) => nav.push({ name: 'rsheet', id: m.row.id, owner: m.owner, trainer: m.trainer, lobby: lobby.id, player: players.find((p) => p.id === m.owner)?.name || 'giocatore' });
  const step = (m: (typeof mons)[number], d: number) => {
    if (!rows || !lob) return;
    const v = Math.max(0, Math.min(hpMax(m.sheet), m.sheet.hp + d));
    if (v === m.sheet.hp) return;
    const change: Partial<Sheet> = { hp: v };
    lob.setRows(withChanges(rows, { [m.owner + '|' + m.row.id]: change }));
    patchMon(cloud, m, change).catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
  };
  const rest = () =>
    ov.confirm('Riposo al Centro Pokémon?', 'PS e Volontà al massimo e niente stati per i Pokémon in squadra dei giocatori.', 'Cura tutti', () => {
      if (!rows) return ov.toast('Aspetta che arrivino le schede dei giocatori');
      healGroup(cloud, lobby, rows, { clear: true, trainers: false })
        .then(() => (lob?.load(), ov.toast('Tutti curati')))
        .catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
    });
  return (
    <TutTarget id="ses-group" style={{ width: 310, gap: 10, minHeight: 0 }}>
      <View style={pcSt.head}>
        <Text style={[pcSt.h, { color: c.ink }]}>Il gruppo</Text>
        <Text style={[pc.mono, { color: c.muted }]}>{players.length + (players.length === 1 ? ' GIOCATORE' : ' GIOCATORI')}</Text>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10 }}>
        {players.map((p) => {
          const tr = lob?.data.tr.filter((x) => x.owner === p.id).map((x) => x.t.name).filter(Boolean) ?? [];
          const team = teamOf(mons, p.id);
          return (
            <View key={p.id} style={[pcSt.card, { backgroundColor: c.surface }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[pcSt.av, { backgroundColor: playerColor(lobby, p.id) }]}>
                  <Text style={pcSt.avT}>{initial(tr[0] || p.name)}</Text>
                </View>
                <Text style={[pcSt.pn, { color: c.ink }]} numberOfLines={1}>
                  {tr.join(', ') || p.name}
                  <Text style={[pcSt.ps, { color: c.muted }]}>{tr.length ? ' · ' + p.name : ''}</Text>
                </Text>
                <Text style={[pc.mono, { color: c.muted, fontSize: 9 }]}>{team.length ? team.length + ' IN SQUADRA' : 'NESSUN POKÉMON'}</Text>
              </View>
              {team.map((m) => {
                const mx = hpMax(m.sheet);
                const cd = activeConds(m.sheet)[0];
                return (
                  <View key={m.row.id} style={pcSt.mon}>
                    {/* tocchi il Pokémon e si apre la sua scheda (quella del giocatore: le modifiche gli arrivano) */}
                    <Pressable onPress={() => open(m)} accessibilityRole="button" accessibilityLabel={'Apri la scheda di ' + (m.sheet.name || m.sheet.species)}>
                      <MonImg sk={m.sheet.sk} size={34} />
                    </Pressable>
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text onPress={() => open(m)} style={[pcSt.mn, { color: c.ink, flexShrink: 1 }]} numberOfLines={1}>
                          {m.sheet.name || m.sheet.species}
                        </Text>
                        {cd ? (
                          <View style={[pcSt.cond, { backgroundColor: cd[2] }]}>
                            <Text style={[pcSt.condT, { color: cd[3] }]}>{cd[1].toUpperCase()}</Text>
                          </View>
                        ) : null}
                        <View style={{ flex: 1 }} />
                        <Text style={[pc.mono, { color: c.muted }]}>{m.sheet.hp + '/' + mx}</Text>
                      </View>
                      <View style={[pcSt.bar, { backgroundColor: c.bg }]}>
                        <View style={{ height: '100%', width: (mx ? Math.max(0, Math.min(1, m.sheet.hp / mx)) * 100 : 0) + '%', backgroundColor: hpCol(m.sheet.hp, mx) }} />
                      </View>
                    </View>
                    {(['−', '+'] as const).map((sg) => (
                      <Pressable key={sg} onPress={() => step(m, sg === '+' ? 1 : -1)} style={[pcSt.st, { backgroundColor: c.bg }]} accessibilityRole="button" accessibilityLabel={(sg === '+' ? 'PS più ' : 'PS meno ') + (m.sheet.name || m.sheet.species)}>
                        <Text style={[pcSt.stT, { color: c.ink }]}>{sg}</Text>
                      </Pressable>
                    ))}
                  </View>
                );
              })}
            </View>
          );
        })}
        {!players.length ? <Text style={[pcSt.nt, { color: c.muted }]}>Nessun giocatore nella lobby: manda il codice dall’app Lobby.</Text> : null}
        {!rows && players.length ? <Text style={[pcSt.nt, { color: c.muted }]}>Carico le schede dei giocatori…</Text> : null}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={rest} style={[pcSt.big, { borderWidth: 1.5, borderColor: c.line, backgroundColor: c.surface }]} accessibilityRole="button">
          <Text style={[pcSt.bigT, { color: c.ink }]}>Riposo al Centro</Text>
        </Pressable>
        <Pressable onPress={() => sh.open('tavolo')} style={[pcSt.big, { backgroundColor: P.ink }]} accessibilityRole="button">
          <Text style={[pcSt.bigT, { color: '#FFFFFF' }]}>Punti allenamento</Text>
        </Pressable>
      </View>
    </TutTarget>
  );
}

/** apertura, pausa e chiusura della sessione, luogo, momento e meteo (sopra la lotta) */
function SessionBar({ lobby }: { lobby: Lobby }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const s = lobby.session;
  const run = (f: () => Promise<unknown>, ok: string) =>
    f().then(
      () => ov.toast(ok),
      (e) => ov.toast(e instanceof Error ? e.message : String(e)),
    );
  const cyc = (list: string[], v: string) => list[(list.indexOf(v) + 1) % list.length];
  const chips: [string, string, () => void][] = [
    ['DOVE', s.place || PLACES[0], () => run(() => cloud.setScene(lobby.id, null, cyc(PLACES, s.place || PLACES[0])), 'Luogo aggiornato')],
    ['MOMENTO', s.tod || 'Giorno', () => run(() => cloud.setMoment(lobby.id, cyc(MOMENTS, s.tod || 'Giorno')), 'Momento aggiornato')],
    ['METEO', s.wx || WX[0], () => run(() => cloud.setScene(lobby.id, cyc(WX, s.wx || WX[0]), null), 'Meteo aggiornato')],
  ];
  return (
    <View style={[pcSt.sess, { backgroundColor: c.surface }]}>
      {chips.map(([k, v, f]) => (
        <Pressable key={k} onPress={f} style={[pcSt.chip, { backgroundColor: c.bg }]} accessibilityRole="button" accessibilityLabel={k + ': ' + v + ', tocca per cambiare'}>
          <Text style={[pc.mono, { color: c.muted, fontSize: 9 }]}>{k}</Text>
          <Text style={[pcSt.chipT, { color: c.ink }]}>{v}</Text>
        </Pressable>
      ))}
      <View style={{ flex: 1 }} />
      {!s.active ? (
        <Pressable onPress={() => run(() => applyScene(cloud, lobby, true, s.wx || WX[0], s.place || PLACES[0], s.tod || 'Giorno'), 'Sessione aperta: avvisati tutti')} style={[pcSt.sb, { backgroundColor: '#2E9E62' }]} accessibilityRole="button">
          <Text style={pcSt.sbT}>{'Apri la sessione ' + (s.no + 1)}</Text>
        </Pressable>
      ) : (
        <>
          <Pressable onPress={() => run(() => cloud.pauseSession(lobby.id, !s.paused), s.paused ? 'Sessione ripresa' : 'Pausa: lo vedono tutti')} style={[pcSt.sb, { backgroundColor: c.bg }]} accessibilityRole="button">
            <Text style={[pcSt.sbT, { color: c.ink }]}>{s.paused ? 'Riprendi' : 'Pausa'}</Text>
          </Pressable>
          <Pressable
            onPress={() => ov.confirm('Chiudere la sessione ' + s.no + '?', 'Tutti vedranno il riepilogo: durata, tiri, catture e momenti della sera.', 'Chiudi la sessione', () => run(() => cloud.endSession(lobby.id), 'Sessione chiusa · riepilogo salvato'))}
            style={[pcSt.sb, { backgroundColor: P.red }]}
            accessibilityRole="button"
          >
            <Text style={pcSt.sbT}>Chiudi</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

function QuickNote() {
  const c = useColors();
  const ov = useOverlay();
  const { add, notes } = useNotes();
  const [t, setT] = useState('');
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <TextInput value={t} onChangeText={setT} multiline placeholder="Un appunto veloce: finisce in Note" placeholderTextColor={c.muted} style={[pcSt.qn, { backgroundColor: c.surface, color: c.ink }]} accessibilityLabel="Appunto veloce" />
      <Pressable disabled={!t.trim()} onPress={() => (add(t, true), setT(''), ov.toast('Appunto salvato in Note'))} style={[pcSt.big, { flex: 0, backgroundColor: t.trim() ? P.ink : c.line }]} accessibilityRole="button">
        <Text style={[pcSt.bigT, { color: '#FFFFFF' }]}>Salva l’appunto</Text>
      </Pressable>
      {notes.slice(0, 5).map((n) => (
        <Text key={n.id} style={[pcSt.nt, { color: c.muted }]} numberOfLines={2}>
          {'• ' + (n.title || n.text)}
        </Text>
      ))}
    </View>
  );
}

export function PcSessionPage() {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const [lobby] = useMasterLobby();
  const [tab, setTab] = useState(0);
  const [sheet, setSheet] = useState<string | null>(null);
  const shown = usePaneShown();
  // tasto T: tiro nascosto
  useEffect(() => {
    const doc = (globalThis as { document?: { addEventListener: Function; removeEventListener: Function; activeElement?: { tagName?: string } } }).document;
    if (!shown || !doc) return;
    const h = (e: { key: string; ctrlKey: boolean; metaKey: boolean; preventDefault: () => void }) => {
      const tag = doc.activeElement?.tagName;
      if (e.ctrlKey || e.metaKey || tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 't' || e.key === 'T') {
        setSheet('dice');
        e.preventDefault();
      }
    };
    doc.addEventListener('keydown', h);
    return () => doc.removeEventListener('keydown', h);
  }, [shown]);
  if (!lobby)
    return (
      <View style={[pc.page, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={[pcSt.nt, { color: c.muted }]}>La Sessione c’è solo dove sei Master: crea una lobby dall’app Lobby.</Text>
      </View>
    );
  const run = (f: () => Promise<unknown>, ok: string) =>
    f().then(
      () => (ov.toast(ok), setSheet(null)),
      (e) => ov.toast(e instanceof Error ? e.message : String(e)),
    );
  const players = lobby.members.filter((m) => m.role !== 'gm').map((m) => ({ id: m.id, name: m.name }));
  return (
    <View style={pc.page}>
      <Group lobby={lobby} />
      <TutTarget id="ses-fight" style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <SessionBar lobby={lobby} />
        <View style={[pcSt.col, { flex: 1, backgroundColor: c.surface }]}>
          <Incontri view="fight" />
        </View>
      </TutTarget>
      <TutTarget id="ses-side" style={{ width: 350, gap: 12, minHeight: 0 }}>
        <View style={[pcSt.card, { backgroundColor: c.surface, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }]}>
          {QUICK.map(([k, n, sub, col, d]) => (
            <Pressable key={k} onPress={() => setSheet(k)} style={[pcSt.q, { backgroundColor: c.bg }]} accessibilityRole="button">
              <View style={[pcSt.qi, { backgroundColor: col }]}>
                <RailIcon d={d} color="#FFFFFF" size={16} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[pcSt.qn2, { color: c.ink }]} numberOfLines={1}>
                  {n}
                </Text>
                <Text style={[pc.mono, { color: c.muted, fontSize: 8.5 }]}>{sub}</Text>
              </View>
            </Pressable>
          ))}
        </View>
        <View style={[pcSt.tabs, { backgroundColor: c.surface }]} accessibilityRole="tablist">
          {['Registro tiri', 'Chat', 'Appunti'].map((n, i) => (
            <Pressable key={n} onPress={() => setTab(i)} style={[pcSt.tab, tab === i && { backgroundColor: c.dark ? '#FFFFFF' : P.ink }]} accessibilityRole="tab" accessibilityState={{ selected: tab === i }}>
              <Text style={[pcSt.tabT, { color: tab === i ? (c.dark ? P.ink : '#FFFFFF') : c.ink }]}>{n}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[pcSt.col, { flex: 1 }, tab === 1 && { backgroundColor: c.surface }]}>{tab === 0 ? <RollLogScreen id={lobby.id} embedded /> : tab === 1 ? <ChatScreen id={lobby.id} embedded /> : <QuickNote />}</View>
      </TutTarget>
      <AnnSheet lobby={lobby} visible={sheet === 'ann'} onClose={() => setSheet(null)} onSend={(b, t) => run(() => cloud.sendNotice(lobby.id, 'ann', b, {}, t), 'Annuncio inviato')} />
      <RewardSheet lobby={lobby} visible={sheet === 'rew'} onClose={() => setSheet(null)} onSend={(b, p, t) => run(() => cloud.sendNotice(lobby.id, 'reward', b, p, t), 'Ricompensa inviata')} />
      <AskSheet visible={sheet === 'ask'} players={players} onClose={() => setSheet(null)} onAsk={(label, targets, secret) => void run(() => cloud.askRoll(lobby.id, label, targets, secret), 'Richiesta mandata')} />
      <DiceSheet
        visible={sheet === 'dice'}
        onClose={() => setSheet(null)}
        onSecret={(r) => void cloud.logSession(lobby.id, 'roll', 'Tiro segreto: ' + r.successes + (r.successes === 1 ? ' successo' : ' successi') + ' su ' + r.dice.length + '.').catch(() => {})}
        onShow={(r, why) => void run(() => cloud.sendNotice(lobby.id, 'ann', why, { dice: r.dice, successes: r.successes }, null), 'Tiro mostrato a tutti')}
      />
    </View>
  );
}

const pcSt = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  h: { fontFamily: F.display, fontSize: 18 },
  card: { borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  av: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.display, fontSize: 14, color: '#FFFFFF' },
  pn: { flex: 1, fontFamily: F.bodyBold, fontSize: 15 },
  ps: { fontFamily: F.body, fontSize: 12 },
  mon: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mn: { fontFamily: F.bodyBold, fontSize: 13.5, flexShrink: 1 },
  cond: { height: 18, paddingHorizontal: 6, borderRadius: 9, justifyContent: 'center' },
  condT: { fontFamily: F.monoBold, fontSize: 8.5 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  st: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stT: { fontFamily: F.bodyBold, fontSize: 15 },
  nt: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18 },
  big: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 14 },
  col: { borderRadius: 20, overflow: 'hidden', minHeight: 0 },
  sess: { borderRadius: 20, paddingVertical: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  sb: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center' },
  sbT: { fontFamily: F.bodyBold, fontSize: 12.5, color: '#FFFFFF' },
  q: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 16 },
  qi: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  qn2: { fontFamily: F.bodyBold, fontSize: 13 },
  tabs: { flexDirection: 'row', gap: 3, padding: 4, borderRadius: 22 },
  tab: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabT: { fontFamily: F.bodyBold, fontSize: 13 },
  qn: { minHeight: 120, borderRadius: 16, padding: 14, fontFamily: F.body, fontSize: 14, lineHeight: 20, textAlignVertical: 'top' },
});
