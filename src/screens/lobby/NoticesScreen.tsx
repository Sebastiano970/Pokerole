// Avvisi del giocatore (bozza L6): annunci, ricompense da ritirare, richieste di tiro, inizio e fine sessione.
// «Da fare» = tiri chiesti a cui non hai risposto e ricompense non ritirate.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ScrollView } from '../../ui/scroll';
import { useCloud, useColors, useSettings, useTrainer } from '../../state/store';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { Image } from '../../ui/Img';
import { F } from '../../ui/theme';
import { CrtBox } from '../../ui/CrtBox';
import { Roto } from '../../ui/Roto';
import { Capsule } from '../shell/Capsule';
import { useShellMaybe } from '../shell/ShellCtx';
import { useLobbyFeed } from '../../state/lobbyFeed';
import { applyReward, parseReward, rewardText } from '../../core/session';
import { CAT_BY } from '../../core/inventory';
import type { Trainer } from '../../core/trainer';
import type { Notice, RollAsk, RollRow } from '../../state/cloudTypes';
import { itemIcon } from '../trainer/Inventory';
import { AnswerSheet, AskSheet, useRollLog } from './RollLogScreen';
import { AnnSheet, applyScene, RewardSheet, SceneSheet } from './Session';

const INK = '#13202A';
const COL = { ask: '#1BA6CF', reward: '#B07A12', ann: '#D8402B', session: '#2E9E62' };
const ICON = {
  ask: 'M5 4h14v16H5z M9 8h.01 M15 8h.01 M12 12h.01 M9 16h.01 M15 16h.01',
  reward: 'M4 8h16v4H4z M6 12v8h12v-8 M12 8v12 M12 8c-2-4-6-3-5 0 M12 8c2-4 6-3 5 0',
  ann: 'M4 10v4h3l6 4V6L7 10z M16 9a4 4 0 0 1 0 6',
  session: 'M8 5l11 7-11 7z',
};
type Item = { k: 'notice'; n: Notice; at: string } | { k: 'ask'; a: RollAsk; mine: RollRow | null; at: string };

const hhmm = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const today = new Date().toDateString() === d.toDateString();
  return today ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
};

export function NoticesScreen({ id, embedded }: { id: string; embedded?: boolean }) {
  const cloud = useCloud();
  const gm = cloud.lobbies.find((l) => l.id === id)?.role === 'gm';
  return gm ? <MasterNotices id={id} embedded={embedded} /> : <PlayerNotices id={id} embedded={embedded} />;
}

function PlayerNotices({ id, embedded }: { id: string; embedded?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const tr = useTrainer();
  const { rollMode } = useSettings();
  const lobby = cloud.lobbies.find((l) => l.id === id) ?? null;
  const { feed, reload } = useLobbyFeed(id);
  const { log, load } = useRollLog(id);
  const me = cloud.user?.id ?? '';
  const [f, setF] = useState<'all' | 'todo'>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [answer, setAnswer] = useState<RollAsk | null>(null);
  const here = tr.list.find((t) => t.lobby === id) ?? tr.t;

  const items = useMemo(() => {
    const out: Item[] = feed.filter((n) => n.kind !== 'roll').map((n) => ({ k: 'notice', n, at: n.at }) as Item);
    for (const a of log?.asks ?? []) out.push({ k: 'ask', a, mine: (log?.rolls ?? []).find((r) => r.ask_id === a.id && r.user_id === me) ?? null, at: a.created_at });
    return out.sort((x, y) => (x.at < y.at ? 1 : -1));
  }, [feed, log, me]);
  // i nuovi si vedono col pallino finché resti qui; intanto si segnano letti (il Master vede «letto da»)
  const fresh = useRef<Set<string> | null>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    if (!feed.length) return;
    if (!fresh.current) fresh.current = new Set(feed.filter((n) => !n.read).map((n) => n.id));
    const list = feed.filter((n) => !n.read && n.kind !== 'reward');
    if (list.length) Promise.all(list.map((n) => cloud.markNotice(n.id, 'read').catch(() => {}))).then(reload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed]);
  const todo = (x: Item) => (x.k === 'ask' ? x.a.open && !x.mine : x.n.kind === 'reward' && !x.n.claimed);
  const unread = (x: Item) => (x.k === 'ask' ? !x.mine && x.a.open : x.n.kind === 'reward' ? !x.n.claimed : !!fresh.current?.has(x.n.id));
  const nTodo = items.filter(todo).length;
  const nNew = items.filter(unread).length;
  const nAsk = items.filter((x) => x.k === 'ask' && todo(x)).length;
  const nRew = nTodo - nAsk;
  const shown = f === 'todo' ? items.filter(todo) : items;

  const read = (n: Notice) => {
    if (fresh.current?.delete(n.id)) bump((v) => v + 1);
  };
  const readAll = () => {
    if (!fresh.current?.size) return ov.toast('Niente da segnare: le ricompense si segnano quando le ritiri.');
    fresh.current.clear();
    bump((v) => v + 1);
  };
  const claim = async (n: Notice) => {
    if (busy) return;
    setBusy(n.id);
    try {
      const first = await cloud.markNotice(n.id, 'claim');
      if (first) {
        const r = parseReward(n.payload);
        tr.replaceList(tr.list.map((t: Trainer) => (t.id === here.id ? applyReward(t, r) : t)));
        ov.toast(rewardText(r) + ' nello Zaino di ' + (here.name || 'Senza nome'));
      } else ov.toast('Questa ricompensa l’hai già ritirata');
      reload();
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const say = nTodo
    ? 'Hai ' + [nAsk ? nAsk + (nAsk === 1 ? ' tiro da fare' : ' tiri da fare') : '', nRew ? nRew + (nRew === 1 ? ' ricompensa da ritirare' : ' ricompense da ritirare') : ''].filter(Boolean).join(' e ') + '. Il resto è solo da leggere.'
    : items.length
      ? 'Niente da fare: sei in pari. Qui trovi tutto quello che ha mandato il Master.'
      : 'Ancora niente: annunci, ricompense e richieste di tiro del Master arrivano qui.';

  const back = (
    <Pressable onPress={() => nav.pop()} style={[st.round, { borderColor: c.line, backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel="Indietro">
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M15 6l-6 6 6 6" />
      </Svg>
    </Pressable>
  );

  const head = (kind: keyof typeof COL, k: string, at: string, dot: boolean) => (
    <View style={st.kRow}>
      <View style={[st.ic, { backgroundColor: COL[kind] }]}>
        <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d={ICON[kind]} />
        </Svg>
      </View>
      <Text style={[st.k, { color: COL[kind], flex: 1 }]} numberOfLines={1}>
        {k}
        <Text style={{ color: c.muted }}>{' · ' + hhmm(at)}</Text>
      </Text>
      {dot ? <View style={st.dot} /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {embedded ? null : <Capsule title="Avvisi" sub={nNew ? nNew + (nNew === 1 ? ' NUOVO' : ' NUOVI') : lobby ? lobby.name.toUpperCase() : ''} led="#FF5A4E" left={back} />}
      <ScrollView contentContainerStyle={{ paddingHorizontal: embedded ? 0 : 16, paddingTop: 4, paddingBottom: embedded ? 16 : (sh?.barH ?? 0) + 40, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Roto size={60} mood={nTodo ? 'curious' : 'happy'} />
          <CrtBox key={say} text={say} style={{ flex: 1, marginTop: 8 }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={[st.tabs, { backgroundColor: c.surface }]}>
            {(
              [
                ['all', 'Tutti', items.length],
                ['todo', 'Da fare', nTodo],
              ] as ['all' | 'todo', string, number][]
            ).map(([k, l, n]) => (
              <Pressable key={k} onPress={() => setF(k)} style={[st.tab, f === k && { backgroundColor: INK }]} accessibilityRole="tab" accessibilityState={{ selected: f === k }}>
                <Text style={[st.tabT, { color: f === k ? '#FFFFFF' : c.ink }]}>{l}</Text>
                <Text style={[st.tabN, { color: f === k ? '#FFFFFF' : c.ink }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flex: 1 }} />
          <Pressable onPress={readAll} hitSlop={8} accessibilityRole="button">
            <Text style={st.readAll}>Segna tutti letti</Text>
          </Pressable>
        </View>

        {shown.map((x) => {
          if (x.k === 'ask') {
            const a = x.a;
            const m = x.mine;
            const open = a.open && !m;
            return (
              <View key={'a' + a.id} style={[st.card, { backgroundColor: c.surface, borderColor: open ? COL.ask : 'transparent' }]}>
                {head('ask', 'RICHIESTA DI TIRO' + (a.secret ? ' · SEGRETA' : ''), a.created_at, open)}
                <Text style={[st.t, { color: c.ink }]}>{a.label}</Text>
                {m ? (
                  <View style={st.row}>
                    <View style={[st.chip, { backgroundColor: c.soft }]}>
                      <Text style={[st.chipT, { color: c.ink }]}>{'INVIATO · ' + (m.dice ? m.successes + (m.successes === 1 ? ' SUCCESSO' : ' SUCCESSI') : 'AL TAVOLO')}</Text>
                    </View>
                    <View style={[st.chip, { backgroundColor: m.result === 'ok' ? '#E3F5EA' : m.result === 'ko' ? '#FFE9E3' : '#FFF3D1' }]}>
                      <Text style={[st.chipT, { color: m.result === 'ok' ? '#1E7A47' : m.result === 'ko' ? '#C2311E' : '#8A6400' }]}>{m.result === 'ok' ? 'RIUSCITO · LO DICE IL MASTER' : m.result === 'ko' ? 'FALLITO · LO DICE IL MASTER' : 'ESITO DAL MASTER'}</Text>
                    </View>
                  </View>
                ) : a.open ? (
                  <Pressable onPress={() => setAnswer(a)} style={[st.btn, { backgroundColor: COL.ask }]} accessibilityRole="button" accessibilityLabel={'Tira: ' + a.label}>
                    <Text style={st.btnT}>Tira</Text>
                  </Pressable>
                ) : (
                  <Text style={[st.p, { color: c.muted }]}>Il Master ha chiuso questa richiesta.</Text>
                )}
              </View>
            );
          }
          const n = x.n;
          if (n.kind === 'reward') {
            const r = parseReward(n.payload);
            return (
              <Pressable key={n.id} onPress={() => read(n)} style={[st.card, { backgroundColor: c.surface, borderColor: n.claimed ? 'transparent' : COL.reward }]}>
                {head('reward', 'RICOMPENSA', n.at, unread(x))}
                <Text style={[st.t, { color: c.ink }]}>{n.body || 'Ricompensa del Master'}</Text>
                <View style={[st.loot, { backgroundColor: c.dark ? '#3A3218' : '#FFF6D8' }]}>
                  {r.money ? (
                    <View style={st.lootR}>
                      <View style={st.coin}>
                        <Text style={st.coinT}>₽</Text>
                      </View>
                      <Text style={[st.lootT, { color: c.ink }]}>{r.money.toLocaleString('it-IT') + ' ₽'}</Text>
                    </View>
                  ) : null}
                  {r.items.map(([iid, q]) => {
                    const ic = itemIcon(CAT_BY[iid]);
                    return (
                      <View key={iid} style={st.lootR}>
                        {ic ? <Image source={ic} style={{ width: 24, height: 24 }} contentFit="contain" /> : <View style={{ width: 24 }} />}
                        <Text style={[st.lootT, { color: c.ink, flex: 1 }]}>{CAT_BY[iid]?.it ?? iid}</Text>
                        <Text style={[st.chipT, { color: '#8A6400' }]}>{'×' + q}</Text>
                      </View>
                    );
                  })}
                  {r.medals ? <Text style={[st.lootT, { color: c.ink }]}>{r.medals === 1 ? '1 medaglia' : r.medals + ' medaglie'}</Text> : null}
                </View>
                {n.claimed ? (
                  <Text style={[st.k, { color: '#1E7A47' }]}>✓ RITIRATA · NELLO ZAINO</Text>
                ) : (
                  <Pressable onPress={() => claim(n)} disabled={!!busy} style={[st.btn, { backgroundColor: COL.reward, opacity: busy ? 0.6 : 1 }]} accessibilityRole="button">
                    <Text style={st.btnT}>{busy === n.id ? 'Un attimo…' : 'Ritira nello Zaino'}</Text>
                  </Pressable>
                )}
              </Pressable>
            );
          }
          const kind = n.kind === 'session' ? 'session' : 'ann';
          const end = n.kind === 'session' && !!n.payload?.end;
          const dice = Array.isArray(n.payload?.dice) ? (n.payload.dice as number[]) : null;
          return (
            <Pressable key={n.id} onPress={() => read(n)} style={[st.card, { backgroundColor: c.surface, borderColor: 'transparent' }]}>
              {head(kind, n.kind === 'session' ? (end ? 'FINE SESSIONE' : 'INIZIO SESSIONE') : dice ? 'TIRO DEL MASTER' : 'ANNUNCIO', n.at, unread(x))}
              <Text style={[n.kind === 'session' ? st.t : st.annT, { color: c.ink }]}>{n.kind === 'session' ? (end ? 'Sessione ' + n.payload?.no + ' è finita' : 'Sessione ' + n.payload?.no + ' è iniziata') : n.body || 'Tiro del Master'}</Text>
              {n.kind === 'session' && !end && lobby?.session.active && lobby.session.no === n.payload?.no ? (
                <View style={st.row}>
                  {[lobby.session.place, lobby.session.tod, lobby.session.wx].filter(Boolean).map((v) => (
                    <View key={v} style={[st.chip, { backgroundColor: c.soft }]}>
                      <Text style={[st.chipT, { color: c.ink }]}>{v}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {dice ? (
                <View style={st.row}>
                  {dice.map((d, i) => (
                    <View key={i} style={[st.die, { backgroundColor: d >= 4 ? '#1BA6CF' : '#93A7B2' }]}>
                      <Text style={st.dieT}>{d}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {!shown.length ? <Text style={[st.p, { color: c.muted, textAlign: 'center', paddingVertical: 10 }]}>{f === 'todo' ? 'Niente da fare.' : 'Ancora nessun avviso.'}</Text> : null}
        <Text style={st.foot}>NIENTE NOTIFICHE AD APP CHIUSA · ALLA RIAPERTURA ARRIVA TUTTO QUI</Text>
      </ScrollView>
      <AnswerSheet
        ask={answer}
        live={rollMode === 'live'}
        onClose={() => setAnswer(null)}
        onRoll={async (dice, pool) => {
          try {
            await cloud.logRoll(id, { kind: 'richiesta', label: answer?.label ?? '', who: here.name || 'Allenatore', mode: dice ? 'app' : 'live', dice, pool, secret: answer?.secret, ask: answer?.id ?? null });
            load();
            if (!dice) ov.toast('Segnato: tirato al tavolo');
            return true;
          } catch (e) {
            ov.toast(e instanceof Error ? e.message : String(e));
            return false;
          }
        }}
      />
    </View>
  );
}

/** riga che apre gli Avvisi, con quanti ce ne sono da fare */
export function NoticesEntry({ lobby, todo, master }: { lobby: string; todo: number; master?: boolean }) {
  const c = useColors();
  const nav = useNav();
  return (
    <Pressable onPress={() => nav.push({ name: 'notices', id: lobby })} style={[st.entry, { backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel={'Avvisi' + (todo ? ', ' + todo + ' da fare' : '')}>
      <View style={[st.ic, { width: 38, height: 38, borderRadius: 12, backgroundColor: '#D8402B' }]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0" />
        </Svg>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.t, { color: c.ink, fontSize: 14 }]}>Avvisi</Text>
        <Text style={[st.k, { color: c.muted }]}>{master ? 'MANDA, RISPOSTE AI TIRI, GIÀ MANDATI' : 'ANNUNCI, RICOMPENSE E TIRI DEL MASTER'}</Text>
      </View>
      {todo ? (
        <View style={st.badge}>
          <Text style={st.badgeT}>{todo}</Text>
        </View>
      ) : null}
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M9 6l6 6-6 6" />
      </Svg>
    </Pressable>
  );
}

const st = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 20 },
  tab: { height: 32, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabT: { fontFamily: F.bodyBold, fontSize: 13 },
  tabN: { fontFamily: F.mono, fontSize: 10, opacity: 0.75 },
  readAll: { fontFamily: F.bodyBold, fontSize: 13, color: '#0B6F8F' },
  card: { borderRadius: 22, borderWidth: 2, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  kRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ic: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  k: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D8402B' },
  t: { fontFamily: F.bodyBold, fontSize: 16 },
  annT: { fontFamily: F.body, fontSize: 14.5, lineHeight: 21 },
  p: { fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  chipT: { fontFamily: F.monoBold, fontSize: 9.5 },
  btn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  loot: { borderRadius: 14, padding: 10, gap: 8 },
  lootR: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lootT: { fontFamily: F.bodyBold, fontSize: 14 },
  coin: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#F2C81E', alignItems: 'center', justifyContent: 'center' },
  coinT: { fontFamily: F.bodyBold, fontSize: 12, color: INK },
  die: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dieT: { fontFamily: F.monoBold, fontSize: 12, color: '#FFFFFF' },
  foot: { fontFamily: F.mono, fontSize: 9.5, color: '#93A7B2', textAlign: 'center', marginTop: 6 },
  big: { fontFamily: F.display, fontSize: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', flexGrow: 1, borderRadius: 22, padding: 14, gap: 6 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 10 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#D8402B', alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontFamily: F.monoBold, fontSize: 11, color: '#FFFFFF' },
});

/** il Master (bozza L5): manda, guarda le risposte ai tiri chiesti e cosa ha già mandato */
/** onBack/title: quando è l'app «Annunci» del Master (telefono) la freccia torna all'Hub */
export function MasterNotices({ id, embedded, onBack, title = 'Avvisi' }: { id: string; embedded?: boolean; onBack?: () => void; title?: string }) {
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const lobby = cloud.lobbies.find((l) => l.id === id) ?? null;
  const { feed, reload } = useLobbyFeed(id);
  const { log, load } = useRollLog(id);
  const [tab, setTab] = useState(0);
  const [sheet, setSheet] = useState<'ann' | 'rew' | 'ask' | 'start' | null>(null);
  if (!lobby) return null;
  const s = lobby.session;
  const players = lobby.members.filter((m) => m.role === 'player');
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      ov.toast(ok);
      reload();
      load();
      setSheet(null);
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    }
  };
  const tiles: [string, string, keyof typeof COL, () => void][] = [
    ['Annuncio', 'Un banner a tutti, resta negli Avvisi', 'ann', () => setSheet('ann')],
    ['Ricompensa', 'Soldi e oggetti nello Zaino', 'reward', () => setSheet('rew')],
    ['Richiesta di tiro', 'Nell’app o dal vivo, segreto o per tutti', 'ask', () => (s.active ? setSheet('ask') : ov.toast('Apri prima la sessione: i tiri restano nel registro della sessione'))],
    [s.active ? 'Sessione ' + s.no + ' aperta' : 'Inizio sessione', s.active ? 'Già aperta: i giocatori l’hanno saputo' : 'Apre la sessione e avvisa tutti', 'session', () => (s.active ? ov.toast('La sessione è già aperta') : setSheet('start'))],
  ];
  const back = (
    <Pressable onPress={() => (onBack ? onBack() : nav.pop())} style={[st.round, { borderColor: c.line, backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel="Indietro">
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M15 6l-6 6 6 6" />
      </Svg>
    </Pressable>
  );
  const sent = feed.filter((n) => n.kind !== 'roll');
  const asks = log?.asks ?? [];
  const sendV = (
          <>
            <View>
              <Text style={[st.big, { color: c.ink }]}>Manda alla lobby</Text>
              <Text style={[st.p, { color: c.muted }]}>{(s.active ? 'Sessione ' + s.no : 'Nessuna sessione aperta') + ' · ' + players.length + (players.length === 1 ? ' giocatore' : ' giocatori')}</Text>
            </View>
            <View style={st.grid}>
              {tiles.map(([t, d, k, go]) => (
                <Pressable key={t} onPress={go} style={[st.tile, { backgroundColor: c.surface }]} accessibilityRole="button">
                  <View style={[st.ic, { backgroundColor: COL[k] }]}>
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Path d={ICON[k]} />
                    </Svg>
                  </View>
                  <Text style={[st.t, { color: c.ink }]}>{t}</Text>
                  <Text style={[st.p, { color: c.muted, fontSize: 12.5 }]}>{d}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => nav.push({ name: 'chat', id })} style={[st.entry, { backgroundColor: c.surface }]} accessibilityRole="button">
              <View style={[st.ic, { backgroundColor: '#7A4FB5' }]}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M4 5h16v11H8l-4 4z" />
                </Svg>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.t, { color: c.ink, fontSize: 14.5 }]}>Messaggio o immagine</Text>
                <Text style={[st.p, { color: c.muted, fontSize: 12.5 }]}>Si scrivono nella chat di gruppo o privata</Text>
              </View>
              <Text style={[st.t, { color: c.muted }]}>›</Text>
            </Pressable>
            {/* registro dei tiri della sessione (prima era l'app «Tiri» della Plancia) */}
            <Pressable onPress={() => nav.push({ name: 'rolls', id })} style={[st.entry, { backgroundColor: c.surface }]} accessibilityRole="button">
              <View style={[st.ic, { backgroundColor: '#1BA6CF' }]}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M5 4h14v16H5z M9 8h.01 M15 8h.01 M12 12h.01 M9 16h.01 M15 16h.01" />
                </Svg>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.t, { color: c.ink, fontSize: 14.5 }]}>Registro dei tiri</Text>
                <Text style={[st.p, { color: c.muted, fontSize: 12.5 }]}>Tutti i tiri della sessione: dici tu l’esito</Text>
              </View>
              <Text style={[st.t, { color: c.muted }]}>›</Text>
            </Pressable>
            {sent[0] ? (
              <>
                <Text style={[st.k, { color: c.muted, marginTop: 4 }]}>ULTIMO INVIO</Text>
                <SentRow n={sent[0]} players={players.length} names={players} />
              </>
            ) : null}
          </>
  );
  const respV = (
          <>
            {asks.length ? (
              asks.map((a) => {
                const rs = (log?.rolls ?? []).filter((r) => r.ask_id === a.id);
                return (
                  <View key={a.id} style={[st.card, { backgroundColor: c.surface, borderColor: a.open ? COL.ask : 'transparent' }]}>
                    {head2(c.muted, 'ask', 'RICHIESTA DI TIRO' + (a.secret ? ' · SEGRETA' : '') + (a.open ? '' : ' · CHIUSA'), a.created_at)}
                    <Text style={[st.t, { color: c.ink }]}>{a.label}</Text>
                    {rs.length ? (
                      rs.map((r) => (
                        <View key={r.id} style={st.lootR}>
                          <Text style={[st.lootT, { color: c.ink, flex: 1 }]}>{r.who}</Text>
                          <Text style={[st.chipT, { color: c.muted }]}>{r.dice ? r.successes + (r.successes === 1 ? ' SUCCESSO' : ' SUCCESSI') : 'AL TAVOLO · ' + r.pool + ' DADI'}</Text>
                          <Text style={[st.chipT, { color: r.result === 'ok' ? '#1E7A47' : r.result === 'ko' ? '#C2311E' : '#8A6400' }]}>{r.result === 'ok' ? 'RIUSCITO' : r.result === 'ko' ? 'FALLITO' : 'DA DIRE'}</Text>
                        </View>
                      ))
                    ) : (
                      <Text style={[st.p, { color: c.muted }]}>Ancora nessuna risposta.</Text>
                    )}
                  </View>
                );
              })
            ) : (
              <Text style={[st.p, { color: c.muted, textAlign: 'center', paddingVertical: 10 }]}>Nessun tiro chiesto in questa sessione.</Text>
            )}
            {s.active ? (
              <Pressable onPress={() => nav.push({ name: 'rolls', id })} style={[st.btn, { backgroundColor: INK }]} accessibilityRole="button">
                <Text style={st.btnT}>Apri il Registro tiri per dire l’esito</Text>
              </Pressable>
            ) : null}
          </>
  );
  const sentV = (
    <>
      {sent.length ? (
          sent.map((n) => <SentRow key={n.id} n={n} players={players.length} names={players} />)
          ) : (
          <Text style={[st.p, { color: c.muted, textAlign: 'center', paddingVertical: 10 }]}>Non hai ancora mandato niente.</Text>
      )}
    </>
  );
  const sheetsV = (
    <>
      <AnnSheet lobby={lobby} visible={sheet === 'ann'} onClose={() => setSheet(null)} onSend={(b, t) => run(() => cloud.sendNotice(id, 'ann', b, {}, t), 'Annuncio inviato')} />
      <RewardSheet lobby={lobby} visible={sheet === 'rew'} onClose={() => setSheet(null)} onSend={(b, p, t) => run(() => cloud.sendNotice(id, 'reward', b, p, t), 'Ricompensa inviata')} />
      <AskSheet visible={sheet === 'ask'} players={players} onClose={() => setSheet(null)} onAsk={(label, targets, secret) => run(() => cloud.askRoll(id, label, targets, secret), 'Richiesta mandata')} />
      <SceneSheet visible={sheet === 'start'} start={s.no + 1} wx={s.wx} place={s.place} tod={s.tod} onClose={() => setSheet(null)} onDone={(wx, place, tod) => run(() => applyScene(cloud, lobby, true, wx, place, tod), 'Sessione ' + (s.no + 1) + ' iniziata')} />
    </>
  );
  // PC (bozza PC4): Invia, Risposte e Già mandati affiancati
  if (embedded)
    return (
      <View style={{ flex: 1, flexDirection: 'row', gap: 14, padding: 14 }}>
        {(
          [
            ['MANDA', sendV],
            ['RISPOSTE AI TIRI', respV],
            ['GIÀ MANDATI', sentV],
          ] as [string, React.ReactNode][]
        ).map(([t, v]) => (
          <View key={t} style={{ flex: 1, minWidth: 0, gap: 8 }}>
            <Text style={[st.k, { color: c.muted }]}>{t}</Text>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 16 }}>
              {v}
            </ScrollView>
          </View>
        ))}
        {sheetsV}
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {embedded ? null : <Capsule title={title} sub="MASTER" led="#FF5A4E" left={back} />}
      <ScrollView contentContainerStyle={{ paddingHorizontal: embedded ? 0 : 16, paddingTop: 4, paddingBottom: embedded ? 16 : (sh?.barH ?? 0) + 40, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View style={[st.tabs, { backgroundColor: c.surface, alignSelf: 'stretch' }]}>
          {['Invia', 'Risposte', 'Già mandati'].map((l, i) => (
            <Pressable key={l} onPress={() => setTab(i)} style={[st.tab, { flex: 1, justifyContent: 'center', height: 40, borderRadius: 20 }, tab === i && { backgroundColor: INK }]} accessibilityRole="tab" accessibilityState={{ selected: tab === i }}>
              <Text style={[st.tabT, { fontSize: 14, color: tab === i ? '#FFFFFF' : c.ink }]}>{l}</Text>
            </Pressable>
          ))}
        </View>
        {embedded ? null : tab === 0 ? sendV : tab === 1 ? respV : sentV}
      </ScrollView>
      {sheetsV}
    </View>
  );
}

function head2(muted: string, kind: keyof typeof COL, k: string, at: string) {
  return (
    <View style={st.kRow}>
      <View style={[st.ic, { backgroundColor: COL[kind] }]}>
        <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d={ICON[kind]} />
        </Svg>
      </View>
      <Text style={[st.k, { color: COL[kind], flex: 1 }]} numberOfLines={1}>
        {k}
        <Text style={{ color: muted }}>{' · ' + hhmm(at)}</Text>
      </Text>
    </View>
  );
}

function SentRow({ n, players, names }: { n: Notice; players: number; names: { id: string; name: string }[] }) {
  const c = useColors();
  const kind: keyof typeof COL = n.kind === 'reward' ? 'reward' : n.kind === 'session' ? 'session' : 'ann';
  const to = n.all ? 'A TUTTI' : 'A ' + n.targets.map((t) => names.find((x) => x.id === t)?.name || '?').join(', ').toUpperCase();
  const tot = n.all ? players : n.targets.length;
  const title = n.kind === 'reward' ? rewardText(parseReward(n.payload)) || n.body : n.kind === 'session' ? (n.payload?.end ? 'Sessione ' + n.payload?.no + ' finita' : 'Sessione ' + n.payload?.no + ' iniziata') : n.body || 'Tiro mostrato';
  return (
    <View style={[st.entry, { backgroundColor: c.surface }]}>
      <View style={[st.ic, { backgroundColor: COL[kind] }]}>
        <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d={ICON[kind]} />
        </Svg>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.t, { color: c.ink, fontSize: 14.5 }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[st.k, { color: c.muted }]}>{to + ' · ' + hhmm(n.at)}</Text>
      </View>
      {n.kind === 'reward' ? <Text style={[st.k, { color: '#8A6400' }]}>{'Ritirato ' + (n.claims ?? 0) + '/' + tot}</Text> : n.kind === 'ann' ? <Text style={[st.k, { color: c.muted }]}>{'Letto ' + (n.reads ?? 0) + '/' + tot}</Text> : null}
    </View>
  );
}
