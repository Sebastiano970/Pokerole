// Registro tiri della sessione (bozza Y2): i tiri di tutti, i segreti solo di chi tira e del Master.
// Il Master dice l'esito (Riuscito / Fallito) e chiede tiri ai giocatori («Richieste»).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ScrollView } from '../../ui/scroll';
import { useCloud, useColors, useMySheets, useSettings, useTrainer } from '../../state/store';
import { monPool, partsText, trainerPool, type Part } from '../../core/rollCalc';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { BottomSheet } from '../../ui/overlays/BottomSheet';
import { Stepper } from '../../ui/components/Stepper';
import { F } from '../../ui/theme';
import { Capsule } from '../shell/Capsule';
import { useShellMaybe } from '../shell/ShellCtx';
import { rollFree, DICE_MAX, DICE_MIN } from '../../core/dice';
import { listen } from '../../core/realtime';
import type { RollAsk, RollKind, RollLog, RollRow } from '../../state/cloudTypes';

const INK = '#13202A';
const HUES = ['#D8402B', '#2E9E62', '#7A4FB5', '#0B6F8F', '#B07A12', '#C9477A', '#5A62C8'];
const KIND: Record<RollKind, string> = { prova: 'PROVA', lotta: 'LOTTA', danno: 'LOTTA', cattura: 'CATTURA', libero: 'LIBERO', richiesta: 'RICHIESTA' };
type Filter = 'all' | 'mine' | 'fight' | 'asks';

const hue = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length];
};
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
const isFight = (k: RollKind) => k === 'lotta' || k === 'danno' || k === 'cattura';

/** registro della lobby: si ricarica da solo quando qualcuno tira */
export function useRollLog(lobby: string) {
  const cloud = useCloud();
  const [log, setLog] = useState<RollLog | null>(null);
  const [missing, setMissing] = useState(false);
  const load = useCallback(() => {
    cloud
      .rollLog(lobby)
      .then((r) => {
        setLog(r);
        setMissing(!r);
      })
      .catch(() => {});
  }, [cloud, lobby]);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    load();
    const l = listen(
      'rolls-' + lobby,
      [
        { table: 'roll_log', filter: 'lobby_id=eq.' + lobby },
        { table: 'roll_asks', filter: 'lobby_id=eq.' + lobby },
      ],
      cloud.access,
      () => {
        if (t.current) clearTimeout(t.current);
        t.current = setTimeout(load, 250);
      },
      // niente ricariche a tempo: solo quando qualcuno tira, o quando il collegamento torna dopo un buco
      (on) => on && load(),
    );
    return () => {
      l.close();
      if (t.current) clearTimeout(t.current);
    };
  }, [lobby, load, cloud.access]);
  return { log, missing, load };
}

export function RollLogScreen({ id, embedded }: { id: string; embedded?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const { rollMode } = useSettings();
  const { t } = useTrainer();
  const lobby = cloud.lobbies.find((l) => l.id === id) ?? null;
  const gm = lobby?.role === 'gm';
  const me = cloud.user?.id ?? '';
  const { log, missing, load } = useRollLog(id);
  const [f, setF] = useState<Filter>('all');
  const [res, setRes] = useState<RollRow | null>(null);
  const [answer, setAnswer] = useState<RollAsk | null>(null);
  const [asking, setAsking] = useState(false);
  const rolls = useMemo(() => log?.rolls ?? [], [log]);
  const asks = useMemo(() => log?.asks ?? [], [log]);
  const who = gm ? 'Master' : t.name || 'Allenatore';
  const masterId = lobby?.members.find((m) => m.role === 'gm')?.id ?? '';
  const n = {
    all: rolls.length,
    mine: rolls.filter((r) => r.user_id === me).length,
    fight: rolls.filter((r) => isFight(r.kind)).length,
    asks: rolls.filter((r) => r.kind === 'richiesta').length,
  };
  const shown = rolls.filter((r) => (f === 'mine' ? r.user_id === me : f === 'fight' ? isFight(r.kind) : f === 'asks' ? r.kind === 'richiesta' : true));
  const groups: [string, RollRow[]][] = (
    [
      ['LOTTA', shown.filter((r) => isFight(r.kind))],
      ['RICHIESTE DEL MASTER', shown.filter((r) => r.kind === 'richiesta')],
      ['PROVE', shown.filter((r) => r.kind === 'prova')],
      ['LIBERI · DA STRUMENTI', shown.filter((r) => r.kind === 'libero')],
    ] as [string, RollRow[]][]
  ).filter((g) => g[1].length);
  // richieste a cui devo ancora rispondere
  const todo = gm ? [] : asks.filter((a) => a.open && !rolls.some((r) => r.ask_id === a.id && r.user_id === me));
  const openAsks = gm ? asks.filter((a) => a.open) : [];

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) ov.toast(ok);
      load();
      return true;
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
      return false;
    }
  };

  const back = (
    <Pressable onPress={() => nav.pop()} style={[st.round, { borderColor: c.line, backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel="Indietro">
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M15 6l-6 6 6 6" />
      </Svg>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {embedded ? null : <Capsule title="Registro tiri" sub={'SESSIONE ' + (log?.no ?? Math.max(1, lobby?.session.no ?? 1))} led="#1BA6CF" left={back} />}
      <ScrollView contentContainerStyle={{ paddingHorizontal: embedded ? 0 : 16, paddingTop: 4, paddingBottom: embedded ? 16 : (sh?.barH ?? 0) + 40, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        {gm ? (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
            <Pressable onPress={() => setAsking(true)} style={[st.dash, { borderColor: '#B8C8D0' }]} accessibilityRole="button">
              <Text style={[st.dashT, { color: c.muted }]}>+ CHIEDI UN TIRO</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={[st.info, { backgroundColor: c.dark ? '#123544' : '#E0F3FA' }]}>
          <Text style={[st.infoN, { color: c.dark ? '#9FDDF0' : '#0B4F66' }]} numberOfLines={1}>
            {who.toUpperCase()}
          </Text>
          <Text style={[st.infoT, { color: c.dark ? '#9FDDF0' : '#0B4F66' }]}>
            {gm ? 'Vedi tutti i tiri, anche quelli segreti. Tocca un tiro per dire com’è andato.' : 'Vedi i tiri di tutti, tranne quelli segreti degli altri. L’esito compare quando lo dice il Master.'}
          </Text>
        </View>

        {missing ? (
          <Text style={[st.empty, { color: c.muted }]}>Per il registro serve fase11-tiri.sql nel database.</Text>
        ) : !lobby?.session.active ? (
          <Text style={[st.empty, { color: c.muted }]}>Nessuna sessione aperta: i tiri finiscono qui quando il Master apre la sessione.</Text>
        ) : null}

        {todo.map((a) => (
          <View key={a.id} style={[st.ask, { backgroundColor: INK }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.askK}>{'IL MASTER TI CHIEDE' + (a.secret ? ' · SEGRETO' : '')}</Text>
              <Text style={st.askT} numberOfLines={2}>
                {a.label}
              </Text>
            </View>
            <Pressable onPress={() => setAnswer(a)} style={st.askB} accessibilityRole="button" accessibilityLabel={'Tira: ' + a.label}>
              <Text style={st.askBT}>Tira</Text>
            </Pressable>
          </View>
        ))}
        {openAsks.map((a) => {
          const got = rolls.filter((r) => r.ask_id === a.id).length;
          return (
            <View key={a.id} style={[st.ask, { backgroundColor: INK }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.askK}>{'RICHIESTA APERTA · ' + got + (got === 1 ? ' RISPOSTA' : ' RISPOSTE') + (a.secret ? ' · SEGRETO' : '')}</Text>
                <Text style={st.askT} numberOfLines={2}>
                  {a.label}
                </Text>
              </View>
              <Pressable
                onPress={() => run(() => cloud.closeAsk(a.id), 'Richiesta chiusa')}
                style={[st.askB, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
                accessibilityRole="button"
                accessibilityLabel={'Chiudi la richiesta ' + a.label}
              >
                <Text style={[st.askBT, { color: '#FFFFFF' }]}>Chiudi</Text>
              </Pressable>
            </View>
          );
        })}

        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {(
            [
              ['all', 'Tutti'],
              ['mine', 'Miei'],
              ['fight', 'Lotta'],
              ['asks', 'Richieste'],
            ] as [Filter, string][]
          ).map(([k, l]) => {
            const on = f === k;
            return (
              <Pressable
                key={k}
                onPress={() => setF(k)}
                style={[st.chip, on ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1.5 }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[st.chipT, { color: on ? c.bg : c.ink }]}>{l}</Text>
                <Text style={[st.chipN, { color: on ? c.bg : c.ink }]}>{n[k]}</Text>
              </Pressable>
            );
          })}
        </View>

        {groups.map(([h, list]) => (
          <View key={h} style={{ gap: 8 }}>
            <Text style={[st.h, { color: c.muted }]}>{h}</Text>
            {list.map((r) => (
              <Row key={r.id} r={r} gm={gm} isMaster={r.user_id === masterId} onPress={gm ? () => setRes(r) : undefined} />
            ))}
          </View>
        ))}
        {lobby?.session.active && !missing && !shown.length ? <Text style={[st.empty, { color: c.muted }]}>{f === 'all' ? 'Ancora nessun tiro in questa sessione.' : 'Nessun tiro qui.'}</Text> : null}

        <Text style={[st.foot, { color: '#93A7B2' }]}>IL REGISTRO DURA UNA SESSIONE · POI RESTA NEL RIEPILOGO DELLA SESSIONE</Text>
      </ScrollView>

      {/* Master: com'è andato */}
      <BottomSheet visible={!!res} onClose={() => setRes(null)} title={res ? res.label || 'Tiro' : ''}>
        {res ? (
          <View style={{ gap: 10 }}>
            <Text style={[st.p, { color: c.muted }]}>
              {res.who + ' · ' + (res.dice ? res.successes + (res.successes === 1 ? ' successo' : ' successi') + ' su ' + res.dice.length : 'tirato al tavolo, ' + res.pool + ' dadi')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => run(() => cloud.setRollResult(res.id, 'ko'), 'Segnato: fallito').then(() => setRes(null))} style={[st.big, { backgroundColor: '#FFE9E3' }]} accessibilityRole="button">
                <Text style={[st.bigT, { color: '#C2311E' }]}>Fallito</Text>
              </Pressable>
              <Pressable onPress={() => run(() => cloud.setRollResult(res.id, 'ok'), 'Segnato: riuscito').then(() => setRes(null))} style={[st.big, { backgroundColor: '#2E9E62' }]} accessibilityRole="button">
                <Text style={[st.bigT, { color: '#FFFFFF' }]}>Riuscito</Text>
              </Pressable>
            </View>
            {res.result ? (
              <Pressable onPress={() => run(() => cloud.setRollResult(res.id, null)).then(() => setRes(null))} style={[st.big, { backgroundColor: c.soft, flex: 0 }]} accessibilityRole="button">
                <Text style={[st.bigT, { color: c.ink }]}>Togli l’esito</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>

      {/* giocatore: risponde a una richiesta */}
      <AnswerSheet
        ask={answer}
        live={rollMode === 'live'}
        onClose={() => setAnswer(null)}
        onRoll={(dice, pool) =>
          run(
            () => cloud.logRoll(id, { kind: 'richiesta', label: answer?.label ?? '', who, mode: dice ? 'app' : 'live', dice, pool, secret: answer?.secret, ask: answer?.id ?? null }),
            dice ? undefined : 'Segnato: tirato al tavolo',
          )
        }
      />

      {/* Master: chiede un tiro */}
      <AskSheet
        visible={asking}
        players={(lobby?.members ?? []).filter((m) => m.role === 'player')}
        onClose={() => setAsking(false)}
        onAsk={(label, targets, secret) => run(() => cloud.askRoll(id, label, targets, secret), 'Richiesta mandata').then((ok) => ok && setAsking(false))}
      />
    </View>
  );
}

function Pill({ t, bg, fg }: { t: string; bg: string; fg: string }) {
  return (
    <View style={[st.pill, { backgroundColor: bg }]}>
      <Text style={[st.pillT, { color: fg }]}>{t}</Text>
    </View>
  );
}

function Row({ r, gm, isMaster, onPress }: { r: RollRow; gm: boolean; isMaster: boolean; onPress?: () => void }) {
  const c = useColors();
  const label = r.label || (r.dice ? r.dice.length + ' dadi' : r.pool + ' dadi');
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[st.card, { backgroundColor: c.surface }]} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label + ', ' + r.who}>
      <View style={st.top}>
        <View style={[st.av, { backgroundColor: isMaster ? INK : hue(r.user_id) }]}>
          <Text style={st.avT}>{isMaster ? 'M' : (r.who || '?').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.t, { color: c.ink }]} numberOfLines={1}>
            {label}
          </Text>
          <Text style={[st.m, { color: c.muted }]} numberOfLines={1}>
            {(r.who || 'Giocatore').toUpperCase() + ' · ' + KIND[r.kind] + ' · ' + (r.mode === 'live' ? 'DAL VIVO' : 'NELL’APP')}
          </Text>
        </View>
        <Text style={st.time}>{hhmm(r.created_at)}</Text>
      </View>
      <View style={st.dice}>
        {r.dice ? (
          r.dice.map((d, i) => (
            <View key={i} style={[st.die, { backgroundColor: d >= 4 ? '#1BA6CF' : '#93A7B2' }]}>
              <Text style={st.dieT}>{d}</Text>
            </View>
          ))
        ) : (
          <View style={[st.live, { backgroundColor: c.soft }]}>
            <Text style={[st.liveT, { color: c.ink }]}>{'Tirato al tavolo · ' + r.pool + (r.pool === 1 ? ' dado' : ' dadi')}</Text>
          </View>
        )}
        <View style={{ flex: 1 }} />
        {r.offline ? <Pill t="FATTO OFFLINE" bg={c.soft} fg={c.muted} /> : null}
        {r.secret ? <Pill t="SEGRETO" bg="#EEE6FA" fg="#5A3A90" /> : null}
        {r.dice ? <Pill t={r.successes + (r.successes === 1 ? ' SUCCESSO' : ' SUCCESSI')} bg="#E0F3FA" fg="#0E7EA1" /> : null}
        {r.result === 'ok' ? (
          <Pill t="RIUSCITO" bg="#E3F5EA" fg="#1E7A47" />
        ) : r.result === 'ko' ? (
          <Pill t="FALLITO" bg="#FFE9E3" fg="#C2311E" />
        ) : r.kind !== 'libero' && !isMaster ? (
          <Pill t={gm ? 'TOCCA PER L’ESITO' : 'ESITO DAL MASTER'} bg="#FFF3D1" fg="#8A6400" />
        ) : null}
      </View>
    </Pressable>
  );
}

export function AnswerSheet({ ask, live, onClose, onRoll }: { ask: RollAsk | null; live: boolean; onClose: () => void; onRoll: (dice: number[] | null, pool: number) => Promise<boolean> }) {
  const c = useColors();
  const [n, setN] = useState(2);
  const [got, setGot] = useState<number[] | null>(null);
  // dadi già calcolati dalle tue schede (allenatore e squadra) per quello che ha chiesto il Master
  const { t } = useTrainer();
  const mine = useMySheets();
  const opts = useMemo(() => {
    if (!ask) return [];
    const o: { id: string; who: string; sub: string; sk?: string; pool: number; parts: Part[] }[] = [];
    const tp = trainerPool(t, ask.label);
    if (tp) o.push({ id: 't', who: t.name || 'Allenatore', sub: 'ALLENATORE', ...tp });
    mine
      .filter((s) => s.team)
      .forEach((s) => {
        const p = monPool(s, ask.label);
        if (p) o.push({ id: s.id, who: s.name || s.species, sub: 'POKÉMON', sk: s.sk, ...p });
      });
    return o;
  }, [ask, t, mine]);
  const [sel, setSel] = useState<string | null>(null);
  const fit = (v: number) => Math.max(DICE_MIN, Math.min(DICE_MAX, v));
  useEffect(() => {
    if (!ask) return;
    setGot(null);
    const f = opts[0];
    setSel(f?.id ?? null);
    if (f) setN(fit(f.pool));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask?.id]);
  const k = got ? got.filter((d) => d >= 4).length : 0;
  return (
    <BottomSheet visible={!!ask} onClose={onClose} title={ask?.label ?? ''}>
      <View style={{ gap: 12 }}>
        <Text style={[st.p, { color: c.muted }]}>
          {(ask?.secret ? 'Tiro segreto: lo vedete solo tu e il Master. ' : '') +
            (opts.length ? 'Dadi già calcolati dalla tua scheda: scegli chi tira.' : 'Quanti dadi? Somma attributo e abilità che ti ha chiesto il Master.')}
        </Text>
        {opts.map((o) => {
          const on = sel === o.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => {
                setSel(o.id);
                setN(fit(o.pool));
                setGot(null);
              }}
              style={[st.opt, { backgroundColor: on ? (c.dark ? '#16323F' : '#E0F3FA') : c.soft, borderColor: on ? '#1BA6CF' : 'transparent' }]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.who + ': ' + o.pool + ' dadi, ' + partsText(o)}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.t, { color: c.ink }]} numberOfLines={1}>
                  {o.who}
                </Text>
                <Text style={[st.optS, { color: c.muted }]} numberOfLines={2}>
                  {o.sub + ' · ' + partsText(o).toUpperCase()}
                </Text>
              </View>
              <Text style={[st.optN, { color: c.ink }]}>{o.pool}</Text>
              <Text style={[st.optS, { color: c.muted }]}>{o.pool === 1 ? 'DADO' : 'DADI'}</Text>
            </Pressable>
          );
        })}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[st.t, { color: c.ink }]}>Dadi</Text>
          <Stepper value={n} min={DICE_MIN} max={DICE_MAX} onChange={setN} />
        </View>
        {got ? (
          <View style={{ gap: 8, alignItems: 'center' }}>
            <View style={st.dice}>
              {got.map((d, i) => (
                <View key={i} style={[st.die, { width: 34, height: 34, borderRadius: 10, backgroundColor: d >= 4 ? '#1BA6CF' : '#93A7B2' }]}>
                  <Text style={[st.dieT, { fontSize: 15 }]}>{d}</Text>
                </View>
              ))}
            </View>
            <Text style={[st.t, { color: c.ink, fontSize: 18 }]}>{k + (k === 1 ? ' successo' : ' successi')}</Text>
            <Pressable onPress={onClose} style={[st.big, { backgroundColor: c.soft, flex: 0, alignSelf: 'stretch' }]} accessibilityRole="button">
              <Text style={[st.bigT, { color: c.ink }]}>Fatto</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={async () => {
              if (live) {
                if (await onRoll(null, n)) onClose();
                return;
              }
              const r = rollFree(n);
              if (await onRoll(r.dice, n)) setGot(r.dice);
            }}
            style={[st.big, { backgroundColor: INK, flex: 0 }]}
            accessibilityRole="button"
          >
            <Text style={[st.bigT, { color: '#FFFFFF' }]}>{live ? 'Fatto, ho tirato ' + n + (n === 1 ? ' dado' : ' dadi') + ' al tavolo' : 'Tira ' + n + (n === 1 ? ' dado' : ' dadi')}</Text>
          </Pressable>
        )}
      </View>
    </BottomSheet>
  );
}

export function AskSheet({
  visible,
  players,
  onClose,
  onAsk,
}: {
  visible: boolean;
  players: { id: string; name: string }[];
  onClose: () => void;
  onAsk: (label: string, targets: string[] | null, secret: boolean) => void;
}) {
  const c = useColors();
  const [label, setLabel] = useState('');
  const [to, setTo] = useState<string[]>([]);
  const [secret, setSecret] = useState(false);
  useEffect(() => {
    if (visible) {
      setLabel('');
      setTo([]);
      setSecret(false);
    }
  }, [visible]);
  const toggle = (id: string) => setTo((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Chiedi un tiro">
      <View style={{ gap: 12 }}>
        <TextInput
          value={label}
          onChangeText={setLabel}
          maxLength={80}
          placeholder="Es. Percezione + Allerta"
          placeholderTextColor="#93A7B2"
          style={[st.in, { backgroundColor: c.soft, color: c.ink }]}
          accessibilityLabel="Cosa devono tirare"
        />
        <Text style={[st.h, { color: c.muted }]}>A CHI</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pressable
            onPress={() => setTo([])}
            style={[st.chip, !to.length ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1.5 }]}
            accessibilityRole="button"
            accessibilityState={{ selected: !to.length }}
          >
            <Text style={[st.chipT, { color: !to.length ? c.bg : c.ink }]}>Tutti</Text>
          </Pressable>
          {players.map((p) => {
            const on = to.includes(p.id);
            return (
              <Pressable
                key={p.id}
                onPress={() => toggle(p.id)}
                style={[st.chip, on ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1.5 }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[st.chipT, { color: on ? c.bg : c.ink }]}>{p.name || 'Giocatore'}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={() => setSecret((v) => !v)} style={[st.sec, { backgroundColor: c.soft }]} accessibilityRole="switch" accessibilityState={{ checked: secret }}>
          <View style={{ flex: 1 }}>
            <Text style={[st.t, { color: c.ink }]}>Segreto</Text>
            <Text style={[st.p, { color: c.muted }]}>Il risultato lo vedete solo tu e chi tira.</Text>
          </View>
          <View style={[st.sw, { backgroundColor: secret ? '#2E9E62' : '#B8C8D0' }]}>
            <View style={[st.swK, { left: secret ? 22 : 2 }]} />
          </View>
        </Pressable>
        <Pressable
          onPress={() => label.trim() && onAsk(label.trim(), to.length ? to : null, secret)}
          style={[st.big, { backgroundColor: label.trim() ? INK : '#B8C8D0', flex: 0 }]}
          accessibilityRole="button"
          accessibilityState={{ disabled: !label.trim() }}
        >
          <Text style={[st.bigT, { color: '#FFFFFF' }]}>Manda la richiesta</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  opt: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth: 1.5 },
  optS: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.5 },
  optN: { fontFamily: F.display, fontSize: 24 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dash: { height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1.5, borderStyle: 'dashed', justifyContent: 'center' },
  dashT: { fontFamily: F.monoBold, fontSize: 9.5 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 18 },
  infoN: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 0.8, maxWidth: 110 },
  infoT: { flex: 1, fontFamily: F.body, fontSize: 12, lineHeight: 17, opacity: 0.85 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipT: { fontFamily: F.bodyBold, fontSize: 13 },
  chipN: { fontFamily: F.mono, fontSize: 10, opacity: 0.75 },
  h: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1, marginTop: 4 },
  card: { borderRadius: 20, paddingHorizontal: 13, paddingVertical: 11, gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  av: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.monoBold, fontSize: 12, color: '#FFFFFF' },
  t: { fontFamily: F.bodyBold, fontSize: 14 },
  m: { fontFamily: F.mono, fontSize: 9.5 },
  time: { fontFamily: F.mono, fontSize: 10, color: '#93A7B2' },
  dice: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  die: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dieT: { fontFamily: F.monoBold, fontSize: 12, color: '#FFFFFF' },
  live: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  liveT: { fontFamily: F.bodyBold, fontSize: 12 },
  pill: { height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: 'center' },
  pillT: { fontFamily: F.monoBold, fontSize: 9 },
  foot: { fontFamily: F.mono, fontSize: 9.5, textAlign: 'center', lineHeight: 14, marginTop: 4 },
  empty: { fontFamily: F.body, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingVertical: 8 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 },
  askK: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFB800', letterSpacing: 0.6 },
  askT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF', marginTop: 2 },
  askB: { height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: '#FFFFFF', justifyContent: 'center' },
  askBT: { fontFamily: F.bodyBold, fontSize: 14, color: INK },
  p: { fontFamily: F.body, fontSize: 13, lineHeight: 19 },
  big: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 15 },
  in: { height: 48, borderRadius: 16, paddingHorizontal: 14, fontFamily: F.body, fontSize: 16 },
  sec: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 12 },
  sw: { width: 50, height: 30, borderRadius: 15 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 10 },
  entryI: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  swK: { position: 'absolute', top: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' },
});

/** riga che apre il Registro tiri (sessione della lobby, Strumenti) */
export function RollsEntry({ lobby }: { lobby: string }) {
  const nav = useNav();
  return <RollsRow onPress={() => nav.push({ name: 'rolls', id: lobby })} />;
}

/** la stessa riga fuori dalle app (Strumenti): chi la usa decide come aprire il registro */
export function RollsRow({ onPress }: { onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={[st.entry, { backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel="Registro tiri">
      <View style={[st.entryI, { backgroundColor: '#1BA6CF' }]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M5 4h14v16H5z M9 8h.01 M15 8h.01 M12 12h.01 M9 16h.01 M15 16h.01" />
        </Svg>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.t, { color: c.ink }]}>Registro tiri</Text>
        <Text style={[st.m, { color: c.muted }]}>I TIRI DELLA SESSIONE, DI TUTTI</Text>
      </View>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M9 6l6 6-6 6" />
      </Svg>
    </Pressable>
  );
}
