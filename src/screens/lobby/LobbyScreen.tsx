// Pannello del Master: i giocatori della lobby, con allenatore e Pokémon aggiornati in tempo reale (sola lettura)
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud, useColors } from '../../state/store';
import { useNav } from '../../state/nav';
import { repairTrainer, trainerHpMax, trainerWpMax, type Trainer } from '../../core/trainer';
import { repairSheet } from '../../core/rules';
import type { Sheet } from '../../core/types';
import { RANKS } from '../../core/constants';
import { Btn, Muted, RankBall, SegBar } from '../../ui/kit';
import { hpColor } from '../../ui/poster';
import { IconChevron } from '../../ui/icons';
import { useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { LookCard } from '../../ui/LookCard';
import { lookOf } from '../../core/look';
import { Avatar } from '../trainer/PhotoEditor';
import { SheetTile } from '../home/SheetTile';
import { GmShowcase } from './LobbyParts';
import { GmCampaign } from './GmCampaign';
import { GmSession } from './Session';
import { ChatEntry } from './ChatScreen';
import { useLobbyFeed } from '../../state/lobbyFeed';
import { useLobbyRows } from '../../state/lobbyRows';
import { LobbyCap } from './LobbyEntry';
import { useShellMaybe } from '../shell/ShellCtx';
import { PhotoViewer, type ViewTarget } from '../trainer/PhotoViewer';
import { GivePokemon, GiveTrainer } from './Give';
import { LobbyNotes } from './LobbyNotes';

const GAP = 12;

/** solo le foto che si vedono anche su un altro dispositivo (non i file del telefono di qualcun altro) */
const sharedPhoto = (t: Trainer) => (t.photo && /^(https?:|data:|pf:)/.test(t.photo.uri) ? t.photo : undefined);

export default function LobbyScreen({ id }: { id: string }) {
  const c = useColors();
  const nav = useNav();
  const ov = useOverlay();
  const ins = useSafeAreaInsets();
  const sh = useShellMaybe();
  const cloud = useCloud();
  const lobby = cloud.lobbies.find((l) => l.id === id);
  const [w, setW] = useState(0);
  const [view, setView] = useState<ViewTarget | null>(null);
  /* consegna in corso: a chi */
  const [giveMon, setGiveMon] = useState<{ user: string; trainer: string; who: string } | null>(null);
  const [giveTr, setGiveTr] = useState<{ user: string; who: string } | null>(null);
  const { feed, reload: reloadFeed } = useLobbyFeed(id);
  const { rows, err, load } = useLobbyRows(id);

  const openMon = (owner: string, player: string, trainer: string, sid: string) =>
    nav.push({ name: 'rsheet', id: sid, owner, trainer, lobby: id, player: player || 'giocatore' });
  const players = useMemo(() => (lobby ? lobby.members.filter((m) => m.role !== 'gm') : []), [lobby]);
  const data = useMemo(() => {
    const tr = (rows?.trainers ?? []).map((r) => ({ owner: r.owner, t: repairTrainer(r.data) }));
    const sh = (rows?.sheets ?? []).map((r) => repairSheet(r.data as Partial<Sheet>, 0)).filter((x): x is Sheet => !!x);
    return { tr, sh };
  }, [rows]);

  if (!lobby)
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <LobbyCap sub="MASTER" />
        <Muted style={{ margin: 20 }}>Questa lobby non esiste più, oppure non ne fai più parte.</Muted>
      </View>
    );

  // le miniature stanno dentro la scheda del giocatore (14 di margine per lato)
  const inner = Math.max(0, w - 30);
  const cols = Math.max(2, Math.min(4, Math.floor((inner + GAP) / (190 + GAP))));
  const tw = inner ? Math.floor((inner - GAP * (cols - 1)) / cols) - 1 : 150;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <LobbyCap sub="MASTER" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: ins.bottom + 40 + (sh?.barH ?? 0) }}>
        <GmCampaign lobby={lobby} />
        <View style={{ marginTop: 12 }}>
          <GmSession lobby={lobby} feed={feed} rows={rows} onChanged={() => { reloadFeed(); load(); }} after={<ChatEntry lobby={id} />} />
        </View>
        <GmShowcase lobby={lobby} />
        <View style={{ marginTop: 16 }}>
          <LobbyNotes lobby={id} gm />
        </View>
        {err ? <Text style={st.err}>{err}</Text> : null}
        {!players.length ? (
          <View style={[st.empty, { borderColor: c.line }]}>
            <Text style={[st.emptyT, { color: c.ink }]}>Nessun giocatore, per ora.</Text>
            <Muted>Manda il codice ai giocatori: lo scrivono in «Lobby» → «Entra con un codice» e scelgono quale allenatore portare.</Muted>
          </View>
        ) : null}
        {players.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 18 }}>
            <Text style={[st.h2, { color: c.ink }]}>Giocatori</Text>
            <Text style={[st.mono, { color: c.muted }]}>{players.length + (players.length === 1 ? ' GIOCATORE' : ' GIOCATORI')}</Text>
          </View>
        ) : null}
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {players.map((p) => {
            const mine = data.tr.filter((x) => x.owner === p.id).map((x) => x.t);
            return (
              <View key={p.id} style={[st.player, { borderColor: c.line, backgroundColor: c.surface }]}>
                <View style={st.pHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={[st.pName, { color: c.ink }]} numberOfLines={1}>{p.name || 'Giocatore senza nome'}</Text>
                    <Text style={[st.pSub, { color: c.muted }]}>{mine.length ? (mine.length === 1 ? '1 allenatore in gioco' : mine.length + ' allenatori in gioco') : 'Non ha ancora portato un allenatore'}</Text>
                  </View>
                  <Btn small label="Consegna un allenatore" style={{ backgroundColor: c.soft }} onPress={() => setGiveTr({ user: p.id, who: p.name || 'giocatore' })} />
                  <Btn
                    small
                    kind="danger"
                    label="Togli"
                    onPress={() =>
                      ov.confirm('Togliere ' + (p.name || 'questo giocatore') + '?', 'Non vedrai più il suo allenatore e i suoi Pokémon. Potrà rientrare solo con il codice (se vuoi impedirlo, genera un codice nuovo).', 'Togli', () =>
                        cloud.kick(id, p.id).then(
                          () => ov.toast((p.name || 'Giocatore') + ' tolto dalla lobby'),
                          (e) => ov.toast(e instanceof Error ? e.message : String(e)),
                        ),
                      )
                    }
                  />
                </View>
                {mine.map((t) => {
                  const team = data.sh.filter((s) => s.owner === t.id && !s.wild && s.team);
                  const box = data.sh.filter((s) => s.owner === t.id && !s.wild && !s.team);
                  const hpM = trainerHpMax(t), wpM = trainerWpMax(t);
                  return (
                    <View key={t.id} style={{ marginTop: 10 }}>
                      {/* bozza L1: la tessera dell'allenatore del giocatore */}
                      {w ? (
                        <Pressable onPress={() => nav.push({ name: 'rtrainer', id: t.id, owner: p.id, lobby: id, player: p.name || 'giocatore' })} accessibilityLabel={'Apri l\'allenatore ' + (t.name || 'senza nome')} style={{ alignItems: 'center' }}>
                          <LookCard L={lookOf(t)} t={t} comps={data.sh.filter((s) => s.owner === t.id && !s.wild)} width={Math.min(w - 20, 320)} live />
                        </Pressable>
                      ) : null}
                      <Pressable
                        onPress={() => nav.push({ name: 'rtrainer', id: t.id, owner: p.id, lobby: id, player: p.name || 'giocatore' })}
                        style={({ pressed }) => [st.tCard, { marginTop: 10, backgroundColor: pressed ? c.line : c.soft }]}
                        accessibilityLabel={'Apri l\'allenatore ' + (t.name || 'senza nome')}
                      >
                        <Pressable
                          onPress={() => {
                            const ph = sharedPhoto(t);
                            if (ph) setView({ photo: ph, title: t.name || 'Senza nome', sub: 'Allenatore di ' + (p.name || 'giocatore') });
                          }}
                          accessibilityLabel="Guarda la foto a schermo intero"
                        >
                          <Avatar photo={sharedPhoto(t)} avatar={t.avatar} size={52} />
                        </Pressable>
                        <View style={{ flex: 1, gap: 4 }}>
                          <Text style={[st.tName, { color: c.ink }]} numberOfLines={1}>{t.name || 'Allenatore senza nome'}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <RankBall rank={RANKS[t.rank] ?? 'Starter'} size={16} />
                            <Text style={[st.pSub, { color: c.muted }]}>{(RANKS[t.rank] ?? '') + ', ' + t.money.toLocaleString('it-IT') + ' ₽'}</Text>
                          </View>
                          <View style={st.stat}>
                            <Text style={[st.statL, { color: c.muted }]}>PS {t.hp}/{hpM}</Text>
                            <View style={{ flex: 1 }}><SegBar value={t.hp} max={hpM} color={hpColor(t.hp, hpM)} track={c.line} height={6} /></View>
                          </View>
                          <View style={st.stat}>
                            <Text style={[st.statL, { color: c.muted }]}>Volontà {t.wp}/{wpM}</Text>
                            <View style={{ flex: 1 }}><SegBar value={t.wp} max={wpM} color={c.ink} track={c.line} height={6} /></View>
                          </View>
                        </View>
                        <IconChevron dir="right" size={18} color={c.muted} />
                      </Pressable>
                      <View style={{ flexDirection: 'row', marginTop: 8 }}>
                        <Btn small label="Consegna un Pokémon" style={{ backgroundColor: c.soft }} onPress={() => setGiveMon({ user: p.id, trainer: t.id, who: t.name || p.name || 'giocatore' })} />
                      </View>
                      <Text style={[st.sec, { color: c.ink }]}>Squadra <Text style={{ color: c.muted, fontFamily: F.bodySemi }}>{team.length}/6</Text></Text>
                      {team.length ? (
                        <View style={st.grid}>
                          {team.map((s) => (
                            <Pressable key={s.id} onPress={() => openMon(p.id, p.name, t.id, s.id)} accessibilityLabel={'Apri ' + (s.name || s.species)}>
                              <SheetTile s={s} w={tw} />
                            </Pressable>
                          ))}
                        </View>
                      ) : (
                        <Muted>Nessun Pokémon in squadra.</Muted>
                      )}
                      {box.length ? (
                        <>
                          <Text style={[st.sec, { color: c.ink }]}>Box del PC <Text style={{ color: c.muted, fontFamily: F.bodySemi }}>{box.length}</Text></Text>
                          <View style={st.grid}>
                            {box.map((s) => (
                              <Pressable key={s.id} onPress={() => openMon(p.id, p.name, t.id, s.id)} accessibilityLabel={'Apri ' + (s.name || s.species)}>
                                <SheetTile s={s} w={tw} />
                              </Pressable>
                            ))}
                          </View>
                        </>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>
        <PhotoViewer target={view} onClose={() => setView(null)} />
        {giveMon ? <GivePokemon visible onClose={() => setGiveMon(null)} lobby={id} toUser={giveMon.user} toTrainer={giveMon.trainer} who={giveMon.who} /> : null}
        {giveTr ? <GiveTrainer visible onClose={() => setGiveTr(null)} lobby={id} toUser={giveTr.user} who={giveTr.who} /> : null}
        {rows ? <Muted style={{ textAlign: 'center', marginTop: 18 }}>Tocca un allenatore o un Pokémon per modificarlo: le modifiche arrivano subito al giocatore.</Muted> : <Muted style={{ textAlign: 'center', marginTop: 18 }}>Carico…</Muted>}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  kicker: { fontFamily: F.bodySemi, fontSize: 13 },
  title: { fontFamily: F.display, fontSize: 26 },
  err: { color: '#d0453a', fontFamily: F.bodySemi, fontSize: 14, marginTop: 10 },
  empty: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 20, padding: 18, marginTop: 16, gap: 6 },
  emptyT: { fontFamily: F.display, fontSize: 18 },
  player: { borderWidth: 0, borderRadius: 26, padding: 10, marginTop: 10 },
  h2: { fontFamily: F.display, fontSize: 19 },
  mono: { fontFamily: F.mono, fontSize: 10.5 },
  pHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pName: { fontFamily: F.bodyBold, fontSize: 14 },
  pSub: { fontFamily: F.body, fontSize: 13 },
  tCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, padding: 12 },
  open: { fontFamily: F.bodyBold, fontSize: 14, alignSelf: 'flex-start' },
  tName: { fontFamily: F.bodyBold, fontSize: 17 },
  stat: { gap: 3 },
  statL: { fontFamily: F.bodySemi, fontSize: 12 },
  bar: { height: 7, borderRadius: 4, overflow: 'hidden' },
  sec: { fontFamily: F.bodyBold, fontSize: 16, marginTop: 14, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
});
