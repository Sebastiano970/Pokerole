// Incontri del Master (fase 10, bozza M4): «Prepara» genera i selvatici e sceglie gli NPC da sfidare,
// «Lotta» guida i turni (5 azioni a testa, reazioni, cambi, campo, danni di fine round) e risponde alle richieste
// dei giocatori (cattura, cambio, fuga, mosse, oggetti). I dadi si tirano dal vivo: qui solo i conti.
import { useFightCries } from '../../state/fightCries';
import { useEncPick } from '../../state/encPick';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { useCloud } from '../../state/cloud';
import { useColors } from '../../state/store';
import type { Lobby } from '../../state/cloudTypes';
import { type RemoteMon, useLobbyData, useLobbyRows, useMasterLobby } from '../../state/lobbyRows';
import { useNav } from '../../state/nav';
import { useNpcs } from '../../state/npcs';
import { type FightReq, type GmFight, type MineSummary, useGmFight } from '../../state/fight';
import { useShellMaybe } from '../shell/ShellCtx';
import { Capsule } from '../shell/Capsule';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { COND_EXCLUDE, CONDS, GENS, RANKS, TYPE_COLORS, TYPE_IT, TYPES } from '../../core/constants';
import { ITEM_BY, NATURES, P, pname, spByKey } from '../../core/db';
import { abName } from '../../core/i18n';
import { BIOMES } from '../../core/biomes';
import { candidates, DEFAULT_WILD, generateWild, type StageOpt, type WildOpts } from '../../core/wild';
import { d6, hpMax, initiative } from '../../core/sheetRules';
import { battleDef, battleSpDef, WEATHERS } from '../../core/battle';
import { TERRAINS } from '../../core/abilities';
import { typeEffect } from '../../core/effect';
import type { Sheet } from '../../core/types';
import * as FG from '../../core/fight';
import type { Fight, Fighter } from '../../core/fight';
import { goTo } from './go';
import { type SavedEnc, useSavedEncounters } from '../../state/encounters';
import { HpBar, Step } from './Tavolo';
import { patchMon, playerColor, setPaPreset, teamOf } from './common';
import { NpcFace } from './Npc';
import { npcMonSheet } from '../../core/npc';
import { FoeSheet } from './FoeSheet';
import { CAP_OUTS, CryTap, MonImg, NowGlow, Pill, Pips, PopIn, Pulse, ShinyBox, TurnPop } from './encParts';

const INK = '#13202A';
const SOFT = '#EEF5F8';
const LINE = '#D5E2E8';
const MUTED = '#4D5C67';
const RED = '#D8402B';
const GREEN = '#2E9E62';
const STAGES: [StageOpt, string][] = [
  [1, 'Primo'],
  [2, 'Secondo'],
  [3, 'Finale'],
];

interface Wild {
  id: string;
  s: Sheet;
  sh: boolean;
}
/** chi andrà in lotta: un selvatico o il primo Pokémon di un NPC (gli altri restano in panchina) */
interface Foe {
  key: string;
  s: Sheet;
  sh: boolean;
  who: string;
  npc?: string;
  bench?: Sheet[];
  /** Doppia VGC / In coppia: quali Pokémon dell'NPC porta (indici in [s, ...bench]); di partenza i primi */
  use?: number[];
}

const condKeys = (s: Sheet) => Object.keys(s.cond ?? {}).filter((k) => s.cond?.[k]);
const sName = (s: Sheet) => s.name || s.species;
const rollIni = (s: Sheet) => initiative(s) + d6(1)[0];

function fighterOf(s: Sheet, o: Pick<Fighter, 'key' | 'side' | 'who'> & Partial<Fighter>): Fighter {
  return {
    name: sName(s),
    sk: s.sk,
    sh: !!s.sh,
    ini: rollIni(s),
    // avversari: entrano con i PS della loro scheda (il Master può averli cambiati), altrimenti pieni
    hp: o.side === 'f' ? (s.hp > 0 && s.hp <= hpMax(s) ? s.hp : hpMax(s)) : s.hp,
    max: hpMax(s),
    cond: condKeys(s),
    rank: s.rank,
    types: s.types,
    u: 0,
    rx: 0,
    pass: false,
    rt: false,
    swR: 0,
    ...o,
  };
}

/** `view` (PC): solo «Prepara» (bozza PC2) o solo «Lotta» (colonna della Sessione, PC1), senza testata */
export function Incontri({ view }: { view?: 'prep' | 'fight' } = {}) {
  const [lobby] = useMasterLobby();
  const c = useColors();
  const sh = useShellMaybe();
  const nav = useNav();
  if (!lobby)
    return (
      <View style={{ flex: 1 }}>
        <Capsule title="Incontri" sub="NESSUNA LOBBY" led={GREEN} />
        <Text style={[st.p, { color: c.muted, margin: 20 }]}>La lotta guidata c’è solo dove sei Master. Crea una lobby dall’app Lobby.</Text>
        <Pressable onPress={() => goTo(sh, nav, 'lobby', '')} style={[st.big, { backgroundColor: c.ink, marginHorizontal: 20 }]}>
          <Text style={[st.bigT, { color: c.bg }]}>Apri la Lobby</Text>
        </Pressable>
      </View>
    );
  return <IncontriOf key={lobby.id} lobby={lobby} view={view} />;
}

type SheetKind = '' | 'sp' | 't1' | 't2' | 'react' | 'nsw' | 'mon' | 'end';

function IncontriOf({ lobby, view }: { lobby: Lobby; view?: 'prep' | 'fight' }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const nav = useNav();
  const { rows, setRows, load: reloadStake } = useLobbyRows(lobby.id);
  const data = useLobbyData(rows);
  const { list: npcs } = useNpcs(lobby.id);
  const G = useGmFight(lobby.id);
  useFightCries(G.gm?.fight, true);
  const players = lobby.members.filter((m) => m.role !== 'gm');
  const pName = (id: string) => players.find((p) => p.id === id)?.name || 'Giocatore';

  const [tab, setTab] = useState(view === 'fight' ? 1 : 0);
  const [sheet, setSheet] = useState<SheetKind>('');
  // scheda completa di un avversario (solo il Master la vede)
  // w: generato (id), f: in lotta in preparazione (key), g: lotta in corso (key del combattente)
  const [foeView, setFoeView] = useState<{ src: 'w' | 'f' | 'g'; key: string } | null>(null);
  const [toast, setToast] = useState<{ t: string; n: number } | null>(null);
  const tt = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = (t: string) => {
    setToast((x) => ({ t, n: (x?.n ?? 0) + 1 }));
    if (tt.current) clearTimeout(tt.current);
    tt.current = setTimeout(() => setToast(null), 2800 * 1.3);
  };
  useEffect(() => () => void (tt.current && clearTimeout(tt.current)), []);
  useEffect(() => {
    if (!view && G.loaded && G.gm?.fight.live) setTab(1);
  }, [G.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- squadra: chi manda in campo ogni giocatore (di partenza il primo in piedi, il Master può cambiarlo) ---------- */
  const [leadPick, setLeadPick] = useState<Record<string, string>>({});
  // tipo di lotta (1 contro 1, Doppia VGC, In coppia) e soldi in palio contro gli NPC
  const [mode, setMode] = useState<'1v1' | FG.FightMode>('1v1');
  const [npcPick, setNpcPick] = useState('');
  const [stakeP, setStakeP] = useState('');
  const [stakeF, setStakeF] = useState('');
  const party = useMemo(
    () =>
      players
        .map((p) => {
          const t = data.tr.find((x) => x.owner === p.id)?.t;
          const team = teamOf(data.mons, p.id).filter((m) => !t || m.sheet.owner === t.id);
          const up = team.filter((m) => m.sheet.hp > 0);
          const lead = up.find((m) => m.row.id === leadPick[p.id]) ?? up[0] ?? null;
          return { p, t, team, up, lead };
        })
        .filter((g) => g.lead),
    [players, data, leadPick],
  );
  // chi entra in lotta: il Master sceglie; di partenza i giocatori collegati (se non si sa chi c'è, tutti)
  const [pick, setPick] = useState<Record<string, boolean>>({});
  const online = cloud.online[lobby.id] ?? [];
  // se nessun giocatore risulta collegato (o non si sa), di partenza ci sono tutti
  const anyOn = players.some((p) => online.includes(p.id));
  const inFight = (id: string) => pick[id] ?? (anyOn ? online.includes(id) : true);
  const fighters = party.filter((g) => inFight(g.p.id));
  const monOf = (owner?: string, id?: string) => data.mons.find((m) => m.owner === owner && m.row.id === id) ?? null;

  /* ---------- PS dei giocatori: la scheda vera è la loro ---------- */
  const [pch, setPch] = useState<Record<string, Partial<Sheet>>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pend = useRef<Record<string, { m: RemoteMon; ch: Partial<Sheet> }>>({});
  const editP = (m: RemoteMon, change: Partial<Sheet>) => {
    const k = m.owner + '|' + m.row.id;
    setPch((x) => ({ ...x, [k]: { ...x[k], ...change } }));
    pend.current[k] = { m: pend.current[k]?.m ?? m, ch: { ...pend.current[k]?.ch, ...change } };
    if (timers.current[k]) clearTimeout(timers.current[k]);
    timers.current[k] = setTimeout(async () => {
      const p = pend.current[k];
      if (!p) return;
      delete pend.current[k];
      try {
        await patchMon(cloud, p.m, p.ch);
        setRows((r) => (r ? { ...r, sheets: r.sheets.map((y) => (y.owner === m.owner && y.id === m.row.id ? { ...y, data: { ...y.data, ...p.ch } } : y)) } : r));
      } catch (e) {
        ov.toast(e instanceof Error ? e.message : String(e));
      }
      if (!pend.current[k])
        setPch((x) => {
          const { [k]: _g, ...rest } = x;
          void _g;
          return rest;
        });
    }, 450);
  };
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  const pSheet = (f: Fighter): Sheet | null => {
    const m = monOf(f.owner, f.sheet);
    if (!m) return null;
    return { ...m.sheet, ...pch[m.owner + '|' + m.row.id] } as Sheet;
  };
  /** la lotta con PS e stati dei giocatori presi dalle loro schede */
  const withLive = (f: Fight): Fight => ({
    ...f,
    list: f.list.map((x) => {
      if (x.side !== 'p') return x;
      const s = pSheet(x);
      return s ? { ...x, hp: s.hp, max: hpMax(s), cond: condKeys(s) } : x;
    }),
  });

  const gm = G.gm;
  const fight = gm ? withLive(gm.fight) : null;
  const commit = (f: Fight, extra?: Partial<GmFight>) => {
    if (!gm) return;
    G.save({ ...gm, ...extra, fight: withLive(f) }).catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
  };

  /* ---------- Prepara ---------- */
  const [o, setO] = useState<WildOpts>(DEFAULT_WILD);
  // dal Pokédex del Master: «Usa negli Incontri» fissa la specie nel generatore
  useEncPick((i) => {
    setO((x) => ({ ...x, species: i, ability: 'random' }));
    setTab(0);
  });
  const set = (x: Partial<WildOpts>) => setO((y) => ({ ...y, ...x }));
  const [count, setCount] = useState(1);
  const [more, setMore] = useState(false);
  const [wilds, setWilds] = useState<Wild[]>([]);
  // incontri salvati (cloud, solo il Master): per preparare le sessioni successive
  const enc = useSavedEncounters(lobby.id);
  const [encName, setEncName] = useState('');
  const [foes, setFoes] = useState<Foe[]>([]);
  const [hpv, setHpv] = useState<0 | 1 | 2>(1);
  const [pq, setPq] = useState('');
  const pool = useMemo(() => (o.species != null ? 1 : candidates(o).length), [o]);
  const pinned = o.species != null ? P[o.species] : null;
  const gen = () => {
    const out: Wild[] = [];
    for (let i = 0; i < count; i++) {
      const r = generateWild(o);
      if (!r.sheet) return ov.toast(r.error || 'Nessun risultato');
      out.push({ id: Math.random().toString(36).slice(2, 8), s: r.sheet, sh: !!r.sheet.sh });
    }
    setWilds(out);
  };
  const inFoes = (k: string) => foes.some((f) => f.key === k);
  const npcFoe = (n: (typeof npcs & object)[number]): Foe | null => {
    // la scheda salvata nell'NPC (se il Master l'ha aperta o modificata), altrimenti una nuova dal Pokédex
    const sheets = n.data.team
      .map((m) => {
        const s0 = npcMonSheet(m);
        return s0 ? ({ ...JSON.parse(JSON.stringify(s0)), id: s0.id + '-' + Math.random().toString(36).slice(2, 6), sh: m.sh || undefined } as Sheet) : null;
      })
      .filter((x): x is Sheet => !!x);
    if (!sheets.length) return null;
    return { key: 'n:' + n.id + ':0', s: sheets[0], sh: !!sheets[0]?.sh, who: (n.data.name || 'Allenatore').toUpperCase(), npc: n.id, bench: sheets.slice(1) };
  };
  const stakeOf = () => {
    const sp = Math.max(0, Math.floor(Number(stakeP) || 0));
    const sf = Math.max(0, Math.floor(Number(stakeF) || 0));
    return foes.some((f) => f.npc) && (sp || sf) ? { stake: { p: sp, f: sf } } : {};
  };
  /** Pokémon che l'NPC porta nella modalità (i primi, o quelli scelti dal Master) */
  const npcBring = (f: Foe, n: number) => {
    const all = [f.s, ...(f.bench ?? [])];
    const idx = (f.use ?? []).filter((i) => i < all.length).slice(0, n);
    return (idx.length ? idx : all.map((_, i) => i).slice(0, n)).map((i) => all[i]);
  };
  const start = () => {
    if (!foes.length) return;
    if (!party.length) return ov.toast('Nessun giocatore con un Pokémon in squadra in piedi');
    if (!fighters.length) return ov.toast('Scegli almeno un giocatore da portare in lotta');
    if (gm?.fight.live) return ov.toast('C’è già una lotta in corso: chiudila prima');
    if (mode !== '1v1') return startPick(mode);
    const sheets: Record<string, Sheet> = {};
    const list: Fighter[] = fighters.map((g) => fighterOf(g.lead!.sheet, { key: 'p:' + g.p.id + '|' + g.lead!.row.id, side: 'p', who: g.p.name || 'Giocatore', owner: g.p.id, sheet: g.lead!.row.id }));
    for (const f of foes) {
      sheets[f.key] = f.s;
      (f.bench ?? []).forEach((b, j) => (sheets['bench:' + f.npc + ':' + (j + 1)] = b));
      list.push({ ...fighterOf(f.s, { key: f.key, side: 'f', who: f.who, npc: f.npc }), sh: f.sh });
    }
    const fresh: FG.Fight = { ...FG.startFight(list, FG.NO_FIELD, hpv), ...stakeOf() };
    G.clearReqs();
    G.save({ fight: fresh, sheets, took: fighters.map((g) => g.p.id + '|' + g.lead!.row.id) })
      .then(() => {
        cloud.logSession(lobby.id, 'battle', 'Inizia una lotta contro ' + foes.map((f) => sName(f.s)).join(', ') + '.').catch(() => {});
      })
      .catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
    setTab(1);
    setFoes([]);
    say('Lotta iniziata: ai giocatori si apre «Incontri» con l’ordine dei turni');
  };
  /** Doppia VGC / In coppia: prima ogni giocatore sceglie i Pokémon da portare, poi il Master fa partire la lotta */
  const startPick = (m: FG.FightMode) => {
    const R = FG.MODES[m];
    const npcF = foes.filter((f) => f.npc);
    if (foes.some((f) => !f.npc)) return ov.toast(R.label + ': solo contro allenatori NPC, togli i selvatici');
    if (npcF.length !== R.npcs || fighters.length !== R.players)
      return ov.toast(R.label + ': servono ' + (R.players === 1 ? '1 giocatore' : R.players + ' giocatori') + ' contro ' + (R.npcs === 1 ? '1 NPC' : R.npcs + ' NPC'));
    const sheets: Record<string, Sheet> = {};
    const list: Fighter[] = [];
    for (const f of npcF) {
      const bring = npcBring(f, R.bring);
      bring.forEach((s, i) => {
        if (i < R.field) {
          const k = 'n:' + f.npc + ':' + i;
          sheets[k] = s;
          list.push({ ...fighterOf(s, { key: k, side: 'f', who: f.who, npc: f.npc }), sh: !!s.sh });
        } else sheets['bench:' + f.npc + ':' + i] = s;
      });
    }
    const fresh: FG.Fight = {
      ...FG.startFight(list, FG.NO_FIELD, hpv),
      ...stakeOf(),
      mode: m,
      fmt: R.field,
      team: { n: R.bring, who: fighters.map((g) => g.p.id), got: {} },
      log: ['Scelta delle squadre.'],
    };
    G.clearReqs();
    G.save({ fight: fresh, sheets, took: [] }).catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
    setTab(1);
    setFoes([]);
    say(R.label + ': i giocatori scelgono i ' + R.bring + ' Pokémon da portare');
  };
  /** fine della scelta: in campo i primi scelti (2 in Doppia VGC, 1 in coppia), gli altri restano per i cambi */
  const beginTeams = () => {
    if (!gm || !gm.fight.team || !gm.fight.mode) return;
    const f0 = gm.fight;
    const R = FG.MODES[f0.mode!];
    const roster: Record<string, string[]> = {};
    const list: Fighter[] = f0.list.map((x) => ({ ...x }));
    const took: string[] = [];
    for (const u of f0.team!.who) {
      const g = party.find((x) => x.p.id === u);
      if (!g) continue;
      const ok = (f0.team!.got[u] ?? []).filter((id) => g.up.some((m) => m.row.id === id));
      const ids = (ok.length ? ok : g.up.map((m) => m.row.id)).slice(0, R.bring);
      roster[u] = ids;
      ids.slice(0, R.field).forEach((id) => {
        const m = g.up.find((x) => x.row.id === id)!;
        list.push(fighterOf(m.sheet, { key: 'p:' + u + '|' + id, side: 'p', who: g.p.name || 'Giocatore', owner: u, sheet: id }));
        took.push(u + '|' + id);
      });
    }
    if (!took.length) return ov.toast('Nessun giocatore ha Pokémon in piedi');
    const { team: _t, ...rest } = f0;
    void _t;
    const fresh: FG.Fight = { ...FG.startFight(list, f0.field, f0.hpv, f0.id), fmt: rest.fmt, stake: rest.stake, mode: rest.mode, roster };
    if (!fresh.stake) delete fresh.stake;
    G.clearReqs();
    G.save({ ...gm, fight: fresh, took })
      .then(() => cloud.logSession(lobby.id, 'battle', R.label + ': inizia la lotta contro ' + [...new Set(f0.list.map((x) => x.who))].join(' e ') + '.').catch(() => {}))
      .catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
    say(R.label + ': lotta iniziata');
  };
  // le squadre scelte dai giocatori arrivano come richiesta («switch» con l'elenco): il Master le segna da solo
  useEffect(() => {
    const tp = gm?.fight.team;
    if (!gm || !tp) return;
    const got = G.reqs.filter((r) => r.kind === 'switch' && Array.isArray(r.body.team) && tp.who.includes(r.from_user));
    if (!got.length) return;
    const nGot = { ...tp.got };
    got.forEach((r) => (nGot[r.from_user] = (r.body.team as unknown[]).map(String).slice(0, tp.n)));
    got.forEach((r) => void G.answer(r, true, { team: true }).catch(() => {}));
    G.save({ ...gm, fight: { ...gm.fight, team: { ...tp, got: nGot } } }).catch(() => {});
  }, [G.reqs, gm]); // eslint-disable-line react-hooks/exhaustive-deps


  /* ---------- Lotta ---------- */
  const cur = fight ? fight.list[fight.cur] : null;
  const [rxKey, setRxKey] = useState('');
  const [monKey, setMonKey] = useState('');
  const [win, setWin] = useState<0 | 1 | 2>(1);
  const [fieldOpen, setFieldOpen] = useState(false);
  const live = !!fight?.live;
  const hpOf = (x: Fighter, hp: number) => {
    if (!fight) return;
    if (x.side === 'p') {
      const m = monOf(x.owner, x.sheet);
      if (m) editP(m, { hp: Math.max(0, Math.min(x.max, hp)) });
      return;
    }
    commit(FG.setHp(fight, x.key, hp));
  };
  const acted = () => fight && commit(FG.acted(fight));
  const pass = () => fight && commit(FG.passRound(fight));
  const prevRound = useRef(fight?.round ?? 0);
  useEffect(() => {
    if (fight && fight.round > prevRound.current && prevRound.current > 0) say('Round ' + fight.round + ': tutti di nuovo con 5 azioni');
    prevRound.current = fight?.round ?? 0;
  }, [fight?.round]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- richieste dei giocatori ---------- */
  const reqFighter = (r: FightReq) => fight?.list.find((x) => x.side === 'p' && x.owner === r.from_user && (r.body.key ? x.key === r.body.key : true)) ?? null;
  const [capOut, setCapOut] = useState<Record<number, string>>({});
  const [swIni, setSwIni] = useState<Record<number, number>>({});
  const [mvDmg, setMvDmg] = useState<Record<number, number>>({});
  const answer = async (r: FightReq, ok: boolean, ans: Record<string, unknown> | null, next?: Fight, extra?: Partial<GmFight>) => {
    try {
      if (next) commit(next, extra);
      await G.answer(r, ok, ans);
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    }
  };
  const moveCalc = (r: FightReq) => {
    const tg = fight?.list.find((x) => x.key === r.body.target);
    const ts = tg && gm ? gm.sheets[tg.key] : null;
    if (!tg || !ts || !fight) return null;
    const cat = String(r.body.cat || 'phys');
    const ctx = { weather: fight.field.wx, terrain: fight.field.tr, eff: '' as const, mods: {} };
    const def = cat === 'spec' ? battleSpDef(ts, ctx) : battleDef(ts, ctx);
    const e = typeEffect(String(r.body.type || 'Normal'), tg.types);
    const eb = e.dice - e.minus;
    const succ = typeof r.body.succ === 'number' ? (r.body.succ as number) : null;
    const tot = e.level === 'immune' ? 0 : succ == null ? Math.max(1, 1 + eb) : Math.max(1, succ - def + eb);
    const effTxt = e.level === 'immune' ? ': immune' : eb > 0 ? ': superefficace' : eb < 0 ? ': poco efficace' : ': normale';
    const rows: [string, string, string][] = [];
    if (succ != null) rows.push(['Successi di danno di ' + pName(r.from_user), String(succ), INK]);
    else rows.push(['Danno tirato al tavolo: chiedi i successi', '?', MUTED]);
    rows.push([(cat === 'spec' ? 'Difesa Speciale di ' : 'Difesa di ') + tg.name + (cat === 'spec' ? ' (mossa speciale)' : ' (mossa fisica)'), '−' + def, '#C2311E']);
    rows.push([
      (TYPE_IT[String(r.body.type)] || String(r.body.type)) + ' contro ' + tg.types.map((t) => TYPE_IT[t] || t).join('/') + effTxt,
      e.level === 'immune' ? '×0' : (eb > 0 ? '+' : eb < 0 ? '−' : '±') + Math.abs(eb),
      eb < 0 || e.level === 'immune' ? '#C2311E' : eb > 0 ? '#1E7A47' : MUTED,
    ]);
    if (succ != null && succ - def + eb < 1 && e.level !== 'immune') rows.push(['Minimo garantito se colpisce', '1', MUTED]);
    return { tg, tot, rows };
  };

  /* ---------- fine lotta ---------- */
  const foesF = fight?.list.filter((x) => x.side === 'f') ?? [];
  const top = foesF.reduce((a, x) => Math.max(a, x.rank), 0);
  /** soldi in palio: chi vince prende la posta dell'altro (vinta: ricompensa da riscattare; persa: tolti dall'allenatore) */
  const payStake = (res: 0 | 1 | 2) => {
    const sk = fight?.stake;
    if (!fight || !sk || res === 2) return;
    const owners = [...new Set(fight.list.filter((x) => x.side === 'p' && x.owner).map((x) => x.owner!))];
    const npcName = [...new Set(fight.list.filter((x) => x.side === 'f' && x.npc).map((x) => x.who))].join(' e ') || 'l’NPC';
    if (res === 1 && sk.f > 0 && owners.length) {
      cloud
        .sendNotice(lobby.id, 'reward', 'Hai vinto la lotta contro ' + npcName + '!', { money: sk.f }, owners)
        .then(() => say('Posta vinta: ' + sk.f.toLocaleString('it-IT') + ' ₽ a ogni giocatore (da riscattare)'))
        .catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
    }
    if (res === 0 && sk.p > 0) {
      Promise.all(
        owners.map((u) => {
          const tr = data.tr.find((x) => x.owner === u);
          if (!tr) return Promise.resolve();
          const paid = Math.min(tr.t.money, sk.p);
          return cloud
            .patchRow('trainers', u, tr.row.id, { ...tr.row.data, money: tr.t.money - paid })
            .then(() => cloud.sendNotice(lobby.id, 'ann', 'Hai perso la lotta contro ' + npcName + ': paghi ' + paid.toLocaleString('it-IT') + ' ₽.', {}, [u]))
            .catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
        }),
      ).then(() => reloadStake());
      say('Posta persa: tolti fino a ' + sk.p.toLocaleString('it-IT') + ' ₽ a ogni giocatore');
    }
  };
  const closeFight = (toPa: boolean) => {
    if (!fight || !gm) return;
    const done = FG.endFight(fight, win);
    if (toPa) commit(done);
    else {
      // chiusa senza PA: i giocatori, a fine lotta, lo vedono subito invece di restare in attesa dei punti
      const mine: Record<string, MineSummary> = {};
      for (const p of players) mine[p.id] = { pa: [], none: true };
      G.save({ ...gm, fight: withLive(done) }, mine).catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
    }
    G.clearReqs();
    setSheet('');
    cloud.logSession(lobby.id, 'battle', 'Lotta ' + (win === 1 ? 'vinta' : win === 0 ? 'persa' : 'finita con la fuga') + '.').catch(() => {});
    payStake(win);
    if (toPa) {
      setPaPreset({ lobby: lobby.id, foe: Math.min(5, top), won: win === 1, multi: foesF.length > 1, field: gm.took });
      goTo(sh, nav, 'tavolo', lobby.id);
    } else say('Lotta chiusa senza PA');
  };

  const ink = c.ink;
  const card = c.surface;
  const soft = c.soft;
  const dk = c.dark;
  const seg = (on: boolean) => (on ? { bg: ink, fg: c.bg, ring: undefined } : { bg: card, fg: ink, ring: c.line });

  /* ---------- schermate ---------- */
  const prepCards = [
    <View style={[st.card, { backgroundColor: card }]}>
      <View style={st.hRow}>
        <Text style={[st.h2, { color: ink }]}>Chi incontri</Text>
        <Text style={[st.mono, { color: c.muted }]}>SELVATICI</Text>
      </View>
      <Pressable onPress={() => setSheet('sp')} style={[st.pick, { backgroundColor: soft }]} accessibilityRole="button" accessibilityLabel="Specie">
        <Text style={[st.pickL, { color: ink }]}>Specie</Text>
        <Text style={[st.pickV, { color: pinned ? RED : ink }]} numberOfLines={1}>
          {pinned ? pname(pinned) : 'Casuale'}
        </Text>
        <Text style={{ color: c.muted }}>›</Text>
      </Pressable>
      <Text style={[st.lab, { color: c.muted }]}>RANK</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {([['Suggerito', -1]] as [string, number][]).concat(RANKS.slice(0, 6).map((n, i) => [n, i] as [string, number])).map(([n, i]) => (
          <Pill key={n} label={n} onPress={() => set({ rank: i })} h={32} {...seg(o.rank === i)} />
        ))}
      </ScrollView>
      {o.rank >= 0 ? (
        <>
          <View style={st.wrap}>
            <Pill label={'Solo ' + RANKS[o.rank]} onPress={() => set({ upTo: false })} h={32} {...seg(!o.upTo)} />
            <Pill label={'Fino a ' + RANKS[o.rank]} onPress={() => set({ upTo: true })} h={32} {...seg(!!o.upTo)} />
          </View>
          <Text style={[st.small, { color: c.muted }]}>
            {o.upTo
              ? 'Escono specie fino a ' + RANKS[o.rank] + ', ognuna con un Rank a caso tra il suo e ' + RANKS[o.rank] + ' (un Pokémon che nasce a quel Rank esce solo così).'
              : 'Escono specie fino a ' + RANKS[o.rank] + ', tutte a Rank ' + RANKS[o.rank] + '.'}
          </Text>
        </>
      ) : null}
      {!pinned ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([0, 1] as const).map((k) => (
            <Pressable key={k} onPress={() => setSheet(k ? 't2' : 't1')} style={[st.pick, { flex: 1, backgroundColor: soft }]} accessibilityRole="button" accessibilityLabel={'Tipo ' + (k + 1)}>
              <Text style={[st.pickL, { width: 46, color: ink }]}>{'Tipo ' + (k + 1)}</Text>
              <Text style={[st.pickV, { color: o.types[k] ? (TYPE_COLORS[o.types[k]]?.[0] ?? ink) : ink }]} numberOfLines={1}>
                {o.types[k] ? TYPE_IT[o.types[k]] : 'Casuale'}
              </Text>
              <Text style={{ color: c.muted }}>›</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={[st.hRow, { alignItems: 'center', marginTop: 4 }]}>
        <Text style={[st.b14, { color: ink, flex: 1 }]}>Pokémon da generare</Text>
        <Step label="Uno in meno" sign="−" onPress={() => setCount((x) => Math.max(1, x - 1))} bg={soft} fg={ink} size={34} />
        <Text style={[st.n20, { color: ink }]}>{count}</Text>
        <Step label="Uno in più" sign="+" onPress={() => setCount((x) => Math.min(6, x + 1))} bg={soft} fg={ink} size={34} />
      </View>
      <Pill label={count > 1 ? 'Genera ' + count : 'Genera'} onPress={gen} disabled={!pool} bg={RED} fg="#FFFFFF" h={48} />
      <Text style={[st.small, { color: c.muted }]}>
        {pinned
          ? 'Specie scelta: ' + pname(pinned) + '. Per tornare al caso, rimetti «Casuale» in Specie.'
          : pool
            ? pool + (pool === 1 ? ' specie possibile' : ' specie possibili') + ' (forme regionali comprese). Leggendari, Misteriosi, Paradosso e Ultracreature escono solo se li scegli in «Specie».'
            : 'Nessun Pokémon rispetta questi filtri.'}
      </Text>
      {wilds.map((w, wi) => {
        const key = 'w:' + w.id;
        const on = inFoes(key);
        return (
          <PopIn key={w.id} delay={wi * 60} style={[st.wRow, { borderTopColor: soft }]}>
            <Pressable
              onPress={() => setFoeView({ src: 'w', key: w.id })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
              accessibilityRole="button"
              accessibilityLabel={'Apri la scheda di ' + sName(w.s)}
            >
              <ShinyBox on={w.sh} size={52}>
                <MonImg sk={w.s.sk} size={48} />
              </ShinyBox>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.b14, { color: ink }]} numberOfLines={1}>
                  {sName(w.s)} <Text style={{ fontFamily: F.body, color: c.muted }}>{w.s.gender === 'm' ? '♂' : w.s.gender === 'f' ? '♀' : ''}</Text> <Text style={{ color: '#D99A00' }}>{w.sh ? '✦' : ''}</Text>
                </Text>
                <Text style={[st.mono9, { color: c.muted }]}>{((RANKS[w.s.rank] ?? '') + ' · ' + w.s.types.map((t) => TYPE_IT[t] || t).join(' · ')).toUpperCase()}</Text>
                <Text style={[st.small, { color: c.muted }]} numberOfLines={2}>
                  {'Abilità ' + (abName(w.s.ability, 'it') || '—') + ' · ' + (NATURES.find((n) => n.id === w.s.nature)?.it ?? '') + (w.s.item ? ' · tiene ' + (ITEM_BY[w.s.item]?.it ?? w.s.item) : '')}
                </Text>
                <Text style={[st.mono9, { color: '#3E25B8', marginTop: 2 }]}>SCHEDA COMPLETA ›</Text>
              </View>
            </Pressable>
            <Pressable
              onPress={() => {
                setWilds((l) => l.map((x) => (x.id === w.id ? { ...x, sh: !x.sh } : x)));
                setFoes((l) => l.map((f) => (f.key === key ? { ...f, sh: !w.sh } : f)));
                say(!w.sh ? sName(w.s) + ' segnato cromatico ✦ (d100 riuscito): i giocatori lo vedranno brillare' : sName(w.s) + ' torna normale');
              }}
              accessibilityRole="switch"
              accessibilityState={{ checked: w.sh }}
              accessibilityLabel="Cromatico"
              style={[st.round34, { backgroundColor: w.sh ? INK : soft }]}
            >
              <Text style={{ fontSize: 15, color: w.sh ? '#FFE27A' : '#93A7B2' }}>✦</Text>
            </Pressable>
            <Pill
              label={on ? 'In lotta' : 'Porta in lotta'}
              onPress={() => (on ? setFoes((l) => l.filter((f) => f.key !== key)) : setFoes((l) => [...l, { key, s: w.s, sh: w.sh, who: 'SELVATICO' }]))}
              bg={on ? GREEN : soft}
              fg={on ? '#FFFFFF' : ink}
            />
          </PopIn>
        );
      })}
      <Pressable onPress={() => setMore((x) => !x)} style={[st.hRow, { paddingTop: 10, borderTopWidth: 1, borderTopColor: soft }]} accessibilityRole="button" accessibilityState={{ expanded: more }}>
        <View style={{ flex: 1 }}>
          <Text style={[st.b14, { color: ink }]}>Altre opzioni</Text>
          <Text style={[st.mono, { color: c.muted, fontSize: 10, letterSpacing: 0.8, marginTop: 2 }]}>HABITAT · GEN · STADIO · DETTAGLI</Text>
        </View>
        <Text style={[st.mono, { color: c.muted }]}>{more ? '▴' : '▾'}</Text>
      </Pressable>
      {more ? (
        <PopIn style={{ gap: 6 }}>
          {!pinned ? (
            <>
              <Text style={[st.lab, { color: c.muted }]}>HABITAT · ANCHE PIÙ DI UNO PER UNA ZONA MISTA</Text>
              <View style={st.wrap}>
                <Pill label="Qualsiasi" onPress={() => set({ biomes: [] })} h={32} {...seg(!o.biomes.length)} />
                {BIOMES.map((b) => {
                  const onB = o.biomes.includes(b.id);
                  return (
                    <Pill
                      key={b.id}
                      label={b.label}
                      onPress={() => set({ biomes: onB ? o.biomes.filter((x) => x !== b.id) : [...o.biomes, b.id] })}
                      h={32}
                      bg={onB ? b.color : card}
                      fg={onB ? b.ink : ink}
                      ring={onB ? undefined : c.line}
                    />
                  );
                })}
              </View>
              <Text style={[st.lab, { color: c.muted }]}>TIPI</Text>
              <View style={st.wrap}>
                {(
                  [
                    ['any', 'Qualsiasi'],
                    ['single', 'Tipo singolo'],
                    ['dual', 'Doppio tipo'],
                  ] as [WildOpts['typeMode'], string][]
                ).map(([k, n]) => (
                  <Pill key={k} label={n} onPress={() => set({ typeMode: k })} h={32} {...seg(o.typeMode === k)} />
                ))}
              </View>
              <Text style={[st.lab, { color: c.muted }]}>GENERAZIONE</Text>
              <View style={st.wrap}>
                <Pill label="Tutte" onPress={() => set({ gens: [] })} h={32} {...seg(!o.gens.length)} />
                {GENS.map((_, i) => (
                  <Pill key={i} label={String(i + 1)} onPress={() => set({ gens: o.gens.includes(i) ? o.gens.filter((x) => x !== i) : [...o.gens, i] })} h={32} {...seg(o.gens.includes(i))} />
                ))}
              </View>
              <Text style={[st.lab, { color: c.muted }]}>STADIO EVOLUTIVO</Text>
              <View style={st.wrap}>
                <Pill label="Tutti" onPress={() => set({ stages: [] })} h={32} {...seg(!o.stages.length)} />
                {STAGES.map(([k, n]) => (
                  <Pill key={k} label={n} onPress={() => set({ stages: o.stages.includes(k) ? o.stages.filter((x) => x !== k) : [...o.stages, k] })} h={32} {...seg(o.stages.includes(k))} />
                ))}
              </View>
            </>
          ) : null}
          <Text style={[st.b14, { color: ink, marginTop: 8 }]}>Dettagli</Text>
          <Text style={[st.lab, { color: c.muted }]}>ABILITÀ</Text>
          <View style={st.wrap}>
            {(
              [
                ['random', 'Casuale'],
                ['first', 'La prima'],
                ['second', 'La seconda'],
              ] as [string, string][]
            ).map(([k, n]) => (
              <Pill key={k} label={n} onPress={() => set({ ability: k })} h={32} {...seg(o.ability === k)} />
            ))}
          </View>
          <Text style={[st.lab, { color: c.muted }]}>SESSO</Text>
          <View style={st.wrap}>
            {(
              [
                ['random', 'Casuale'],
                ['m', '♂ Maschio'],
                ['f', '♀ Femmina'],
                ['none', 'Senza sesso'],
              ] as [WildOpts['gender'], string][]
            ).map(([k, n]) => (
              <Pill key={k} label={n} onPress={() => set({ gender: k })} h={32} {...seg(o.gender === k)} />
            ))}
          </View>
          <Text style={[st.lab, { color: c.muted }]}>STRUMENTO TENUTO: PROBABILITÀ</Text>
          <View style={st.wrap}>
            {[0, 10, 25, 50, 75, 100].map((n) => (
              <Pill key={n} label={n + '%'} onPress={() => set({ itemChance: n })} h={32} {...seg(o.itemChance === n)} />
            ))}
          </View>
          <View style={st.wrap}>
            {(
              [
                ['type', 'Adatto al suo tipo'],
                ['any', 'Qualsiasi'],
              ] as [WildOpts['itemMode'], string][]
            ).map(([k, n]) => (
              <Pill key={k} label={n} onPress={() => set({ itemMode: k })} h={32} {...seg(o.itemMode === k)} />
            ))}
          </View>
        </PopIn>
      ) : null}
    </View>,
    <View style={[st.card, { backgroundColor: card }]}>
      <View style={st.hRow}>
        <Text style={[st.h2, { color: ink }]}>Allenatori</Text>
        <Text style={[st.mono, { color: c.muted }]}>NPC DELLA LOBBY</Text>
      </View>
      {npcs == null ? <Text style={[st.small, { color: c.muted }]}>Carico gli NPC…</Text> : null}
      {npcs && !npcs.some((n) => n.data.team.length) ? <Text style={[st.small, { color: c.muted }]}>Nessun NPC con una squadra. Aggiungi i Pokémon a un NPC nell’app NPC.</Text> : null}
      {(npcs ?? [])
        .filter((n) => n.data.team.length)
        .map((n) => {
          const on = foes.some((f) => f.npc === n.id);
          return (
            <View key={n.id} style={[st.wRow, { borderTopColor: soft }]}>
              <NpcFace portrait={n.portrait} pf={n.data.pf} av={n.data.av} role={n.data.role} h={48} w={48} radius={14} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={[st.b14, { color: ink }]} numberOfLines={1}>
                  {n.data.name || 'Senza nome'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 2 }}>
                  {n.data.team.map((m, i) => (
                    <MonImg key={i} sk={m.sk} size={26} />
                  ))}
                </View>
              </View>
              <Pill
                label={on ? 'In lotta' : 'Sfida'}
                onPress={() => {
                  if (on) return setFoes((l) => l.filter((f) => f.npc !== n.id));
                  const f = npcFoe(n);
                  if (!f) return ov.toast('La squadra di questo NPC non ha specie valide');
                  setFoes((l) => [...l, f]);
                }}
                bg={on ? GREEN : INK}
                fg="#FFFFFF"
              />
            </View>
          );
        })}
    </View>,
    <View style={[st.card, { backgroundColor: INK }]}>
      <View style={st.hRow}>
        <Text style={[st.h2, { color: '#FFFFFF' }]}>In lotta</Text>
        <Text style={[st.mono, { color: '#9FB3BF' }]}>{foes.length + (foes.length === 1 ? ' AVVERSARIO' : ' AVVERSARI')}</Text>
      </View>
      {!foes.length ? <Text style={[st.small, { color: '#9FB3BF' }]}>Porta in lotta un selvatico o sfida un NPC.</Text> : null}
      {foes.map((f) => (
        <PopIn key={f.key} style={st.fRow}>
          <Pressable
            onPress={() => setFoeView({ src: 'f', key: f.key })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}
            accessibilityRole="button"
            accessibilityLabel={'Apri la scheda di ' + sName(f.s)}
          >
            <ShinyBox on={f.sh} size={40} radius={12} bg="rgba(255,255,255,.08)">
              <MonImg sk={f.s.sk} size={36} sh={f.sh} />
            </ShinyBox>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.b14, { color: '#FFFFFF' }]} numberOfLines={1}>
                {(f.sh ? '✦ ' : '') + sName(f.s)}
              </Text>
              <Text style={[st.mono9, { color: '#9FB3BF' }]}>
                {f.who + ' · ' + (RANKS[f.s.rank] ?? '').toUpperCase() + ' · PS ' + hpMax(f.s) + (f.bench?.length ? ' · +' + f.bench.length + ' IN SQUADRA' : '') + ' · SCHEDA ›'}
              </Text>
              {mode !== '1v1' && f.npc ? (
                <Pressable onPress={() => setNpcPick(f.key)} hitSlop={6} accessibilityRole="button" accessibilityLabel={'Scegli i Pokémon che porta ' + f.who}>
                  <Text style={[st.mono9, { color: '#F2C81E' }]}>{('PORTA: ' + npcBring(f, FG.MODES[mode].bring).map(sName).join(', ') + ' · SCEGLI ›').toUpperCase()}</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              setFoes((l) => l.map((x) => (x.key === f.key ? { ...x, sh: !f.sh, s: { ...x.s, sh: !f.sh || undefined } } : x)));
              if (!f.npc) setWilds((l) => l.map((w) => (f.key === 'w:' + w.id ? { ...w, sh: !f.sh } : w)));
              say(!f.sh ? sName(f.s) + ' segnato cromatico ✦' : sName(f.s) + ' torna normale');
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: f.sh }}
            accessibilityLabel="Cromatico"
            style={[st.round34, { backgroundColor: f.sh ? '#F2C81E' : 'rgba(255,255,255,.12)' }]}
          >
            <Text style={{ fontSize: 15, color: f.sh ? '#5A4300' : '#9FB3BF' }}>✦</Text>
          </Pressable>
          <Pressable
            onPress={() => setFoes((l) => l.filter((x) => x.key !== f.key))}
            accessibilityRole="button"
            accessibilityLabel={'Togli ' + sName(f.s)}
            style={[st.round34, { backgroundColor: 'rgba(255,255,255,.12)' }]}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 16 }}>×</Text>
          </Pressable>
        </PopIn>
      ))}
      <Text style={[st.lab, { color: '#9FB3BF', marginTop: 6 }]}>
        {'CONTRO · ' + fighters.length + (fighters.length === 1 ? ' GIOCATORE' : ' GIOCATORI') + (party.length > fighters.length ? ' DI ' + party.length + ' · TOCCA PER SCEGLIERE' : ' · TOCCA PER TOGLIERE')}
      </Text>
      <View style={st.wrap}>
        {party.map((g) => {
          const on = inFight(g.p.id);
          const live = online.includes(g.p.id);
          return (
            <Pressable
              key={g.p.id}
              onPress={() => setPick((x) => ({ ...x, [g.p.id]: !on }))}
              style={[st.partyChip, on ? { backgroundColor: '#FFFFFF' } : { opacity: 0.55 }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={(g.p.name || 'Giocatore') + (on ? ': in lotta, tocca per toglierlo' : ': fuori, tocca per portarlo in lotta')}
            >
              <View style={[st.dot8, { backgroundColor: playerColor(lobby, g.p.id) }]} />
              <Text style={[st.small, { color: on ? INK : '#FFFFFF', textDecorationLine: on ? 'none' : 'line-through' }]}>
                {(mode === '1v1' ? sName(g.lead!.sheet) + ' · ' : '') + (g.p.name || 'Giocatore') + (mode === '1v1' ? '' : ' · ' + Math.min(g.up.length, FG.MODES[mode].bring) + ' in piedi da scegliere') + (live ? '' : ' · non collegato')}
              </Text>
              {on && g.up.length > 1 && mode === '1v1' ? (
                <Pressable
                  onPress={() =>
                    ov.select(
                      'Chi manda in campo ' + (g.p.name || 'il giocatore') + '?',
                      g.up.map((m) => ({ value: m.row.id, label: sName(m.sheet), sub: (RANKS[m.sheet.rank] ?? '') + ' · PS ' + m.sheet.hp + '/' + hpMax(m.sheet) })),
                      g.lead!.row.id,
                      (v) => setLeadPick((x) => ({ ...x, [g.p.id]: v })),
                    )
                  }
                  hitSlop={6}
                  style={st.swapMon}
                  accessibilityRole="button"
                  accessibilityLabel={'Scegli quale Pokémon di ' + (g.p.name || 'giocatore') + ' entra in lotta'}
                >
                  <Text style={st.swapMonT}>cambia ›</Text>
                </Pressable>
              ) : null}
            </Pressable>
          );
        })}
        {!party.length ? <Text style={[st.small, { color: '#9FB3BF' }]}>Nessun giocatore con un Pokémon in squadra in piedi.</Text> : null}
      </View>
      <Text style={[st.lab, { color: '#9FB3BF', marginTop: 6 }]}>TIPO DI LOTTA</Text>
      <View style={st.segBox}>
        {(
          [
            ['1 contro 1', '1v1'],
            ['Doppia VGC', 'vgc'],
            ['In coppia', 'tag'],
          ] as [string, '1v1' | FG.FightMode][]
        ).map(([n, v]) => (
          <Pressable key={n} onPress={() => setMode(v)} style={[st.segB, mode === v ? { backgroundColor: '#FFFFFF' } : null]} accessibilityRole="radio" accessibilityState={{ checked: mode === v }}>
            <Text style={[st.b13, { color: mode === v ? INK : '#FFFFFF' }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[st.small, { color: '#9FB3BF' }]}>
        {mode === 'vgc'
          ? 'Doppia VGC: 1 giocatore contro 1 NPC. Ognuno porta 4 Pokémon e ne tiene 2 in campo insieme; gli altri 2 servono per i cambi. Il giocatore sceglie i suoi 4 dal telefono o dal PC.'
          : mode === 'tag'
            ? 'In coppia: 2 giocatori contro 2 NPC. Ognuno porta 2 Pokémon e ne tiene 1 in campo; l’altro serve per il cambio. I giocatori scelgono i loro 2 dal telefono o dal PC.'
            : 'Ogni giocatore e ogni NPC manda in campo un Pokémon alla volta.'}
      </Text>
      {foes.some((f) => f.npc) ? (
        <>
          <Text style={[st.lab, { color: '#9FB3BF', marginTop: 6 }]}>IN PALIO · SOLDI</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(
              [
                ['Ogni giocatore mette', stakeP, setStakeP],
                ['L’NPC mette (a giocatore)', stakeF, setStakeF],
              ] as [string, string, (v: string) => void][]
            ).map(([l, v, setV]) => (
              <View key={l} style={{ flex: 1, gap: 4 }}>
                <Text style={[st.mono9, { color: '#9FB3BF' }]}>{l.toUpperCase()}</Text>
                <View style={st.stakeBox}>
                  <TextInput
                    value={v}
                    onChangeText={(x) => setV(x.replace(/[^0-9]/g, '').slice(0, 7))}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor="#6D8593"
                    style={st.stakeIn}
                    accessibilityLabel={l}
                  />
                  <Text style={[st.b14, { color: '#FFFFFF' }]}>₽</Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={[st.small, { color: '#9FB3BF' }]}>Chi vince prende la posta dell’altro: se vincono i giocatori ricevono la posta dell’NPC come ricompensa da riscattare; se perdono, la loro posta si toglie dai loro soldi. Con la fuga non si paga niente.</Text>
        </>
      ) : null}
      <Text style={[st.lab, { color: '#9FB3BF', marginTop: 6 }]}>I GIOCATORI VEDONO I PS AVVERSARI</Text>
      <View style={st.segBox}>
        {(
          [
            ['Numeri', 0],
            ['Solo barra', 1],
            ['Niente', 2],
          ] as [string, 0 | 1 | 2][]
        ).map(([n, v]) => (
          <Pressable key={n} onPress={() => setHpv(v)} style={[st.segB, hpv === v ? { backgroundColor: '#FFFFFF' } : null]} accessibilityRole="radio" accessibilityState={{ checked: hpv === v }}>
            <Text style={[st.b13, { color: hpv === v ? INK : '#FFFFFF' }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <Pill label="Inizia la lotta" onPress={start} disabled={!foes.length || !fighters.length} bg={RED} fg="#FFFFFF" h={50} />
    </View>,
  ];
  const encDate = (at: string) => {
    const d = new Date(at);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).toUpperCase();
  };
  const saveEnc = async () => {
    if (!wilds.length && !foes.length) return;
    const name = encName.trim() || 'Incontro del ' + new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
    try {
      await enc.save(name, wilds, foes);
      setEncName('');
      say('Incontro salvato: «' + name + '»');
    } catch (e) {
      ov.toast(e instanceof Error ? e.message : String(e));
    }
  };
  const loadEnc = (e: SavedEnc) => {
    const go = () => {
      setWilds(e.w);
      setFoes(e.f);
      setTab(0);
      say('Caricato «' + e.name + '»: controlla chi porti in lotta');
    };
    if (wilds.length || foes.length) ov.confirm('Caricare «' + e.name + '»?', 'Prende il posto dei selvatici generati e di chi hai scelto per la lotta adesso.', 'Carica', go);
    else go();
  };
  const savedCard = (
    <View style={[st.card, { backgroundColor: card }]}>
      <View style={st.hRow}>
        <Text style={[st.h2, { color: ink }]}>Incontri salvati</Text>
        <Text style={[st.mono, { color: c.muted }]}>PROSSIME SESSIONI</Text>
      </View>
      <Text style={[st.small, { color: c.muted }]}>Salva i selvatici generati e chi porti in lotta, con le loro schede: li riprendi quando vuoi, dal telefono o dal PC.</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput
          value={encName}
          onChangeText={(v) => setEncName(v.slice(0, 60))}
          placeholder="Nome (es. Grotta Sotterranea)"
          placeholderTextColor={c.muted}
          style={[st.encIn, { backgroundColor: soft, color: ink }]}
          accessibilityLabel="Nome dell'incontro da salvare"
        />
        <Pill label="Salva" onPress={saveEnc} disabled={!wilds.length && !foes.length} bg={ink} fg={c.bg} h={44} />
      </View>
      {enc.err ? <Text style={[st.small, { color: RED }]}>{enc.err}</Text> : null}
      {enc.loaded && !enc.list.length && !enc.err ? <Text style={[st.small, { color: c.muted }]}>Ancora nessun incontro salvato.</Text> : null}
      {enc.list.map((e) => {
        const names = [...new Set(e.f.filter((f) => f.npc).map((f) => f.who))];
        const sub = [e.w.length ? e.w.length + (e.w.length === 1 ? ' SELVATICO' : ' SELVATICI') : '', ...names, encDate(e.at)].filter(Boolean).join(' · ');
        return (
          <View key={e.id} style={[st.wRow, { borderTopColor: soft }]}>
            <View style={{ flexDirection: 'row', marginRight: 2 }}>
              {[...e.f.map((f) => f.s), ...e.w.map((w) => w.s)].slice(0, 3).map((s, i) => (
                <View key={i} style={{ marginLeft: i ? -14 : 0 }}>
                  <MonImg sk={s.sk} size={34} />
                </View>
              ))}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.b14, { color: ink }]} numberOfLines={1}>
                {e.name}
              </Text>
              <Text style={[st.mono9, { color: c.muted }]} numberOfLines={1}>
                {sub}
              </Text>
            </View>
            <Pill label="Carica" onPress={() => loadEnc(e)} bg={soft} fg={ink} />
            <Pressable
              onPress={() =>
                ov.confirm('Eliminare «' + e.name + '»?', 'L’incontro salvato sparisce dal telefono e dal PC.', 'Elimina', () => enc.remove(e.id).catch((x) => ov.toast(x instanceof Error ? x.message : String(x))), true)
              }
              style={[st.round34, { backgroundColor: soft }]}
              accessibilityRole="button"
              accessibilityLabel={'Elimina ' + e.name}
            >
              <Text style={{ color: ink, fontSize: 16 }}>×</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
  const prep = view ? (
    // PC (bozza PC2): le tre parti affiancate
    <View key="prep" style={{ flex: 1, flexDirection: 'row', gap: 14, padding: 14 }}>
      {prepCards.map((x, i) => (
        <ScrollView key={i} style={{ flex: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: 20 }}>
          {x}
          {i === prepCards.length - 1 ? savedCard : null}
        </ScrollView>
      ))}
    </View>
  ) : (
    <ScrollView key="prep" contentContainerStyle={[st.col, { paddingBottom: (sh?.barH ?? 0) + 130 }]}>
      {prepCards[0]}
      {prepCards[1]}
      {prepCards[2]}
      {savedCard}
    </ScrollView>
  );

  const reqCard = (r: FightReq) => {
    const who = pName(r.from_user);
    const pf = reqFighter(r);
    if (!fight) return null;
    const base = (title: string, sub: string, body: React.ReactNode, accent: string) => (
      <PopIn key={r.id} style={[st.card, { backgroundColor: card, borderLeftWidth: 5, borderLeftColor: accent }]}>
        <Text style={[st.lab, { color: accent }]}>{sub}</Text>
        <Text style={[st.b15, { color: ink }]}>{title}</Text>
        {body}
      </PopIn>
    );
    if (r.kind === 'capture') {
      const tg = fight.list.find((x) => x.key === r.body.target);
      const sel = capOut[r.id] ?? '';
      const can = !!tg && FG.catchable(tg);
      const hint = !can
        ? tg?.npc
          ? 'I Pokémon di un allenatore non si possono catturare: annulla il lancio.'
          : 'Questo Pokémon non è più in lotta: annulla il lancio.'
        : (CAP_OUTS.find((x) => x[0] === sel)?.[2] ?? 'Scegli un esito.');
      return base(
        who + ' lancia una ' + String(r.body.ball || 'Poké Ball') + ' a ' + (tg?.name ?? '?'),
        'RICHIESTA DI CATTURA · TIRA AL TAVOLO',
        <>
          <View style={st.capRow}>
            {tg ? (
              <ShinyBox on={tg.sh} size={56} bg={soft}>
                <MonImg sk={tg.sk} size={50} sh={tg.sh} />
              </ShinyBox>
            ) : null}
            <View style={[st.wrap, { flex: 1 }]}>
              {CAP_OUTS.map(([k, n]) => (
                <Pill
                  key={k}
                  label={n}
                  disabled={!can}
                  onPress={() => setCapOut((x) => ({ ...x, [r.id]: k }))}
                  h={32}
                  bg={sel === k ? (k === 'ok' ? GREEN : k === 'cr' ? INK : RED) : card}
                  fg={sel === k ? '#FFFFFF' : ink}
                  ring={sel === k ? undefined : c.line}
                />
              ))}
            </View>
          </View>
          <Text style={[st.small, { color: c.muted }]}>{hint}</Text>
          <View style={st.two}>
            <Pill label="Annulla il lancio" onPress={() => answer(r, false, { out: 'cancel' }).then(() => say('Lancio annullato: la sfera torna a ' + who))} bg={soft} fg={ink} h={42} flex />
            <Pill
              label="Manda l’esito"
              disabled={!sel || !can}
              onPress={async () => {
                if (!tg || !gm || !can) return;
                let next = fight;
                if (sel === 'ok') {
                  next = { ...fight, list: fight.list.map((x) => (x.key === tg.key ? { ...x, caught: true } : x)), log: [...fight.log, tg.name + ' catturato da ' + who + '.'].slice(-80) };
                  const tr = data.tr.find((x) => x.owner === r.from_user)?.t;
                  const s = gm.sheets[tg.key];
                  if (tr && s)
                    cloud.giveSheet(lobby.id, r.from_user, tr.id, { ...s, hp: tg.hp, wild: false, team: false, sh: tg.sh || s.sh || undefined }).catch((e) => ov.toast(e instanceof Error ? e.message : String(e)));
                  // prima il Pokémon catturato spariva senza dirlo: il giocatore non ha portato un allenatore nella lobby
                  else ov.toast(!tr ? who + ' non ha un allenatore in questa lobby: il Pokémon non può arrivargli. Chiedigli di portarlo dalla Lobby.' : 'Scheda del Pokémon non trovata: consegnalo dal Tavolo');
                }
                await answer(r, sel === 'ok', { out: sel }, next);
                say(
                  sel === 'ok'
                    ? tg.name + ' catturato! Sul telefono di ' + who + ' parte il finale «preso»'
                    : sel === 'cr'
                      ? 'Esito mandato: la sfera di ' + who + ' si rompe'
                      : 'Esito mandato: ' + tg.name + ' si libera',
                );
              }}
              bg={INK}
              fg="#FFFFFF"
              h={42}
              flex
            />
          </View>
        </>,
        RED,
      );
    }
    if (r.kind === 'switch') {
      const inn = monOf(r.from_user, String(r.body.to));
      const ini = swIni[r.id] ?? (inn ? rollIni(inn.sheet) : 1);
      const free = !!pf && pf.hp <= 0;
      return base(
        who + ': entra ' + (inn ? sName(inn.sheet) : '?') + ' al posto di ' + (pf?.name ?? '?'),
        free ? 'CAMBIO DOPO IL K.O. · GRATIS' : 'RICHIESTA DI CAMBIO',
        <>
          <View style={st.capRow}>
            {pf ? <MonImg sk={pf.sk} size={44} sh={pf.sh} /> : null}
            <Text style={{ fontSize: 18, color: c.muted }}>→</Text>
            {inn ? <MonImg sk={inn.sheet.sk} size={44} /> : null}
            <View style={{ flex: 1 }} />
            <Step label="Iniziativa meno" sign="−" onPress={() => setSwIni((x) => ({ ...x, [r.id]: Math.max(1, ini - 1) }))} bg={soft} fg={ink} />
            <View style={{ alignItems: 'center' }}>
              <Text style={[st.n20, { color: ink }]}>{ini}</Text>
              <Text style={[st.mono9, { color: c.muted }]}>INIZ.</Text>
            </View>
            <Step label="Iniziativa più" sign="+" onPress={() => setSwIni((x) => ({ ...x, [r.id]: ini + 1 }))} bg={soft} fg={ink} />
          </View>
          <Text style={[st.small, { color: c.muted }]}>
            {free
              ? 'Dopo un K.O. il cambio non costa un’azione e non usa il cambio del round.'
              : 'Regola della casa: il cambio si può fare una volta per round, anche fuori dal proprio turno, come Evasione e Contrasto. Costa un’azione.'}
          </Text>
          <View style={st.two}>
            <Pill label="Rifiuta" onPress={() => answer(r, false, null).then(() => say('Cambio rifiutato'))} bg={soft} fg={ink} h={42} flex />
            <Pill
              label="Accetta"
              disabled={!inn || !pf || !FG.canSwap(fight, pf.key)}
              onPress={async () => {
                if (!inn || !pf || !gm) return;
                const nk = 'p:' + r.from_user + '|' + inn.row.id;
                const next = FG.swap(fight, pf.key, {
                  name: sName(inn.sheet),
                  sk: inn.sheet.sk,
                  sh: !!inn.sheet.sh,
                  hp: inn.sheet.hp,
                  max: hpMax(inn.sheet),
                  ini,
                  cond: condKeys(inn.sheet),
                  rank: inn.sheet.rank,
                  types: inn.sheet.types,
                  sheet: inn.row.id,
                  newKey: nk,
                });
                const took = gm.took.includes(r.from_user + '|' + inn.row.id) ? gm.took : [...gm.took, r.from_user + '|' + inn.row.id];
                await answer(r, true, { ini }, next, { took });
                say(sName(inn.sheet) + ' entra in campo con iniziativa ' + ini);
              }}
              bg={GREEN}
              fg="#FFFFFF"
              h={42}
              flex
            />
          </View>
        </>,
        '#0E7EA1',
      );
    }
    if (r.kind === 'flee')
      return base(
        who + ' prova a fuggire con ' + (pf?.name ?? '?'),
        'RICHIESTA DI FUGA',
        <View style={st.two}>
          <Pill label="Fallita" onPress={() => answer(r, false, null).then(() => say('Fuga fallita: ' + (pf?.name ?? '') + ' resta in lotta'))} bg={soft} fg={ink} h={42} flex />
          <Pill
            label="Riuscita"
            onPress={async () => {
              if (!pf) return;
              const next = { ...fight, list: fight.list.map((x) => (x.key === pf.key ? { ...x, fled: true } : x)), log: [...fight.log, who + ' fugge con ' + pf.name + '.'].slice(-80) };
              await answer(r, true, null, next);
              say(who + ' è fuggito con ' + pf.name);
            }}
            bg={INK}
            fg="#FFFFFF"
            h={42}
            flex
          />
        </View>,
        INK,
      );
    if (r.kind === 'react') {
      const kind = String(r.body.kind || 'Reazione');
      const okR = !!pf && FG.canReact(fight, pf.key);
      return base(
        who + ': ' + kind + ' con ' + (pf?.name ?? '?'),
        'REAZIONE · COSTA UN’AZIONE',
        <>
          <Text style={[st.small, { color: c.muted }]}>
            {okR
              ? kind === 'Reazione'
                ? 'Servono ' + ((pf?.u ?? 0) + 1) + ' successi (azioni multiple).'
                : 'Deve pareggiare o superare i successi dell’attacco.'
              : 'Adesso non può reagire (turno suo, azioni finite o ha già reagito).'}
          </Text>
          <View style={st.two}>
            <Pill label="Rifiuta" onPress={() => answer(r, false, null)} bg={soft} fg={ink} h={42} flex />
            <Pill label="Segna" disabled={!okR} onPress={() => pf && answer(r, true, null, FG.react(fight, pf.key, kind))} bg="#7B61FF" fg="#FFFFFF" h={42} flex />
          </View>
        </>,
        '#7B61FF',
      );
    }
    if (r.kind === 'item') {
      const okI = !!pf && FG.canItem(fight, pf.key);
      return base(
        who + ' usa ' + String(r.body.item || 'un oggetto') + (pf ? ' su ' + pf.name : ''),
        'OGGETTO · AL POSTO DEL CAMBIO DEL ROUND',
        <>
          <Text style={[st.small, { color: c.muted }]}>{okI ? String(r.body.d || 'Costa un’azione. L’effetto lo segna il giocatore sulla sua scheda.') : 'Ha già usato il cambio o un oggetto in questo round.'}</Text>
          <View style={st.two}>
            <Pill label="Rifiuta" onPress={() => answer(r, false, null)} bg={soft} fg={ink} h={42} flex />
            <Pill label="Va bene" disabled={!okI} onPress={() => pf && answer(r, true, null, FG.useItem(fight, pf.key, who + ': ' + String(r.body.item)))} bg={GREEN} fg="#FFFFFF" h={42} flex />
          </View>
        </>,
        GREEN,
      );
    }
    if (r.kind === 'move') {
      const calc = moveCalc(r);
      const dmg = mvDmg[r.id] ?? calc?.tot ?? 1;
      const left = calc ? Math.max(0, calc.tg.hp - dmg) : 0;
      const isCur = !!pf && cur?.key === pf.key;
      const close = (hit: boolean) => {
        let next = fight;
        if (hit && calc) next = FG.setHp(next, calc.tg.key, calc.tg.hp - dmg);
        if (isCur) next = FG.acted(next);
        return answer(r, hit, hit ? { hit: true } : { hit: false }, next).then(() => hit && calc && say(calc.tg.name + ': −' + dmg + ' PS. Ai giocatori arriva solo l’animazione del colpo'));
      };
      return base(
        who + ': ' + String(r.body.move || 'mossa') + ' di ' + (pf?.name ?? '?') + (calc ? ' su ' + calc.tg.name : ''),
        'DANNO DA UNA MOSSA · ' + (r.body.succ == null ? 'DAL VIVO' : 'NELL’APP'),
        calc ? (
          <>
            {calc.rows.map(([k, v, col], i) => (
              <View key={i} style={[st.calcRow, { borderBottomColor: soft }]}>
                <Text style={[st.small, { flex: 1, color: ink }]}>{k}</Text>
                <Text style={[st.b13, { color: col }]}>{v}</Text>
              </View>
            ))}
            <View style={st.capRow}>
              <Text style={[st.b14, { color: '#0E7EA1', flex: 1 }]}>Totale</Text>
              <Step label="Un danno in meno" sign="−" onPress={() => setMvDmg((x) => ({ ...x, [r.id]: Math.max(0, dmg - 1) }))} bg={soft} fg={ink} />
              <Text style={[st.n20, { color: ink, width: 54 }]}>{dmg + ' PS'}</Text>
              <Step label="Un danno in più" sign="+" onPress={() => setMvDmg((x) => ({ ...x, [r.id]: dmg + 1 }))} bg={soft} fg={ink} />
            </View>
            <Text style={[st.small, { color: c.muted }]}>
              {calc.tg.name +
                ': PS ' +
                calc.tg.hp +
                ' → ' +
                left +
                (left === 0 ? ' · ESAUSTO' : '') +
                (dmg !== calc.tot ? ' · corretto a mano (calcolo: ' + calc.tot + ')' : '') +
                '. ' +
                who +
                ' vede solo l’animazione del colpo.'}
            </Text>
            <View style={st.two}>
              <Pill label="Mancato" onPress={() => close(false)} bg={soft} fg={ink} h={42} flex />
              <Pill label={'Colpito · −' + dmg + ' PS'} onPress={() => close(true)} bg={RED} fg="#FFFFFF" h={42} flex />
            </View>
          </>
        ) : (
          <View style={st.two}>
            <Text style={[st.small, { color: c.muted, flex: 1 }]}>Il bersaglio non è più in lotta.</Text>
            <Pill label="Chiudi" onPress={() => answer(r, false, null)} bg={soft} fg={ink} h={38} />
          </View>
        ),
        '#E8692F',
      );
    }
    return null;
  };

  const turnRow = (t: Fighter, i: number) => {
    if (!fight) return null;
    const now = i === fight.cur && fight.live;
    const outT = FG.out(t);
    const dark = now;
    const fg = dark ? '#FFFFFF' : ink;
    const swUsed = t.swR === fight.round;
    const bench = t.npc ? Object.keys(gm?.sheets ?? {}).filter((k) => k.startsWith('bench:' + t.npc + ':')) : [];
    const canR = FG.canReact(fight, t.key);
    const body = (
      <View style={[st.turn, { backgroundColor: dark ? INK : t.side === 'f' ? (dk ? '#3A2420' : '#FFF1EE') : card, opacity: outT || (!FG.canAct(t) && !now) ? 0.45 : 1 }]}>
        {now ? <NowGlow radius={18} /> : null}
        <Text style={[st.pos, { color: dark ? '#9FB3BF' : c.muted }]}>{i + 1}</Text>
        <Pressable
          onPress={() => {
            setMonKey(t.key);
            setSheet('mon');
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}
          accessibilityRole="button"
          accessibilityLabel={t.name + ', PS ' + t.hp + ' su ' + t.max + ': modifica'}
        >
          <ShinyBox on={t.sh} size={42} radius={12} bg={dark ? 'rgba(255,255,255,.12)' : soft}>
            <MonImg sk={t.sk} size={38} sh={t.sh} />
          </ShinyBox>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text style={[st.b14, { color: fg, flexShrink: 1 }]} numberOfLines={1}>
                {(t.sh ? '✦ ' : '') + t.name}
              </Text>
              {t.cond.map((k) => {
                const cd = CONDS.find((x) => x[0] === k);
                return cd ? (
                  <Text key={k} style={[st.cond, { backgroundColor: cd[2], color: cd[3] }]}>
                    {cd[1].toUpperCase()}
                  </Text>
                ) : null;
              })}
              {t.caught ? <Text style={[st.cond, { backgroundColor: GREEN, color: '#FFFFFF' }]}>CATTURATO</Text> : null}
              {t.fled ? <Text style={[st.cond, { backgroundColor: '#93A7B2', color: '#FFFFFF' }]}>FUGGITO</Text> : null}
            </View>
            <Text style={[st.mono9, { color: dark ? '#9FB3BF' : c.muted }]} numberOfLines={1}>
              {(t.side === 'f' ? t.who : t.who.toUpperCase()) + ' · PS ' + Math.max(0, t.hp) + '/' + t.max + ' · INIZ. ' + t.ini}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <HpBar hp={t.hp} max={t.max} track={dark ? 'rgba(255,255,255,.15)' : soft} h={6} />
              <Pips u={t.u} rx={t.rx} dark={dark} />
              <Text style={[st.mono9, { color: dark ? '#F2C81E' : c.muted, width: 62, textAlign: 'right' }]}>{outT ? (t.hp <= 0 ? 'KO' : 'FUORI') : t.pass ? 'HA PASSATO' : FG.ACTIONS - t.u + '/5'}</Text>
            </View>
          </View>
        </Pressable>
        <View style={{ gap: 4 }}>
          {t.side === 'p' && monOf(t.owner, t.sheet) ? (
            // scheda del Pokémon del giocatore (le modifiche arrivano a lui)
            <Pressable
              onPress={() => {
                const m = monOf(t.owner, t.sheet)!;
                nav.push({ name: 'rsheet', id: m.row.id, owner: m.owner, trainer: m.trainer, lobby: lobby.id, player: t.who || 'giocatore' });
              }}
              style={[st.schB, { backgroundColor: dark ? 'rgba(255,255,255,.15)' : soft }]}
              accessibilityRole="button"
              accessibilityLabel={'Scheda di ' + t.name + ' di ' + t.who}
            >
              <Text style={[st.schT, { color: fg }]}>SCHEDA</Text>
            </Pressable>
          ) : null}
          {t.side === 'f' && gm?.sheets[t.key] ? (
            // scheda completa dell'avversario, diretta (solo il Master)
            <Pressable
              onPress={() => setFoeView({ src: 'g', key: t.key })}
              style={[st.schB, { backgroundColor: dark ? 'rgba(255,255,255,.15)' : soft }]}
              accessibilityRole="button"
              accessibilityLabel={'Scheda di ' + t.name}
            >
              <Text style={[st.schT, { color: fg }]}>SCHEDA</Text>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <Step label={'Togli un PS a ' + t.name} sign="−" onPress={() => hpOf(t, t.hp - 1)} bg={dark ? 'rgba(255,255,255,.15)' : soft} fg={fg} size={30} />
            <Step label={'Aggiungi un PS a ' + t.name} sign="+" onPress={() => hpOf(t, t.hp + 1)} bg={dark ? 'rgba(255,255,255,.15)' : soft} fg={fg} size={30} />
          </View>
          {canR && fight.live ? (
            <Pressable
              onPress={() => {
                setRxKey(t.key);
                setSheet('react');
              }}
              style={[st.miniB, { backgroundColor: '#EDE8FF' }]}
              accessibilityRole="button"
              accessibilityLabel={'Reazione di ' + t.name}
            >
              <Text style={[st.miniT, { color: '#3E25B8' }]}>Reagisce</Text>
            </Pressable>
          ) : null}
          {t.npc && fight.live && bench.length ? (
            <Pressable
              onPress={() => {
                if (swUsed && t.hp > 0) return say('Questo allenatore ha già cambiato in questo round');
                setMonKey(t.key);
                setSheet('nsw');
              }}
              style={[st.miniB, { backgroundColor: swUsed && t.hp > 0 ? soft : '#E0F3FA' }]}
              accessibilityRole="button"
              accessibilityLabel={'Cambia il Pokémon di ' + t.who}
            >
              <Text style={[st.miniT, { color: swUsed && t.hp > 0 ? '#93A7B2' : '#0E7EA1' }]}>Cambia</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
    return now ? (
      <TurnPop key={t.key} k={t.key + fight.round}>
        {body}
      </TurnPop>
    ) : (
      <View key={t.key}>{body}</View>
    );
  };

  const wx = fight?.field.wx ?? '';
  const tr = fight?.field.tr ?? '';
  const fx = fight?.field.fx ?? [];
  const fieldSum = [wx ? WEATHERS.find((w) => w.k === wx)?.label : 'Meteo neutro', tr ? TERRAINS.find((w) => w.k === tr)?.label : '', fx.length ? fx.length + ' effetti' : ''].filter(Boolean).join(' · ').toUpperCase();
  const nA = cur ? cur.u + 1 : 1;
  const mine = G.reqs.filter((r) => fight?.live);

  // Doppia VGC / In coppia: scelta delle squadre prima della lotta
  const tp = fight?.team;
  const teamV =
    fight && tp && fight.mode ? (
      <ScrollView key="team" contentContainerStyle={[st.col, { paddingBottom: (sh?.barH ?? 0) + 120 }]}>
        <View style={[st.card, { backgroundColor: INK, gap: 10 }]}>
          <View style={st.hRow}>
            <Text style={[st.h2, { color: '#FFFFFF' }]}>{FG.MODES[fight.mode].label}</Text>
            <Text style={[st.mono, { color: '#9FB3BF' }]}>SCELTA DELLE SQUADRE</Text>
          </View>
          <Text style={[st.small, { color: '#9FB3BF' }]}>
            {'Ogni giocatore sceglie ' + tp.n + ' Pokémon dal telefono o dal PC. Chi non sceglie porta i primi ' + tp.n + ' in piedi. ' + (fight.stake ? 'In palio: ' + fight.stake.f.toLocaleString('it-IT') + ' ₽ dall’NPC, ' + fight.stake.p.toLocaleString('it-IT') + ' ₽ dai giocatori.' : '')}
          </Text>
          {tp.who.map((u) => {
            const g = party.find((x) => x.p.id === u);
            const ids = tp.got[u];
            return (
              <View key={u} style={[st.fRow, { alignItems: 'flex-start' }]}>
                <View style={[st.dot8, { backgroundColor: playerColor(lobby, u), marginTop: 6 }]} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[st.b14, { color: '#FFFFFF' }]}>{(g?.p.name || lobby.members.find((x) => x.id === u)?.name || 'Giocatore') + (ids ? ' · pronto' : ' · sta scegliendo…')}</Text>
                  {ids ? (
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      {ids.map((id) => {
                        const m = g?.up.find((x) => x.row.id === id);
                        return m ? <MonImg key={id} sk={m.sheet.sk} size={32} /> : null;
                      })}
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
          <Text style={[st.lab, { color: '#9FB3BF', marginTop: 4 }]}>NPC</Text>
          {[...new Set(fight.list.map((x) => x.npc))].map((npc) => {
            const xs = fight.list.filter((x) => x.npc === npc);
            const bench = Object.keys(gm?.sheets ?? {}).filter((k) => k.startsWith('bench:' + npc + ':'));
            return (
              <View key={npc} style={{ gap: 4 }}>
                <Text style={[st.b14, { color: '#FFFFFF' }]}>{xs[0]?.who}</Text>
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {xs.map((x) => (
                    <MonImg key={x.key} sk={x.sk} size={32} sh={x.sh} />
                  ))}
                  {bench.map((k) => (
                    <View key={k} style={{ opacity: 0.5 }}>
                      <MonImg sk={gm!.sheets[k].sk} size={32} />
                    </View>
                  ))}
                </View>
              </View>
            );
          })}
          <Pill
            label={tp.who.every((u) => tp.got[u]) ? 'Inizia la lotta' : 'Inizia lo stesso'}
            onPress={() =>
              tp.who.every((u) => tp.got[u]) ? beginTeams() : ov.confirm('Iniziare lo stesso?', 'Chi non ha ancora scelto porta i primi ' + tp.n + ' Pokémon in piedi.', 'Inizia', beginTeams)
            }
            bg={RED}
            fg="#FFFFFF"
            h={50}
          />
          <Pill
            label="Annulla la lotta"
            onPress={() =>
              ov.confirm('Annullare la lotta?', 'La scelta delle squadre si chiude per tutti.', 'Annulla la lotta', () => {
                G.clearReqs();
                G.save(null).catch(() => {});
              })
            }
            bg="rgba(255,255,255,.12)"
            fg="#FFFFFF"
            h={44}
          />
        </View>
      </ScrollView>
    ) : null;
  const fightV = !fight ? (
    <View style={[st.col, { alignItems: 'center', paddingTop: 40 }]}>
      <Text style={[st.h2, { color: ink, textAlign: 'center' }]}>Nessuna lotta in corso</Text>
      <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>In «Prepara» scegli gli avversari e premi «Inizia la lotta»: ai giocatori si apre «Incontri» con l’ordine dei turni.</Text>
      <Pill label="Vai a Prepara" onPress={() => setTab(0)} bg={ink} fg={c.bg} h={44} />
      {G.err ? <Text style={[st.small, { color: RED, textAlign: 'center' }]}>{G.err}</Text> : null}
    </View>
  ) : teamV ? (
    teamV
  ) : (
    <ScrollView key="fight" contentContainerStyle={[st.col, { paddingBottom: (sh?.barH ?? 0) + 120 }]}>
      {!fight.live ? (
        <View style={[st.card, { backgroundColor: card, alignItems: 'center' }]}>
          <Text style={[st.h2, { color: ink }]}>{fight.end?.result === 1 ? 'Lotta vinta' : fight.end?.result === 0 ? 'Lotta persa' : 'Lotta finita'}</Text>
          <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>I giocatori vedono il riepilogo. Quando assegni i PA nel Tavolo arrivano anche lì.</Text>
          <View style={st.two}>
            <Pill label="Togli dagli schermi" onPress={() => G.save(null).catch(() => {})} bg={soft} fg={ink} h={42} flex />
            <Pill label="Apri il Tavolo" onPress={() => goTo(sh, nav, 'tavolo', lobby.id)} bg={ink} fg={c.bg} h={42} flex />
          </View>
        </View>
      ) : null}
      {fight.live ? (
        <View style={[st.card, { backgroundColor: card, paddingVertical: 10 }]}>
          <Pressable onPress={() => setFieldOpen((x) => !x)} style={st.hRow} accessibilityRole="button" accessibilityState={{ expanded: fieldOpen }}>
            <View>
              <Text style={[st.b14, { color: ink }]}>Campo di battaglia</Text>
              <Text style={[st.mono9, { color: c.muted }]}>{fieldSum}</Text>
            </View>
            <Text style={[st.mono, { color: c.muted }]}>{fieldOpen ? '▴' : '▾'}</Text>
          </Pressable>
          {fieldOpen ? (
            <PopIn style={{ gap: 6 }}>
              <Text style={[st.lab, { color: c.muted }]}>METEO · LO VEDONO ANCHE I GIOCATORI</Text>
              <View style={st.wrap}>
                <Pill label="Nessuno" onPress={() => commit(FG.setField(fight, { ...fight.field, wx: '' }))} h={32} bg={card} fg={ink} ring={!wx ? ink : c.line} />
                {WEATHERS.map((w) => (
                  <Pill
                    key={w.k}
                    label={w.label}
                    onPress={() => commit(FG.setField(fight, { ...fight.field, wx: w.k }))}
                    h={32}
                    bg={wx === w.k ? w.color : card}
                    fg={wx === w.k ? w.ink : ink}
                    ring={wx === w.k ? undefined : c.line}
                  />
                ))}
              </View>
              <Text style={[st.small, { color: c.muted }]}>{wx ? WEATHERS.find((w) => w.k === wx)?.note : 'Meteo neutro: nessun effetto.'}</Text>
              <Text style={[st.lab, { color: c.muted }]}>CAMPO</Text>
              <View style={st.wrap}>
                <Pill label="Nessuno" onPress={() => commit(FG.setField(fight, { ...fight.field, tr: '' }))} h={32} bg={card} fg={ink} ring={!tr ? ink : c.line} />
                {TERRAINS.map((w) => (
                  <Pill
                    key={w.k}
                    label={w.label.replace('Campo ', '')}
                    onPress={() => commit(FG.setField(fight, { ...fight.field, tr: w.k }))}
                    h={32}
                    bg={tr === w.k ? w.color : card}
                    fg={tr === w.k ? w.ink : ink}
                    ring={tr === w.k ? undefined : c.line}
                  />
                ))}
              </View>
              <Text style={[st.small, { color: c.muted }]}>{tr ? TERRAINS.find((w) => w.k === tr)?.note : 'Nessun campo.'}</Text>
              <Text style={[st.lab, { color: c.muted }]}>EFFETTI</Text>
              <View style={st.wrap}>
                {FG.FIELD_FX.map(([k, n]) => {
                  const onF = fx.includes(k);
                  return <Pill key={k} label={n} onPress={() => commit(FG.setField(fight, { ...fight.field, fx: onF ? fx.filter((x) => x !== k) : [...fx, k] }))} h={32} {...seg(onF)} />;
                })}
              </View>
              <Text style={[st.small, { color: c.muted }]}>
                {fx.length
                  ? FG.FIELD_FX.filter(([k]) => fx.includes(k))
                      .map(([, n, d]) => n + ': ' + d)
                      .join(' ')
                  : 'Effetti delle mosse che cambiano le regole del campo: si accendono e spengono a mano.'}
              </Text>
            </PopIn>
          ) : null}
        </View>
      ) : null}

      {fight.live && cur ? (
        <TurnPop k={cur.key + ':' + cur.u + ':' + fight.round} style={[st.card, { backgroundColor: INK }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <ShinyBox on={cur.sh} size={64} radius={16} bg="rgba(255,255,255,.08)">
              <CryTap sk={cur.sk}>
                <MonImg sk={cur.sk} size={58} sh={cur.sh} />
              </CryTap>
            </ShinyBox>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.lab, { color: '#F2C81E' }]}>{(cur.side === 'f' ? 'AVVERSARIO' : cur.who.toUpperCase()) + ' · AZIONE ' + Math.min(5, nA) + '/5'}</Text>
              <Text style={[st.h2, { color: '#FFFFFF' }]} numberOfLines={1}>
                {(cur.sh ? '✦ ' : '') + cur.name}
              </Text>
              <Text style={[st.b13, { color: '#FFFFFF' }]}>
                {nA + (nA === 1 ? ' successo' : ' successi')} <Text style={[st.mono9, { color: '#9FB3BF' }]}>{FG.NEED_LABEL[nA] ?? ''}</Text>
              </Text>
            </View>
          </View>
          <Text style={[st.small, { color: '#9FB3BF' }]}>Un successo in più per ogni azione già fatta nel round · le mosse si possono ripetere finché ci sono azioni · gli altri possono reagire.</Text>
          <View style={st.two}>
            <Pill label="Passa il round" onPress={pass} bg="rgba(255,255,255,.15)" fg="#FFFFFF" h={46} flex />
            <Pill label="Ha agito" onPress={acted} bg="#F2C81E" fg={INK} h={46} flex />
          </View>
        </TurnPop>
      ) : null}

      {mine.map(reqCard)}

      {fight.live && fight.eor ? (
        <PopIn style={[st.card, { backgroundColor: card, borderLeftWidth: 5, borderLeftColor: '#A33EA1' }]}>
          <View style={st.hRow}>
            <Text style={[st.b15, { color: ink }]}>{'Fine del round ' + (fight.round - 1)}</Text>
            <Text style={[st.mono9, { color: c.muted }]}>STATI E METEO</Text>
          </View>
          {fight.eor.map((e, k) => {
            const done = fight.eorDone.includes(String(k));
            const x = fight.list.find((y) => y.key === e.key);
            if (!x) return null;
            return (
              <View key={k} style={[st.wRow, { borderTopColor: soft, opacity: done ? 0.45 : 1, paddingVertical: 6 }]}>
                <MonImg sk={x.sk} size={34} sh={x.sh} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.b13, { color: ink }]} numberOfLines={1}>
                    {(x.sh ? '✦ ' : '') + x.name}
                  </Text>
                  <Text style={[st.small, { color: c.muted }]}>{e.why}</Text>
                </View>
                <Text style={[st.n20, { color: e.d < 0 ? GREEN : RED }]}>{e.d < 0 ? '+' + -e.d : '−' + e.d}</Text>
                <Pill
                  label={done ? 'Fatto' : 'Applica'}
                  disabled={done}
                  onPress={() => {
                    if (x.side === 'p') hpOf(x, x.hp - e.d);
                    commit(FG.applyEor(fight, [k]));
                  }}
                  bg={done ? soft : '#A33EA1'}
                  fg={done ? '#93A7B2' : '#FFFFFF'}
                />
              </View>
            );
          })}
          <View style={st.two}>
            <Pill label="Ignora" onPress={() => commit({ ...fight, eor: null })} bg={soft} fg={ink} h={40} flex />
            <Pill
              label="Applica tutti"
              onPress={() => {
                const left = fight.eor!.map((_, k) => k).filter((k) => !fight.eorDone.includes(String(k)));
                left.forEach((k) => {
                  const e = fight.eor![k];
                  const x = fight.list.find((y) => y.key === e.key);
                  if (x?.side === 'p') hpOf(x, x.hp - e.d);
                });
                commit(FG.applyEor(fight, left));
                say('Danni di fine round applicati');
              }}
              bg="#A33EA1"
              fg="#FFFFFF"
              h={40}
              flex
            />
          </View>
        </PopIn>
      ) : null}

      <View style={[st.hRow, { paddingHorizontal: 4 }]}>
        <Text style={[st.b15, { color: ink }]}>{'Round ' + fight.round}</Text>
        <Text style={[st.mono9, { color: c.muted }]}>{fight.list.filter((x) => x.side === 'f').length + ' AVVERSARI · ORDINE DI INIZIATIVA' + (fx.includes('trick') ? ' INVERTITO' : '')}</Text>
      </View>
      {fight.list.map(turnRow)}
      {fight.live ? <Pill label="Fine lotta" onPress={() => setSheet('end')} bg={card} fg={ink} ring={ink} h={48} /> : null}
    </ScrollView>
  );

  /* ---------- fogli ---------- */
  const rxT = fight?.list.find((x) => x.key === rxKey);
  const monT = fight?.list.find((x) => x.key === monKey);
  const spList = useMemo(() => {
    const q = pq.trim().toLowerCase();
    return P.filter((p) => !q || pname(p).toLowerCase().includes(q) || String(p.d) === q).slice(0, 40);
  }, [pq]);

  // PC: le due viste stanno in app diverse; passare all'altra apre l'app giusta
  const pcTab = useRef(tab);
  useEffect(() => {
    if (!view || pcTab.current === tab) return;
    pcTab.current = tab;
    if (view === 'prep' && tab === 1) sh?.toHub();
    if (view === 'fight' && tab === 0) sh?.open('enc');
    setTab(view === 'prep' ? 0 : 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  /* ---------- scheda completa di un avversario: la vede e la modifica solo il Master ---------- */
  let foeSheetV: React.ReactNode = null;
  if (foeView) {
    const close = () => setFoeView(null);
    if (foeView.src === 'w') {
      const w = wilds.find((x) => x.id === foeView.key);
      if (w)
        foeSheetV = (
          <FoeSheet
            s={w.s}
            sh={w.sh}
            who="SELVATICO"
            onClose={close}
            onChange={(ns) => {
              const fixed = { ...ns, hp: ns.hp > 0 ? Math.min(ns.hp, hpMax(ns)) : hpMax(ns) };
              setWilds((l) => l.map((x) => (x.id === w.id ? { ...x, s: fixed } : x)));
              setFoes((l) => l.map((f) => (f.key === 'w:' + w.id ? { ...f, s: fixed } : f)));
            }}
          />
        );
    } else if (foeView.src === 'f') {
      const f = foes.find((x) => x.key === foeView.key);
      if (f)
        foeSheetV = (
          <FoeSheet
            s={f.s}
            sh={f.sh}
            who={f.who}
            onClose={close}
            onChange={(ns) => {
              const fixed = { ...ns, hp: ns.hp > 0 ? Math.min(ns.hp, hpMax(ns)) : hpMax(ns) };
              setFoes((l) => l.map((x) => (x.key === f.key ? { ...x, s: fixed } : x)));
              if (f.key.startsWith('w:')) setWilds((l) => l.map((w) => ('w:' + w.id === f.key ? { ...w, s: fixed } : w)));
            }}
          />
        );
    } else if (gm && fight) {
      const t = fight.list.find((x) => x.key === foeView.key);
      const fs = gm.sheets[foeView.key];
      if (t && fs)
        foeSheetV = (
          <FoeSheet
            s={{ ...fs, hp: t.hp }}
            sh={t.sh}
            who={t.who}
            onClose={close}
            onChange={(ns) => {
              // in lotta: la scheda resta nei dati privati del Master; PS massimi, rank e tipi seguono le modifiche
              const max = hpMax(ns);
              const hp = Math.max(0, Math.min(max, t.hp + (max - t.max)));
              commit(
                { ...fight, list: fight.list.map((x) => (x.key === t.key ? { ...x, name: ns.name || ns.species, max, hp, rank: ns.rank, types: ns.types } : x)) },
                { sheets: { ...gm.sheets, [t.key]: { ...ns, hp } } },
              );
            }}
          />
        );
    }
  }

  return (
    <View style={{ flex: 1 }}>
      {view ? null : <Capsule title="Incontri" sub={live ? (fight!.team ? 'MASTER · SCELTA SQUADRE' : 'MASTER · ROUND ' + fight!.round) : 'MASTER'} led={GREEN} />}
      {view ? null : (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <View style={[st.tabs, { backgroundColor: card }]} accessibilityRole="tablist">
            {['Prepara', 'Lotta'].map((n, i) => (
              <Pressable key={n} onPress={() => setTab(i)} style={[st.tab, tab === i ? { backgroundColor: ink } : null]} accessibilityRole="tab" accessibilityState={{ selected: tab === i }}>
                <Text style={[st.b14, { color: tab === i ? c.bg : ink }]}>{n}</Text>
                {i === 1 && live ? (
                  <Pulse>
                    <View style={[st.dot8, { backgroundColor: '#3FD483' }]} />
                  </Pulse>
                ) : null}
                {i === 1 && G.reqs.length ? <Text style={[st.badge]}>{G.reqs.length}</Text> : null}
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <View style={{ flex: 1, width: '100%', maxWidth: view ? undefined : 760, alignSelf: 'center' }}>{(view ? view === 'prep' : tab === 0) ? prep : fightV}</View>

      {/* specie */}
      <BottomSheet visible={sheet === 'sp'} onClose={() => setSheet('')} title="Specie" full>
        <TextInput value={pq} onChangeText={setPq} placeholder="Cerca per nome o numero" placeholderTextColor={c.muted} style={[st.input, { backgroundColor: soft, color: ink }]} accessibilityLabel="Cerca la specie" />
        <Pressable
          onPress={() => {
            set({ species: null, ability: 'random' });
            setSheet('');
          }}
          style={[st.spRow, { backgroundColor: soft }]}
        >
          <Text style={[st.b14, { color: ink }]}>Casuale</Text>
        </Pressable>
        {spList.map((p) => (
          <Pressable
            key={p.i}
            onPress={() => {
              set({ species: p.i, ability: 'random' });
              setSheet('');
            }}
            style={[st.spRow, { backgroundColor: o.species === p.i ? (dk ? '#3A2420' : '#FDE7E3') : card, borderBottomColor: soft }]}
            accessibilityRole="button"
          >
            <MonImg idx={p.i} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={[st.b14, { color: ink }]}>{pname(p)}</Text>
              <Text style={[st.mono9, { color: c.muted }]}>
                {(
                  'N. ' +
                  p.d +
                  ' · ' +
                  p.t
                    .filter(Boolean)
                    .map((t) => TYPE_IT[t] || t)
                    .join(' · ')
                ).toUpperCase()}
              </Text>
            </View>
          </Pressable>
        ))}
      </BottomSheet>

      {/* tipi */}
      <BottomSheet visible={sheet === 't1' || sheet === 't2'} onClose={() => setSheet('')} title={sheet === 't2' ? 'Tipo 2' : 'Tipo 1'}>
        <View style={st.wrap}>
          {([''] as string[]).concat(TYPES as unknown as string[]).map((t) => {
            const k = sheet === 't2' ? 1 : 0;
            const onT = o.types[k] === t;
            return (
              <Pill
                key={t || 'any'}
                label={t ? TYPE_IT[t] : 'Casuale'}
                onPress={() => {
                  set({ types: (k ? [o.types[0], t] : [t, o.types[1]]) as [string, string] });
                  setSheet('');
                }}
                h={36}
                bg={onT ? (t ? TYPE_COLORS[t][0] : ink) : card}
                fg={onT ? (t ? TYPE_COLORS[t][1] : c.bg) : ink}
                ring={onT ? undefined : c.line}
              />
            );
          })}
        </View>
      </BottomSheet>

      {/* reazione */}
      <BottomSheet visible={sheet === 'react' && !!rxT && !!fight} onClose={() => setSheet('')}>
        {rxT && fight ? (
          <View style={{ gap: 10 }}>
            <Text style={[st.h2, { color: ink }]}>{rxT.name + ' reagisce'}</Text>
            <Text style={[st.small, { color: c.muted }]}>{'Durante il turno di ' + (cur?.name ?? '') + ' · costa un’azione · gliene restano ' + (FG.ACTIONS - rxT.u)}</Text>
            {(
              [
                ['Reazione', 'Una mossa con «Reazione»: si risolve prima del colpo (le «Reazione tardiva» dopo). Segue la difficoltà delle azioni multiple.', String(rxT.u + 1), 'SUCCESSI'],
                [
                  'Contrasto',
                  'Forza o Speciale + Contrasto con una mossa fisica o speciale. Se pareggia o supera i successi dell’attacco: 1 danno a entrambi, con debolezze e resistenze.',
                  '≥ attacco',
                  'NIENTE DIFFICOLTÀ',
                ],
                ['Evasione', 'Destrezza + Evasione. Se pareggia o supera i successi dell’attacco non subisce né danni né effetti.', '≥ attacco', 'NIENTE DIFFICOLTÀ'],
              ] as [string, string, string, string][]
            ).map(([n, d, need, lbl]) => (
              <Pressable
                key={n}
                onPress={() => {
                  commit(FG.react(fight, rxT.key, n));
                  setSheet('');
                }}
                style={({ pressed }) => [st.rxOpt, { backgroundColor: soft, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
                accessibilityRole="button"
              >
                <View style={{ flex: 1 }}>
                  <Text style={[st.b15, { color: ink }]}>{n}</Text>
                  <Text style={[st.small, { color: c.muted }]}>{d}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[st.b14, { color: '#3E25B8' }]}>{need}</Text>
                  <Text style={[st.mono9, { color: c.muted }]}>{lbl}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </BottomSheet>

      {/* Doppia VGC / In coppia: quali Pokémon porta l'NPC */}
      <BottomSheet visible={!!npcPick && mode !== '1v1'} onClose={() => setNpcPick('')}>
        {(() => {
          const f = foes.find((x) => x.key === npcPick);
          if (!f || mode === '1v1') return null;
          const n = FG.MODES[mode].bring;
          const all = [f.s, ...(f.bench ?? [])];
          const sel = (f.use?.length ? f.use : all.map((_, i) => i).slice(0, n)).filter((i) => i < all.length);
          const toggle = (i: number) => {
            const nx = sel.includes(i) ? sel.filter((x) => x !== i) : sel.length >= n ? sel : [...sel, i];
            setFoes((l) => l.map((x) => (x.key === f.key ? { ...x, use: nx } : x)));
          };
          return (
            <View style={{ gap: 8 }}>
              <Text style={[st.h2, { color: ink }]}>{f.who + ': chi porta?'}</Text>
              <Text style={[st.small, { color: c.muted }]}>{'Scegli ' + n + ' Pokémon (' + sel.length + '/' + n + '). L’ordine conta: ' + (FG.MODES[mode].field === 2 ? 'i primi 2 scelti entrano in campo.' : 'il primo scelto entra in campo.')}</Text>
              {all.map((s, i) => {
                const k = sel.indexOf(i);
                return (
                  <Pressable key={i} onPress={() => toggle(i)} style={[st.spRow, { backgroundColor: k >= 0 ? '#E0F3FA' : soft }]} accessibilityRole="checkbox" accessibilityState={{ checked: k >= 0 }}>
                    <MonImg sk={s.sk} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={[st.b14, { color: k >= 0 ? INK : ink }]}>{sName(s)}</Text>
                      <Text style={[st.mono9, { color: k >= 0 ? '#0E7EA1' : c.muted }]}>{((RANKS[s.rank] ?? '') + ' · PS ' + hpMax(s)).toUpperCase()}</Text>
                    </View>
                    <Text style={[st.b14, { color: '#0E7EA1' }]}>{k >= 0 ? (k < FG.MODES[mode].field ? 'IN CAMPO' : 'CAMBIO') : ''}</Text>
                  </Pressable>
                );
              })}
              <Pill label="Fatto" onPress={() => setNpcPick('')} bg={ink} fg={c.bg} h={44} />
            </View>
          );
        })()}
      </BottomSheet>

      {/* cambio dell'NPC */}
      <BottomSheet visible={sheet === 'nsw' && !!monT && !!gm} onClose={() => setSheet('')}>
        {monT && gm && fight ? (
          <View style={{ gap: 8 }}>
            <Text style={[st.h2, { color: ink }]}>{monT.who + ': chi manda?'}</Text>
            <Text style={[st.small, { color: c.muted }]}>
              {monT.hp <= 0 ? 'Dopo un K.O. il cambio è gratis: niente azione e non usa il cambio del round.' : 'Una volta per round, costa un’azione. Il nuovo Pokémon tira l’iniziativa.'}
            </Text>
            {Object.keys(gm.sheets)
              .filter((k) => k.startsWith('bench:' + monT.npc + ':'))
              .map((k) => {
                const s = gm.sheets[k];
                return (
                  <Pressable
                    key={k}
                    onPress={() => {
                      const ini = rollIni(s);
                      const nk = 'n:' + monT.npc + ':' + k.split(':').pop();
                      const old = monT.key;
                      const next = FG.swap(fight, old, { name: sName(s), sk: s.sk, sh: false, hp: hpMax(s), max: hpMax(s), ini, cond: [], rank: s.rank, types: s.types, newKey: nk });
                      // il Pokémon uscito torna in panchina con i suoi PS
                      const sheets = { ...gm.sheets };
                      delete sheets[k];
                      sheets[nk] = s;
                      sheets['bench:' + monT.npc + ':' + old.split(':').pop()] = { ...gm.sheets[old], hp: monT.hp };
                      delete sheets[old];
                      commit(next, { sheets });
                      setSheet('');
                      say(monT.who + ' manda ' + sName(s) + ' (iniziativa ' + ini + ')' + (monT.hp <= 0 ? ' · cambio gratis dopo il K.O.' : ''));
                    }}
                    style={[st.spRow, { backgroundColor: soft }]}
                    accessibilityRole="button"
                  >
                    <MonImg sk={s.sk} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={[st.b14, { color: ink }]}>{sName(s)}</Text>
                      <Text style={[st.mono9, { color: c.muted }]}>{((RANKS[s.rank] ?? '') + ' · PS ' + s.hp + '/' + hpMax(s)).toUpperCase()}</Text>
                    </View>
                  </Pressable>
                );
              })}
          </View>
        ) : null}
      </BottomSheet>

      {/* un combattente: PS, iniziativa, stato */}
      <BottomSheet visible={sheet === 'mon' && !!monT && !!fight} onClose={() => setSheet('')}>
        {monT && fight ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ShinyBox on={monT.sh} size={52} bg={soft}>
                <MonImg sk={monT.sk} size={46} sh={monT.sh} />
              </ShinyBox>
              <View style={{ flex: 1 }}>
                <Text style={[st.h2, { color: ink }]}>{monT.name}</Text>
                <Text style={[st.mono9, { color: c.muted }]}>
                  {monT.side === 'p' ? 'DI ' + monT.who.toUpperCase() + ' · PS E STATO VANNO SULLA SUA SCHEDA' : monT.who + ' · ' + (RANKS[monT.rank] ?? '').toUpperCase()}
                </Text>
              </View>
            </View>
            {monT.side === 'f' && gm?.sheets[monT.key] ? (
              <Pill
                label="Scheda completa · solo tu"
                onPress={() => {
                  const k = monT.key;
                  setSheet('');
                  setTimeout(() => setFoeView({ src: 'g', key: k }), 320);
                }}
                bg={soft}
                fg={ink}
                h={40}
              />
            ) : null}
            <View style={[st.stepBox, { backgroundColor: soft }]}>
              <Step label="Togli un PS" sign="−" onPress={() => hpOf(monT, monT.hp - 1)} bg={card} fg={ink} size={44} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={[st.big30, { color: ink }]}>{monT.hp + '/' + monT.max}</Text>
                <Text style={[st.mono9, { color: c.muted }]}>PUNTI SALUTE</Text>
              </View>
              <Step label="Aggiungi un PS" sign="+" onPress={() => hpOf(monT, monT.hp + 1)} bg={card} fg={ink} size={44} />
            </View>
            <View style={[st.stepBox, { backgroundColor: soft }]}>
              <Step label="Iniziativa meno" sign="−" onPress={() => commit(FG.setIni(fight, monT.key, monT.ini - 1))} bg={card} fg={ink} size={38} />
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={[st.n20, { color: ink }]}>{monT.ini}</Text>
                <Text style={[st.mono9, { color: c.muted }]}>INIZIATIVA</Text>
              </View>
              <Step label="Iniziativa più" sign="+" onPress={() => commit(FG.setIni(fight, monT.key, monT.ini + 1))} bg={card} fg={ink} size={38} />
            </View>
            <Text style={[st.lab, { color: c.muted }]}>STATO</Text>
            <View style={st.wrap}>
              {CONDS.map(([k, n, bg, fg]) => {
                const onC = monT.cond.includes(k);
                return (
                  <Pill
                    key={k}
                    label={n}
                    onPress={() => {
                      let next = monT.cond.filter((x) => x !== k && !(COND_EXCLUDE[k] ?? []).includes(x));
                      if (!onC) next = [...next, k];
                      if (monT.side === 'p') {
                        const m = monOf(monT.owner, monT.sheet);
                        if (m) editP(m, { cond: Object.fromEntries(next.map((x) => [x, true])) });
                      } else commit(FG.setCond(fight, monT.key, next));
                    }}
                    h={32}
                    bg={onC ? bg : card}
                    fg={onC ? fg : ink}
                    ring={onC ? undefined : c.line}
                  />
                );
              })}
            </View>
            {monT.side === 'f' && !monT.npc && !FG.out(monT) ? (
              <Pill
                label="È scappato"
                onPress={() => {
                  commit({ ...fight, list: fight.list.map((x) => (x.key === monT.key ? { ...x, fled: true } : x)) });
                  setSheet('');
                }}
                bg={soft}
                fg={ink}
                h={42}
              />
            ) : null}
          </View>
        ) : null}
      </BottomSheet>

      {/* fine lotta */}
      <BottomSheet visible={sheet === 'end'} onClose={() => setSheet('')}>
        <View style={{ gap: 12 }}>
          <Text style={[st.h2, { color: ink }]}>Com’è finita?</Text>
          <View style={[st.segBox, { backgroundColor: soft }]}>
            {(
              [
                ['Vinta', 1, GREEN],
                ['Persa', 0, RED],
                ['Fuga', 2, INK],
              ] as [string, 0 | 1 | 2, string][]
            ).map(([n, v, col]) => (
              <Pressable key={n} onPress={() => setWin(v)} style={[st.segB, win === v ? { backgroundColor: col } : null]} accessibilityRole="radio" accessibilityState={{ checked: win === v }}>
                <Text style={[st.b13, { color: win === v ? '#FFFFFF' : ink }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[st.small, { color: c.muted }]}>
            {'Avversario più forte: ' + (RANKS[top] ?? '') + (foesF.length > 1 ? ', più avversari insieme' : '') + '. Nel Tavolo i Punti allenamento si aprono già impostati; i giocatori vedono il riepilogo.'}
          </Text>
          <Pill label="Ai punti allenamento" onPress={() => closeFight(true)} bg={ink} fg={c.bg} h={48} />
          <Pill label="Chiudi senza PA" onPress={() => closeFight(false)} bg={soft} fg={ink} h={44} />
        </View>
      </BottomSheet>

      {toast ? (
        <PopIn key={toast.n} style={[st.toast, { bottom: (sh?.barH ?? 0) + 16 }]}>
          <Text style={st.toastT}>{toast.t}</Text>
        </PopIn>
      ) : null}
      {foeSheetV}
    </View>
  );
}

const st = StyleSheet.create({
  encIn: { flex: 1, height: 44, borderRadius: 14, paddingHorizontal: 12, fontFamily: F.body, fontSize: 14 },
  swapMon: { marginLeft: 4, height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: 'rgba(14,26,34,0.1)', justifyContent: 'center' },
  swapMonT: { fontFamily: F.monoBold, fontSize: 10, color: INK },
  p: { fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: F.body, fontSize: 12, lineHeight: 17 },
  h2: { fontFamily: F.display, fontSize: 19 },
  b13: { fontFamily: F.bodyBold, fontSize: 13 },
  b14: { fontFamily: F.bodyBold, fontSize: 14 },
  b15: { fontFamily: F.bodyBold, fontSize: 15 },
  n20: { fontFamily: F.display, fontSize: 20, textAlign: 'center', minWidth: 24 },
  big30: { fontFamily: F.display, fontSize: 30, lineHeight: 34 },
  mono: { fontFamily: F.mono, fontSize: 10 },
  mono9: { fontFamily: F.mono, fontSize: 9, lineHeight: 13 },
  lab: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 1, marginTop: 4 },
  col: { paddingHorizontal: 16, paddingTop: 4, gap: 12 },
  card: { borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  hRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14 },
  pickL: { fontFamily: F.bodyBold, fontSize: 13, width: 64 },
  pickV: { flex: 1, fontFamily: F.bodyBold, fontSize: 14 },
  wRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1 },
  fRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  round34: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  partyChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,.1)' },
  dot8: { width: 8, height: 8, borderRadius: 4 },
  stakeBox: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, borderRadius: 14, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,.12)' },
  stakeIn: { flex: 1, minWidth: 0, fontFamily: F.bodyBold, fontSize: 16, color: '#FFFFFF', paddingVertical: 0 },
  segBox: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.12)' },
  segB: { flex: 1, height: 36, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22 },
  tab: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: RED,
    color: '#FFFFFF',
    fontFamily: F.monoBold,
    fontSize: 10,
    textAlign: 'center',
    lineHeight: 18,
    overflow: 'hidden',
    paddingHorizontal: 4,
  },
  turn: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 10 },
  pos: { fontFamily: F.monoBold, fontSize: 11, width: 14, textAlign: 'center' },
  cond: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, fontFamily: F.monoBold, fontSize: 8.5, overflow: 'hidden' },
  miniB: { height: 26, borderRadius: 13, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  miniT: { fontFamily: F.bodyBold, fontSize: 11 },
  two: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  capRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  calcRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1 },
  stepBox: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 8 },
  rxOpt: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 12 },
  input: { height: 46, borderRadius: 14, paddingHorizontal: 14, fontFamily: F.body, fontSize: 15, marginBottom: 8 },
  spRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, borderBottomWidth: 1, borderBottomColor: 'transparent', marginBottom: 4 },
  big: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  toast: { position: 'absolute', left: 14, right: 14, minHeight: 48, borderRadius: 16, backgroundColor: INK, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, zIndex: 30 },
  toastT: { fontFamily: F.bodySemi, fontSize: 13.5, color: '#FFFFFF' },
  schB: { height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  schT: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.8 },
});
void LINE;
void SOFT;
void MUTED;
