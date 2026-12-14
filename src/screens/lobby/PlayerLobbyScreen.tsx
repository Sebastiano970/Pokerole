// Pagina di una lobby vista da un giocatore: chi è il Master, chi gioca, quale tuo allenatore porti, esci
import { useContext, useEffect, useState } from 'react';
import { Pressable, ScrollView as RNScroll, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud, useColors, useMySheets, useTrainer } from '../../state/store';
import { LookCard } from '../../ui/LookCard';
import { MX, TW } from '../../ui/CardDeco';
import { BecomeMaster } from './LobbyEntry';
import { lookOf } from '../../core/look';
import { repairTrainer } from '../../core/trainer';
import type { Sheet } from '../../core/types';
import { useNav } from '../../state/nav';
import { LobbyCap } from './LobbyEntry';
import { PlayerSession } from './Session';
import { ChatEntry } from './ChatScreen';
import { useLobbyFeed } from '../../state/lobbyFeed';
import { useShellMaybe } from '../shell/ShellCtx';
import { Btn, Muted } from '../../ui/kit';
import { useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { Avatar } from '../trainer/PhotoEditor';
import { LobbyCode, TrainerChips } from './LobbyParts';
import type { RosterEntry } from '../../state/cloud';
import { useRoster } from '../../state/lobbyRows';
import { PhotoViewer, type ViewTarget } from '../trainer/PhotoViewer';
import { ProposeTrade, TradeList } from './TradeUI';
import { LobbyNotes } from './LobbyNotes';
import { useSeenNpcs } from '../../state/npcs';
import { NpcPlayerView, NpcRow } from '../master/Npc';
import type { NpcSeen } from '../../core/npc';
import { BottomSheet } from '../../ui/overlays/BottomSheet';
import { useFightView } from '../../state/fight';
import { Pulse } from '../master/encParts';
import { PcCard, pc, SlashCtx } from '../desk/pc/pcTheme';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function PlayerLobbyScreen({ id }: { id: string }) {
  const c = useColors();
  const nav = useNav();
  const ov = useOverlay();
  const ins = useSafeAreaInsets();
  const sh = useShellMaybe();
  // dentro il PC (riquadri della shell PC): pagina a colonne
  const pcMode = useContext(SlashCtx) != null;
  const cloud = useCloud();
  const { list, t: cur, select } = useTrainer();
  const lobby = cloud.lobbies.find((l) => l.id === id);
  const { feed, reload: reloadFeed } = useLobbyFeed(id);
  // chi c'è, con l'allenatore che porta (nome e foto): lo vedono tutti i membri
  const [view, setView] = useState<ViewTarget | null>(null);
  const [cw, setCw] = useState(0);
  const [gw, setGw] = useState(0);
  const mySheets = useMySheets();
  const [swap, setSwap] = useState<{ user: string; name: string } | null>(null);
  // personaggi che conosci: si ricaricano quando arriva un avviso della lobby (Nuovo personaggio, Scoperto qualcosa)
  const npcs = useSeenNpcs(id, feed.length + feed.filter((f) => f.kind === 'ann').length * 1000);
  const [npc, setNpc] = useState<NpcSeen | null>(null);
  const memberKey = lobby?.members.map((m) => m.id + m.name).join(',') ?? '';
  const roster = useRoster(id, memberKey);
  if (!lobby)
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <LobbyCap sub="GIOCATORE" />
        <Muted style={{ margin: 20 }}>Non fai più parte di questa lobby.</Muted>
      </View>
    );
  const gm = lobby.members.find((m) => m.role === 'gm');
  const others = lobby.members.filter((m) => m.role !== 'gm' && m.id !== cloud.user?.id);
  const mine = list.filter((t) => t.lobby === id);
  const fightV = <FightBanner lobby={id} />;
  const sessionV = <PlayerSession lobby={lobby} feed={feed} reload={reloadFeed} />;
  const npcV = (
    <>
      {npcs && npcs.length ? (
        <View style={[st.card, { backgroundColor: c.surface, borderColor: c.line, gap: 8 }]}>
          <Text style={[st.h, { color: c.ink }]}>Personaggi</Text>
          <Muted>Le persone che avete incontrato e quello che sai di loro.</Muted>
          {npcs.map((n) => (
            <NpcRow key={n.id} n={n} onPress={() => setNpc(n)} />
          ))}
        </View>
      ) : null}
    </>
  );
  const mineV = (
    <>
      {/* bozza L2: la tessera dell'allenatore portato qui, «STUDIO ›», e sotto chi porti */}
      <View style={{ gap: 8 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'space-between',
          }}
        >
          <Text style={[st.h, { color: c.ink, fontSize: 19 }]}>Il tuo allenatore qui</Text>
          <Pressable onPress={() => nav.push({ name: 'studio' })} hitSlop={8} accessibilityRole="link">
            <Text style={st.studio}>STUDIO ›</Text>
          </Pressable>
        </View>
        {mine.length ? (
          <View onLayout={(e) => setCw(e.nativeEvent.layout.width)}>
            <Pressable onPress={() => (mine[0].id === cur.id ? sh?.open('trainer') : select(mine[0].id))} accessibilityLabel={'Apri la scheda di ' + (mine[0].name || 'Senza nome')}>
              {cw ? <LookCard L={lookOf(mine[0])} t={mine[0]} comps={mySheets.filter((x) => x.owner === mine[0].id)} width={Math.min(cw, CARD_MAX)} live /> : null}
            </Pressable>
          </View>
        ) : (
          <Muted>Non hai ancora portato un allenatore: scegline uno qui sotto.</Muted>
        )}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <Text style={[st.meS, { color: c.muted }]}>{mine.length ? 'Porti:' : 'Porta:'}</Text>
          <View style={{ flex: 1 }}>
            <TrainerChips
              value={mine[0]?.id ?? null}
              onChange={(tid) => {
                cloud.bringTrainer(id, tid);
                select(tid);
                ov.toast('Ora porti ' + (list.find((x) => x.id === tid)?.name || 'questo allenatore') + ' in «' + lobby.name + '»');
              }}
            />
          </View>
        </View>
        <Muted>Il Master vede solo questo allenatore e i suoi Pokémon. Gli altri tuoi allenatori restano privati.</Muted>
      </View>
    </>
  );
  const whoV = (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          marginTop: 4,
        }}
      >
        <Text style={[st.h, { color: c.ink, fontSize: 19 }]}>Chi c'è</Text>
        <Text style={[st.studio, { color: c.muted }]}>TOCCA PER LA FOTO</Text>
      </View>
      {roster && roster.some((m) => m.trainers.some((x) => x.card)) ? (
        <>
          {roster
            .filter((m) => !m.trainers.length)
            .map((m) => {
              const me = m.user === cloud.user?.id;
              return (
                <View key={m.user} style={[st.prow, { backgroundColor: c.surface }]}>
                  <LinearGradient colors={m.role === 'gm' ? ['#3A3F52', '#15161C'] : ['#FFD27F', '#FF9A86']} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={st.av}>
                    <Text style={st.avT}>{(m.nick || '?').slice(0, 1).toUpperCase()}</Text>
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.whoN, { color: c.ink }]} numberOfLines={1}>
                      {(m.nick || 'Senza nome') + (me ? ' (tu)' : '')}
                    </Text>
                    <Text style={[st.rtN, { color: c.muted }]} numberOfLines={1}>
                      {m.role === 'gm' ? 'Master' : 'Nessun allenatore qui'}
                    </Text>
                  </View>
                </View>
              );
            })}
          {/* bozza L2: la tessera completa di ogni giocatore; si tocca per la foto intera, sotto chi è e «Scambia» */}
          <View onLayout={(e) => setGw(e.nativeEvent.layout.width)}>
            {gw ? (
              <CardRow pc={pcMode} w={pcMode ? 0 : Math.min(gw * 0.8, 320)} gw={gw}>
                {roster.flatMap((m) => {
                  const me = m.user === cloud.user?.id;
                  const cols = Math.max(1, Math.floor((gw + 14) / (CARD_MIN + 14)));
                  // PC: griglia; telefono: carosello, una tessera per volta (si vede un pezzo della prossima)
                  const w = pcMode ? Math.min(CARD_MAX, (gw - 14 * (cols - 1)) / cols) : Math.min(gw * 0.8, 320);
                  const who = (m.role === 'gm' ? 'MASTER' : 'GIOCATORE') + ' · ' + (m.nick || 'Senza nome').toUpperCase() + (me ? ' (TU)' : '');
                  if (!m.trainers.length) return [];
                  return m.trainers.map((tr) => {
                    const t = repairTrainer({
                      ...(tr.card ?? {}),
                      id: tr.id,
                      name: tr.card?.name ?? tr.name ?? '',
                      player: tr.card?.player || m.nick || '',
                      photo: tr.card?.photo ?? tr.photo ?? undefined,
                    });
                    const comps = (tr.comps ?? []) as unknown as Sheet[];
                    const full = () =>
                      t.photo &&
                      setView({
                        photo: t.photo,
                        title: t.name || 'Senza nome',
                        sub: (m.role === 'gm' ? 'Master: ' : 'Giocatore: ') + (m.nick || ''),
                      });
                    return (
                      <View key={m.user + tr.id} style={{ width: w, gap: 8 }}>
                        <Pressable onPress={full} accessibilityRole="imagebutton" accessibilityLabel={'Foto intera di ' + (t.name || 'Senza nome')}>
                          {/* i Pokémon degli altri giocatori restano privati: sulla loro tessera non compaiono */}
                          <LookCard L={lookOf(t)} t={t} comps={me ? comps : []} width={w} noTeam={!me} />
                        </Pressable>
                        {/* sotto la tessera, allineato al suo bordo (la tessera lascia spazio ai lati per le decorazioni) */}
                        <Text style={[st.who2, { color: c.muted, paddingHorizontal: (w * MX) / TW }]} numberOfLines={1}>
                          {who}
                        </Text>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                            paddingHorizontal: (w * MX) / TW,
                          }}
                        >
                          {t.photo ? (
                            <Pressable onPress={full} style={[st.swapB, { backgroundColor: c.soft }]} accessibilityRole="button">
                              <Text style={[st.swapT, { color: c.ink }]}>Foto intera</Text>
                            </Pressable>
                          ) : null}
                          {!me && m.role !== 'gm' && mine.length ? (
                            <Pressable
                              onPress={() =>
                                setSwap({
                                  user: m.user,
                                  name: m.nick || 'questo giocatore',
                                })
                              }
                              style={[st.swapB, { backgroundColor: c.ink }]}
                              accessibilityRole="button"
                              accessibilityLabel={'Proponi uno scambio a ' + (m.nick || 'questo giocatore')}
                            >
                              <Text style={[st.swapT, { color: c.bg }]}>Scambia</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    );
                  });
                })}
              </CardRow>
            ) : null}
          </View>
        </>
      ) : (
        <View style={[st.card, { backgroundColor: c.surface, borderColor: c.line }]}>
          {roster ? (
            <>
              {roster.map((m) => {
                const me = m.user === cloud.user?.id;
                return (
                  <View key={m.user} style={[st.prow, { backgroundColor: c.soft }]}>
                    <Pressable
                      onPress={() => {
                        const t0 = m.trainers.find((x) => x.photo);
                        if (t0?.photo)
                          setView({
                            photo: t0.photo,
                            title: t0.name || 'Senza nome',
                            sub: (m.role === 'gm' ? 'Master: ' : 'Giocatore: ') + (m.nick || ''),
                          });
                      }}
                      accessibilityLabel={'Foto di ' + (m.trainers[0]?.name || m.nick || 'questo giocatore')}
                    >
                      {m.trainers[0]?.photo ? (
                        <Avatar photo={m.trainers[0].photo ?? undefined} size={46} />
                      ) : (
                        <LinearGradient
                          colors={m.role === 'gm' ? ['#3A3F52', '#15161C'] : me ? ['#7FE3D2', '#7B8CF7'] : ['#FFD27F', '#FF9A86']}
                          start={{ x: 0.3, y: 0 }}
                          end={{ x: 0.7, y: 1 }}
                          style={st.av}
                        >
                          <Text style={st.avT}>{(m.nick || '?').slice(0, 1).toUpperCase()}</Text>
                        </LinearGradient>
                      )}
                    </Pressable>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[st.whoN, { color: c.ink }]} numberOfLines={1}>
                        {(m.nick || 'Senza nome') + (me ? ' (tu)' : '')}
                      </Text>
                      <Text style={[st.rtN, { color: c.muted }]} numberOfLines={1}>
                        {m.role === 'gm' ? 'Master' : m.trainers.map((x) => x.name || 'Senza nome').join(', ') || 'Nessun allenatore'}
                      </Text>
                    </View>
                    {!me && m.role !== 'gm' && mine.length && m.trainers.length ? (
                      <Pressable
                        onPress={() =>
                          setSwap({
                            user: m.user,
                            name: m.nick || 'questo giocatore',
                          })
                        }
                        style={[st.swapB, { backgroundColor: c.ink }]}
                        accessibilityRole="button"
                        accessibilityLabel={'Proponi uno scambio a ' + (m.nick || 'questo giocatore')}
                      >
                        <Text style={[st.swapT, { color: c.bg }]}>Scambia</Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
              {roster.length < 2 ? (
                <Muted style={{ marginTop: 6 }}>Per ora sei l'unico giocatore.</Muted>
              ) : (
                <Muted style={{ marginTop: 6 }}>Tocca un personaggio per vedere la sua foto a schermo intero.</Muted>
              )}
            </>
          ) : (
            <>
              <View style={st.who}>
                <View style={[st.badge, { backgroundColor: c.ink }]}>
                  <Text style={[st.badgeT, { color: c.bg }]}>Master</Text>
                </View>
                <Text style={[st.whoN, { color: c.ink }]}>{gm?.name || '—'}</Text>
              </View>
              {others.map((m) => (
                <View key={m.id} style={st.who}>
                  <View style={[st.badge, { backgroundColor: c.soft }]}>
                    <Text style={[st.badgeT, { color: c.ink }]}>Giocatore</Text>
                  </View>
                  <Text style={[st.whoN, { color: c.ink }]}>{m.name || 'Senza nome'}</Text>
                </View>
              ))}
            </>
          )}
        </View>
      )}
    </>
  );
  const tradeV = (
    <>
      {mine.length && roster && roster.some((m) => m.user !== cloud.user?.id && m.role !== 'gm' && m.trainers.length) ? (
        <View style={[st.card, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Text style={[st.h, { color: c.ink }]}>Scambi</Text>
          <TradeList lobby={id} />
          <Muted style={{ marginTop: 8 }}>Premi «Scambia» accanto a un giocatore per offrirgli uno dei tuoi Pokémon. Lui sceglie cosa darti in cambio, poi confermi tu.</Muted>
        </View>
      ) : null}
    </>
  );
  const overlays = (
    <>
      <PhotoViewer target={view} onClose={() => setView(null)} />
      <BottomSheet visible={!!npc} onClose={() => setNpc(null)}>
        {npc ? <NpcPlayerView n={npc} /> : null}
      </BottomSheet>
      <ProposeTrade lobby={id} to={swap?.user ?? null} toName={swap?.name ?? ''} onClose={() => setSwap(null)} />
    </>
  );
  const exitV = (
    <>
      <Btn
        kind="danger"
        label="Esci dalla lobby"
        onPress={() =>
          ov.confirm('Uscire da «' + lobby.name + '»?', 'Il Master non vedrà più i tuoi allenatori e i tuoi Pokémon. Le schede restano tue. Per rientrare servirà di nuovo il codice.', 'Esci', () =>
            cloud.leaveLobby(id).then(
              () => {
                nav.pop();
                ov.toast('Sei uscito dalla lobby');
              },
              (e) => ov.toast(msg(e)),
            ),
          )
        }
      />
    </>
  );
  if (pcMode)
    // PC: pagina a colonne (stile delle pagine PC), non il telefono allargato. La chat e gli avvisi sono già nella
    // pagina Lobby del PC: a sinistra sessione, il tuo allenatore, personaggi, scambi e appunti; a destra chi c'è con le tessere
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <LobbyCap sub="GIOCATORE" />
        <View style={pc.page}>
          <ScrollView style={{ width: 400, flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingBottom: 20 }}>
            {fightV}
            {sessionV}
            <PcCard style={{ backgroundColor: c.surface }}>{mineV}</PcCard>
            {npcV}
            {tradeV}
            <LobbyNotes lobby={id} />
            <LobbyCode lobby={lobby} />
            <BecomeMaster />
            {exitV}
          </ScrollView>
          <PcCard style={{ flex: 1, minWidth: 0, backgroundColor: c.surface, paddingBottom: 0 }}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: 16 }}>
              {whoV}
            </ScrollView>
          </PcCard>
        </View>
        {overlays}
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <LobbyCap sub="GIOCATORE" />
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingTop: 12,
          paddingBottom: ins.bottom + 40 + (sh?.barH ?? 0),
          gap: 12,
        }}
      >
        {fightV}
        {sessionV}
        <ChatEntry lobby={id} />
        {npcV}
        {mineV}
        {whoV}
        {tradeV}
        <LobbyNotes lobby={id} />
        <LobbyCode lobby={lobby} />
        {overlays}
        <BecomeMaster />
        {exitV}
      </ScrollView>
    </View>
  );
}

/** tessera: misure della bozza (358 × 214), al massimo un po' più grande su PC */
// tessere verticali (tipo profilo)
const CARD_MIN = 340;
const CARD_MAX = 360;

const st = StyleSheet.create({
  who2: { fontFamily: F.monoBold, fontSize: 10.5, letterSpacing: 0.8 },
  kicker: { fontFamily: F.bodySemi, fontSize: 13 },
  studio: { fontFamily: F.monoBold, fontSize: 10.5, color: '#0B6F8F' },
  title: { fontFamily: F.display, fontSize: 26 },
  card: { borderWidth: 0, borderRadius: 26, padding: 16 },
  h: { fontFamily: F.display, fontSize: 18, marginBottom: 10 },
  me: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 10,
  },
  meN: { fontFamily: F.bodyBold, fontSize: 16 },
  meS: { fontFamily: F.body, fontSize: 13 },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  whoN: { fontFamily: F.bodyBold, fontSize: 15, flexShrink: 1 },
  rt: { alignItems: 'center', gap: 2, width: 64 },
  rtN: { fontFamily: F.bodySemi, fontSize: 12.5 },
  swapB: {
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 38,
    justifyContent: 'center',
  },
  prow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 72,
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },
  av: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avT: { fontFamily: F.bodyBold, fontSize: 18, color: '#FFFFFF' },
  swapT: { fontFamily: F.bodyBold, fontSize: 13 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeT: { fontFamily: F.bodyBold, fontSize: 12 },
});

/** lotta guidata in corso nella lobby: porta a «Incontri» */
function FightBanner({ lobby }: { lobby: string }) {
  const c = useColors();
  const sh = useShellMaybe();
  const nav = useNav();
  const { pub } = useFightView(lobby);
  if (!pub || (!pub.live && !pub.end)) return null;
  return (
    <Pressable
      onPress={() => (sh ? sh.open('enc') : nav.push({ name: 'incontri' }))}
      style={({ pressed }) => [
        fb.card,
        {
          backgroundColor: '#13202A',
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Apri Incontri"
    >
      <Pulse>
        <View style={[fb.dot, { backgroundColor: pub.live ? '#3FD483' : '#F2C81E' }]} />
      </Pulse>
      <View style={{ flex: 1 }}>
        <Text style={fb.t}>{pub.live ? 'Lotta in corso · round ' + pub.round : 'Lotta finita: guarda il riepilogo'}</Text>
        <Text style={[fb.s, { color: '#9FB3BF' }]}>Tocca per aprire Incontri</Text>
      </View>
      <Text
        style={{
          color: c.bg === '#FFFFFF' ? '#FFFFFF' : '#FFFFFF',
          fontSize: 18,
        }}
      >
        ›
      </Text>
    </Pressable>
  );
}
const fb = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  t: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  s: { fontFamily: F.body, fontSize: 12 },
});

/** «Chi c'è»: su PC le tessere in griglia; sul telefono un carosello che scorre a destra e sinistra, con i pallini sotto */
function CardRow({ pc, w, gw, children }: { pc: boolean; w: number; gw: number; children: React.ReactNode }) {
  const c = useColors();
  const [i, setI] = useState(0);
  const items = Array.isArray(children) ? children.flat().filter(Boolean) : [children];
  if (pc) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{children}</View>;
  const step = w + 14;
  return (
    <View style={{ gap: 10 }}>
      <RNScroll
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ gap: 14, paddingRight: Math.max(0, gw - w) }}
        onScroll={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / step))}
        scrollEventThrottle={32}
        style={{ marginRight: -16 }}
      >
        {children}
      </RNScroll>
      {items.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          {items.map((_, k) => (
            <View key={k} style={{ width: k === i ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: k === i ? c.ink : c.line }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
