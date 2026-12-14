// Schede di un giocatore aperte dal Master: stesse schermate di sempre, ma i dati arrivano dal cloud
// e ogni modifica viene mandata al giocatore (dopo una breve pausa, per raggruppare i tocchi).
import { type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud, useColors } from '../../state/store';
import type { LobbyRow } from '../../state/cloud';
import { type SheetActions, SheetsProvider, useSheetActions } from '../../state/sheets';
import { TrainerProvider } from '../../state/trainer';
import { type Remote, RemoteCtx } from '../../state/remote';
import { useNav } from '../../state/nav';
import { listen } from '../../core/realtime';
import { canon } from '../../core/sync';
import { repairSheet } from '../../core/rules';
import { repairTrainer, type Trainer } from '../../core/trainer';
import type { Sheet } from '../../core/types';
import { useOverlay } from '../../ui/overlay';
import { Muted } from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconBack } from '../../ui/icons';
import SheetScreen from '../sheet/SheetScreen';
import { SlashCtx } from '../desk/pc/pcTheme';
import TrainerPanel from '../trainer/TrainerPanel';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** i campi interni del cloud (_pos, _lobby) restano com'erano */
const keepInternal = (row: Record<string, unknown>, next: object) => ({ ...JSON.parse(JSON.stringify(next)), _pos: row._pos, _lobby: row._lobby });

/** prende le azioni del provider più vicino (per aggiornarlo quando cambia qualcosa dal giocatore) */
function Grab({ into }: { into: { current: SheetActions | null } }) {
  into.current = useSheetActions();
  return null;
}

/**
 * Carica le righe di un giocatore e le tiene aggiornate in tempo reale.
 * pending: modifiche del Master non ancora mandate (nel frattempo non si sovrascrive con i dati del cloud).
 */
function useRemoteRows(lobby: string, owner: string) {
  const cloud = useCloud();
  const [rows, setRows] = useState<{ trainers: LobbyRow[]; sheets: LobbyRow[] } | null>(null);
  const [err, setErr] = useState('');
  const { lobbyData, access } = cloud;
  const load = useCallback(
    () =>
      lobbyData(lobby)
        .then((r) => {
          setRows({ trainers: r.trainers.filter((x) => x.owner === owner), sheets: r.sheets.filter((x) => x.owner === owner) });
          setErr('');
        })
        .catch((e) => setErr(msg(e))),
    [lobby, owner, lobbyData],
  );
  useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout> | null = null;
    const l = listen('remote-' + owner + '-' + lobby, [{ table: 'sheets', filter: 'owner=eq.' + owner }, { table: 'trainers', filter: 'owner=eq.' + owner }], access, () => {
      if (t) clearTimeout(t);
      t = setTimeout(load, 250);
    });
    return () => {
      l.close();
      if (t) clearTimeout(t);
    };
  }, [load, access, lobby, owner]);
  return { rows, err };
}

/** salva le modifiche del Master: per ogni riga cambiata, una scrittura dopo 600 ms di calma */
function useSaver(table: 'sheets' | 'trainers', owner: string) {
  const cloud = useCloud();
  const ov = useOverlay();
  const queue = useRef(new Map<string, Record<string, unknown>>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(async () => {
    timer.current = null;
    const items = [...queue.current.entries()];
    queue.current.clear();
    for (const [id, data] of items) {
      try {
        await cloud.patchRow(table, owner, id, data);
      } catch (e) {
        ov.toast(msg(e));
      }
    }
  }, [cloud, table, owner, ov]);
  useEffect(
    () => () => {
      // uscendo dalla schermata si manda subito quello che resta
      if (timer.current) {
        clearTimeout(timer.current);
        flush();
      }
    },
    [flush],
  );
  return {
    pending: () => queue.current.size > 0 || !!timer.current,
    put: (id: string, data: Record<string, unknown>) => {
      queue.current.set(id, data);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
  };
}

function Header({ title, sub }: { title: string; sub: string }) {
  const c = useColors();
  const nav = useNav();
  const ins = useSafeAreaInsets();
  return (
    <View style={[st.head, { paddingTop: nav.desk ? 14 : ins.top + 8, borderColor: c.line, backgroundColor: c.bg }]}>
      <Pressable onPress={nav.pop} hitSlop={8} style={[st.back, { backgroundColor: c.surface }]} accessibilityLabel="Indietro">
        <IconBack color={c.ink} size={20} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[st.sub, { color: c.muted }]} numberOfLines={1}>{sub}</Text>
        <Text style={[st.title, { color: c.ink }]} numberOfLines={1}>{title}</Text>
      </View>
    </View>
  );
}

/** striscia in alto: di chi è la scheda aperta */
function Strip({ text }: { text: string }) {
  const nav = useNav();
  const ins = useSafeAreaInsets();
  // su PC e tablet la scheda non ha la freccia in alto: si torna indietro da qui
  const pc = useContext(SlashCtx) != null;
  const back = nav.desk || pc;
  return (
    <View style={[st.strip, { paddingTop: nav.desk ? 6 : ins.top + 4 }, back && st.stripRow]}>
      {back ? (
        <Pressable onPress={() => nav.pop()} style={(ps) => [st.stripB, (ps as { hovered?: boolean }).hovered && { backgroundColor: 'rgba(255,255,255,0.14)' }]} accessibilityRole="button" accessibilityLabel="Torna indietro">
          <IconBack color="#fff" size={16} />
          <Text style={st.stripBT}>Indietro</Text>
        </Pressable>
      ) : null}
      <Text style={[st.stripT, back && { flex: 1, marginRight: 96 }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

function Wait({ err, children }: { err: string; children?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {children}
      <Muted style={{ margin: 20 }}>{err || 'Carico…'}</Muted>
    </View>
  );
}

/** una scheda Pokémon di un giocatore (con le altre del suo allenatore, per scorrerle) */
export function RemoteSheet({ lobby, owner, trainer, id, player }: { lobby: string; owner: string; trainer: string; id: string; player: string }) {
  const { rows, err } = useRemoteRows(lobby, owner);
  const saver = useSaver('sheets', owner);
  const ov = useOverlay();
  const act = useRef<SheetActions | null>(null);
  const applying = useRef(false);
  const raw = useRef(new Map<string, Record<string, unknown>>());
  const sheets = useMemo(() => {
    const out: Sheet[] = [];
    raw.current.clear();
    (rows?.sheets ?? []).forEach((r) => {
      const s = repairSheet(r.data as Partial<Sheet>, 0);
      if (s && s.owner === trainer) {
        out.push(s);
        raw.current.set(s.id, r.data);
      }
    });
    return out;
  }, [rows, trainer]);
  // i dati nuovi del giocatore entrano nella schermata (se il Master non sta ancora salvando qualcosa)
  const first = useRef<Sheet[] | null>(null);
  if (!first.current && rows) first.current = sheets;
  useEffect(() => {
    if (!act.current || saver.pending()) return;
    applying.current = true;
    act.current.replaceAll(sheets);
    applying.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheets]);
  const last = useRef(new Map<string, string>());
  useEffect(() => {
    sheets.forEach((s) => last.current.set(s.id, canon(s)));
  }, [sheets]);
  const onChange = (list: Sheet[]) => {
    if (applying.current) return;
    if (list.length < sheets.length) ov.toast('Le schede dei giocatori non si possono eliminare da qui');
    list.forEach((s) => {
      const r = raw.current.get(s.id);
      if (!r) return; // schede nuove: non si creano da qui
      const k = canon(s);
      if (last.current.get(s.id) === k) return;
      last.current.set(s.id, k);
      saver.put(s.id, keepInternal(r, s));
    });
  };
  const remote: Remote = { lobby, owner, player, trainer };
  if (!first.current) return <Wait err={err} />;
  if (!sheets.some((s) => s.id === id))
    return (
      <Wait err="Questa scheda non è più visibile: il giocatore l'ha eliminata, l'ha spostata o è uscito dalla lobby.">
        <Header title="Scheda" sub={'Di ' + player} />
      </Wait>
    );
  return (
    <RemoteCtx.Provider value={remote}>
      <SheetsProvider initial={first.current} owner={trainer} owners={trainer} persist={false} onChange={onChange}>
        <Grab into={act} />
        <Strip text={'Scheda di ' + player + ' · le modifiche arrivano subito al giocatore'} />
        <View style={{ flex: 1 }}>
          <SheetScreen id={id} />
        </View>
      </SheetsProvider>
    </RemoteCtx.Provider>
  );
}

/** l'allenatore di un giocatore */
export function RemoteTrainer({ lobby, owner, id, player }: { lobby: string; owner: string; id: string; player: string }) {
  const { rows, err } = useRemoteRows(lobby, owner);
  const saver = useSaver('trainers', owner);
  const row = rows?.trainers.find((r) => r.id === id) ?? null;
  const t = useMemo(() => (row ? repairTrainer(row.data) : null), [row]);
  const sheets = useMemo(
    () => (rows?.sheets ?? []).map((r) => repairSheet(r.data as Partial<Sheet>, 0)).filter((s): s is Sheet => !!s && s.owner === id),
    [rows, id],
  );
  const lastK = useRef('');
  // l'allenatore si ricrea quando cambia dal giocatore (e il Master non ha modifiche in corso)
  const [ver, setVer] = useState(0);
  const shown = useRef<Trainer | null>(null);
  useEffect(() => {
    if (!t) return;
    const k = canon(t);
    if (k === lastK.current) return;
    if (shown.current && saver.pending()) return;
    lastK.current = k;
    shown.current = t;
    setVer((v) => v + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);
  const remote: Remote = { lobby, owner, player, trainer: id };
  if (!rows) return <Wait err={err} />;
  if (!t || !shown.current)
    return (
      <Wait err="Questo allenatore non è più nella lobby.">
        <Header title="Allenatore" sub={'Di ' + player} />
      </Wait>
    );
  return (
    <RemoteCtx.Provider value={remote}>
      <View style={{ flex: 1 }}>
        <Header title={t.name || 'Allenatore senza nome'} sub={'Allenatore di ' + player + ' · le modifiche arrivano subito al giocatore'} />
        <TrainerProvider
          key={ver}
          initial={{ list: [shown.current], cur: id }}
          persist={false}
          onChange={(s) => {
            const n = s.list.find((x) => x.id === id);
            if (!n || !row) return;
            const k = canon(n);
            if (k === lastK.current) return;
            lastK.current = k;
            shown.current = n;
            saver.put(id, keepInternal(row.data, n));
          }}
        >
          <SheetsProvider initial={sheets} owner={id} owners={id} persist={false}>
            <TrainerPanel />
          </SheetsProvider>
        </TrainerProvider>
      </View>
    </RemoteCtx.Provider>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  strip: { backgroundColor: '#1B1A20', paddingBottom: 8, paddingHorizontal: 16 },
  stripT: { color: '#fff', fontFamily: F.bodyBold, fontSize: 13, textAlign: 'center' },
  stripRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 6, paddingBottom: 6, paddingHorizontal: 8 },
  stripB: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, width: 96 },
  stripBT: { color: '#fff', fontFamily: F.bodyBold, fontSize: 13 },
  sub: { fontFamily: F.bodySemi, fontSize: 12 },
  title: { fontFamily: F.display, fontSize: 20 },
});
