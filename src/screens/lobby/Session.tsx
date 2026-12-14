// Sessione della lobby (fasi 4.3–4.5, bozze L1, L2 e X4):
//  Master  — riquadro della sessione (apri, pausa, chiudi, tempo), poteri (annuncio, Centro Pokémon, ricompensa,
//            tiro segreto o pubblico, meteo e luogo), ultimo annuncio, registro «vedi solo tu»
//  Giocatore — riga della sessione, annuncio del Master nel riquadro CRT, ricompense da ritirare nello Zaino
//  Tutti   — riepilogo della sessione appena chiusa (durata, tiri, catture, momenti)
import { RollsEntry, useRollLog } from './RollLogScreen';
import { NoticesEntry } from './NoticesScreen';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useColors, useTrainer } from '../../state/store';
import type { CloudApi, Lobby, LobbyRow, LogLine, Notice } from '../../state/cloud';
import { useOverlay } from '../../ui/overlay';
import { BottomSheet } from '../../ui/overlays/BottomSheet';
import { F, type Palette } from '../../ui/theme';
import { FadeIn } from '../../ui/components/FadeIn';
import { rollFree } from '../../core/dice';
import { CAT_BY } from '../../core/inventory';
import { repairTrainer, type Trainer } from '../../core/trainer';
import { repairSheet } from '../../core/rules';
import type { Sheet } from '../../core/types';
import { applyReward, clock, healSheet, healTrainer, parseReward, MOMENTS, PLACES, rewardText, sessionSeconds, shortDur, type SessionSummary, WX } from '../../core/session';
import { RotoSay } from '../shell/RotoSheet';
import { Picker } from '../trainer/Inventory';
import { PulseDot } from './LobbyEntry';
import { CrtBox } from '../../ui/CrtBox';
import { useShellMaybe } from '../shell/ShellCtx';

const INK = '#13202A';
const GREEN = '#2E9E62';
const RED = '#D8402B';
const AMBER = '#FFB800';
const SCAN = '#1BA6CF';
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
const ANNQ = ['Pausa di 10 minuti', 'Si riparte!', 'Tirate l’iniziativa', 'Fine della sessione tra poco'];
const ICONS = {
  mega: 'M4 10v4h3l6 4V6L7 10z M17 9a4 4 0 0 1 0 6 M19.5 6.5a8 8 0 0 1 0 11',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z M12 9v5 M9.5 11.5h5',
  coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M14.5 9a2.5 2 0 0 0-5 0c0 3 5 1.5 5 4.5a2.5 2 0 0 1-5 0 M12 6v12',
  dice: 'M5 4h14v16H5z M9 8h.01 M15 8h.01 M12 12h.01 M9 16h.01 M15 16h.01',
  bolt: 'M13.5 2L5 13.2h5L9 22l8.5-11.2h-5z',
  eye: 'M3 3l18 18 M10.6 10.6a2 2 0 0 0 2.8 2.8 M9.9 5.1A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.3 3.1 M6.1 6.1A17 17 0 0 0 2.5 12S6 19 12 19a9.6 9.6 0 0 0 4-.9',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4',
};

function Press({ onPress, style, children, label, disabled, role = 'button', selected }: { onPress: () => void; style?: object; children: React.ReactNode; label?: string; disabled?: boolean; role?: 'button' | 'radio' | 'checkbox'; selected?: boolean }) {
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

const Icon = ({ d, color = '#FFFFFF', size = 20 }: { d: string; color?: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d={d} />
  </Svg>
);

function Chips({ c, items, on, pick, multi }: { c: Palette; items: string[]; on: (i: number) => boolean; pick: (i: number) => void; multi?: boolean }) {
  return (
    <View style={st.wrap}>
      {items.map((n, i) => (
        <Press key={n + i} onPress={() => pick(i)} role={multi ? 'checkbox' : 'radio'} selected={on(i)} style={[st.chip, { backgroundColor: on(i) ? c.ink : c.soft }]}>
          <Text style={[st.chipT, { color: on(i) ? c.bg : c.ink }]}>{n}</Text>
        </Press>
      ))}
    </View>
  );
}

const Mono = ({ children, color }: { children: React.ReactNode; color: string }) => <Text style={[st.mono, { color }]}>{children}</Text>;

/** riepilogo della sessione chiusa (bozza X4 «Sessione conclusa!»), uguale per Master e giocatori */
export function SessionSummaryCard({ lobby, s }: { lobby: Lobby; s: SessionSummary }) {
  const c = useColors();
  return (
    <FadeIn dy={10}>
      <View style={[st.card, { backgroundColor: c.surface, gap: 12 }]}>
        <View style={{ alignItems: 'center' }}>
          <Mono color={c.muted}>{lobby.name.toUpperCase()}</Mono>
          <Text style={[st.big, { color: c.ink }]}>Sessione {s.no} conclusa!</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(
            [
              [shortDur(s.dur), 'DURATA'],
              [String(s.rolls), 'TIRI'],
              [String(s.captures), 'CATTURE'],
            ] as const
          ).map(([v, k]) => (
            <View key={k} style={[st.stat, { backgroundColor: c.soft }]}>
              <Text style={[st.statV, { color: c.ink }]}>{v}</Text>
              <Mono color={c.muted}>{k}</Mono>
            </View>
          ))}
        </View>
        {s.moments.length ? (
          <View style={{ gap: 6 }}>
            <Mono color={c.muted}>MOMENTI DELLA SERA</Mono>
            {s.moments.map((m, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={{ color: SCAN, fontFamily: F.bodyBold }}>•</Text>
                <Text style={[st.body, { color: c.ink, flex: 1 }]}>{m}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </FadeIn>
  );
}

/* ------------------------------------------------------------------ Master */

/** apre la sessione o cambia luogo e meteo, poi il momento della giornata (funzione a parte: database della fase 9) */
export async function applyScene(cloud: CloudApi, lobby: Lobby, start: boolean, wx: string, place: string, tod: string) {
  const s = lobby.session;
  if (start) await cloud.startSession(lobby.id, wx, place);
  else if (wx !== s.wx || place !== s.place) await cloud.setScene(lobby.id, wx === s.wx ? null : wx, place === s.place ? null : place);
  if (tod && (start || tod !== s.tod)) await cloud.setMoment(lobby.id, tod);
}

type SheetKind = null | 'ann' | 'rew' | 'dice' | 'scene' | 'start';

export function GmSession({ lobby, feed, rows, onChanged, after }: { lobby: Lobby; feed: Notice[]; rows: { trainers: LobbyRow[]; sheets: LobbyRow[] } | null; onChanged: () => void; after?: React.ReactNode }) {
  const sh = useShellMaybe();
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const s = lobby.session;
  const players = lobby.members.filter((m) => m.role !== 'gm');
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const loadLog = () => {
    cloud.sessionLog(lobby.id).then(setLog, () => {});
  };
  useEffect(loadLog, [lobby.id, s.no, s.active, s.paused, s.wx, s.place, feed.length]);
  // il tempo della sessione scorre ogni secondo (solo se è aperta e non in pausa)
  useEffect(() => {
    if (!s.active || s.paused) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [s.active, s.paused]);
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      if (done) ov.toast(done);
      loadLog();
      onChanged();
    } catch (e) {
      ov.toast(msg(e));
    } finally {
      setBusy(false);
    }
  };
  const center = () =>
    ov.confirm('Centro Pokémon?', 'PS e Volontà al massimo per tutti gli allenatori e i Pokémon dei giocatori.', 'Cura tutti', () =>
      run(async () => {
        if (!rows) throw new Error('Aspetta che arrivino le schede dei giocatori');
        for (const r of rows.trainers) await cloud.patchRow('trainers', r.owner, r.id, healTrainer(repairTrainer(r.data)) as unknown as Record<string, unknown>);
        for (const r of rows.sheets) {
          const sh = repairSheet(r.data as Partial<Sheet>, 0);
          if (sh) await cloud.patchRow('sheets', r.owner, r.id, healSheet(sh) as unknown as Record<string, unknown>);
        }
        await cloud.logSession(lobby.id, 'note', 'Centro Pokémon: allenatori e Pokémon curati.');
      }, 'Tutti curati'),
    );
  const lastAnn = feed.find((n) => n.kind === 'ann');
  const acts: [string, string, string, string, () => void][] = [
    ['Annuncio', 'Messaggio a tutti', RED, ICONS.mega, () => setSheet('ann')],
    ['Centro Pokémon', 'Cura tutti', GREEN, ICONS.heart, center],
    ['Ricompensa', 'Soldi, oggetti, medaglie', AMBER, ICONS.coin, () => setSheet('rew')],
    ['Tiro segreto', 'Lo vedi solo tu', '#13202A', ICONS.dice, () => setSheet('dice')],
    ['Incontro', 'Avvia una lotta', '#7A4FB5', ICONS.bolt, () => sh?.open('enc')],
    ['Meteo', (s.wx || 'Meteo') + ' · ' + (s.place || 'Luogo'), SCAN, ICONS.sun, () => setSheet('scene')],
  ];
  const sec = sessionSeconds(s, now);
  return (
    <View style={{ gap: 12 }}>
      {/* bozza L1: riga compatta della sessione con un solo tasto scuro (Pausa / Riprendi), «■» per chiuderla */}
      <View style={[st.sess, { backgroundColor: c.surface }]}>
        {s.active && !s.paused ? <PulseDot color={GREEN} size={10} /> : <View style={[st.dot, { backgroundColor: s.active ? AMBER : '#93A7B2' }]} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.sessT, { color: c.ink }]} numberOfLines={1}>{s.active ? 'Sessione ' + s.no + (s.paused ? ' in pausa' : ' in corso') : 'Nessuna sessione aperta'}</Text>
          <Mono color={c.muted}>
            {s.active
              ? (s.paused ? 'IN PAUSA' : clock(sec)) + ' · ' + (players.length === 1 ? '1 GIOCATORE' : players.length + ' GIOCATORI') + (s.wx ? ' · ' + s.wx.toUpperCase() : '')
              : 'LA PROSSIMA È LA ' + (s.no + 1) + 'ª'}
          </Mono>
        </View>
        {s.active ? (
          <>
            <Press onPress={() => run(() => cloud.pauseSession(lobby.id, !s.paused), s.paused ? 'Sessione ripresa' : 'Sessione in pausa')} disabled={busy} style={[st.sBtn, { backgroundColor: '#13202A' }]}>
              <Text style={[st.sBtnT, { color: '#FFFFFF' }]}>{s.paused ? 'Riprendi' : 'Pausa'}</Text>
            </Press>
            <Press
              onPress={() => ov.confirm('Chiudere la sessione ' + s.no + '?', 'Tutti vedranno il riepilogo: durata, tiri, catture e momenti della sera.', 'Chiudi la sessione', () => run(() => cloud.endSession(lobby.id), 'Sessione ' + s.no + ' conclusa'))}
              disabled={busy}
              style={[st.sStop, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]}
              label="Chiudi la sessione"
            >
              <View style={{ width: 11, height: 11, borderRadius: 2, backgroundColor: c.ink }} />
            </Press>
          </>
        ) : (
          <Press onPress={() => setSheet('start')} style={[st.sBtn, { backgroundColor: RED }]} label={'Apri la sessione ' + (s.no + 1)}>
            <Text style={[st.sBtnT, { color: '#FFFFFF' }]}>Apri</Text>
          </Press>
        )}
      </View>
      {!s.active && s.last ? <SessionSummaryCard lobby={lobby} s={s.last} /> : null}
      <View style={st.grid}>
        {acts.map(([n, sub, col, d, go]) => (
          <Press key={n} onPress={go} style={[st.act, { backgroundColor: c.surface }]} label={n}>
            <View style={[st.actI, { backgroundColor: col }]}>
              <Icon d={d} />
            </View>
            <Text style={[st.actT, { color: c.ink }]} numberOfLines={2}>
              {n}
            </Text>
            <Text style={[st.actS, { color: c.muted }]} numberOfLines={2}>
              {sub}
            </Text>
          </Press>
        ))}
      </View>
      {after}
      <NoticesEntry lobby={lobby.id} todo={0} master />
      {s.active ? <RollsEntry lobby={lobby.id} /> : null}
      {lastAnn ? (
        <CrtBox key={lastAnn.id} tag={lastAnn.payload?.dice ? 'TIRO MOSTRATO' : 'ANNUNCIO INVIATO'} text={(lastAnn.body || diceText(lastAnn.payload)) + '  · ' + hhmm(lastAnn.at) + ' · letto da ' + (lastAnn.reads ?? 0)} style={{ marginTop: 10 }} />
      ) : null}
      <SessionLog lobby={lobby} log={log} onAdd={(k, b) => run(() => cloud.logSession(lobby.id, k, b))} />
      <AnnSheet lobby={lobby} visible={sheet === 'ann'} onClose={() => setSheet(null)} onSend={(b, t) => run(() => cloud.sendNotice(lobby.id, 'ann', b, {}, t), 'Annuncio inviato').then(() => setSheet(null))} />
      <RewardSheet lobby={lobby} visible={sheet === 'rew'} onClose={() => setSheet(null)} onSend={(b, p, t) => run(() => cloud.sendNotice(lobby.id, 'reward', b, p, t), 'Ricompensa inviata').then(() => setSheet(null))} />
      <DiceSheet
        visible={sheet === 'dice'}
        onClose={() => setSheet(null)}
        onSecret={(r) => run(() => cloud.logSession(lobby.id, 'roll', 'Tiro segreto: ' + r.successes + (r.successes === 1 ? ' successo' : ' successi') + ' su ' + r.dice.length + '.'))}
        onShow={(r, why) => run(() => cloud.sendNotice(lobby.id, 'ann', why, { dice: r.dice, successes: r.successes }, null), 'Tiro mostrato a tutti').then(() => setSheet(null))}
      />
      <SceneSheet
        visible={sheet === 'scene' || sheet === 'start'}
        start={sheet === 'start' ? s.no + 1 : 0}
        wx={s.wx}
        place={s.place}
        tod={s.tod}
        onClose={() => setSheet(null)}
        onDone={(wx, place, tod) =>
          run(
            () => applyScene(cloud, lobby, sheet === 'start', wx, place, tod),
            sheet === 'start' ? 'Sessione ' + (s.no + 1) + ' iniziata' : 'Aggiornato per tutti',
          ).then(() => setSheet(null))
        }
      />
    </View>
  );
}

const diceText = (p: Record<string, unknown> | undefined) => {
  const d = Array.isArray(p?.dice) ? (p!.dice as number[]) : [];
  const k = typeof p?.successes === 'number' ? (p!.successes as number) : d.filter((x) => x >= 4).length;
  return d.length ? 'Tiro del Master: ' + k + (k === 1 ? ' successo' : ' successi') + ' su ' + d.length : '';
};

const LOGK: ['note' | 'capture' | 'battle', string][] = [
  ['note', 'Appunto'],
  ['capture', 'Cattura'],
  ['battle', 'Lotta'],
];

/** registro della sessione (bozza L1: «vedi solo tu») */
function SessionLog({ lobby, log, onAdd }: { lobby: Lobby; log: LogLine[]; onAdd: (k: 'note' | 'capture' | 'battle', b: string) => Promise<void> }) {
  const c = useColors();
  const [k, setK] = useState(0);
  const [txt, setTxt] = useState('');
  const add = () => {
    if (!txt.trim()) return;
    onAdd(LOGK[k][0], txt.trim()).then(() => setTxt(''));
  };
  return (
    <View style={[st.card, { backgroundColor: c.surface, gap: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={[st.h3, { color: c.ink }]}>Registro della sessione</Text>
        <Mono color={c.muted}>VEDI SOLO TU</Mono>
      </View>
      {log.length ? (
        log.slice(0, 12).map((l, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
            <Text style={[st.mono, { color: c.muted, width: 38 }]}>{hhmm(l.at)}</Text>
            <Text style={[st.body, { color: c.ink, flex: 1 }]}>{l.body}</Text>
          </View>
        ))
      ) : (
        <Text style={[st.body, { color: c.muted }]}>{lobby.session.active ? 'Ancora niente: annunci, ricompense e tiri finiscono qui da soli.' : 'Apri una sessione: tutto quello che succede finisce qui.'}</Text>
      )}
      {lobby.session.active ? (
        <View style={{ gap: 8 }}>
          <Chips c={c} items={LOGK.map((x) => x[1])} on={(i) => i === k} pick={setK} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={txt} onChangeText={setTxt} onSubmitEditing={add} maxLength={300} placeholder="Es. Elio cattura uno Zubat" placeholderTextColor="#93A7B2" style={[st.input, { flex: 1, backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Voce del registro" />
            <Press onPress={add} disabled={!txt.trim()} style={[st.addB, { backgroundColor: txt.trim() ? c.ink : '#93A7B2' }]} label="Aggiungi al registro">
              <Text style={[st.btnT, { color: c.bg }]}>Aggiungi</Text>
            </Press>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** a chi: tutti o alcuni giocatori */
function Who({ lobby, value, onChange }: { lobby: Lobby; value: string[] | null; onChange: (v: string[] | null) => void }) {
  const c = useColors();
  const pl = lobby.members.filter((m) => m.role !== 'gm');
  const names = ['Tutti', ...pl.map((p) => p.name || 'Giocatore')];
  return (
    <Chips
      c={c}
      multi
      items={names}
      on={(i) => (i === 0 ? value === null : !!value?.includes(pl[i - 1].id))}
      pick={(i) => {
        if (i === 0) return onChange(null);
        const id = pl[i - 1].id;
        const cur = value ?? [];
        const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
        onChange(next.length ? next : null);
      }}
    />
  );
}
const whoCount = (lobby: Lobby, t: string[] | null) => (t ? t.length : lobby.members.filter((m) => m.role !== 'gm').length);

export function AnnSheet({ lobby, visible, onClose, onSend, to0 = null }: { lobby: Lobby; visible: boolean; onClose: () => void; onSend: (b: string, t: string[] | null) => Promise<void>; to0?: string[] | null }) {
  const c = useColors();
  const [txt, setTxt] = useState('');
  const [to, setTo] = useState<string[] | null>(null);
  useEffect(() => {
    if (visible) {
      setTxt('');
      setTo(to0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const n = whoCount(lobby, to);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Annuncio">
      <View style={{ gap: 12 }}>
        <Text style={[st.body, { color: c.muted }]}>Compare sul telefono dei giocatori, nel riquadro di Roto.</Text>
        <TextInput value={txt} onChangeText={setTxt} multiline maxLength={500} placeholder="Scrivi l’annuncio" placeholderTextColor="#93A7B2" style={[st.area, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Testo dell'annuncio" />
        <Chips c={c} items={ANNQ} on={(i) => txt === ANNQ[i]} pick={(i) => setTxt(ANNQ[i])} />
        <Mono color={c.muted}>ANTEPRIMA</Mono>
        <RotoSay text={txt || 'Scrivi qualcosa: lo vedranno così.'} tag="MASTER" />
        <Mono color={c.muted}>A CHI</Mono>
        <Who lobby={lobby} value={to} onChange={setTo} />
        <Press onPress={() => onSend(txt.trim(), to)} disabled={!txt.trim() || !n} style={[st.bigBtn, { backgroundColor: txt.trim() && n ? RED : '#B7C9D3' }]}>
          <Text style={[st.btnT, { color: '#FFFFFF', fontSize: 15 }]}>{n === 1 ? 'Invia a 1 giocatore' : 'Invia a ' + n + ' giocatori'}</Text>
        </Press>
      </View>
    </BottomSheet>
  );
}

const RK = ['Pokédollari', 'Oggetti', 'Medaglia'];

export function RewardSheet({ lobby, visible, onClose, onSend, to0 = null }: { lobby: Lobby; visible: boolean; onClose: () => void; onSend: (b: string, p: object, t: string[] | null) => Promise<void>; to0?: string[] | null }) {
  const c = useColors();
  const [kind, setKind] = useState(0);
  const [amt, setAmt] = useState('500');
  const [items, setItems] = useState<[string, number][]>([]);
  const [medals, setMedals] = useState(1);
  const [why, setWhy] = useState('');
  const [to, setTo] = useState<string[] | null>(null);
  const [pick, setPick] = useState(false);
  useEffect(() => {
    if (visible) {
      setKind(0);
      setAmt('500');
      setItems([]);
      setMedals(1);
      setWhy('');
      setTo(to0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const money = Math.min(1_000_000, Math.max(0, Math.floor(Number(amt) || 0)));
  const payload = kind === 0 ? { money, items: [], medals: 0 } : kind === 1 ? { money: 0, items, medals: 0 } : { money: 0, items: [], medals };
  const what = rewardText(parseReward(payload));
  const n = whoCount(lobby, to);
  const ok = !!what && n > 0;
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ricompensa">
      <View style={{ gap: 12 }}>
        <View style={[st.seg, { backgroundColor: c.soft }]}>
          {RK.map((k, i) => (
            <Press key={k} onPress={() => setKind(i)} role="radio" selected={kind === i} style={[st.segB, kind === i ? { backgroundColor: c.surface } : null]}>
              <Text style={[st.chipT, { color: kind === i ? c.ink : c.muted }]}>{k}</Text>
            </Press>
          ))}
        </View>
        {kind === 0 ? (
          <>
            <Mono color={c.muted}>QUANTITÀ</Mono>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput value={amt} onChangeText={(v) => setAmt(v.replace(/[^0-9]/g, '').slice(0, 7))} keyboardType="number-pad" style={[st.input, { flex: 1, backgroundColor: c.soft, color: c.ink, fontFamily: F.monoBold, fontSize: 20 }]} accessibilityLabel="Pokédollari" />
              <Text style={[st.h3, { color: c.ink }]}>₽</Text>
            </View>
            <Chips c={c} items={['100', '500', '1.000', '5.000']} on={(i) => money === [100, 500, 1000, 5000][i]} pick={(i) => setAmt(String([100, 500, 1000, 5000][i]))} />
          </>
        ) : kind === 1 ? (
          <>
            {items.map(([id, q]) => (
              <View key={id} style={[st.itemRow, { backgroundColor: c.soft }]}>
                <Text style={[st.body, { color: c.ink, flex: 1 }]}>{CAT_BY[id]?.it ?? id}</Text>
                <Press onPress={() => setItems((x) => x.map((y) => (y[0] === id ? [id, Math.max(1, y[1] - 1)] : y)) as [string, number][])} style={[st.step, { backgroundColor: c.surface }]} label="Uno in meno">
                  <Text style={[st.btnT, { color: c.ink }]}>−</Text>
                </Press>
                <Text style={[st.mono, { color: c.ink, minWidth: 22, textAlign: 'center' }]}>{q}</Text>
                <Press onPress={() => setItems((x) => x.map((y) => (y[0] === id ? [id, Math.min(99, y[1] + 1)] : y)) as [string, number][])} style={[st.step, { backgroundColor: c.surface }]} label="Uno in più">
                  <Text style={[st.btnT, { color: c.ink }]}>+</Text>
                </Press>
                <Press onPress={() => setItems((x) => x.filter((y) => y[0] !== id))} style={[st.step, { backgroundColor: c.surface }]} label="Togli">
                  <Text style={[st.btnT, { color: c.ink }]}>×</Text>
                </Press>
              </View>
            ))}
            <Press onPress={() => setPick(true)} style={[st.wbtn, { backgroundColor: c.soft }]}>
              <Text style={[st.btnT, { color: c.ink }]}>{items.length ? 'Aggiungi altri oggetti' : 'Scegli dal catalogo'}</Text>
            </Press>
          </>
        ) : (
          <>
            <Text style={[st.body, { color: c.muted }]}>Si accende la prossima medaglia libera nel portamedaglie dell’allenatore.</Text>
            <Chips c={c} items={['1 medaglia', '2 medaglie']} on={(i) => medals === i + 1} pick={(i) => setMedals(i + 1)} />
          </>
        )}
        <TextInput value={why} onChangeText={setWhy} maxLength={120} placeholder="Motivo (facoltativo): es. Avete aiutato l’Infermiera Joy" placeholderTextColor="#93A7B2" style={[st.input, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Motivo della ricompensa" />
        <Mono color={c.muted}>A CHI</Mono>
        <Who lobby={lobby} value={to} onChange={setTo} />
        <Press onPress={() => onSend(why.trim() || what, payload, to)} disabled={!ok} style={[st.bigBtn, { backgroundColor: ok ? RED : '#B7C9D3' }]}>
          <Text style={[st.btnT, { color: '#FFFFFF', fontSize: 15 }]} numberOfLines={1}>
            {ok ? 'Dai ' + what + ' a ' + (n === 1 ? '1 giocatore' : n + ' giocatori') : 'Scegli cosa dare e a chi'}
          </Text>
        </Press>
      </View>
      <Picker
        visible={pick}
        pocket="bigPocket"
        onClose={() => setPick(false)}
        onPick={(list) => {
          setItems((x) => {
            const m = new Map(x);
            for (const [it, q] of list) m.set(it.id, Math.min(99, (m.get(it.id) ?? 0) + q));
            return [...m.entries()].slice(0, 20);
          });
          setPick(false);
        }}
      />
    </BottomSheet>
  );
}

export function DiceSheet({ visible, onClose, onSecret, onShow }: { visible: boolean; onClose: () => void; onSecret: (r: { dice: number[]; successes: number }) => void; onShow: (r: { dice: number[]; successes: number }, why: string) => void }) {
  const c = useColors();
  const [n, setN] = useState(4);
  const [r, setR] = useState<{ dice: number[]; successes: number } | null>(null);
  const [why, setWhy] = useState('');
  useEffect(() => {
    if (visible) {
      setR(null);
      setWhy('');
    }
  }, [visible]);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Tiro">
      <View style={{ gap: 12 }}>
        <Text style={[st.body, { color: c.muted }]}>Ogni 4, 5 o 6 è un successo. Tiralo di nascosto, oppure mostralo a tutti.</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <Press onPress={() => setN((x) => Math.max(1, x - 1))} style={[st.round, { backgroundColor: c.soft }]} label="Un dado in meno">
            <Text style={[st.h3, { color: c.ink }]}>−</Text>
          </Press>
          <Text style={[st.big, { color: c.ink }]}>{n} dadi</Text>
          <Press onPress={() => setN((x) => Math.min(10, x + 1))} style={[st.round, { backgroundColor: c.soft }]} label="Un dado in più">
            <Text style={[st.h3, { color: c.ink }]}>+</Text>
          </Press>
        </View>
        {r ? (
          <FadeIn dy={8} key={r.dice.join()}>
            <View style={{ gap: 8, alignItems: 'center' }}>
              <View style={st.wrap}>
                {r.dice.map((d, i) => (
                  <View key={i} style={[st.die, d >= 4 ? { backgroundColor: c.deep } : { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]}>
                    <Text style={[st.dieT, { color: d >= 4 ? '#FFFFFF' : c.ink }]}>{d}</Text>
                  </View>
                ))}
              </View>
              <Text style={[st.h3, { color: c.ink }]}>
                {r.successes} {r.successes === 1 ? 'successo' : 'successi'} su {r.dice.length}
              </Text>
            </View>
          </FadeIn>
        ) : null}
        <Press
          onPress={() => {
            const x = rollFree(n);
            setR(x);
            onSecret(x);
          }}
          style={[st.bigBtn, { backgroundColor: c.deep }]}
        >
          <Text style={[st.btnT, { color: '#FFFFFF', fontSize: 15 }]}>Tira di nascosto</Text>
        </Press>
        {r ? (
          <>
            <TextInput value={why} onChangeText={setWhy} maxLength={120} placeholder="Per cosa? (facoltativo): es. Il Gyarados si sveglia" placeholderTextColor="#93A7B2" style={[st.input, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Motivo del tiro" />
            <Press onPress={() => onShow(r, why.trim())} style={[st.bigBtn, { backgroundColor: SCAN }]}>
              <Text style={[st.btnT, { color: '#FFFFFF', fontSize: 15 }]}>Mostra il risultato a tutti</Text>
            </Press>
          </>
        ) : null}
      </View>
    </BottomSheet>
  );
}

export function SceneSheet({ visible, start, wx, place, tod, onClose, onDone }: { visible: boolean; start: number; wx: string; place: string; tod: string; onClose: () => void; onDone: (wx: string, place: string, tod: string) => void }) {
  const c = useColors();
  const [w, setW] = useState(wx || WX[0]);
  const [p, setP] = useState(place || PLACES[0]);
  const [m, setM] = useState(tod || MOMENTS[1]);
  useEffect(() => {
    if (visible) {
      setW(wx || WX[0]);
      setP(place || PLACES[0]);
      setM(tod || MOMENTS[1]);
    }
  }, [visible, wx, place, tod]);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={start ? 'Apri la sessione ' + start : 'Luogo, momento e meteo'}>
      <View style={{ gap: 12 }}>
        <Text style={[st.body, { color: c.muted }]}>Vale per tutti: lo vedono i giocatori nella loro pagina della lobby.</Text>
        <Mono color={c.muted}>MOMENTO</Mono>
        <Chips c={c} items={MOMENTS} on={(i) => MOMENTS[i] === m} pick={(i) => setM(MOMENTS[i])} />
        <Mono color={c.muted}>METEO</Mono>
        <Chips c={c} items={WX} on={(i) => WX[i] === w} pick={(i) => setW(WX[i])} />
        <Mono color={c.muted}>LUOGO</Mono>
        <Chips c={c} items={PLACES.includes(p) ? PLACES : [...PLACES, p]} on={(i) => (PLACES.includes(p) ? PLACES[i] === p : i === PLACES.length)} pick={(i) => setP((PLACES.includes(p) ? PLACES : [...PLACES, p])[i])} />
        <TextInput value={PLACES.includes(p) ? '' : p} onChangeText={(v) => setP(v.slice(0, 40) || PLACES[0])} placeholder="Oppure scrivi il luogo: es. Smeraldopoli" placeholderTextColor="#93A7B2" style={[st.input, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Luogo" />
        <Press onPress={() => onDone(w, p, m)} style={[st.bigBtn, { backgroundColor: start ? RED : c.deep }]}>
          <Text style={[st.btnT, { color: '#FFFFFF', fontSize: 15 }]}>{start ? 'Apri la sessione ' + start : 'Fatto'}</Text>
        </Press>
      </View>
    </BottomSheet>
  );
}

/* ------------------------------------------------------------------ Giocatore */

/** il giocatore: riga della sessione, annuncio del Master, tiri mostrati, ricompense da ritirare, riepilogo */
export function PlayerSession({ lobby, feed, reload }: { lobby: Lobby; feed: Notice[]; reload: () => void }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const tr = useTrainer();
  const s = lobby.session;
  const gm = lobby.members.find((m) => m.role === 'gm');
  const ann = feed.find((n) => n.kind === 'ann');
  const rewards = useMemo(() => feed.filter((n) => n.kind === 'reward' && !n.claimed), [feed]);
  const [busy, setBusy] = useState<string | null>(null);
  // richieste di tiro aperte a cui non ho risposto (per il numero sugli Avvisi); i letti li segna la pagina Avvisi
  const { log: rl } = useRollLog(lobby.id);
  const me = cloud.user?.id ?? '';
  const asksTodo = (rl?.asks ?? []).filter((a) => a.open && !(rl?.rolls ?? []).some((r) => r.ask_id === a.id && r.user_id === me)).length;
  const claim = async (n: Notice) => {
    if (busy) return;
    const here = tr.list.find((t) => t.lobby === lobby.id) ?? tr.t;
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
      ov.toast(msg(e));
    } finally {
      setBusy(null);
    }
  };
  const line = ['MASTER ' + (gm?.name || '—').toUpperCase(), s.active ? 'SESSIONE ' + s.no + (s.paused ? ' IN PAUSA' : '') : 'NESSUNA SESSIONE', s.wx.toUpperCase(), s.place.toUpperCase()].filter(Boolean).join(' · ');
  return (
    <View style={{ gap: 12 }}>
      {/* bozza L2: riga bianca con il nome della lobby e la riga mono della sessione */}
      <View style={[st.sess, { backgroundColor: c.surface }]}>
        {s.active && !s.paused ? <PulseDot color={GREEN} size={10} /> : <View style={[st.dot, { backgroundColor: s.active ? AMBER : '#93A7B2' }]} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.sessT, { color: c.ink }]} numberOfLines={1}>{lobby.name}</Text>
          <Mono color={c.muted}>{line}</Mono>
        </View>
      </View>
      <NoticesEntry lobby={lobby.id} todo={rewards.length + asksTodo} />
      {lobby.session.active ? <RollsEntry lobby={lobby.id} /> : null}
      {ann ? <CrtBox key={ann.id} tag="MASTER" text={ann.body ? (ann.payload?.dice ? ann.body + ' — ' + diceText(ann.payload) : ann.body) : diceText(ann.payload)} style={{ marginTop: 10 }} /> : null}
      {rewards.map((n) => {
        const r = parseReward(n.payload);
        return (
          <FadeIn dy={8} key={n.id}>
            <View style={[st.card, { backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <View style={[st.actI, { backgroundColor: AMBER }]}>
                <Icon d={ICONS.coin} color={INK} />
              </View>
              <View style={{ flex: 1 }}>
                <Mono color={c.muted}>RICOMPENSA DEL MASTER</Mono>
                <Text style={[st.h3, { color: c.ink }]}>{rewardText(r)}</Text>
                {n.body && n.body !== rewardText(r) ? <Text style={[st.body, { color: c.muted }]}>{n.body}</Text> : null}
              </View>
              <Press onPress={() => claim(n)} disabled={busy === n.id} style={[st.claim, { backgroundColor: GREEN }]} label={'Ritira ' + rewardText(r)}>
                <Text style={[st.btnT, { color: '#FFFFFF' }]}>{busy === n.id ? '…' : 'Ritira'}</Text>
              </Press>
            </View>
          </FadeIn>
        );
      })}
      {!s.active && s.last ? <SessionSummaryCard lobby={lobby} s={s.last} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 24, padding: 14 },
  h3: { fontFamily: F.display, fontSize: 16 },
  big: { fontFamily: F.display, fontSize: 24, textAlign: 'center' },
  body: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
  mono: { fontFamily: F.monoBold, fontSize: 10.5, letterSpacing: 0.6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  btn: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnT: { fontFamily: F.bodyBold, fontSize: 14 },
  wbtn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  bigBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  act: { width: '31.5%', flexGrow: 1, borderRadius: 20, padding: 12, gap: 8, borderWidth: 1, borderColor: '#E3EDF2' },
  actI: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  actT: { fontFamily: F.bodyBold, fontSize: 13.5, lineHeight: 16 },
  actS: { fontFamily: F.body, fontSize: 11, lineHeight: 14 },
  sess: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 20 },
  sessT: { fontFamily: F.bodyBold, fontSize: 14 },
  sBtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sBtnT: { fontFamily: F.bodyBold, fontSize: 13 },
  sStop: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 36, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 13 },
  input: { minHeight: 46, borderRadius: 14, paddingHorizontal: 12, fontFamily: F.body, fontSize: 15 },
  area: { minHeight: 90, borderRadius: 14, padding: 12, fontFamily: F.body, fontSize: 15, textAlignVertical: 'top' },
  addB: { height: 46, paddingHorizontal: 14, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: 18, padding: 3 },
  segB: { flex: 1, height: 36, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingVertical: 6, paddingLeft: 12, paddingRight: 6 },
  step: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  die: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dieT: { fontFamily: F.monoBold, fontSize: 18 },
  stat: { flex: 1, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  statV: { fontFamily: F.display, fontSize: 22 },
  claim: { height: 40, paddingHorizontal: 16, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
