// Una app del guscio: la sua pila di pagine, la testata a capsula e il contenuto vero (le schermate della 3.0)
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import Svg, { Path } from 'react-native-svg';
import { NavProvider, useNav, type ShellLink } from '../../state/nav';
import { useCloud, useColors, useMySheets, useTrainer } from '../../state/store';
import { F } from '../../ui/theme';
import { IconClose, IconSearch, IconWild } from '../../ui/icons';
import { Btn, Muted } from '../../ui/kit';
import { Layer } from '../Root';
import MineList from '../home/MineList';
import DexList, { DexSortSheet, SortIcon, useDexKnown, useDexView } from '../home/DexList';
import { FORMS } from '../../core/search';
import TrainerPanel from '../trainer/TrainerPanel';
import { Inventory } from '../trainer/Inventory';
import WildPanel from '../wild/WildPanel';
import { RulesBody } from '../wild/RulesSheet';
import { LobbyHome } from '../lobby/LobbyEntry';
import SettingsScreen from '../settings/SettingsScreen';
import { CloudLogin } from '../home/CloudSection';
import AddPokemon from '../../modals/AddPokemon';
import { BackupMenu } from '../home/BackupMenu';
import { FieldNotes } from '../notes/FieldNotes';
import { BoxApp } from '../box/BoxApp';
import { openTurns, useTurns } from '../../state/turns';
import { appById, type AppId } from './apps';
import { A, M, P } from '../../core/db';
import { useShell } from './ShellCtx';
import { Capsule } from './Capsule';
import { Plancia } from '../master/Plancia';
import { Tavolo } from '../master/Tavolo';
import { NpcApp } from '../master/Npc';
import { Incontri } from '../master/Incontri';
import { PlayerEnc } from '../master/PlayerEnc';
import { useMasterLobby, useRole } from '../../state/lobbyRows';
import { MasterNotices } from '../lobby/NoticesScreen';

/** nome della pagina in cima alla pila (per Recenti) */
const PLACE: Record<string, string> = {
  sheet: 'Scheda del Pokémon',
  poke: 'Voce del Pokédex',
  move: 'Mossa',
  abil: 'Abilità',
  lobby: 'Pannello della lobby',
  plobby: 'Lobby',
  rsheet: 'Scheda di un giocatore',
  rtrainer: 'Allenatore di un giocatore',
  studio: 'Studio della tessera',
  chat: 'Chat della lobby',
  settings: 'Impostazioni',
  plancia: 'Plancia',
  tavolo: 'Tavolo',
  incontri: 'Incontri',
  npc: 'NPC',
  rolls: 'Registro tiri',
  net: 'Connessione',
  notices: 'Avvisi',
};

function SearchBar({ q, setQ, placeholder, onClose }: { q: string; setQ: (v: string) => void; placeholder: string; onClose?: () => void }) {
  const c = useColors();
  return (
    <View style={[st.search, { backgroundColor: c.surface }]}>
      <IconSearch color={c.muted} size={18} />
      <TextInput value={q} onChangeText={setQ} placeholder={placeholder} placeholderTextColor={c.muted} style={[st.searchIn, { color: c.ink }]} returnKeyType="search" autoFocus={!!onClose} autoCorrect={false} />
      {q || onClose ? (
        <Pressable
          hitSlop={8}
          onPress={() => {
            setQ('');
            onClose?.();
          }}
          accessibilityLabel="Chiudi la ricerca"
        >
          <IconClose color={c.muted} size={16} />
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------- contenuti delle app ---------- */

function TeamApp({ box }: { box: boolean }) {
  const sh = useShell();
  const mine = useMySheets();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState(false);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const team = mine.filter((s) => s.team).length;
  const inBox = mine.length - team;
  const quick = useMemo(
    () => ({ onMenu: () => setMenu(true), onAdd: () => setAdding(true), onSearch: () => setSearch(true), box, setBox: (v: boolean) => sh.open(v ? 'box' : 'team') }),
    [box, sh],
  );
  return (
    <View style={{ flex: 1 }}>
      <Capsule
        title={box ? 'Box' : 'Squadra'}
        sub={box ? inBox + (inBox === 1 ? ' POKÉMON' : ' POKÉMON') : team + ' / 6'}
      />
      {search || q ? (
        <View style={st.pad}>
          <SearchBar q={q} setQ={setQ} placeholder="Cerca tra le tue schede" onClose={() => setSearch(false)} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <MineList q={q} quick={quick} />
      </View>
      <AddPokemon visible={adding} onClose={() => setAdding(false)} />
      <BackupMenu visible={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

function DexApp() {
  const c = useColors();
  const [q, setQ] = useState('');
  const view = useDexView();
  const known = useDexKnown();
  return (
    <View style={{ flex: 1 }}>
      <Capsule
        title="Pokédex"
        led="#1BA6CF"
        sub={view.mode === 'mine' ? 'DI ' + known.name.toUpperCase() + ' · ' + known.nSeen + ' VISTI' : DEX_N + ' SPECIE'}
        right={
          <Pressable onPress={() => view.setSheet(true)} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Ordina e filtra">
            <SortIcon color={c.ink} />
          </Pressable>
        }
      />
      <View style={{ flex: 1 }}>
        <DexList q={q} onSuggest={setQ} view={view} search={<DexSearch q={q} setQ={setQ} />} />
      </View>
      <DexSortSheet visible={view.sheet} onClose={() => view.setSheet(false)} sort={view.sort} setSort={view.setSort} f={view.f} setF={view.setF} />
    </View>
  );
}

const DEX_N = Object.keys(FORMS).length;

/** ricerca della bozza P1: bordo azzurro, lente, «SCAN» con il led a destra */
function DexSearch({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  const c = useColors();
  return (
    <View style={[st.dexS, { backgroundColor: c.surface }]}>
      <IconSearch color="#0B6F8F" size={18} />
      <TextInput value={q} onChangeText={setQ} placeholder="Nome o numero" placeholderTextColor={c.muted} style={[st.searchIn, { color: c.ink }]} returnKeyType="search" autoCorrect={false} accessibilityLabel="Cerca una specie" />
      {q ? (
        <Pressable hitSlop={8} onPress={() => setQ('')} accessibilityLabel="Cancella la ricerca">
          <IconClose color={c.muted} size={16} />
        </Pressable>
      ) : null}
      <View style={st.scan}>
        <View style={st.scanLed} />
        <Text style={st.scanT}>SCAN</Text>
      </View>
    </View>
  );
}

function EncApp() {
  const cloud = useCloud();
  const role = useRole();
  // Master (e in modalità Master): la lotta guidata (fase 10); senza lobby resta il generatore con i turni sul telefono
  if (role.master) return <Incontri />;
  if (cloud.lobbies.some((l) => l.role !== 'gm')) return <PlayerEnc />;
  return <EncLocal />;
}

function EncLocal() {
  const c = useColors();
  const turns = useTurns();
  const [gen, setGen] = useState(0);
  return (
    <View style={{ flex: 1 }}>
      <Capsule title="Incontri" sub={turns.current != null ? 'ROUND ' + turns.round : 'SELVATICI'} />
      <View style={[st.pad, { flexDirection: 'row', gap: 10 }]}>
        <Pressable onPress={() => setGen((x) => x + 1)} style={[st.big, { backgroundColor: c.ink }]} accessibilityRole="button" accessibilityLabel="Genera i Pokémon selvatici">
          <IconWild color={c.bg} size={18} />
          <Text style={[st.bigT, { color: c.bg }]}>Genera</Text>
        </Pressable>
        <Pressable onPress={openTurns} style={[st.big, { backgroundColor: c.surface, flex: 0, paddingHorizontal: 20 }]} accessibilityRole="button" accessibilityLabel="Ordine dei turni">
          <Text style={[st.bigT, { color: c.ink }]}>Turni</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        <WildPanel genTick={gen} />
      </View>
    </View>
  );
}

function TrainerApp() {
  const { t } = useTrainer();
  return (
    <View style={{ flex: 1 }}>
      <Capsule title="Allenatore" sub={licenseNo(t.id)} />
      <View style={{ flex: 1 }}>
        <TrainerPanel />
      </View>
    </View>
  );
}

function BagApp() {
  const { t } = useTrainer();
  const sh = useShell();
  const n = t.smallPocket.length + t.bigPocket.length;
  return (
    <View style={{ flex: 1 }}>
      <Capsule title="Zaino" sub={n + (n === 1 ? ' OGGETTO' : ' OGGETTI')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: sh.barH + 30 }} keyboardShouldPersistTaps="handled">
        <Inventory />
      </ScrollView>
    </View>
  );
}

function LobbyApp() {
  const c = useColors();
  const sh = useShell();
  const cloud = useCloud();
  const [login, setLogin] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <Capsule title="Lobby" sub={cloud.user ? (cloud.live ? 'IN LINEA' : 'NON IN LINEA') : 'SENZA ACCOUNT'} led={cloud.user && cloud.live ? undefined : '#B7C9D2'} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: sh.barH + 30, gap: 12 }}>
        {!cloud.user ? (
          <View style={[st.box, { backgroundColor: c.surface }]}>
            <Text style={[st.boxH, { color: c.ink }]}>Serve un account</Text>
            <Muted>Con l'account le tue schede si salvano nel cloud e puoi entrare nella lobby del tuo Master con il codice.</Muted>
            <Btn kind="primary" label="Accedi o crea un account" onPress={() => setLogin(true)} />
          </View>
        ) : (
          <LobbyHome />
        )}
      </ScrollView>
      <CloudLogin visible={login} onClose={() => setLogin(false)} />
    </View>
  );
}

function RulesApp() {
  const sh = useShell();
  return (
    <View style={{ flex: 1 }}>
      <Capsule title="Regole" sub="MANUALE BASE" led="#FF5C8A" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: sh.barH + 30 }} keyboardShouldPersistTaps="handled">
        <RulesBody table />
      </ScrollView>
    </View>
  );
}

/** Annunci del Master: le cose da mandare alla lobby della Plancia */
function AnnApp() {
  const sh = useShell();
  const [lobby] = useMasterLobby();
  const c = useColors();
  if (!lobby)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, backgroundColor: c.bg }}>
        <Text style={{ fontFamily: F.body, fontSize: 15, color: c.muted, textAlign: 'center' }}>Gli annunci ci sono solo nelle lobby dove sei Master.</Text>
      </View>
    );
  return <MasterNotices id={lobby.id} title="Annunci" onBack={sh.toHub} />;
}

function NotesApp() {
  return (
    <View style={{ flex: 1 }}>
      <FieldNotes />
    </View>
  );
}

export function Body({ id }: { id: AppId }) {
  switch (id) {
    case 'team':
      return <TeamApp box={false} />;
    case 'box':
      return <BoxApp />;
    case 'dex':
      return <DexApp />;
    case 'enc':
      return <EncApp />;
    case 'trainer':
      return <TrainerApp />;
    case 'bag':
      return <BagApp />;
    case 'lobby':
      return <LobbyApp />;
    case 'rules':
      return <RulesApp />;
    case 'settings':
      return <SettingsScreen root />;
    case 'plancia':
      return <Plancia />;
    case 'tavolo':
      return <Tavolo />;
    case 'npc':
      return <NpcApp />;
    case 'ann':
      return <AnnApp />;
    default:
      return <NotesApp />;
  }
}

/** pila di pagine dell'app: le pagine aperte (scheda, voce del Pokédex…) coprono la prima schermata */
function Stack({ id, onPlace }: { id: AppId; onPlace: (p: string) => void }) {
  const nav = useNav();
  const sh = useShell();
  const c = useColors();
  // pagina chiesta da fuori (ricerca dell'Hub): si apre appena l'app è pronta
  useEffect(() => {
    const r = sh.takeRoute(id);
    if (r) nav.push(r, 'fade');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sh.cur, sh.routeTick]);
  const live = nav.stack.filter((r) => !nav.closing[r.key]);
  const top = live[live.length - 1];
  const sheets = useMySheets();
  const { t } = useTrainer();
  // «dov'eri» per i Recenti: nome preciso (Charmander, Lanciafiamme…) + che pagina era, separati da «\n»
  const place = useMemo(() => {
    if (!top) return id === 'trainer' && t.name ? t.name + '\nAllenatore' : '';
    const r = top as unknown as { name: string; id?: string; i?: number; player?: string };
    const what = PLACE[r.name] || appById(id).label;
    let n = '';
    if (r.name === 'sheet') n = sheets.find((s) => s.id === r.id)?.name || '';
    else if (r.name === 'poke' && r.i != null) n = P[r.i]?.n || '';
    else if (r.name === 'move' && r.i != null) n = M[r.i]?.n || '';
    else if (r.name === 'abil' && r.i != null) n = A[r.i]?.n || '';
    else if ((r.name === 'rsheet' || r.name === 'rtrainer') && r.player) n = r.player;
    return n ? n + '\n' + what : what;
  }, [top, id, sheets, t.name]);
  useEffect(() => onPlace(place), [place, onPlace]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
      <Body id={id} />
      {nav.stack.map((r) => (
        <Layer key={r.key} route={r} closing={!!nav.closing[r.key]} />
      ))}
    </View>
  );
}

export function AppFrame({ id, onPlace }: { id: AppId; onPlace: (id: AppId, p: string) => void }) {
  const sh = useShell();
  const link = useMemo<ShellLink>(
    () => ({
      register: (fn) => sh.registerBack(id, fn),
      toHub: sh.toHub,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id],
  );
  const place = useMemo(() => (p: string) => onPlace(id, p), [id, onPlace]);
  return (
    <NavProvider shell={link}>
      <Stack id={id} onPlace={place} />
    </NavProvider>
  );
}

export const AppIcon = ({ id, size = 26, color = '#FFFFFF' }: { id: AppId; size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d={appById(id).icon} />
  </Svg>
);

/** numero della licenza (bozza T1 «N. 04-1182»): fisso per ogni allenatore, ricavato dal suo id */
function licenseNo(id: string) {
  let h = 0;
  for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0;
  return 'N. ' + String(h % 100).padStart(2, '0') + '-' + String(Math.floor(h / 100) % 10000).padStart(4, '0');
}

const st = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dexS: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingLeft: 14, paddingRight: 8, borderRadius: 23, borderWidth: 1.5, borderColor: '#1BA6CF', shadowColor: '#1BA6CF', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } },
  scan: { height: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: '#E3F4FA', flexDirection: 'row', alignItems: 'center', gap: 6 },
  scanLed: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#1BA6CF', shadowColor: '#1BA6CF', shadowOpacity: 1, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } },
  scanT: { fontFamily: F.monoBold, fontSize: 10.5, color: '#0B6F8F' },
  pad: { paddingHorizontal: 16, paddingBottom: 10 },
  search: { height: 46, borderRadius: 23, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 },
  searchIn: { flex: 1, fontFamily: F.body, fontSize: 15, padding: 0, backgroundColor: 'transparent' },
  big: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  bigT: { fontFamily: F.bodyBold, fontSize: 15 },
  box: { borderRadius: 22, padding: 16, gap: 10 },
  boxH: { fontFamily: F.display, fontSize: 18 },
});
