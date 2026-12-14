// Incontri del giocatore (fase 10, bozza I3): la lotta guidata vista dal telefono di un giocatore.
// Turni e azioni, il proprio Pokémon (PS, Volontà, stati, mosse con i dadi), richieste al Master
// (cattura solo dei selvatici, cambio, fuga, reazioni, oggetti, danno delle mosse) e il riepilogo a fine lotta.
import { useFightCries } from '../../state/fightCries';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { M, mIdx, P, spByKey, speciesKey } from '../../core/db';
import { battleForms, changeForm, inForm, revertForm } from '../../core/forms';
import { ScrollView } from '../../ui/scroll';
import { useCloud, useColors, useMySheets, useSettings, useSheetActions, useTrainer } from '../../state/store';
import { useLobbyRoll } from '../../state/rollReport';
import { type FightReq, type ReqKind, useFightView } from '../../state/fight';
import { useShellMaybe } from '../shell/ShellCtx';
import { Capsule } from '../shell/Capsule';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { COND_EXCLUDE, CONDS, RANKS, TYPE_COLORS, TYPE_IT, catName } from '../../core/constants';
import { clash, d6, defense, evasion, hpMax, initiative, painNet, spDefense, wpMax } from '../../core/sheetRules';
import { movePools } from '../../core/rolls';
import { type ModKey, WEATHERS } from '../../core/battle';
import { useBattle } from '../../state/store';
import { TERRAINS } from '../../core/abilities';
import type { BagItem } from '../../core/trainer';
import { CAT_BY } from '../../core/inventory';
import { abName, mvEffect, mvName } from '../../core/i18n';
import { TITEM_IMG } from '../../data/trainerItemImages';
import { ACTIONS, type PubFighter } from '../../core/fight';
import { Image } from '../../ui/Img';
import type { Sheet, SheetMove } from '../../core/types';
import { HpBar, Step } from './Tavolo';
import { CryTap, MonImg, NowGlow, Pill, PopIn, Pulse, ShinyBox, TurnPop } from './encParts';
import { CaptureAnim, type CapOut, type CapPhase } from '../../ui/fx/CaptureAnim';
import { Incontri } from './Incontri';
import ChatScreen from '../lobby/ChatScreen';
import { TutTarget, usePaneShown } from '../desk/pc/pcTheme';
import { usePlayerLobby, useRole } from '../../state/lobbyRows';
import { PcNoLobbyEnc } from '../desk/pc/PcNoLobby';

const INK = '#13202A';
const RED = '#D8402B';
const GREEN = '#2E9E62';
const BATTLE_ITEMS = new Set(['pozioni', 'stato', 'bacche', 'erbe', 'revive']);
const condKeys = (s: Sheet) => Object.keys(s.cond ?? {}).filter((k) => s.cond?.[k]);
const sName = (s: Sheet) => s.name || s.species;
const hits = (d: number[]) => d.filter((x) => x >= 4).length;

/** pagina «Incontri» (su PC): Master se lo è in una lobby, altrimenti giocatore */
export function EncRoute() {
  const role = useRole();
  return role.master ? <Incontri /> : <PlayerEnc />;
}

/** i giocatori: la lobby dove gioca l'allenatore aperto (altrimenti la prima dove è giocatore) */
/** `pc`: impaginazione della bozza PCG2 (campo, barra del turno, mosse in fila; a destra turni, reazioni e chat) */
export function PlayerEnc({ pc }: { pc?: boolean } = {}) {
  const cloud = useCloud();
  const { t } = useTrainer();
  const c = useColors();
  const [lobby] = usePlayerLobby();
  if (!lobby && pc) return <PcNoLobbyEnc />;
  if (!lobby)
    return (
      <View style={{ flex: 1 }}>
        <Capsule title="Incontri" sub="NESSUNA LOBBY" led={GREEN} />
        <Text style={[st.p, { color: c.muted, margin: 20 }]}>Le lotte guidate arrivano dal Master della tua lobby. Entra in una lobby dall’app Lobby.</Text>
      </View>
    );
  return <PlayerEncOf key={lobby.id} lobby={lobby.id} pc={pc} />;
}

type Sh = '' | 'cap' | 'obj' | 'sw' | 'mv';

function PlayerEncOf({ lobby, pc }: { lobby: string; pc?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const { rollMode, lang } = useSettings();
  const live = rollMode === 'live';
  const { t, upd } = useTrainer();
  const mine = useMySheets();
  const { updateSheet } = useSheetActions();
  const V = useFightView(lobby);
  const report = useLobbyRoll(lobby, t.name || 'Allenatore');
  const me = cloud.user?.id ?? '';
  const pub = V.pub;
  useFightCries(pub, false);
  const [tab, setTab] = useState(0);
  const [sheet, setSheet] = useState<Sh>('');
  const [toast, setToast] = useState<{ t: string; n: number } | null>(null);
  const tt = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = (x: string) => {
    setToast((y) => ({ t: x, n: (y?.n ?? 0) + 1 }));
    if (tt.current) clearTimeout(tt.current);
    tt.current = setTimeout(() => setToast(null), 2800 * 1.3);
  };
  useEffect(() => () => void (tt.current && clearTimeout(tt.current)), []);

  // 2 contro 2: il giocatore ha due Pokémon in campo; si guarda quello di turno, altrimenti quello scelto
  const myAll = pub?.list.filter((x) => x.owner === me && !x.caught && !x.fled) ?? [];
  const [focus, setFocus] = useState('');
  const [pickT, setPickT] = useState<string[] | null>(null);
  const curNow = pub ? pub.list[pub.cur] : null;
  const myF = (pub?.live ? myAll.find((x) => x.key === curNow?.key) : undefined) ?? myAll.find((x) => x.key === focus) ?? myAll[0] ?? null;
  const mySheet = myF ? (mine.find((s) => s.id === myF.sheet) ?? null) : null;
  const team = mine.filter((s) => s.team && s.owner === t.id);
  const foes = pub?.list.filter((x) => x.side === 'f') ?? [];
  const liveFoes = foes.filter((x) => !x.ko && !x.caught && !x.fled);
  const catchables = liveFoes.filter((x) => x.catchable);
  const vsTrainer = foes.some((x) => x.who !== 'SELVATICO');
  const cur = pub ? pub.list[pub.cur] : null;
  const myTurn = !!pub?.live && !!myF && cur?.key === myF.key;
  const swUsed = !!myF && !!pub && myF.swR === pub.round;
  const ko = !!myF && myF.ko;
  const waitFor = (k: ReqKind) => V.reqs.find((r) => r.kind === k && r.status === 'wait');

  // chi era già nel Pokédex prima di questa lotta («GIÀ VISTO» / «MAI VISTO · ORA NEL POKÉDEX»)
  const seenAtStart = useRef<Set<string>>(new Set(t.dexSeen ?? []));
  // Pokédex del personaggio: chi è nella lotta «vede» gli avversari
  const foeKeys = myF
    ? foes
        .map((x) => x.sk)
        .filter(Boolean)
        .join(',')
    : '';
  useEffect(() => {
    if (!foeKeys) return;
    const have = new Set(t.dexSeen ?? []);
    const add = foeKeys.split(',').filter((k) => !have.has(k));
    if (add.length) upd((x) => (x.dexSeen = [...(x.dexSeen ?? []), ...add]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foeKeys]);

  /* ---------- risposte del Master ---------- */
  const seen = useRef<Record<number, string>>({});
  const [cap, setCap] = useState<{ phase: CapPhase | null; req: number; ball: BagItem | null; foe: PubFighter | null }>({ phase: null, req: 0, ball: null, foe: null });
  useEffect(() => {
    for (const r of V.reqs) {
      const prev = seen.current[r.id];
      seen.current[r.id] = r.status;
      if (prev !== 'wait' || r.status === 'wait') continue;
      const ok = r.status === 'ok';
      if (r.kind === 'capture') {
        const out = String(r.answer?.out ?? '') as CapOut | 'cancel';
        if (out === 'cancel' || !out) {
          setCap((x) => ({ ...x, phase: null }));
          say('Lancio annullato dal Master: la sfera torna nello Zaino');
        } else {
          if (out === 'ok' || out === 'cr') useBag(String(r.body.ref || ''));
          setCap((x) => ({ ...x, phase: out }));
        }
      } else if (r.kind === 'switch') say(ok ? 'Il cambio è fatto: tira l’iniziativa se te lo chiede il Master' : 'Il Master ha rifiutato il cambio');
      else if (r.kind === 'flee') say(ok ? 'Sei fuggito!' : 'Fuga fallita: resti in lotta');
      else if (r.kind === 'react') say(ok ? 'Reazione segnata dal Master' : 'Il Master non ha segnato la reazione');
      else if (r.kind === 'item') {
        if (ok) {
          useBag(String(r.body.ref || ''));
          say(String(r.body.item) + ' usato: segna l’effetto in «Il mio Pokémon»');
          setTab(1);
        } else say('Il Master non ha accettato l’oggetto');
      } else if (r.kind === 'move') say(ok ? 'Colpito! Il Master ha tolto i PS' : 'Mancato');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [V.reqs]);
  /** toglie un oggetto dallo Zaino (quelli a dosi: una dose) */
  const useBag = (ref: string) => {
    if (!ref) return;
    upd((x) => {
      for (const pocket of [x.bigPocket, x.smallPocket]) {
        const it = pocket.find((b) => (b.ref ?? b.id) === ref && b.qty > 0);
        if (!it) continue;
        const units = CAT_BY[ref]?.units ?? 0;
        if (units && (it.left ?? 0) > 1) it.left = (it.left ?? units) - 1;
        else {
          it.qty = Math.max(0, it.qty - 1);
          if (units) it.left = it.qty > 0 ? units : 0;
        }
        return;
      }
    });
  };
  const bag = [...t.bigPocket, ...t.smallPocket].filter((b) => b.qty > 0);
  const balls = bag.filter((b) => CAT_BY[b.ref ?? '']?.cat === 'ball');
  const meds = bag.filter((b) => BATTLE_ITEMS.has(CAT_BY[b.ref ?? '']?.cat ?? ''));
  const itemImg = (b: BagItem) => TITEM_IMG[CAT_BY[b.ref ?? '']?.img ?? ''];

  const ask = async (k: ReqKind, body: Record<string, unknown>, msg: string) => {
    try {
      await V.ask(k, body);
      say(msg);
      return true;
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
      return false;
    }
  };

  /* ---------- il mio Pokémon ---------- */
  const edit = (fn: (s: Sheet) => void) => mySheet && updateSheet(mySheet.id, fn);
  // modificatori di lotta del mio Pokémon (gli stessi della scheda): entrano nei dadi delle mosse
  const battle = useBattle();
  const mods = mySheet ? battle.ctxFor(mySheet.id).mods : {};
  const ctx = { weather: pub?.field.wx ?? '', terrain: pub?.field.tr ?? '', eff: '' as const, mods };
  const act = (myF?.u ?? 0) + 1;

  /* ---------- mosse ---------- */
  const [mv, setMv] = useState<{ m: SheetMove; tg: string; ph: 'acc' | 'miss' | 'hit' | 'done'; d: number[] | null; dd: number[] | null } | null>(null);
  const pools = mv && mySheet ? movePools(mySheet, mv.m, ctx) : null;
  const need = pools ? act + pools.lowAcc + pools.accDown + pools.pain : 1;
  const sendMove = async (succ: number | null) => {
    if (!mv || !myF) return;
    await ask('move', { key: myF.key, move: mvName(mv.m.n, lang), type: pools?.battle.type ?? mv.m.t, cat: mv.m.c, succ, target: mv.tg }, 'Mossa mandata al Master: toglie lui i PS');
  };

  /* ---------- cattura ---------- */
  const [ct, setCt] = useState('');
  const [cb, setCb] = useState('');
  const throwBall = async () => {
    const foe = catchables.find((x) => x.key === ct) ?? catchables[0];
    const ball = balls.find((b) => b.id === cb) ?? balls[0];
    if (!foe || !ball || !myF) return;
    const r = await V.ask('capture', { key: myF.key, target: foe.key, ball: ball.name, ref: ball.ref ?? '' }).catch((e) => {
      ov.toast(e instanceof Error ? e.message : String(e));
      return null;
    });
    if (!r) return;
    seen.current[r.id] = 'wait';
    setSheet('');
    setCap({ phase: 'A', req: r.id, ball, foe });
  };

  /* ---------- schermate ---------- */
  const ink = c.ink;
  const card = c.surface;
  const soft = c.soft;
  const dk = c.dark;

  const pending = V.reqs.filter((r) => r.status === 'wait' && r.kind !== 'capture');
  const reqLabel = (r: FightReq) =>
    r.kind === 'switch'
      ? 'Cambio chiesto'
      : r.kind === 'flee'
        ? 'Fuga chiesta'
        : r.kind === 'react'
          ? String(r.body.kind) + ' chiesta'
          : r.kind === 'item'
            ? String(r.body.item) + ' chiesto'
            : r.kind === 'move'
              ? String(r.body.move) + ': il Master toglie i PS'
              : 'Richiesta';

  // bozza I3: pannello scuro del campo (avversari, meteo, campo) e schede Turni / Il mio, in cima a entrambe le viste
  const wxLabel = pub?.field.wx ? (WEATHERS.find((w) => w.k === pub.field.wx)?.label ?? '') : '';
  const trLabel = pub?.field.tr ? (TERRAINS.find((w) => w.k === pub.field.tr)?.label ?? '') : '';
  const head = pub && (
    <View style={{ gap: 12 }}>
      <View style={st.field}>
        <LinearGradient colors={['#1E3B3A', '#13202A']} style={StyleSheet.absoluteFill} />
        <View style={st.hRow}>
          <Text style={st.fK}>{vsTrainer ? 'LOTTA · ALLENATORE' : 'LOTTA · SELVATICI'}</Text>
          <Text style={st.fK}>{'ROUND ' + pub.round}</Text>
        </View>
        <View style={st.wrap}>
          <View style={[st.fChip, { backgroundColor: wxLabel ? 'rgba(242,200,30,.18)' : 'rgba(255,255,255,.08)' }]}>
            <Text style={[st.fChipT, { color: wxLabel ? '#F2C81E' : '#9FB3BF' }]}>
              {wxLabel ? (pub.field.wx === 'sun' || pub.field.wx === 'desolate' ? '☀ ' : '') + wxLabel.toUpperCase() : 'METEO NEUTRO'}
            </Text>
          </View>
          <View style={[st.fChip, { backgroundColor: 'rgba(255,255,255,.08)' }]}>
            <Text style={[st.fChipT, { color: '#9FB3BF' }]}>{'CAMPO: ' + (trLabel ? trLabel.toUpperCase() : 'NESSUNO') + (pub.field.fx.length ? ' · ' + pub.field.fx.length + ' EFFETTI' : '')}</Text>
          </View>
          <Text style={[st.fChipT, { color: '#7F97A3', alignSelf: 'center' }]}>· DAL MASTER</Text>
        </View>
        {foes.map((f) => {
          const sp = P[spByKey[f.sk]];
          const types = (sp?.t ?? []).map((x) => TYPE_IT[x] ?? x);
          const fresh = !seenAtStart.current.has(f.sk);
          const out = f.ko || f.caught || f.fled;
          return (
            <PopIn key={f.key} style={[st.fRow, { opacity: out ? 0.5 : 1 }]}>
              <ShinyBox on={f.sh} size={64} radius={16} bg="rgba(255,255,255,.08)">
                <CryTap sk={f.sk}>
                  <MonImg sk={f.sk} size={56} sh={f.sh} />
                </CryTap>
              </ShinyBox>
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={st.fName} numberOfLines={1}>
                  {(f.sh ? '✦ ' : '') + f.name}
                </Text>
                <Text style={st.fSub} numberOfLines={1}>
                  {[
                    f.sh ? 'CROMATICO' : '',
                    ...types.map((x) => x.toUpperCase()),
                    f.who !== 'SELVATICO' ? f.who.toUpperCase() : '',
                    f.caught ? 'CATTURATO' : f.fled ? 'SCAPPATO' : f.ko ? 'ESAUSTO' : fresh ? 'MAI VISTO · ORA NEL POKÉDEX' : 'GIÀ VISTO',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                {f.hp != null && f.max ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                    <HpBar hp={f.hp} max={f.max} track="rgba(255,255,255,.12)" h={5} />
                    <Text style={[st.mono9, { color: '#9FB3BF' }]}>{f.hp + '/' + f.max}</Text>
                  </View>
                ) : f.bar != null ? (
                  <View style={{ flexDirection: 'row', marginTop: 2 }}>
                    <HpBar hp={f.bar} max={10} track="rgba(255,255,255,.12)" h={5} />
                  </View>
                ) : null}
              </View>
            </PopIn>
          );
        })}
      </View>
      {pub?.stake || pub?.mode ? (
        <View style={[st.tabs, { backgroundColor: card, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' }]}>
          <Text style={[st.small, { color: ink }]}>
            {(pub.mode === 'vgc' ? 'Doppia VGC' : pub.mode === 'tag' ? 'In coppia' : '1 contro 1') +
              (pub.stake ? ' · in palio: vinci ' + pub.stake.f.toLocaleString('it-IT') + ' ₽, perdi ' + pub.stake.p.toLocaleString('it-IT') + ' ₽' : '')}
          </Text>
        </View>
      ) : null}
      {myAll.length > 1 ? (
        <View style={[st.tabs, { backgroundColor: card }]} accessibilityRole="tablist">
          {myAll.map((x) => (
            <Pressable key={x.key} onPress={() => setFocus(x.key)} style={[st.tab, myF?.key === x.key ? { backgroundColor: '#F2C81E' } : null]} accessibilityRole="tab" accessibilityState={{ selected: myF?.key === x.key }}>
              <Text style={[st.b14, { color: myF?.key === x.key ? INK : ink }]} numberOfLines={1}>
                {x.name + (x.ko ? ' · K.O.' : '')}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {myF ? (
        <View style={[st.tabs, { backgroundColor: card }]} accessibilityRole="tablist">
          {['Turni', 'Il mio ' + myF.name].map((n, i) => (
            <Pressable key={i} onPress={() => setTab(i)} style={[st.tab, tab === i ? { backgroundColor: ink } : null]} accessibilityRole="tab" accessibilityState={{ selected: tab === i }}>
              <Text style={[st.b14, { color: tab === i ? c.bg : ink }]} numberOfLines={1}>
                {n}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  const turnsV = pub && (
    <ScrollView key="turni" contentContainerStyle={[st.col, { paddingBottom: (sh?.barH ?? 0) + 120 }]}>
      {head}
      {!myF ? (
        <View style={[st.card, { backgroundColor: card }]}>
          <Text style={[st.p, { color: c.muted }]}>{pub.list.some((x) => x.owner === me) ? 'Il tuo Pokémon non è più in campo.' : 'Il Master non ti ha messo in questa lotta.'}</Text>
        </View>
      ) : !pub.live ? null : myTurn ? (
        <TurnPop k={'me' + pub.round + ':' + myF.u} style={[st.card, { backgroundColor: '#F2C81E', gap: 12 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <MonImg sk={myF.sk} size={52} sh={myF.sh} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.mono9, { color: '#4A3A00' }]}>TOCCA A TE</Text>
              <Text style={[st.h2, { color: INK }]} numberOfLines={1}>
                {myF.name}
              </Text>
            </View>
            <Text style={[st.monoB, { color: INK }]}>{'PS ' + (myF.hp ?? 0) + '/' + (myF.max ?? 0)}</Text>
          </View>
          <View style={st.actBox}>
            <Text style={[st.small, { color: INK, flex: 1 }]}>
              <Text style={{ fontFamily: F.bodyBold }}>{'Azione ' + Math.min(5, act) + ' di 5.'}</Text>
              {' Sul tiro di precisione servono almeno '}
              <Text style={{ fontFamily: F.bodyBold }}>{act + (act === 1 ? ' successo' : ' successi')}</Text>
              {'. Le mosse si possono ripetere finché hai azioni.'}
            </Text>
            <Segs u={myF.u} on={INK} off="rgba(255,255,255,.55)" />
          </View>
          <View style={st.grid}>
            <Pill label="Mosse" onPress={() => setTab(1)} bg={INK} fg="#FFFFFF" h={46} flex />
            {catchables.length ? (
              <Pill
                label="Cattura"
                disabled={!balls.length || !!waitFor('capture')}
                onPress={() => (balls.length ? setSheet('cap') : say('Nessuna sfera nello Zaino'))}
                bg={RED}
                fg="#FFFFFF"
                h={46}
                flex
              />
            ) : null}
          </View>
          <View style={st.grid}>
            <Pill label="Usa oggetto" disabled={swUsed || !meds.length} onPress={() => setSheet('obj')} bg="#FFFFFF" fg={INK} h={46} flex />
            {!vsTrainer ? (
              <Pill label="Fuga" disabled={!!waitFor('flee')} onPress={() => ask('flee', { key: myF.key }, 'Richiesta di fuga mandata al Master')} bg="#FFFFFF" fg={INK} h={46} flex />
            ) : null}
          </View>
          <View style={st.grid}>
            <Pill
              label={swUsed && !ko ? 'Cambio già fatto' : 'Cambia Pokémon'}
              disabled={(swUsed && !ko) || !!waitFor('switch')}
              onPress={() => setSheet('sw')}
              bg="#0E7EA1"
              fg="#FFFFFF"
              h={46}
              flex
            />
            <View style={{ flex: 1 }} />
          </View>
        </TurnPop>
      ) : (
        <View style={[st.card, { backgroundColor: card }]}>
          <Text style={[st.p, { color: ink }]}>
            <Text style={{ fontFamily: F.bodyBold }}>{cur ? 'Tocca a ' + cur.name + (cur.side === 'f' ? '' : cur.owner === me ? '' : ' di ' + cur.who) + '.' : 'In attesa del Master.'}</Text>
            {ko
              ? ' Il tuo Pokémon è esausto: il cambio è gratis.'
              : myF.rt
                ? ' Reazione già chiesta in questo turno.'
                : myF.u >= ACTIONS
                  ? ' Azioni finite per questo round.'
                  : ' Il tuo ' + myF.name + ' ha ancora '}
            {!ko && !myF.rt && myF.u < ACTIONS ? <Text style={{ fontFamily: F.bodyBold }}>{ACTIONS - myF.u + (ACTIONS - myF.u === 1 ? ' azione' : ' azioni')}</Text> : null}
            {!ko && !myF.rt && myF.u < ACTIONS ? ' in questo round. Se ti attaccano puoi reagire:' : ''}
          </Text>
          <View style={st.rxGrid}>
            {(
              [
                ['Reazione', 'MOSSA · ' + act + ' SUCC.'],
                ['Contrasto', '≥ ATTACCO'],
                ['Evasione', '≥ ATTACCO'],
              ] as [string, string][]
            ).map(([n, d]) => {
              const can = !ko && !myF.rt && myF.u < ACTIONS && !waitFor('react');
              return (
                <Pressable
                  key={n}
                  disabled={!can}
                  onPress={() => ask('react', { key: myF.key, kind: n }, n + ' chiesta al Master: se la accetta, segna lui l’azione')}
                  style={[st.rx, { backgroundColor: can ? (dk ? '#2A2350' : '#EDE8FF') : soft, opacity: can ? 1 : 0.6 }]}
                  accessibilityRole="button"
                >
                  <Text style={[st.b13, { color: can ? (dk ? '#C9BEFF' : '#3E25B8') : '#93A7B2' }]}>{n}</Text>
                  <Text style={[st.mono9, { color: can ? (dk ? '#C9BEFF' : '#3E25B8') : '#93A7B2' }]}>{d}</Text>
                </Pressable>
              );
            })}
            <Pressable
              disabled={ko || swUsed || !meds.length}
              onPress={() => setSheet('obj')}
              style={[st.rx, { backgroundColor: dk ? '#16402A' : '#E3F5EA', opacity: ko || swUsed || !meds.length ? 0.55 : 1 }]}
              accessibilityRole="button"
            >
              <Text style={[st.b13, { color: dk ? '#7EE2A8' : '#1E7A47' }]}>Oggetto</Text>
              <Text style={[st.mono9, { color: dk ? '#7EE2A8' : '#1E7A47' }]}>{swUsed ? 'GIÀ USATO IL CAMBIO' : 'O CAMBIO · 1 PER ROUND'}</Text>
            </Pressable>
            <Pressable
              disabled={(swUsed && !ko) || !!waitFor('switch')}
              onPress={() => setSheet('sw')}
              style={[st.rx, { backgroundColor: dk ? '#123747' : '#E0F3FA', opacity: (swUsed && !ko) || waitFor('switch') ? 0.55 : 1 }]}
              accessibilityRole="button"
            >
              <Text style={[st.b13, { color: dk ? '#7FD3EE' : '#0E7EA1' }]}>{ko ? 'Manda un altro' : 'Cambio'}</Text>
              <Text style={[st.mono9, { color: dk ? '#7FD3EE' : '#0E7EA1' }]}>{ko ? 'GRATIS' : swUsed ? 'GIÀ FATTO' : 'O OGGETTO · 1 PER ROUND'}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {pending.map((r) => (
        <PopIn key={r.id} style={[st.pend, { backgroundColor: card }]}>
          <Pulse>
            <View style={[st.dot, { backgroundColor: '#F2C81E' }]} />
          </Pulse>
          <Text style={[st.small, { color: ink, flex: 1 }]}>{reqLabel(r) + ' · in attesa del Master'}</Text>
          <Pill label="Annulla" onPress={() => V.cancel(r)} bg={soft} fg={ink} h={30} />
        </PopIn>
      ))}

      <Text style={[st.lab, { color: c.muted, paddingHorizontal: 2 }]}>ORDINE DEI TURNI</Text>
      {pub.list.map((x, i) => {
        const now = i === pub.cur && pub.live;
        const isMe = x.owner === me;
        const body = (
          <View
            style={[
              st.turn,
              { backgroundColor: now ? INK : isMe ? (dk ? '#3A3218' : '#FCEFC0') : x.side === 'f' ? (dk ? '#3A2420' : '#FFF1EE') : card, opacity: x.ko || x.caught || x.fled ? 0.45 : 1 },
            ]}
          >
            {now ? <NowGlow radius={16} /> : null}
            <Text style={[st.pos, { color: now ? '#9FB3BF' : c.muted }]}>{i + 1}</Text>
            <ShinyBox on={x.sh} size={40} radius={10} bg="transparent">
              <MonImg sk={x.sk} size={38} sh={x.sh} />
            </ShinyBox>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={[st.b14, { color: now ? '#FFFFFF' : ink }]} numberOfLines={1}>
                {(x.sh ? '✦ ' : '') + x.name}
              </Text>
              <Text style={[st.mono9, { color: now ? '#9FB3BF' : c.muted }]}>{x.side === 'f' ? 'AVVERSARIO' : isMe ? 'IL TUO' : x.who.toUpperCase()}</Text>
              <Segs u={x.u} on={now ? '#F2C81E' : ink} off={now ? 'rgba(255,255,255,.22)' : dk ? 'rgba(255,255,255,.15)' : '#D5E2E8'} />
            </View>
            {now ? <Text style={[st.monoB, { color: '#F2C81E' }]}>ORA</Text> : x.rx ? <Text style={[st.mono9, { color: c.muted }]}>{x.rx + ' REAZ.'}</Text> : null}
          </View>
        );
        return now ? (
          <TurnPop key={x.key} k={x.key + pub.round}>
            {body}
          </TurnPop>
        ) : (
          <View key={x.key}>{body}</View>
        );
      })}
    </ScrollView>
  );

  const monV = mySheet && myF && (
    <ScrollView key="mio" contentContainerStyle={[st.col, { paddingBottom: (sh?.barH ?? 0) + 120 }]}>
      {head}
      <View style={[st.card, { backgroundColor: card }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <CryTap sk={myF.sk}>
            <MonImg sk={myF.sk} size={62} sh={myF.sh} />
          </CryTap>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[st.h2, { color: ink }]} numberOfLines={1}>
              {myF.name}
              {mySheet.gender ? <Text style={{ fontFamily: F.body, fontSize: 15, color: c.muted }}>{mySheet.gender === 'f' ? ' ♀' : ' ♂'}</Text> : null}
            </Text>
            <Text style={[st.mono9, { color: c.muted }]} numberOfLines={1}>
              {[RANKS[mySheet.rank]?.toUpperCase(), ...(P[spByKey[myF.sk]]?.t ?? []).map((x) => (TYPE_IT[x] ?? x).toUpperCase()), mySheet.ability ? abName(mySheet.ability, lang).toUpperCase() : '']
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(
            [
              [
                'PS',
                mySheet.hp,
                hpMax(mySheet),
                (v: number) => edit((s) => void (s.hp = v)),
                mySheet.hp / Math.max(1, hpMax(mySheet)) > 0.5 ? '#2E9E62' : mySheet.hp / Math.max(1, hpMax(mySheet)) > 0.25 ? '#F2C81E' : '#D8402B',
              ],
              ['VOLONTÀ', mySheet.wp, wpMax(mySheet), (v: number) => edit((s) => void (s.wp = v)), '#7A4FB5'],
            ] as [string, number, number, (v: number) => void, string][]
          ).map(([k, v, mx, setV, col]) => (
            <View key={k} style={[st.big, { backgroundColor: soft }]}>
              <View style={st.hRow}>
                <Text style={[st.mono9, { color: c.muted }]}>{k}</Text>
                <Text style={[st.mono9, { color: c.muted }]}>{'MAX ' + mx}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Step label={k + ' meno'} sign="−" onPress={() => setV(Math.max(0, v - 1))} bg={card} fg={ink} />
                <Text style={[st.bigN, { color: ink }]}>{v}</Text>
                <Step label={k + ' più'} sign="+" onPress={() => setV(Math.min(mx, v + 1))} bg={card} fg={ink} />
              </View>
              <View style={[st.bigBar, { backgroundColor: c.line }]}>
                <View style={{ width: (Math.max(0, Math.min(1, v / Math.max(1, mx))) * 100 + '%') as `${number}%`, height: '100%', borderRadius: 3, backgroundColor: col }} />
              </View>
            </View>
          ))}
        </View>
        {painNet(mySheet) > 0 ? (
          <View style={[st.note, { backgroundColor: dk ? '#3A2420' : '#FFF1EE' }]}>
            <Text style={[st.small, { color: ink }]}>
              <Text style={{ fontFamily: F.bodyBold }}>Dolore </Text>
              {'−' + painNet(mySheet) + (painNet(mySheet) === 1 ? ' successo' : ' successi') + ' a tutti i tiri, tranne Vitalità e Volontà.'}
            </Text>
          </View>
        ) : null}
        <Text style={[st.lab, { color: c.muted }]}>STATO</Text>
        <View style={st.wrap}>
          {CONDS.map(([k, n, bg, fg]) => {
            const on = condKeys(mySheet).includes(k);
            return (
              <Pill
                key={k}
                label={n}
                onPress={() =>
                  edit((s) => {
                    const next = { ...(s.cond ?? {}) };
                    if (next[k]) delete next[k];
                    else {
                      next[k] = true;
                      (COND_EXCLUDE[k] ?? []).forEach((x) => delete next[x]);
                    }
                    s.cond = next;
                  })
                }
                h={30}
                bg={on ? bg : card}
                fg={on ? fg : ink}
                ring={on ? undefined : c.line}
              />
            );
          })}
        </View>
      </View>
      {(() => {
        const forms = battleForms(mySheet);
        const on = inForm(mySheet);
        return (
          <View style={[st.mega, { borderColor: c.line, backgroundColor: card }]}>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={[st.b15, { color: ink }]}>Mega e cambio forma</Text>
              <Text style={[st.small, { color: c.muted }]}>
                {forms.length
                  ? 'Cambi forma da qui, da solo, senza conferma del Master. Vale per questa lotta: «Forma base» rimette tutto com’era.'
                  : myF.name + ' non ha forme. Chi ce l’ha la cambia da qui, da solo, senza conferma del Master.'}
              </Text>
              {forms.length ? (
                <View style={[st.wrap, { marginTop: 4 }]}>
                  {forms.map((pi) => {
                    const sel = mySheet.sk === speciesKey(P[pi]);
                    return (
                      <Pill key={pi} label={P[pi].f || P[pi].n} onPress={() => (sel ? null : edit((x) => void changeForm(x, pi)))} h={32} bg={sel ? '#7A4FB5' : soft} fg={sel ? '#FFFFFF' : ink} />
                    );
                  })}
                </View>
              ) : null}
            </View>
            <Pressable
              disabled={!on}
              onPress={() => edit((x) => void revertForm(x))}
              style={[st.megaB, { backgroundColor: on ? INK : soft }]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !on }}
            >
              <Text style={[st.mono9, { color: on ? '#FFFFFF' : c.muted, fontFamily: F.monoBold }]}>FORMA BASE</Text>
            </Pressable>
          </View>
        );
      })()}
      <View style={[st.card, { backgroundColor: card }]}>
        <View style={st.hRow}>
          <Text style={[st.h2, { color: ink }]}>Statistiche in lotta</Text>
          {Object.keys(mods).length ? (
            <Pressable onPress={() => (Object.entries(mods) as [ModKey, number][]).forEach(([k, v]) => battle.addMod(mySheet.id, k, -v))} hitSlop={8} accessibilityRole="button">
              <Text style={[st.monoB, { color: RED, fontSize: 9.5 }]}>AZZERA MODIFICATORI</Text>
            </Pressable>
          ) : null}
        </View>
        {(
          [
            ['str', 'Forza', 'BASE ' + mySheet.attrs.str.v, mySheet.attrs.str.v],
            ['dex', 'Destrezza', 'BASE ' + mySheet.attrs.dex.v, mySheet.attrs.dex.v],
            ['vit', 'Vitalità', 'BASE ' + mySheet.attrs.vit.v, mySheet.attrs.vit.v],
            ['spe', 'Speciale', 'BASE ' + mySheet.attrs.spe.v, mySheet.attrs.spe.v],
            ['ins', 'Percezione', 'BASE ' + mySheet.attrs.ins.v, mySheet.attrs.ins.v],
            ['def', 'Difesa', 'VIT ' + defense(mySheet), defense(mySheet)],
            ['spdef', 'Difesa Sp.', 'PER ' + spDefense(mySheet), spDefense(mySheet)],
            ['acc', 'Precisione', '', 0],
          ] as [ModKey, string, string, number][]
        ).map(([k, n, b, base]) => {
          const m = mods[k] ?? 0;
          return (
            <View key={k} style={st.statRow}>
              <Text style={[st.b14, { color: ink, flex: 1 }]}>{n}</Text>
              <Text style={[st.mono9, { color: c.muted, width: 46, textAlign: 'right' }]}>{b}</Text>
              <Step label={n + ' meno'} sign="−" onPress={() => battle.addMod(mySheet.id, k, -1)} bg={soft} fg={ink} />
              <Text style={[st.monoB, { width: 22, textAlign: 'center', color: m > 0 ? GREEN : m < 0 ? RED : c.muted }]}>{m ? (m > 0 ? '+' + m : String(m)) : '·'}</Text>
              <Step label={n + ' più'} sign="+" onPress={() => battle.addMod(mySheet.id, k, 1)} bg={soft} fg={ink} />
              <Text style={[st.statV, { color: m > 0 ? GREEN : m < 0 ? RED : ink }]}>{Math.max(0, base + m)}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(
          [
            ['INIZIATIVA', initiative(mySheet), 'Destrezza + Allerta'],
            ['EVASIONE', evasion(mySheet), 'Destrezza + Evasione' + (painNet(mySheet) ? ' · dolore −' + painNet(mySheet) : '')],
            ['CONTRASTO', clash(mySheet), 'Forza/Speciale + Contrasto' + (painNet(mySheet) ? ' · dolore −' + painNet(mySheet) : '')],
          ] as [string, number, string][]
        ).map(([k, v, d]) => (
          <View key={k} style={[st.pool, { backgroundColor: card }]}>
            <Text style={[st.mono9, { color: c.muted }]}>{k}</Text>
            <Text style={[st.n20, { color: ink }]}>{v}</Text>
            <Text style={[st.mono9, { color: c.muted, textAlign: 'center' }]}>{d}</Text>
          </View>
        ))}
      </View>
      <View style={[st.hRow, { paddingHorizontal: 4, marginTop: 4 }]}>
        <Text style={[st.h2, { color: ink }]}>Mosse</Text>
        <Text style={[st.mono9, { color: c.muted }]}>{'CAMPO · ' + fieldTxt(pub!.field.wx, pub!.field.tr, pub!.field.fx.length) + ' · DAL MASTER'}</Text>
      </View>
      <Text style={[st.small, { color: c.muted, paddingHorizontal: 4 }]}>Degli avversari conosci solo chi sono: Difesa, efficacia (superefficace o resistito) e il resto li applica il Master.</Text>
      {mySheet.moves.map((m, i) => {
        const p = movePools(mySheet, m, ctx);
        const tc = TYPE_COLORS[p.battle.type]?.[0] ?? '#9A9A7A';
        const tk = TYPE_COLORS[p.battle.type]?.[1] ?? '#FFFFFF';
        const md = mIdx[m.n] != null ? M[mIdx[m.n]] : null;
        const fx = (md && mvEffect(md, lang)) || '';
        const need = act + p.lowAcc + p.accDown + p.pain;
        const tile = (k: string, v: string, d: string) => (
          <View style={[st.mvT, { backgroundColor: soft }]}>
            <Text style={[st.mono9, { color: c.muted }]}>{k}</Text>
            <Text style={[st.mvN, { color: ink }]}>{v}</Text>
            <Text style={[st.mvD, { color: c.muted }]}>{d}</Text>
          </View>
        );
        return (
          <View key={i} style={[st.card, { backgroundColor: card }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[st.b15, { color: ink, flex: 1 }]} numberOfLines={1}>
                {mvName(m.n, lang)}
              </Text>
              <View style={[st.tPill, { backgroundColor: tc }]}>
                <Text style={[st.tPillT, { color: tk }]}>{TYPE_IT[p.battle.type] || p.battle.type}</Text>
              </View>
              <Text style={[st.mono9, { color: c.muted }]}>{m.c === 'phys' ? 'FISICA · POT. ' + m.pw : m.c === 'spec' ? 'SPECIALE · POT. ' + m.pw : 'SUPPORTO'}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {tile(
                'PRECISIONE',
                p.acc.pool + ' dadi',
                (p.acc.parts?.map(([k, v]) => k + ' ' + v).join(' + ') ?? '') +
                  ' · servono ' +
                  need +
                  (need === 1 ? ' successo' : ' successi') +
                  ' (azione ' +
                  Math.min(5, act) +
                  ')' +
                  (p.pain ? ', dolore incluso' : ''),
              )}
              {p.dmg
                ? tile('DANNO', p.dmg.pool + ' dadi', (p.dmg.parts?.map(([k, v]) => k + ' ' + v).join(' + ') ?? '') + (p.pain ? ' · dolore −' + p.pain : ''))
                : tile('DANNO', '—', 'Mossa di supporto: niente danno.')}
            </View>
            {fx ? <Text style={[st.small, { color: ink }]}>{fx}</Text> : null}
            <View style={st.hRow}>
              <Text style={[st.mono9, { color: c.muted, flex: 1 }]}>RIPETIBILE FINCHÉ HAI AZIONI</Text>
              <Pill
                label="Usa"
                disabled={!myTurn || ko}
                onPress={() => {
                  if (!myTurn) return say('Non è il tuo turno: aspetta il Master (o usa una reazione)');
                  setMv({ m, tg: liveFoes[0]?.key ?? '', ph: 'acc', d: null, dd: null });
                  setSheet('mv');
                }}
                bg={INK}
                fg="#FFFFFF"
                h={38}
              />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );

  const end = pub && !pub.live && pub.end;
  const summaryV = end ? (
    <ScrollView key="fine" contentContainerStyle={[st.col, { paddingBottom: (sh?.barH ?? 0) + 120 }]}>
      <PopIn style={[st.card, { backgroundColor: INK }]}>
        <Text style={[st.lab, { color: '#F2C81E' }]}>FINE DELLA LOTTA</Text>
        <Text style={[st.h2, { color: '#FFFFFF', fontSize: 24 }]}>{end.result === 1 ? 'Lotta vinta!' : end.result === 0 ? 'Lotta persa' : 'Siete fuggiti'}</Text>
        <Text style={[st.small, { color: '#9FB3BF' }]}>{'Avversario più forte: ' + (RANKS[end.rank] ?? '') + (end.multi ? ' · più avversari insieme' : '')}</Text>
      </PopIn>
      <View style={[st.card, { backgroundColor: card }]}>
        <Text style={[st.b15, { color: ink }]}>Punti allenamento</Text>
        {V.mine?.pa?.length ? (
          V.mine.pa.map((p, i) => (
            <PopIn key={i} delay={i * 80} style={[st.paRow, { backgroundColor: p.mine ? (dk ? '#3A3218' : '#FFF6D8') : soft }]}>
              <MonImg sk={p.sk} size={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.b13, { color: ink }]}>{p.name + ' · ' + (p.mine ? 'IL TUO' : p.who)}</Text>
                <Text style={[st.mono9, { color: c.muted }]}>{p.d}</Text>
              </View>
              <Text style={[st.n20, { color: GREEN }]}>{'+' + p.gain}</Text>
            </PopIn>
          ))
        ) : V.mine?.none ? (
          <Text style={[st.small, { color: c.muted }]}>Il Master ha chiuso questa lotta senza punti allenamento.</Text>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pulse>
              <View style={[st.dot, { backgroundColor: '#F2C81E' }]} />
            </Pulse>
            <Text style={[st.small, { color: c.muted, flex: 1 }]}>In attesa dei punti allenamento dal Master…</Text>
          </View>
        )}
      </View>
      <View style={[st.card, { backgroundColor: card }]}>
        <Text style={[st.b15, { color: ink }]}>Pokédex</Text>
        {foes.map((f) => (
          <View key={f.key} style={[st.paRow, { backgroundColor: soft }]}>
            <ShinyBox on={f.sh} size={40} radius={10}>
              <MonImg sk={f.sk} size={36} sh={f.sh} />
            </ShinyBox>
            <Text style={[st.b13, { color: ink, flex: 1 }]}>{(f.sh ? '✦ ' : '') + f.name}</Text>
            <Text style={[st.mono9, { color: f.caught ? GREEN : c.muted }]}>{f.caught ? 'CATTURATO' : 'VISTO'}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  ) : null;

  const overlays = (
    <>
      {/* cattura: solo selvatici */}
      <BottomSheet visible={sheet === 'cap'} onClose={() => setSheet('')} title="Cattura">
        <View style={{ gap: 10 }}>
          <Text style={[st.lab, { color: c.muted }]}>BERSAGLIO</Text>
          <View style={st.wrap}>
            {catchables.map((f) => {
              const on = (ct || catchables[0]?.key) === f.key;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => setCt(f.key)}
                  style={[st.pick, { backgroundColor: on ? (dk ? '#3A2420' : '#FFF1EE') : card, borderColor: on ? RED : c.line }]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <MonImg sk={f.sk} size={40} sh={f.sh} />
                  <Text style={[st.b13, { color: ink }]}>{(f.sh ? '✦ ' : '') + f.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[st.lab, { color: c.muted }]}>SFERA</Text>
          <View style={st.wrap}>
            {balls.map((b) => {
              const on = (cb || balls[0]?.id) === b.id;
              return (
                <Pressable
                  key={b.id}
                  onPress={() => setCb(b.id)}
                  style={[st.pick, { backgroundColor: on ? (dk ? '#3A2420' : '#FFF1EE') : card, borderColor: on ? RED : c.line }]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <Image source={itemImg(b)} style={{ width: 30, height: 30 }} contentFit="contain" />
                  <Text style={[st.b13, { color: ink }]}>{b.name}</Text>
                  <Text style={[st.mono9, { color: c.muted }]}>{'×' + b.qty}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[st.small, { color: c.muted }]}>Il lancio costa un’azione. Tirate i dadi al tavolo: l’esito lo decide il Master.</Text>
          <Pill label="Lancia!" onPress={throwBall} disabled={!catchables.length || !balls.length} bg={RED} fg="#FFFFFF" h={48} />
        </View>
      </BottomSheet>

      {/* oggetti */}
      <BottomSheet visible={sheet === 'obj'} onClose={() => setSheet('')} title="Usa un oggetto">
        <View style={{ gap: 8 }}>
          <Text style={[st.small, { color: c.muted }]}>Al posto del cambio del round, costa un’azione. Il Master lo approva; poi segni l’effetto sulla scheda.</Text>
          {meds.map((b) => {
            const ci = CAT_BY[b.ref ?? ''];
            return (
              <Pressable
                key={b.id}
                onPress={async () => {
                  if (!myF) return;
                  if (await ask('item', { key: myF.key, item: b.name, ref: b.ref ?? '', d: ci?.fx ?? '' }, b.name + ': richiesta mandata al Master')) setSheet('');
                }}
                style={[st.objRow, { backgroundColor: soft }]}
                accessibilityRole="button"
              >
                <Image source={itemImg(b)} style={{ width: 34, height: 34 }} contentFit="contain" />
                <View style={{ flex: 1 }}>
                  <Text style={[st.b14, { color: ink }]}>{b.name + '  ×' + b.qty}</Text>
                  <Text style={[st.small, { color: c.muted }]} numberOfLines={2}>
                    {ci?.fx ?? ''}
                  </Text>
                </View>
                <Text style={[st.b13, { color: GREEN }]}>USA</Text>
              </Pressable>
            );
          })}
          {!meds.length ? <Text style={[st.small, { color: c.muted }]}>Nessun oggetto da lotta nello Zaino.</Text> : null}
        </View>
      </BottomSheet>

      {/* cambio */}
      <BottomSheet visible={sheet === 'sw'} onClose={() => setSheet('')} title={ko ? (myF?.name ?? '') + ' è esausto: chi mandi?' : 'Chi mandi al posto di ' + (myF?.name ?? '') + '?'}>
        <View style={{ gap: 8 }}>
          <Text style={[st.small, { color: ko ? GREEN : c.muted }]}>
            {ko
              ? 'Dopo un K.O. il cambio è gratis: non costa un’azione e non usa il cambio del round. Il nuovo Pokémon tira l’iniziativa.'
              : 'Regola della casa: una volta per round, anche nel turno di un altro, come Evasione e Contrasto. Costa un’azione; il nuovo Pokémon tira l’iniziativa.'}
          </Text>
          {team
            .filter((s) => !myAll.some((x) => x.sheet === s.id) && (!pub?.roster?.[me] || pub.roster[me].includes(s.id)))
            .map((s) => {
              const out = s.hp <= 0;
              return (
                <Pressable
                  key={s.id}
                  disabled={out}
                  onPress={async () => {
                    if (!myF) return;
                    const ini = initiative(s) + d6(1)[0];
                    if (await ask('switch', { key: myF.key, to: s.id, ini }, 'Cambio chiesto al Master: entra ' + sName(s) + ' (iniziativa ' + ini + ')')) setSheet('');
                  }}
                  style={[st.objRow, { backgroundColor: soft, opacity: out ? 0.45 : 1 }]}
                  accessibilityRole="button"
                >
                  <MonImg sk={s.sk} size={40} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={[st.b14, { color: ink }]}>{sName(s)}</Text>
                    {out ? (
                      <Text style={[st.mono9, { color: c.muted }]}>ESAUSTO · NON PUÒ ENTRARE</Text>
                    ) : (
                      <View style={{ flexDirection: 'row' }}>
                        <HpBar hp={s.hp} max={hpMax(s)} track={card} h={6} />
                      </View>
                    )}
                  </View>
                  <Text style={[st.mono9, { color: c.muted }]}>{'PS ' + s.hp + '/' + hpMax(s)}</Text>
                </Pressable>
              );
            })}
        </View>
      </BottomSheet>

      {/* mossa: precisione e danno */}
      <BottomSheet
        visible={sheet === 'mv' && !!mv}
        onClose={() => {
          if (mv && mv.ph === 'hit') return say('Tira il danno prima di chiudere');
          setSheet('');
          setMv(null);
        }}
      >
        {mv && pools ? (
          <View style={{ gap: 10 }}>
            <View style={st.hRow}>
              <Text style={[st.h2, { color: ink }]}>{mvName(mv.m.n, lang)}</Text>
              <Text style={[st.mono9, { color: c.muted }]}>{live ? 'DAL VIVO' : 'NELL’APP'}</Text>
            </View>
            {mv.ph === 'acc' && mv.m.c !== 'sup' ? (
              <>
                <Text style={[st.lab, { color: c.muted }]}>BERSAGLIO</Text>
                <View style={st.wrap}>
                  {liveFoes.map((f) => (
                    <Pill
                      key={f.key}
                      label={f.name}
                      onPress={() => setMv({ ...mv, tg: f.key })}
                      h={32}
                      bg={mv.tg === f.key ? INK : card}
                      fg={mv.tg === f.key ? '#FFFFFF' : ink}
                      ring={mv.tg === f.key ? undefined : c.line}
                    />
                  ))}
                </View>
              </>
            ) : null}
            <View style={[st.card, { backgroundColor: soft }]}>
              <Text style={[st.lab, { color: c.muted, marginTop: 0 }]}>
                {mv.ph === 'acc'
                  ? 'PRECISIONE · SERVONO ' + need + (need === 1 ? ' SUCCESSO' : ' SUCCESSI')
                  : mv.ph === 'miss'
                    ? 'MANCATO'
                    : mv.ph === 'hit'
                      ? 'COLPITO · ORA IL DANNO'
                      : mv.m.c === 'sup'
                        ? 'RIUSCITA'
                        : 'DANNO'}
              </Text>
              <Text style={[st.h2, { color: ink }]}>
                {mv.ph === 'acc'
                  ? pools.acc.pool + ' dadi'
                  : mv.ph === 'hit'
                    ? (pools.dmg?.pool ?? 1) + ' dadi'
                    : mv.ph === 'done' && mv.dd
                      ? Math.max(0, hits(mv.dd) - pools.pain) + ' successi di danno'
                      : mv.ph === 'miss'
                        ? 'L’azione è usata lo stesso'
                        : 'Fatto'}
              </Text>
              <Text style={[st.small, { color: c.muted }]}>
                {(mv.ph === 'hit' || mv.ph === 'done' ? pools.dmg?.parts : pools.acc.parts)?.map(([k, v]) => k + ' ' + v).join(' + ') + (pools.pain ? ' · dolore −' + pools.pain : '')}
              </Text>
              {mv.d || mv.dd ? (
                <View style={st.wrap}>
                  {(mv.ph === 'done' && mv.dd ? mv.dd : (mv.d ?? [])).map((x, i) => (
                    <View key={i} style={[st.die, { backgroundColor: x >= 4 ? (mv.ph === 'done' ? '#F2C81E' : '#3FD483') : card }]}>
                      <Text style={[st.b14, { color: x >= 4 ? INK : '#93A7B2' }]}>{x}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
            {mv.ph === 'acc' ? (
              live ? (
                <View style={st.grid}>
                  <Pill
                    label="Mancato"
                    onPress={() => {
                      report({ kind: 'lotta', label: mvName(mv.m.n, lang) + ' · precisione', mode: 'live', dice: null, pool: pools.acc.pool });
                      setMv({ ...mv, ph: 'miss' });
                    }}
                    bg={soft}
                    fg={ink}
                    h={46}
                    flex
                  />
                  <Pill
                    label="Colpito"
                    onPress={() => {
                      report({ kind: 'lotta', label: mvName(mv.m.n, lang) + ' · precisione', mode: 'live', dice: null, pool: pools.acc.pool });
                      setMv({ ...mv, ph: mv.m.c === 'sup' ? 'done' : 'hit' });
                    }}
                    bg={GREEN}
                    fg="#FFFFFF"
                    h={46}
                    flex
                  />
                </View>
              ) : (
                <Pill
                  label={'Tira ' + pools.acc.pool + ' dadi'}
                  onPress={() => {
                    const d = d6(pools.acc.pool);
                    report({ kind: 'lotta', label: mvName(mv.m.n, lang) + ' · precisione', mode: 'app', dice: d, pool: d.length });
                    setMv({ ...mv, d, ph: hits(d) >= need ? (mv.m.c === 'sup' ? 'done' : 'hit') : 'miss' });
                  }}
                  bg={INK}
                  fg="#FFFFFF"
                  h={46}
                />
              )
            ) : mv.ph === 'hit' ? (
              <Pill
                label={live ? 'Fatto, ho tirato' : 'Tira ' + (pools.dmg?.pool ?? 1) + ' dadi'}
                onPress={async () => {
                  const dd = live ? null : d6(pools.dmg?.pool ?? 1);
                  report({ kind: 'danno', label: mvName(mv.m.n, lang) + ' · danno', mode: live ? 'live' : 'app', dice: dd, pool: pools.dmg?.pool ?? 1 });
                  setMv({ ...mv, ph: 'done', dd });
                  await sendMove(dd ? Math.max(0, hits(dd) - pools.pain) : null);
                }}
                bg={INK}
                fg="#FFFFFF"
                h={46}
              />
            ) : (
              <Pill
                label="Fatto"
                onPress={async () => {
                  if (mv.ph === 'miss' && mv.m.c !== 'sup') say('Mancato: dillo al Master, l’azione è usata');
                  setSheet('');
                  setMv(null);
                }}
                bg={INK}
                fg="#FFFFFF"
                h={46}
              />
            )}
            <Text style={[st.small, { color: c.muted }]}>
              {mv.m.c === 'sup' ? 'Mossa di supporto: l’effetto lo applica il Master.' : 'I successi di danno vanno al Master: toglie lui i PS, tu vedi solo il colpo.'}
            </Text>
          </View>
        ) : null}
      </BottomSheet>

      <CaptureAnim
        phase={cap.phase}
        info={{
          ball: cap.ball?.name ?? 'Poké Ball',
          ballImg: cap.ball ? itemImg(cap.ball) : TITEM_IMG['poke-ball'],
          sk: cap.foe?.sk ?? '',
          name: cap.foe?.name ?? '',
          left: cap.ball ? Math.max(0, cap.ball.qty - 1) : undefined,
        }}
        onClose={() => {
          const caught = cap.phase === 'ok';
          setCap({ phase: null, req: 0, ball: null, foe: null });
          if (caught) say((cap.foe?.name ?? '') + ' è tuo: arriva tra i tuoi Pokémon');
        }}
        onRetry={() => {
          setCap({ phase: null, req: 0, ball: null, foe: null });
          if (balls.length) setSheet('cap');
        }}
      />

      {toast ? (
        <PopIn key={toast.n} style={[st.toast, { bottom: (sh?.barH ?? 0) + 16 }]}>
          <Text style={st.toastT}>{toast.t}</Text>
        </PopIn>
      ) : null}
    </>
  );

  /* ---------- PC (bozza PCG2) ---------- */
  const pickMove = (m: SheetMove) => {
    if (!myTurn || ko) return say('Non è il tuo turno: aspetta il Master (o usa una reazione)');
    setMv({ m, tg: liveFoes[0]?.key ?? '', ph: 'acc', d: null, dd: null });
    setSheet('mv');
  };
  const pcActs: [string, string, boolean, () => void][] = myF
    ? [
        ...(catchables.length
          ? ([['Cattura', 'C', !balls.length || !!waitFor('capture'), () => (balls.length ? setSheet('cap') : say('Nessuna sfera nello Zaino'))]] as [string, string, boolean, () => void][])
          : []),
        ['Oggetto', 'O', swUsed || !meds.length, () => setSheet('obj')],
        [ko ? 'Manda un altro' : 'Cambia', 'S', (swUsed && !ko) || !!waitFor('switch'), () => setSheet('sw')],
        ...(!vsTrainer ? ([['Fuga', 'F', !!waitFor('flee'), () => void ask('flee', { key: myF.key }, 'Richiesta di fuga mandata al Master')]] as [string, string, boolean, () => void][]) : []),
      ]
    : [];
  // tasti del PC: 1–4 mosse, C O S F azioni (solo quando questa pagina è davanti e tocca a te)
  const pcKeys = useRef<(k: string) => boolean>(() => false);
  pcKeys.current = (k: string) => {
    if (!pc || !pub?.live || !myF || sheet) return false;
    const n = Number(k);
    if (n >= 1 && n <= 4 && mySheet?.moves[n - 1] && myTurn) {
      pickMove(mySheet.moves[n - 1]);
      return true;
    }
    const a = pcActs.find((x) => x[1] === k.toUpperCase());
    if (a && !a[2] && (myTurn || a[1] === 'O' || a[1] === 'S')) {
      a[3]();
      return true;
    }
    return false;
  };
  const shown = usePaneShown();
  useEffect(() => {
    const doc = (globalThis as { document?: { addEventListener: Function; removeEventListener: Function; activeElement?: { tagName?: string } } }).document;
    if (!pc || !shown || !doc) return;
    const h = (e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; preventDefault: () => void; stopPropagation: () => void }) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = doc.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (pcKeys.current(e.key)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    doc.addEventListener('keydown', h, true);
    return () => doc.removeEventListener('keydown', h, true);
  }, [pc, shown]);

  // Doppia VGC / In coppia: prima della lotta il giocatore sceglie i Pokémon da portare
  if (pub?.live && pub.team && pub.mode) {
    const tp = pub.team;
    const inIt = tp.who.includes(me);
    const sent = tp.got[me];
    const wait = V.reqs.find((r) => r.kind === 'switch' && r.status === 'wait' && Array.isArray(r.body.team));
    const upMons = team.filter((s) => s.hp > 0);
    const sel = (pickT ?? []).filter((id) => upMons.some((s) => s.id === id));
    const field = pub.fmt === 2 ? 2 : 1;
    const label = pub.mode === 'vgc' ? 'Doppia VGC' : 'In coppia';
    const toggle = (id: string) => setPickT(sel.includes(id) ? sel.filter((x) => x !== id) : sel.length >= tp.n ? sel : [...sel, id]);
    const body = (
      <ScrollView contentContainerStyle={[st.col, { paddingBottom: (sh?.barH ?? 0) + 120 }]}>
        <View style={[st.card, { backgroundColor: INK, gap: 10 }]}>
          <Text style={[st.lab, { color: '#9FB3BF' }]}>{(label + ' · contro ' + [...new Set(pub.list.filter((x) => x.side === 'f').map((x) => x.who))].join(' e ')).toUpperCase()}</Text>
          <Text style={[st.h2, { color: '#FFFFFF' }]}>{inIt ? 'Scegli i ' + tp.n + ' Pokémon da portare' : 'Il Master non ti ha messo in questa lotta'}</Text>
          {inIt ? (
            <Text style={[st.p, { color: '#C9D6DD' }]}>
              {'L’ordine conta: ' + (field === 2 ? 'i primi 2 entrano in campo insieme, gli altri servono per i cambi.' : 'il primo entra in campo, l’altro serve per il cambio.') + (pub.stake ? ' In palio: vinci ' + pub.stake.f.toLocaleString('it-IT') + ' ₽, perdi ' + pub.stake.p.toLocaleString('it-IT') + ' ₽.' : '')}
            </Text>
          ) : null}
        </View>
        {inIt && sent ? (
          <View style={[st.card, { backgroundColor: c.surface }]}>
            <Text style={[st.b14, { color: GREEN }]}>Squadra pronta: aspetta che il Master faccia partire la lotta.</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {sent.map((id) => {
                const s = mine.find((x) => x.id === id);
                return s ? <MonImg key={id} sk={s.sk} size={48} sh={!!s.sh} /> : null;
              })}
            </View>
          </View>
        ) : inIt ? (
          <View style={[st.card, { backgroundColor: c.surface, gap: 8 }]}>
            <Text style={[st.lab, { color: c.muted }]}>{'SCELTI ' + sel.length + ' DI ' + Math.min(tp.n, upMons.length)}</Text>
            {upMons.map((s) => {
              const k = sel.indexOf(s.id);
              return (
                <Pressable key={s.id} onPress={() => toggle(s.id)} style={[st.card, { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: k >= 0 ? '#F2C81E' : c.soft }]} accessibilityRole="checkbox" accessibilityState={{ checked: k >= 0 }}>
                  <MonImg sk={s.sk} size={44} sh={!!s.sh} />
                  <View style={{ flex: 1 }}>
                    <Text style={[st.b14, { color: k >= 0 ? INK : ink }]}>{sName(s)}</Text>
                    <Text style={[st.lab, { color: k >= 0 ? INK : c.muted, marginTop: 0 }]}>{('PS ' + s.hp + '/' + hpMax(s)).toUpperCase()}</Text>
                  </View>
                  <Text style={[st.lab, { color: INK, marginTop: 0 }]}>{k < 0 ? '' : k < field ? 'IN CAMPO' : 'CAMBIO'}</Text>
                </Pressable>
              );
            })}
            {!upMons.length ? <Text style={[st.p, { color: c.muted }]}>Nessun Pokémon in squadra in piedi.</Text> : null}
            <Pill
              label={wait ? 'Mandata, aspetta il Master…' : 'Conferma la squadra'}
              disabled={!!wait || !sel.length || sel.length < Math.min(tp.n, upMons.length)}
              onPress={() => void ask('switch', { team: sel }, 'Squadra mandata al Master')}
              bg={RED}
              fg="#FFFFFF"
              h={50}
            />
          </View>
        ) : null}
      </ScrollView>
    );
    return pc ? (
      <View style={{ flex: 1 }}>{body}</View>
    ) : (
      <View style={{ flex: 1 }}>
        <Capsule title="Incontri" sub="SCELTA SQUADRA" led={GREEN} />
        <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>{body}</View>
      </View>
    );
  }

  if (pc) {
    const foePos = (i: number, n: number) => ({ left: (n === 1 ? 66 : 54 + (i * 26) / Math.max(1, n - 1)) + '%', top: 64 + (i % 2) * 26 }) as const;
    const scene = pub && (
      <View style={st.pcField}>
        <LinearGradient colors={['#FFC98A', '#F6E2B8', '#9ED18A', '#6FB46A']} locations={[0, 0.45, 0.46, 1]} style={StyleSheet.absoluteFill} />
        <View style={st.pcBar}>
          <Text style={[st.pcBarK, { color: '#FFD27A' }]}>{(vsTrainer ? 'LOTTA · ALLENATORE' : 'LOTTA · SELVATICI') + ' · ROUND ' + pub.round}</Text>
          {wxLabel ? (
            <View style={st.pcWx}>
              <Text style={st.pcWxT}>{(pub.field.wx === 'sun' || pub.field.wx === 'desolate' ? '☀ ' : '') + wxLabel.toUpperCase()}</Text>
            </View>
          ) : null}
          {trLabel ? (
            <View style={[st.pcWx, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
              <Text style={[st.pcWxT, { color: '#E6F0F4' }]}>{'CAMPO: ' + trLabel.toUpperCase()}</Text>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <Text style={[st.pcBarK, { color: '#E6F0F4' }]}>DEGLI AVVERSARI SAI SOLO CHI SONO</Text>
        </View>
        {foes.map((f, i) => {
          const sp = P[spByKey[f.sk]];
          const types = (sp?.t ?? []).map((x) => (TYPE_IT[x] ?? x).toUpperCase());
          const fresh = !seenAtStart.current.has(f.sk);
          const out = f.ko || f.caught || f.fled;
          return (
            <PopIn key={f.key} style={[st.pcFoe, foePos(i, foes.length), { opacity: out ? 0.45 : 1 }]}>
              <View style={[st.pcTag, f.sh ? { borderWidth: 2, borderColor: '#F2C81E' } : null]}>
                <Text style={st.pcTagN}>{(f.sh ? '✦ ' : '') + f.name}</Text>
                <Text style={st.pcTagS}>
                  {[f.sh ? 'CROMATICO' : '', ...types, f.caught ? 'CATTURATO' : f.fled ? 'SCAPPATO' : f.ko ? 'ESAUSTO' : fresh ? 'MAI VISTO PRIMA' : 'GIÀ VISTO'].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <CryTap sk={f.sk}>
                <MonImg sk={f.sk} size={110} sh={f.sh} />
              </CryTap>
              <View style={st.pcShadow} />
            </PopIn>
          );
        })}
        {myF && mySheet ? (
          <View style={st.pcMe}>
            <CryTap sk={myF.sk}>
              <MonImg sk={myF.sk} size={150} sh={myF.sh} />
            </CryTap>
            <View style={st.pcMeCard}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={st.pcMeN}>{myF.name}</Text>
                <Text style={st.pcTagS}>IL TUO</Text>
                <View style={{ flex: 1 }} />
                {condKeys(mySheet)
                  .slice(0, 2)
                  .map((k) => (
                    <View key={k} style={st.pcCond}>
                      <Text style={st.pcCondT}>{(CONDS.find((x) => x[0] === k)?.[1] ?? k).toUpperCase()}</Text>
                    </View>
                  ))}
              </View>
              <View style={st.pcHp}>
                <View
                  style={{
                    height: '100%',
                    width: (Math.max(0, Math.min(1, mySheet.hp / Math.max(1, hpMax(mySheet)))) * 100 + '%') as `${number}%`,
                    backgroundColor: mySheet.hp / Math.max(1, hpMax(mySheet)) > 0.5 ? '#3FD483' : mySheet.hp / Math.max(1, hpMax(mySheet)) > 0.25 ? '#F2C81E' : RED,
                  }}
                />
              </View>
              <Text style={st.pcTagS}>
                {['PS ' + mySheet.hp + '/' + hpMax(mySheet), 'VOLONTÀ ' + mySheet.wp + '/' + wpMax(mySheet), painNet(mySheet) ? 'DOLORE −' + painNet(mySheet) : ''].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    );
    const turnBar =
      pub?.live && myF ? (
        <View style={[st.pcTurn, { backgroundColor: myTurn ? '#F2C81E' : c.surface }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[st.pcBarK, { color: INK, fontFamily: F.monoBold }]}>
              {myTurn ? 'TOCCA A TE · AZIONE ' + Math.min(5, act) + ' DI 5' : cur ? 'TOCCA A ' + cur.name.toUpperCase() : 'IN ATTESA DEL MASTER'}
            </Text>
            <Text style={[st.b15, { color: myTurn ? INK : c.ink }]} numberOfLines={2}>
              {myTurn
                ? 'Usa una mossa (tasti 1–4) o un’azione · ' + (act === 1 ? 'serve 1 successo' : 'servono ' + act + ' successi')
                : ko
                  ? 'Il tuo Pokémon è esausto: il cambio è gratis.'
                  : myF.u >= ACTIONS
                    ? 'Azioni finite per questo round.'
                    : 'Ti restano ' + (ACTIONS - myF.u) + (ACTIONS - myF.u === 1 ? ' azione' : ' azioni') + ': se ti attaccano puoi reagire (a destra).'}
            </Text>
          </View>
          {pcActs
            .filter((a) => myTurn || a[1] === 'O' || a[1] === 'S')
            .map(([n, k, dis, f]) => (
              <Pressable key={n} disabled={dis} onPress={f} style={[st.pcAct, { opacity: dis ? 0.45 : 1 }]} accessibilityRole="button" accessibilityLabel={n + ' (tasto ' + k + ')'}>
                <Text style={st.pcActT}>{n}</Text>
                <Text style={st.pcActK}>{k}</Text>
              </Pressable>
            ))}
        </View>
      ) : null;
    const moveRow =
      mySheet && myF ? (
        <View style={st.pcMoves}>
          {mySheet.moves.slice(0, 4).map((m, i) => {
            const md = mIdx[m.n] != null ? M[mIdx[m.n]] : null;
            const p = movePools(mySheet, m, ctx);
            const tc = TYPE_COLORS[p.battle.type]?.[0] ?? '#A8A77A';
            const fx = md ? mvEffect(md, lang) : '';
            return (
              <View key={i} style={[st.pcMove, { backgroundColor: c.surface, borderTopColor: tc }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[st.b15, { color: c.ink, flex: 1 }]} numberOfLines={1}>
                    {md ? mvName(m.n, lang) : m.n}
                  </Text>
                  <Text style={[st.mono9, { color: c.muted }]}>{'TASTO ' + (i + 1)}</Text>
                </View>
                <Text style={[st.mono9, { color: c.muted }]}>{((TYPE_IT[p.battle.type] ?? p.battle.type) + ' · ' + catName(m.c)).toUpperCase()}</Text>
                <Text style={[st.small, { color: c.muted, flex: 1 }]} numberOfLines={3}>
                  {fx}
                </Text>
                <Text style={[st.mono9, { color: '#0E7EA1' }]}>{'PRECISIONE ' + p.acc.pool + ' · DANNO ' + (p.dmg ? p.dmg.pool : '—')}</Text>
                <Pill label="Usa" disabled={!myTurn || ko} onPress={() => pickMove(m)} bg={INK} fg="#FFFFFF" h={38} />
              </View>
            );
          })}
        </View>
      ) : null;
    const rx = myF ? (
      <View style={[st.card, { backgroundColor: c.surface, gap: 8 }]}>
        <Text style={[st.lab, { color: c.muted }]}>REAZIONI · ANCHE NEL TURNO DEGLI ALTRI</Text>
        <View style={st.rxGrid}>
          {(
            [
              ['Reazione', 'MOSSA · ' + act + ' SUCC.'],
              ['Contrasto', '≥ ATTACCO'],
              ['Evasione', '≥ ATTACCO'],
            ] as [string, string][]
          ).map(([n, d]) => {
            const can = !!pub?.live && !ko && !myF.rt && myF.u < ACTIONS && !waitFor('react') && !myTurn;
            return (
              <Pressable
                key={n}
                disabled={!can}
                onPress={() => ask('react', { key: myF.key, kind: n }, n + ' chiesta al Master: se la accetta, segna lui l’azione')}
                style={[st.rx, { backgroundColor: can ? (c.dark ? '#2A2350' : '#EDE8FF') : c.soft, opacity: can ? 1 : 0.6 }]}
                accessibilityRole="button"
              >
                <Text style={[st.b13, { color: can ? (c.dark ? '#C9BEFF' : '#3E25B8') : '#93A7B2' }]}>{n}</Text>
                <Text style={[st.mono9, { color: can ? (c.dark ? '#C9BEFF' : '#3E25B8') : '#93A7B2' }]}>{d}</Text>
              </Pressable>
            );
          })}
        </View>
        {pending.map((r) => (
          <View key={r.id} style={[st.pend, { backgroundColor: c.soft }]}>
            <Pulse>
              <View style={[st.dot, { backgroundColor: '#F2C81E' }]} />
            </Pulse>
            <Text style={[st.small, { color: c.ink, flex: 1 }]}>{reqLabel(r) + ' · in attesa'}</Text>
            <Pill label="Annulla" onPress={() => V.cancel(r)} bg={c.surface} fg={c.ink} h={28} />
          </View>
        ))}
      </View>
    ) : null;
    const order = pub ? (
      <View style={[st.card, { backgroundColor: c.surface, gap: 6 }]}>
        <View style={st.hRow}>
          <Text style={[st.lab, { color: c.muted }]}>ORDINE DEI TURNI</Text>
          <Text style={[st.mono9, { color: c.muted }]}>IL MASTER FA AVANZARE</Text>
        </View>
        {pub.list.map((x, i) => {
          const now = i === pub.cur && pub.live;
          const isMe = x.owner === me;
          return (
            <View
              key={x.key}
              style={[
                st.pcOrd,
                { backgroundColor: now ? INK : isMe ? (c.dark ? '#3A3218' : '#FCEFC0') : x.side === 'f' ? (c.dark ? '#3A2420' : '#FFF1EE') : c.soft, opacity: x.ko || x.caught || x.fled ? 0.45 : 1 },
              ]}
            >
              <Text style={[st.mono9, { color: now ? '#9FB3BF' : c.muted, width: 12 }]}>{i + 1}</Text>
              <MonImg sk={x.sk} size={30} sh={x.sh} />
              <Text style={[st.b13, { color: now ? '#FFFFFF' : c.ink, flex: 1 }]} numberOfLines={1}>
                {(x.sh ? '✦ ' : '') + x.name}
              </Text>
              <Segs u={x.u} on={now ? '#F2C81E' : c.ink} off={now ? 'rgba(255,255,255,.22)' : c.dark ? 'rgba(255,255,255,.15)' : '#D5E2E8'} />
            </View>
          );
        })}
      </View>
    ) : null;
    return (
      <View style={st.pcPage}>
        <TutTarget id="enc-main" style={{ flex: 1, minWidth: 0, gap: 12 }}>
          {!pub ? (
            <>
              <View style={[st.card, { backgroundColor: c.surface, alignItems: 'center', paddingVertical: 34, gap: 6 }]}>
                <Text style={[st.h2, { color: c.ink, textAlign: 'center' }]}>Nessuna lotta in corso</Text>
                <Text style={[st.p, { color: c.muted, textAlign: 'center', maxWidth: 560 }]}>
                  {V.ok
                    ? 'Quando il Master inizia una lotta, qui compaiono gli avversari e l’ordine dei turni. Intanto controlla la squadra: entra in lotta il Pokémon che scegli tu.'
                    : 'Il database della lobby non ha ancora la lotta guidata: chiedi al Master di aggiornarlo.'}
                </Text>
              </View>
              {/* la squadra pronta per la lotta: Vita, Volontà e stati a colpo d'occhio, un clic apre la scheda */}
              <View style={[st.card, { backgroundColor: c.surface, gap: 12 }]}>
                <Text style={[st.mono9, { color: c.muted, letterSpacing: 1 }]}>{'LA TUA SQUADRA · ' + team.length + ' / 6'}</Text>
                {team.length ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {team.map((s) => {
                      const hm = hpMax(s);
                      const wm = wpMax(s);
                      const out = s.hp <= 0;
                      const conds = CONDS.filter(([k]) => s.cond?.[k]);
                      return (
                        <Pressable
                          key={s.id}
                          onPress={() => sh?.open('team', { name: 'sheet', id: s.id })}
                          style={(ps) => [
                            st.readyCard,
                            { backgroundColor: c.dark ? c.bg : '#F3F8FA', borderColor: (ps as { hovered?: boolean }).hovered ? c.ink : 'transparent', opacity: out ? 0.6 : 1 },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={'Apri la scheda di ' + (s.name || s.species)}
                        >
                          <MonImg sk={s.sk} size={64} sh={s.sh} />
                          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                            <Text style={[st.readyN, { color: c.ink }]} numberOfLines={1}>
                              {s.name || s.species}
                            </Text>
                            <Text style={[st.mono9, { color: c.muted }]}>{(RANKS[s.rank] ?? '').toUpperCase() + (out ? ' · ESAUSTO' : '')}</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={[st.mono9, { color: c.muted, width: 16 }]}>PS</Text>
                              <View style={{ flex: 1, flexDirection: 'row' }}>
                                <HpBar hp={s.hp} max={hm} track={c.dark ? c.line : '#DCE7EC'} h={6} />
                              </View>
                              <Text style={[st.mono9, { color: c.ink, width: 34, textAlign: 'right' }]}>{s.hp + '/' + hm}</Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={[st.mono9, { color: c.muted, width: 16 }]}>VO</Text>
                              <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.dark ? c.line : '#DCE7EC', overflow: 'hidden' }}>
                                <View style={{ width: (Math.max(0, Math.min(1, s.wp / Math.max(1, wm))) * 100 + '%') as `${number}%`, height: 6, backgroundColor: '#7A4FB5' }} />
                              </View>
                              <Text style={[st.mono9, { color: c.ink, width: 34, textAlign: 'right' }]}>{s.wp + '/' + wm}</Text>
                            </View>
                            {conds.length ? (
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                                {conds.map(([k, label, bg, fg]) => (
                                  <View key={k} style={{ paddingHorizontal: 7, height: 18, borderRadius: 9, backgroundColor: bg, justifyContent: 'center' }}>
                                    <Text style={{ fontFamily: F.bodyBold, fontSize: 10, color: fg }}>{label}</Text>
                                  </View>
                                ))}
                              </View>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={[st.p, { color: c.muted }]}>Nessun Pokémon in squadra: aggiungili dalla Squadra o dal Box.</Text>
                )}
              </View>
            </>
          ) : end ? (
            summaryV
          ) : (
            <>
              {scene}
              {!myF ? (
                <View style={[st.card, { backgroundColor: c.surface }]}>
                  <Text style={[st.p, { color: c.muted }]}>{pub.list.some((x) => x.owner === me) ? 'Il tuo Pokémon non è più in campo.' : 'Il Master non ti ha messo in questa lotta.'}</Text>
                </View>
              ) : null}
              <TutTarget id="enc-turn">{turnBar}</TutTarget>
              {moveRow}
            </>
          )}
        </TutTarget>
        <TutTarget id="enc-side" style={{ width: 360, gap: 12 }}>
          {pub && !end ? order : null}
          {pub && !end && (myAll.length > 1 || pub.stake || pub.mode) ? (
            <View style={[st.card, { backgroundColor: c.surface, gap: 8 }]}>
              <Text style={[st.lab, { color: c.muted }]}>
                {((pub.mode === 'vgc' ? 'Doppia VGC' : pub.mode === 'tag' ? 'In coppia' : '1 contro 1') + (pub.stake ? ' · in palio: vinci ' + pub.stake.f.toLocaleString('it-IT') + ' ₽, perdi ' + pub.stake.p.toLocaleString('it-IT') + ' ₽' : '')).toUpperCase()}
              </Text>
              {myAll.length > 1 ? (
                <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="tablist">
                  {myAll.map((x) => (
                    <Pressable key={x.key} onPress={() => setFocus(x.key)} style={[st.tab, { flex: 1 }, myF?.key === x.key ? { backgroundColor: '#F2C81E' } : { backgroundColor: c.soft }]} accessibilityRole="tab" accessibilityState={{ selected: myF?.key === x.key }}>
                      <Text style={[st.b14, { color: myF?.key === x.key ? INK : c.ink }]} numberOfLines={1}>
                        {x.name + (x.ko ? ' · K.O.' : '')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
          {pub && !end ? <TutTarget id="enc-rx">{rx}</TutTarget> : null}
          <View style={[st.card, { backgroundColor: c.surface, flex: 1, minHeight: 0, padding: 0, overflow: 'hidden' }]}>
            <ChatScreen id={lobby} embedded />
          </View>
        </TutTarget>
        {overlays}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Capsule title="Incontri" sub={pub?.live ? 'ROUND ' + pub.round + ' · 5 AZIONI' : end ? 'LOTTA FINITA' : 'NESSUNA LOTTA'} led={GREEN} />
      <View style={{ flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        {!pub ? (
          <View style={[st.col, { alignItems: 'center', paddingTop: 40 }]}>
            <Text style={[st.h2, { color: ink, textAlign: 'center' }]}>Nessuna lotta in corso</Text>
            <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>
              {V.ok
                ? 'Quando il Master inizia una lotta, qui compaiono gli avversari e l’ordine dei turni.'
                : 'Il database della lobby non ha ancora la lotta guidata: chiedi al Master di aggiornarlo.'}
            </Text>
          </View>
        ) : end ? (
          summaryV
        ) : tab === 1 && monV ? (
          monV
        ) : (
          turnsV
        )}
      </View>

      {overlays}
    </View>
  );
}

/** azioni del round come cinque trattini (bozza I3) */
function Segs({ u, on, off }: { u: number; on: string; off: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {Array.from({ length: ACTIONS }, (_, k) => (
        <View key={k} style={{ width: 12, height: 4, borderRadius: 2, backgroundColor: k < u ? on : off }} />
      ))}
    </View>
  );
}

function fieldTxt(wx: string, tr: string, fx: number) {
  return [wx ? WEATHERS.find((w) => w.k === wx)?.label : 'Meteo neutro', tr ? TERRAINS.find((w) => w.k === tr)?.label : '', fx ? fx + ' effetti' : ''].filter(Boolean).join(' · ').toUpperCase();
}

const st = StyleSheet.create({
  readyCard: { width: 300, flexGrow: 1, maxWidth: 420, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1.5 },
  readyN: { fontFamily: F.bodyBold, fontSize: 15 },
  pcPage: { flex: 1, flexDirection: 'row', gap: 14, padding: 14, minHeight: 0 },
  pcField: { height: 330, borderRadius: 24, overflow: 'hidden' },
  pcBar: { position: 'absolute', left: 0, right: 0, top: 0, height: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, backgroundColor: 'rgba(19,32,42,0.55)' },
  pcBarK: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.2 },
  pcWx: { height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: 'rgba(255,200,80,0.25)', justifyContent: 'center' },
  pcWxT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFD27A' },
  pcFoe: { position: 'absolute', alignItems: 'center', gap: 6 },
  pcTag: { backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12, alignItems: 'center' },
  pcTagN: { fontFamily: F.bodyBold, fontSize: 15, color: '#13202A' },
  pcTagS: { fontFamily: F.mono, fontSize: 9, color: '#4D5C67' },
  pcShadow: { width: 100, height: 16, borderRadius: 50, backgroundColor: 'rgba(0,0,0,0.18)', marginTop: -10 },
  pcMe: { position: 'absolute', left: 40, bottom: 10, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  pcMeCard: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 18, minWidth: 210, gap: 4 },
  pcMeN: { fontFamily: F.bodyBold, fontSize: 16, color: '#13202A' },
  pcCond: { height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: '#FFE3DC', justifyContent: 'center' },
  pcCondT: { fontFamily: F.monoBold, fontSize: 9, color: '#C2311E' },
  pcHp: { height: 8, borderRadius: 4, backgroundColor: '#EEF5F8', overflow: 'hidden', marginTop: 2 },
  pcTurn: { borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pcAct: { height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: '#13202A', flexDirection: 'row', alignItems: 'center', gap: 6 },
  pcActT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
  pcActK: { fontFamily: F.mono, fontSize: 9, color: 'rgba(255,255,255,0.7)' },
  pcMoves: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 10 },
  pcMove: { flex: 1, minWidth: 0, borderRadius: 20, padding: 12, gap: 6, borderTopWidth: 4 },
  pcOrd: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12 },
  p: { fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: F.body, fontSize: 12, lineHeight: 17 },
  h2: { fontFamily: F.display, fontSize: 19 },
  b13: { fontFamily: F.bodyBold, fontSize: 13 },
  b14: { fontFamily: F.bodyBold, fontSize: 14 },
  b15: { fontFamily: F.bodyBold, fontSize: 15 },
  n20: { fontFamily: F.display, fontSize: 20 },
  mono9: { fontFamily: F.mono, fontSize: 9, lineHeight: 13 },
  lab: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 1, marginTop: 4 },
  col: { paddingHorizontal: 16, paddingTop: 4, gap: 10 },
  card: { borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  foe: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, padding: 12 },
  hRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  grid: { flexDirection: 'row', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rx: { flex: 1, borderRadius: 14, paddingVertical: 8, alignItems: 'center', gap: 2 },
  pend: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  turn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 10 },
  pos: { fontFamily: F.monoBold, fontSize: 11, width: 14, textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22 },
  field: { borderRadius: 24, padding: 14, gap: 10, overflow: 'hidden' },
  fK: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1, color: '#9FB3BF' },
  fChip: { height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: 'center' },
  fChipT: { fontFamily: F.monoBold, fontSize: 9 },
  fRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fName: { fontFamily: F.display, fontSize: 20, color: '#FFFFFF' },
  fSub: { fontFamily: F.mono, fontSize: 9.5, color: '#9FB3BF' },
  actBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10, backgroundColor: 'rgba(0,0,0,.07)' },
  monoB: { fontFamily: F.monoBold, fontSize: 11 },
  big: { flex: 1, borderRadius: 16, padding: 10, gap: 6 },
  note: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  mvT: { flex: 1, borderRadius: 14, padding: 10, gap: 2 },
  mvN: { fontFamily: F.display, fontSize: 18 },
  mvD: { fontFamily: F.body, fontSize: 11.5, lineHeight: 15 },
  tPill: { height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center' },
  tPillT: { fontFamily: F.bodyBold, fontSize: 11.5 },
  bigN: { fontFamily: F.display, fontSize: 26 },
  mega: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, borderWidth: 1.5, padding: 12 },
  megaB: { height: 30, paddingHorizontal: 10, borderRadius: 15, justifyContent: 'center' },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  statV: { fontFamily: F.display, fontSize: 18, width: 26, textAlign: 'right' },
  bigBar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  rxGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  pool: { flex: 1, borderRadius: 16, padding: 10, gap: 2, alignItems: 'center' },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, borderWidth: 2, paddingVertical: 6, paddingHorizontal: 10 },
  objRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10 },
  paRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 8 },
  die: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', left: 14, right: 14, minHeight: 48, borderRadius: 16, backgroundColor: INK, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, zIndex: 30 },
  toastT: { fontFamily: F.bodySemi, fontSize: 13.5, color: '#FFFFFF' },
});
