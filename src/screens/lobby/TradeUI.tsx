// Scambi: finestra per rispondere, scelta del Pokémon da offrire, elenco nella pagina della lobby
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { Image } from '../../ui/Img';
import { useCloud, useSettings, useSheets, useTrainer } from '../../state/store';
import { type Trade, useTrades } from '../../state/trades';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Btn, Muted, RankBall } from '../../ui/kit';
import { SceneBg } from '../../ui/Scene';
import { F } from '../../ui/theme';
import { RANKS } from '../../core/constants';
import { spByKey } from '../../core/db';
import { ART, SPRITES } from '../../data/images';
import type { Sheet } from '../../core/types';
import { type Snap, snapArt, snapName } from './TradeAnim';
import { artOf } from '../../ui/shiny';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** i miei Pokémon che posso scambiare in questa lobby: quelli dell'allenatore che porto lì */
export function useLobbyPokemon(lobby: string): { trainer: string | null; list: Sheet[] } {
  const { list } = useTrainer();
  const all = useSheets();
  const tr = list.find((t) => t.lobby === lobby);
  return { trainer: tr?.id ?? null, list: tr ? all.filter((s) => s.owner === tr.id && !s.wild) : [] };
}

/** carta di uno dei due Pokémon dello scambio: scena del tipo, Pokémon, sfera del rango e nome */
function SnapCard({ s, label }: { s: Snap | null; label: string }) {
  const { c } = useSettings();
  const art = snapArt(s);
  const ty = s?.types?.[0];
  const ink = s && c.dark ? '#FFFFFF' : c.ink;
  return (
    <View style={[st.card, { backgroundColor: c.soft }]}>
      {s ? <SceneBg type={ty || 'Normal'} glyph={150} gx={30} gy={-20} angle={150} /> : null}
      {/* sopra la scena: sul sito lo sfondo copriva etichetta e Pokémon */}
      <View style={st.over}>
      <Text style={[st.cardL, { color: s ? ink : c.muted }]}>{label}</Text>
      {art ? <Image source={art} style={{ width: 92, height: 92 }} contentFit="contain" /> : <View style={[st.empty, { borderColor: c.muted }]}><Text style={[st.cardL, { color: c.muted }]}>?</Text></View>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' }}>
        {s ? <RankBall rank={RANKS[s.rank ?? 0] ?? 'Starter'} size={18} /> : null}
        <Text style={[st.cardN, { color: ink, flexShrink: 1 }]} numberOfLines={1}>{s ? snapName(s) : 'Da scegliere'}</Text>
      </View>
      {s?.species && s.species !== s.name ? <Text style={[st.cardS, { color: ink }]} numberOfLines={1}>{s.species}</Text> : null}
      </View>
    </View>
  );
}

/** freccia doppia fra le due carte */
function SwapMark() {
  const { c } = useSettings();
  return (
    <View style={[st.swapB, { backgroundColor: c.ink }]}>
      <Text style={[st.swap, { color: c.bg }]}>⇄</Text>
    </View>
  );
}

/** scelta di uno dei miei Pokémon (piccole schede da toccare) */
export function PokemonPick({ list, value, onChange, busy }: { list: Sheet[]; value: string | null; onChange: (id: string) => void; busy?: string[] }) {
  const { c } = useSettings();
  if (!list.length) return <Muted>L'allenatore che porti in questa lobby non ha Pokémon.</Muted>;
  return (
    <View style={st.pick}>
      {list.map((s) => {
        const i = spByKey[s.sk];
        const on = value === s.id;
        const off = busy?.includes(s.id);
        return (
          <Pressable
            key={s.id}
            disabled={off}
            onPress={() => onChange(s.id)}
            style={[st.pk, { borderColor: on ? c.ink : 'transparent', opacity: off ? 0.4 : 1 }]}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: off }}
            accessibilityLabel={(s.name || s.species) + (off ? ' (già in uno scambio)' : '')}
          >
            <View style={st.pkIn}>
              <SceneBg type={s.types[0] || 'Normal'} glyph={90} gx={20} gy={-14} angle={150} />
              <View style={[st.over, { gap: 0 }]}>
              {i != null ? <Image source={artOf(i, s.sh)} style={{ width: 58, height: 58 }} contentFit="contain" /> : <View style={{ width: 58, height: 58 }} />}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '100%' }}>
                <RankBall rank={RANKS[s.rank] ?? 'Starter'} size={13} />
                <Text style={[st.pkN, { color: c.dark ? '#FFFFFF' : '#1B1A20', flexShrink: 1 }]} numberOfLines={1}>{s.name || s.species}</Text>
              </View>
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Pokémon già messi in uno scambio aperto (non si possono offrire due volte) */
function busyIds(trades: Trade[], me: string | undefined) {
  return trades.filter((t) => t.status === 'proposed' || t.status === 'countered').flatMap((t) => [t.from_user === me ? t.from_sheet : '', t.to_user === me ? t.to_sheet ?? '' : '']).filter(Boolean);
}

/** finestra di uno scambio aperto: rispondere, confermare, annullare */
export function TradePrompt({ trade, onClose }: { trade: Trade | null; onClose: (postpone: boolean) => void }) {
  const { c } = useSettings();
  const ov = useOverlay();
  const cloud = useCloud();
  const tr = useTrades();
  const me = cloud.user?.id;
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = useLobbyPokemon(trade?.lobby_id ?? '');
  useEffect(() => setPick(null), [trade?.id]);
  const run = (p: Promise<void>, ok?: string) => {
    setBusy(true);
    p.then(
      () => {
        setBusy(false);
        if (ok) ov.toast(ok);
        onClose(false);
      },
      (e) => {
        setBusy(false);
        ov.toast(msg(e));
      },
    );
  };
  const t = trade;
  const fromMe = !!t && t.from_user === me;
  const other = t ? tr.nick(t.lobby_id, fromMe ? t.to_user : t.from_user) : '';
  const lobbyName = t ? cloud.lobbies.find((l) => l.id === t.lobby_id)?.name ?? '' : '';
  let title = '', body = null as ReactNode;
  if (t && !fromMe && t.status === 'proposed') {
    title = 'Proposta di scambio';
    const chosen = mine.list.find((s) => s.id === pick);
    body = (
      <>
        <Muted style={{ marginBottom: 10 }}>{other + ' (lobby «' + lobbyName + '») ti propone uno scambio.'}</Muted>
        <View style={st.pair}>
          <SnapCard s={t.from_snap} label="Ricevi" />
          <SwapMark />
          <SnapCard s={chosen ? { name: chosen.name, species: chosen.species, sk: chosen.sk, rank: chosen.rank, types: chosen.types } : null} label="Dai" />
        </View>
        <Text style={[st.h, { color: c.ink }]}>Cosa dai in cambio?</Text>
        <PokemonPick list={mine.list} value={pick} onChange={setPick} busy={busyIds(tr.trades, me)} />
        <Btn kind="primary" label={busy ? 'Attendi…' : chosen ? 'Offri ' + (chosen.name || chosen.species) : 'Scegli un Pokémon'} disabled={!pick || busy} onPress={() => pick && run(tr.counter(t.id, pick), 'Offerta mandata: ora decide ' + other)} style={{ marginTop: 14 }} />
        <View style={st.row}>
          <Btn kind="danger" label="Rifiuta" disabled={busy} onPress={() => run(tr.end(t.id), 'Scambio rifiutato')} style={{ flex: 1 }} />
          <Btn label="Più tardi" disabled={busy} onPress={() => onClose(true)} style={{ flex: 1 }} />
        </View>
      </>
    );
  } else if (t && fromMe && t.status === 'countered') {
    title = 'Scambio pronto';
    body = (
      <>
        <Muted style={{ marginBottom: 10 }}>{other + ' accetta e ti offre ' + snapName(t.to_snap) + ' in cambio di ' + snapName(t.from_snap) + '.'}</Muted>
        <View style={st.pair}>
          <SnapCard s={t.from_snap} label="Dai" />
          <SwapMark />
          <SnapCard s={t.to_snap} label="Ricevi" />
        </View>
        <Btn kind="primary" label={busy ? 'Attendi…' : 'Scambia!'} disabled={busy} onPress={() => run(tr.accept(t.id))} style={{ marginTop: 14 }} />
        <View style={st.row}>
          <Btn kind="danger" label="Rifiuta" disabled={busy} onPress={() => run(tr.end(t.id), 'Scambio annullato')} style={{ flex: 1 }} />
          <Btn label="Più tardi" disabled={busy} onPress={() => onClose(true)} style={{ flex: 1 }} />
        </View>
      </>
    );
  } else if (t) {
    // in attesa dell'altro
    title = 'Scambio in attesa';
    body = (
      <>
        <Muted style={{ marginBottom: 10 }}>{fromMe ? 'Aspetti che ' + other + ' scelga cosa darti in cambio.' : 'Aspetti che ' + other + ' confermi lo scambio.'}</Muted>
        <View style={st.pair}>
          <SnapCard s={fromMe ? t.from_snap : t.to_snap} label="Dai" />
          <SwapMark />
          <SnapCard s={fromMe ? t.to_snap : t.from_snap} label="Ricevi" />
        </View>
        <View style={st.row}>
          <Btn kind="danger" label="Annulla lo scambio" disabled={busy} onPress={() => run(tr.end(t.id), 'Scambio annullato')} style={{ flex: 1 }} />
          <Btn label="Chiudi" onPress={() => onClose(false)} style={{ flex: 1 }} />
        </View>
      </>
    );
  }
  return (
    <BottomSheet visible={!!t} onClose={() => onClose(true)} title={title}>
      {body}
    </BottomSheet>
  );
}

/** proponi uno scambio a un giocatore: scegli quale tuo Pokémon offrire */
export function ProposeTrade({ lobby, to, toName, onClose }: { lobby: string; to: string | null; toName: string; onClose: () => void }) {
  const ov = useOverlay();
  const cloud = useCloud();
  const tr = useTrades();
  const mine = useLobbyPokemon(lobby);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setPick(null), [to]);
  const chosen = mine.list.find((s) => s.id === pick);
  return (
    <BottomSheet visible={!!to} onClose={onClose} title={'Scambio con ' + toName}>
      <Muted style={{ marginBottom: 12 }}>Scegli il Pokémon che offri. {toName} sceglierà cosa darti in cambio, poi confermerai tu.</Muted>
      <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ paddingBottom: 4 }}>
        <PokemonPick list={mine.list} value={pick} onChange={setPick} busy={busyIds(tr.trades, cloud.user?.id)} />
      </ScrollView>
      <Btn
        kind="primary"
        label={busy ? 'Attendi…' : chosen ? 'Proponi ' + (chosen.name || chosen.species) : 'Scegli un Pokémon'}
        disabled={!pick || busy || !to}
        style={{ marginTop: 14 }}
        onPress={() => {
          if (!pick || !to) return;
          setBusy(true);
          // prima ci si assicura che il Pokémon sia arrivato nel cloud
          cloud.syncNow();
          setTimeout(() => {
            tr.propose(lobby, to, pick).then(
              () => {
                setBusy(false);
                onClose();
                ov.toast('Proposta mandata a ' + toName);
              },
              (e) => {
                setBusy(false);
                ov.toast(msg(e));
              },
            );
          }, 700);
        }}
      />
    </BottomSheet>
  );
}

/** scambi aperti di questa lobby (pagina della lobby) */
export function TradeList({ lobby }: { lobby: string }) {
  const { c } = useSettings();
  const cloud = useCloud();
  const tr = useTrades();
  const me = cloud.user?.id;
  const open = tr.trades.filter((t) => t.lobby_id === lobby && (t.status === 'proposed' || t.status === 'countered'));
  if (!open.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {open.map((t) => {
        const fromMe = t.from_user === me;
        const other = tr.nick(lobby, fromMe ? t.to_user : t.from_user);
        const myTurn = (t.status === 'proposed' && !fromMe) || (t.status === 'countered' && fromMe);
        const what = fromMe ? 'Offri ' + snapName(t.from_snap) + ' a ' + other : other + ' offre ' + snapName(t.from_snap);
        return (
          <Pressable key={t.id} onPress={() => tr.open(t.id)} style={[st.tl, { backgroundColor: c.soft }]} accessibilityLabel={what}>
            {snapArt(t.from_snap) ? <Image source={snapArt(t.from_snap)!} style={{ width: 40, height: 40 }} contentFit="contain" /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.tlN, { color: c.ink }]} numberOfLines={1}>{what}</Text>
              <Text style={[st.tlS, { color: myTurn ? c.ink : c.muted }]} numberOfLines={1}>
                {myTurn ? (t.status === 'proposed' ? 'Tocca a te: scegli cosa dare' : 'Tocca a te: conferma lo scambio') : t.status === 'proposed' ? 'In attesa della risposta' : 'In attesa della conferma'}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  over: { position: 'relative', zIndex: 1, alignItems: 'center', gap: 4, alignSelf: 'stretch' },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swap: { fontSize: 18, fontFamily: F.bodyBold },
  swapB: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginHorizontal: -14, zIndex: 2 },
  empty: { width: 92, height: 92, borderRadius: 46, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  card: { flex: 1, alignItems: 'center', borderRadius: 26, paddingVertical: 14, paddingHorizontal: 10, gap: 4, overflow: 'hidden' },
  cardL: { fontFamily: F.bodyBold, fontSize: 12 },
  cardN: { fontFamily: F.display, fontSize: 17 },
  cardS: { fontFamily: F.body, fontSize: 12 },
  h: { fontFamily: F.display, fontSize: 17, marginTop: 16, marginBottom: 8 },
  pick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pk: { width: 96, borderRadius: 24, borderWidth: 2.5, padding: 2 },
  pkIn: { alignItems: 'center', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 6, overflow: 'hidden' },
  pkN: { fontFamily: F.bodyBold, fontSize: 12 },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tl: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10 },
  tlN: { fontFamily: F.bodyBold, fontSize: 14 },
  tlS: { fontFamily: F.bodySemi, fontSize: 12 },
});
