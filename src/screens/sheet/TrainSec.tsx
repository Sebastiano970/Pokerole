// Sezione «Allenamento»: punti allenamento, Rank, evoluzione, linea evolutiva, leggenda
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image, prefetchArt, type ImgSrc } from '../../ui/Img';
import { useCloud, useColors, useSheetActions, useMySheets, useTrainer } from '../../state/store';
import { approveEvo, cancelEvo, requestEvo } from '../../core/evolution';
import { useRemote } from '../../state/remote';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { EVO_IT, EVO_TP, RANKS, RANKUP, RETRAIN } from '../../core/constants';
import { DEXI, P, pname, spByKey } from '../../core/db';
import { bonusEvo, clamp, evoInfo, evolveSheet, evoTargets, evoTree, newSheet, sheetDex, speciesOf, teamCount } from '../../core/rules';
import { ART, SPRITES } from '../../data/images';
import { Btn, Card, Expand, Muted, NumInput, Pill, useAccent } from '../../ui/kit';
import { F } from '../../ui/theme';
import { EvoLine } from '../dex';
import type { SecProps } from './common';
import type { Sheet } from '../../core/types';
import { EvoAnim } from '../../ui/fx/EvoAnim';
import { TrainAnim } from '../../ui/fx/TrainAnim';
import { artOf } from '../../ui/shiny';

/** la specie nuova ha mosse che il Pokémon non conosce e che la vecchia non aveva, fino al suo Rank */
export function evoNewMoves(s: Sheet, fromIdx: number | undefined, pi: number) {
  const np = P[pi];
  if (!np) return false;
  const old = new Set((fromIdx != null ? P[fromIdx]?.m ?? [] : []).map((m) => m[0]));
  const known = new Set(s.moves.map((m) => m.n));
  const r = Math.max(s.rank, RANKS.indexOf(np.r as (typeof RANKS)[number]));
  return np.m.some(([n, , rk]) => !old.has(n) && !known.has(n) && RANKS.indexOf(rk as (typeof RANKS)[number]) <= r);
}

const TEAL = '#0B6F8F';

/** S7 «Togli PA a mano»: perché (nuova mossa, ri-allenamento, altro), quanti, e via */
function Spend({ tp, onSpend }: { tp: number; onSpend: (n: number, why: string) => void }) {
  const c = useColors();
  const [why, setWhy] = useState<'mossa' | 'retrain' | 'altro'>('mossa');
  const [mv, setMv] = useState('');
  const [n, setN] = useState(2);
  const soft = c.dark ? '#22323D' : '#EEF5F8';
  const lbl = { mossa: 'Nuova mossa', retrain: 'Ri-allenamento', altro: 'Altro' } as const;
  return (
    <View style={[st.box, { backgroundColor: c.surface, gap: 10 }]}>
      <Text style={[st.monoB, { color: c.muted }]}>TOGLI PA A MANO · MOSSE E ALTRO</Text>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {(Object.keys(lbl) as (keyof typeof lbl)[]).map((k) => (
          <Pressable key={k} onPress={() => setWhy(k)} style={[st.chip, why === k ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]} accessibilityRole="button" accessibilityState={{ selected: why === k }}>
            <Text style={[st.chipT, { color: why === k ? c.surface : c.ink }]}>{lbl[k]}</Text>
          </Pressable>
        ))}
      </View>
      {why === 'mossa' ? <TextInput value={mv} onChangeText={setMv} placeholder="Quale mossa? (es. Lanciafiamme)" placeholderTextColor={c.muted} style={[st.in, { backgroundColor: soft, color: c.ink }]} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => setN((v) => Math.max(1, v - 1))} style={[st.rb, { backgroundColor: soft }]} accessibilityRole="button" accessibilityLabel="Un PA in meno">
          <Text style={[st.rbT, { color: c.ink }]}>−</Text>
        </Pressable>
        <Text style={[st.cost2, { color: c.ink }]}>
          {n} <Text style={[st.mono, { color: c.muted }]}>PA</Text>
        </Text>
        <Pressable onPress={() => setN((v) => Math.min(99, v + 1))} style={[st.rb, { backgroundColor: soft }]} accessibilityRole="button" accessibilityLabel="Un PA in più">
          <Text style={[st.rbT, { color: c.ink }]}>+</Text>
        </Pressable>
      </View>
      <Pressable
        disabled={tp < n}
        onPress={() => {
          onSpend(n, why === 'mossa' ? (mv.trim() ? 'mossa ' + mv.trim() : 'nuova mossa') : why === 'retrain' ? 'ri-allenamento' : '');
          setMv('');
        }}
        style={({ pressed }) => [st.big, { backgroundColor: tp >= n ? c.ink : c.line, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
        accessibilityRole="button"
      >
        <Text style={[st.bigT, { color: '#FFFFFF' }]}>{tp >= n ? 'Togli ' + n + ' PA' : 'Hai solo ' + tp + ' PA'}</Text>
      </Pressable>
      <Text style={[st.note, { color: c.muted }]}>Le mosse le impari tu dalla scheda: qui togli solo i PA che hai usato.</Text>
    </View>
  );
}

function Table({ rows, head, hl }: { rows: string[][]; head?: string[]; hl?: number }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: 4 }}>
      {head ? (
        <View style={[st.tr, { borderBottomColor: c.line }]}>
          {head.map((h, i) => (
            <Text key={i} style={[i ? st.td : st.th, { color: c.muted, fontFamily: F.bodyBold, fontSize: 13 }]}>{h}</Text>
          ))}
        </View>
      ) : null}
      {rows.map((r, k) => (
        <View key={k} style={[st.tr, { borderBottomColor: c.line, backgroundColor: k === hl ? (c.dark ? '#3a1f22' : '#fbe4e3') : 'transparent' }]}>
          {r.map((cell, i) => (
            <Text key={i} style={[i ? st.td : st.th, { color: c.ink, fontFamily: i ? F.body : k === hl ? F.bodyBold : F.bodySemi }]}>{cell}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** logica di Allenamento condivisa da telefono e PC: Rank, evoluzione (anche via Master) e le loro scene */
export function useTraining(s: Sheet, upd: SecProps['upd'], opt: { onStats?: () => void } = {}) {
  const c = useColors();
  const tint = useAccent();
  const ov = useOverlay();
  const [evoOpen, setEvoOpen] = useState(false);
  const tp = s.tp || 0;
  const ev = evoInfo(s);
  const d = sheetDex(s);
  const nextRank = s.rank < RANKS.length - 1 ? RANKUP[s.rank] : null;
  const st0 = ev.stage === 'mega' ? 3 : ev.stage || 1;
  const opts = evoTargets(speciesOf(s));
  const gift = bonusEvo(speciesOf(s));
  const sheets = useMySheets();
  const { insertSheetAfter } = useSheetActions();
  const remote = useRemote();
  const teamFull = teamCount(sheets) >= 6;
  const kidNames = (opts.length ? opts.map((i) => pname(P[i])) : ev.kids.map((k) => (DEXI[k] != null ? P[DEXI[k]].n : '#' + k))).join(' / ');
  const lv = d ? evoTree(d) : [];
  // le illustrazioni delle evoluzioni pronte prima della scena
  const optKey = opts.join(',');
  useEffect(() => prefetchArt(opts.map((k) => ART[k])), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [scene, setScene] = useState<{ pi: number; from: string; fromArt: ImgSrc; to: string; toArt: ImgSrc; fi?: number; cost: number; moves: boolean; isNew: boolean } | null>(null);
  /** dati della scena dell'evoluzione (prima che la scheda cambi) */
  const sceneOf = (pi: number, cost: number) => ({
    pi,
    from: s.name || s.species,
    fromArt: artOf(si, s.sh),
    to: P[pi].n,
    toArt: artOf(pi, s.sh),
    fi: si,
    cost,
    moves: evoNewMoves(s, si, pi),
    isNew: !sheets.some((x) => x.id !== s.id && x.owner === s.owner && spByKey[x.sk] === pi),
  });
  const si = spByKey[s.sk];
  const [rankUp, setRankUp] = useState<{ from: string; to: string; cost: number; fromI: number; tp: number } | null>(null);
  // in una lobby col Master: il giocatore paga i PA e chiede, il Master fa partire l'evoluzione (bozza S7)
  const cloud = useCloud();
  const tr = useTrainer();
  const myTr = tr.list.find((x) => x.id === s.owner) ?? tr.t;
  const gated = !remote && !!cloud.user && cloud.lobbies.some((l) => l.id === myTr.lobby && l.role === 'player');
  const evolve = (pi: number) => {
    if (gated) {
      setEvoOpen(false);
      upd((x) => void requestEvo(x, pi, ev.cost || 0));
      ov.toast('Richiesta mandata al Master: ' + P[pi].n + ' arriva quando preme «Evolvi».');
      return;
    }
    setEvoOpen(false);
    if (remote) {
      // il Master evolve dalla scheda del giocatore: la scena la vede il giocatore (avviso + EvoWatcher)
      upd((x) => {
        if (!requestEvo(x, pi, ev.cost || 0)) return;
        approveEvo(x);
      });
      ov.toast(s.name + ' si evolve in ' + P[pi].n + ': la scena la vede ' + remote.player);
      return;
    }
    // la scena parte quando la finestra di scelta si è chiusa
    setTimeout(() => setScene(sceneOf(pi, ev.cost || 0)), 320);
  };
  const askEvolve = () => {
    if (ev.cost && tp < ev.cost) {
      ov.confirm(
        'PA non sufficienti',
        'Servono ' + ev.cost + ' PA e ne hai ' + tp + '. Vuoi farlo evolvere lo stesso? I PA scendono a 0.',
        'Evolvi lo stesso',
        () => setEvoOpen(true),
      );
    } else setEvoOpen(true);
  };

  const rankUpNow = () => {
    if (nextRank == null) return;
    if (tp < nextRank) return ov.toast('Servono ' + nextRank + ' PA: ne hai ' + tp + '.');
    if (remote) {
      // il Master sale di Rank dalla scheda del giocatore: la scena la vede il giocatore
      const name = s.name || s.species;
      return ov.confirm(name + ' sale a ' + RANKS[s.rank + 1] + '?', 'Costa ' + nextRank + ' PA. La scena la vede ' + remote.player + ' sul suo dispositivo.', 'Sali di Rank', () => {
        upd((x) => {
          const from = x.rank;
          x.tp = Math.max(0, (x.tp || 0) - nextRank);
          x.rank = Math.min(RANKS.length - 1, x.rank + 1);
          x.rankDone = { from, cost: nextRank, left: x.tp };
        });
        ov.toast(name + ' sale di Rank: la scena la vede ' + remote.player);
      });
    }
    setRankUp({ from: RANKS[s.rank], to: RANKS[s.rank + 1], cost: nextRank, fromI: s.rank, tp });
  };
  const cancelReq = () => {
    upd((x) => void cancelEvo(x));
    ov.toast('Richiesta annullata: i PA sono tornati.');
  };
  const approveReq = () => {
    if (!s.evoReq) return;
    // il Master fa partire l'evoluzione: la scena la vede il giocatore sul suo dispositivo (EvoWatcher), non il Master
    const to = P[s.evoReq.pi]?.n ?? '?';
    const who = remote?.player || 'il giocatore';
    ov.confirm('Far evolvere ' + (s.name || s.species) + ' in ' + to + '?', 'La scena dell’evoluzione la vede ' + who + ' sul suo dispositivo.', 'Evolvi', () => {
      upd((x) => void approveEvo(x));
      ov.toast((s.name || s.species) + ' si evolve in ' + to + ': la scena la vede ' + who);
    });
  };
  const ui = (
    <>
      <BottomSheet visible={evoOpen} onClose={() => setEvoOpen(false)} title={'Evolvi ' + s.name}>
        <Muted style={{ fontSize: 15, marginBottom: 12 }}>
          {(gated ? 'Scegli in cosa evolvere: ' + (ev.cost ? 'spendi ' + ev.cost + ' PA e ' : '') + 'la richiesta va al Master, il Pokémon cambia quando preme «Evolvi». ' : ev.cost ? 'Verranno spesi ' + ev.cost + ' PA. ' : '') +
            'Attributi, mosse e skill restano come sono. Cambiano specie, tipi e PS base; statistiche base e massimi salgono a quelli della nuova specie, il Rank sale se la nuova specie lo richiede e l’abilità cambia solo se la nuova specie non ce l’ha.' +
            (gift != null
              ? teamFull
                ? ' La squadra è piena: ' + P[gift].n + ' non arriverà.'
                : ' C\'è un posto libero in squadra: arriva anche ' + P[gift].n + '!'
              : '')}
        </Muted>
        <View style={st.evoCh}>
          {opts.map((k) => (
            <Pressable key={k} onPress={() => evolve(k)} style={({ pressed }) => [st.evoO, { backgroundColor: pressed ? c.line : c.soft }]}>
              <Image source={SPRITES[k]} style={{ width: 72, height: 72 }} contentFit="contain" />
              <Text style={[st.evoN, { color: c.ink }]}>{P[k].n}</Text>
              {P[k].f ? <Text style={[st.evoF, { color: c.muted }]}>{P[k].f}</Text> : null}
            </Pressable>
          ))}
        </View>
        <Btn label="Annulla" onPress={() => setEvoOpen(false)} style={{ marginTop: 12 }} />
      </BottomSheet>
      <EvoAnim
        visible={!!scene}
        fromName={scene?.from || ''}
        toName={scene?.to || ''}
        fromIdx={scene?.fi}
        toIdx={scene?.pi}
        cost={scene?.cost}
        newMoves={scene?.moves}
        newEntry={scene?.isNew}
        onEvolve={() => {
          if (!scene) return;
          upd((x) => {
            // il Master conferma una richiesta del giocatore: i PA li ha già spesi lui
            if (x.evoReq) return void approveEvo(x);
            if (ev.cost) x.tp = Math.max(0, (x.tp || 0) - ev.cost);
            evolveSheet(x, scene.pi);
          });
          // Nincada: con un posto libero in squadra arriva anche Shedinja
          if (gift != null && !teamFull && !remote) {
            insertSheetAfter(s.id, newSheet(P[gift], teamCount(sheets)));
            ov.toast(P[gift].n + ' si è unito alla squadra!');
          }
        }}
        onClose={() => setScene(null)}
      />
      <TrainAnim
        visible={!!rankUp}
        name={s.name || s.species}
        idx={si}
        from={rankUp?.fromI ?? s.rank}
        cost={rankUp?.cost ?? 0}
        left={Math.max(0, (rankUp?.tp ?? tp) - (rankUp?.cost ?? 0))}
        onStats={
          opt.onStats
            ? () => {
                setRankUp(null);
                opt.onStats?.();
              }
            : undefined
        }
        onRankUp={() =>
          rankUp &&
          upd((x) => {
            x.tp = Math.max(0, (x.tp || 0) - rankUp.cost);
            x.rank = Math.min(RANKS.length - 1, x.rank + 1);
          })
        }
        onClose={() => setRankUp(null)}
      />
    </>
  );
  return { tp, ev, d, nextRank, st0, opts, gift, kidNames, lv, gated, remote, askEvolve, rankUpNow, cancelReq, approveReq, ui };
}

export default function TrainSec({ s, upd, onStats }: SecProps & { onMove?: () => void; onStats?: () => void }) {
  const c = useColors();
  const ov = useOverlay();
  const { tp, ev, d, nextRank, st0, opts, kidNames, lv, gated, remote, askEvolve, rankUpNow, cancelReq, approveReq, ui } = useTraining(s, upd, { onStats });
  return (
    <View style={{ gap: 10 }}>
      {/* S4: i punti con la barra verso il prossimo Rank */}
      <View style={[st.box, st.center, { backgroundColor: c.surface }]}>
        <Text style={[st.mono, { color: c.muted }]}>PUNTI ALLENAMENTO</Text>
        <NumInput value={tp} min={0} max={999} onChange={(v) => upd((x) => (x.tp = v))} style={[st.tpIn, { color: c.ink }]} />
        {nextRank != null ? (
          <>
            <View style={st.bar}>
              {Array.from({ length: Math.min(nextRank, 30) }, (_, k) => (
                <View key={k} style={[st.seg, { backgroundColor: k < Math.round((Math.min(tp, nextRank) / nextRank) * Math.min(nextRank, 30)) ? '#FFB800' : c.dark ? '#2A3A45' : '#D5E2E8' }]} />
              ))}
            </View>
            <Text style={[st.tpS, { color: c.muted }]}>{tp >= nextRank ? 'Abbastanza PA per salire a ' + RANKS[s.rank + 1] : 'Ancora ' + (nextRank - tp) + ' PA per salire a ' + RANKS[s.rank + 1]}</Text>
          </>
        ) : (
          <Text style={[st.tpS, { color: c.muted }]}>Rank massimo raggiunto</Text>
        )}
        <View style={st.tpBtns}>
          {([['+1', 1], ['+5', 5], ['−1', -1]] as [string, number][]).map(([l, d]) => (
            <Pressable key={l} onPress={() => upd((x) => (x.tp = clamp((x.tp || 0) + d, 0, 999)))} style={({ pressed }) => [st.tpB, { backgroundColor: c.dark ? '#22323D' : '#E3EDF2', transform: [{ scale: pressed ? 0.94 : 1 }] }]} accessibilityRole="button" accessibilityLabel={(d > 0 ? 'Aggiungi ' : 'Togli ') + Math.abs(d) + ' PA'}>
              <Text style={[st.tpBT, { color: c.ink }]}>{l}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[st.box, { backgroundColor: c.surface, paddingHorizontal: 12 }]}>
        <Text style={[st.mono, { color: c.muted, marginHorizontal: 4, marginBottom: 10 }]}>PERCORSO DEI RANK</Text>
        <View style={st.pathRow}>
          {RANKS.slice(0, Math.max(5, s.rank + 2)).map((r, i) => {
            const done = i < s.rank;
            const now = i === s.rank;
            const next = i === s.rank + 1;
            return (
              <View key={r} style={st.pathStep} accessibilityLabel={r + (done ? ', fatto' : now ? ', attuale' : '')}>
                <View style={[st.pathDot, { borderColor: done || now || next ? TEAL : c.line, backgroundColor: done || now ? TEAL : c.surface }]}>
                  {done ? <Text style={st.pathTick}>✓</Text> : null}
                </View>
                <Text style={[st.pathT, { color: now ? c.ink : c.muted }]} numberOfLines={1}>
                  {r.toUpperCase()}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* S7: salire di Rank da solo */}
      {nextRank != null ? (
        <View style={[st.box, { backgroundColor: c.surface, gap: 10 }]}>
          <Text style={[st.monoB, { color: c.muted }]}>SALIRE DI RANK · DA SOLO</Text>
          <View>
            <Text style={[st.cardB, { color: c.ink }]}>{RANKS[s.rank] + ' → ' + RANKS[s.rank + 1]}</Text>
            <Text style={[st.cardS, { color: c.muted }]}>{'Costa ' + nextRank + ' PA. Spendi e sali subito, senza conferma.'}</Text>
          </View>
          <View style={[st.prog, { backgroundColor: c.bg }]}>
            <View style={{ height: '100%', width: Math.min(100, (tp / nextRank) * 100) + '%', backgroundColor: '#F2C81E', borderRadius: 4 }} />
          </View>
          <Pressable
            onPress={rankUpNow}
            style={({ pressed }) => [st.big, { backgroundColor: tp >= nextRank ? '#F2C81E' : c.dark ? '#22323D' : '#E3EDF2', transform: [{ scale: pressed ? 0.97 : 1 }] }]}
            accessibilityRole="button"
          >
            <Text style={[st.bigT, { color: tp >= nextRank ? '#13202A' : c.muted }]}>{'Sali a ' + RANKS[s.rank + 1] + ' · −' + nextRank + ' PA'}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* S7: evoluzione */}
      {ev.kids.length ? (
        <View style={[st.box, { backgroundColor: c.surface, gap: 10 }]}>
          <Text style={[st.monoB, { color: c.muted }]}>EVOLUZIONE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {opts[0] != null ? <Image source={SPRITES[opts[0]]} style={{ width: 52, height: 52 }} contentFit="contain" /> : null}
            <View style={{ flex: 1 }}>
              <Text style={[st.cardB, { color: c.ink }]}>{(s.name || s.species) + ' → ' + kidNames}</Text>
              <Text style={[st.cardS, { color: c.muted }]}>
                {ev.cost ? 'Costa ' + ev.cost + ' PA. Cambia specie, PS e limiti degli attributi.' : ev.method ? 'Si evolve con: ' + ev.method + '.' : 'Metodo speciale: decide il Master.'}
              </Text>
            </View>
          </View>
          {s.evoReq ? (
            remote ? (
              <>
                <View style={[st.wait, { backgroundColor: c.soft }]}>
                  <Text style={[st.cardS, { color: c.ink }]}>{remote.player + ' ha speso ' + s.evoReq.cost + ' PA e chiede di evolvere in ' + (P[s.evoReq.pi]?.n ?? '?') + '.'}</Text>
                </View>
                <Pressable
                  onPress={approveReq}
                  style={({ pressed }) => [st.big, { backgroundColor: '#D8402B', transform: [{ scale: pressed ? 0.97 : 1 }] }]}
                  accessibilityRole="button"
                >
                  <Text style={[st.bigT, { color: '#FFFFFF' }]}>{'Evolvi in ' + (P[s.evoReq.pi]?.n ?? '?')}</Text>
                </Pressable>
              </>
            ) : (
              <View style={[st.wait, { backgroundColor: c.soft, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[st.cardB, { color: c.ink }]}>{'In attesa del Master · ' + (P[s.evoReq.pi]?.n ?? '')}</Text>
                  <Text style={[st.cardS, { color: c.muted }]}>{'Hai speso ' + s.evoReq.cost + ' PA. Il Pokémon cambia quando il Master preme «Evolvi».'}</Text>
                </View>
                <Pressable
                  onPress={cancelReq}
                  style={[st.cancel, { borderColor: c.line }]}
                  accessibilityRole="button"
                >
                  <Text style={[st.cardB, { color: c.ink }]}>Annulla</Text>
                </Pressable>
              </View>
            )
          ) : (
            <Pressable onPress={askEvolve} style={({ pressed }) => [st.big, { backgroundColor: '#D8402B', transform: [{ scale: pressed ? 0.97 : 1 }] }]} accessibilityRole="button">
              <Text style={[st.bigT, { color: '#FFFFFF' }]}>{gated ? (ev.cost ? 'Chiedi al Master · −' + ev.cost + ' PA' : 'Chiedi al Master') : ev.cost ? 'Attiva l’evoluzione · −' + ev.cost + ' PA' : 'Attiva l’evoluzione'}</Text>
            </Pressable>
          )}
        </View>
      ) : null}

      {/* S7: togli PA a mano */}
      <Spend tp={tp} onSpend={(n, why) => {
        upd((x) => (x.tp = Math.max(0, (x.tp || 0) - n)));
        ov.toast('Tolti ' + n + ' PA' + (why ? ': ' + why : '') + '.');
      }} />

      <Card title="Linea evolutiva" right={<Pill text={ev.kids.length ? 'Può evolversi' : lv.length > 1 ? 'Stadio finale' : 'Non si evolve'} />}>
        {lv.length <= 1 && !ev.kids.length ? <Muted>{(s.species || 'Questo Pokémon') + ' non si evolve.'}</Muted> : <EvoLine levels={lv} current={d} />}
      </Card>

      <Card>
        <View style={[st.legend, { backgroundColor: c.soft }]}>
        <Expand trail title="Leggenda: usi dei punti allenamento">
          <Text style={[st.h3, { color: c.ink }]}>Salire di Rank</Text>
          <Table rows={RANKS.slice(0, -1).map((r, i) => [r + ' → ' + RANKS[i + 1], RANKUP[i] + ' PA'])} hl={s.rank} />
          <Text style={[st.h3, { color: c.ink }]}>Evolversi</Text>
          <Table rows={['Fast', 'Medium', 'Slow'].map((k) => ['Evoluzione ' + EVO_IT[k].toLowerCase(), EVO_TP[k] + ' PA'])} hl={['Fast', 'Medium', 'Slow'].indexOf(ev.time)} />
          <Muted>Alcune specie si evolvono con un oggetto o un metodo speciale invece che con i punti.</Muted>
          <Text style={[st.h3, { color: c.ink }]}>Imparare nuove mosse</Text>
          <Muted>Gratis finché hai posto (massimo Percezione + 3 mosse). Se sei al massimo devi dimenticarne una e spendere:</Muted>
          <Table head={['', 'Rank attuale', 'Rank prec.']} rows={[['Stadio iniziale', '2 PA', '1 PA'], ['Stadio intermedio', '4 PA', '2 PA'], ['Stadio finale', '6 PA', '3 PA']]} hl={st0 - 1} />
          <Text style={[st.h3, { color: c.ink }]}>Ricordare o imparare mosse della pre-evoluzione</Text>
          <Table rows={[['Stadio intermedio', '5 PA'], ['Stadio finale', '10 PA']]} hl={st0 - 2} />
          <Text style={[st.h3, { color: c.ink }]}>MT / DT</Text>
          <Table rows={[['Tutti i Pokémon', '5 PA']]} />
          <Text style={[st.h3, { color: c.ink }]}>Superare i Limiti</Text>
          <Muted>
            Impara una mossa di un Rank superiore. Serve Felicità + Lealtà almeno 7 (ora {(s.happiness || 0) + (s.loyalty || 0)}). Una sola mossa alla volta.
          </Muted>
          <Table rows={[['Stadio iniziale', '5 PA per Rank sopra'], ['Stadio intermedio', '15 PA per Rank sopra'], ['Stadio finale', '20 PA per Rank sopra']]} hl={st0 - 1} />
          <Text style={[st.h3, { color: c.ink }]}>Riallenare</Text>
          <Muted>Ridistribuisci Attributi, Attributi sociali e Skill. Le mosse restano.</Muted>
          <Table rows={RANKS.map((r, i) => [r, RETRAIN[i] + ' PA'])} hl={s.rank} />
          <Text style={[st.h3, { color: c.ink }]}>Come si guadagnano</Text>
          <Table
            rows={[
              ['Sessione di allenamento', "PA = successi del tiro dell'Allenatore"],
              ['Battaglia vinta', '2 PA'],
              ['Battaglia persa', '1 PA'],
              ['Vinta, ma il Pokémon è svenuto o ritirato prima della fine', '1 PA'],
              ['Avversario di Rank pari / −1 / −2 o più', '+1 / +2 / +3 PA'],
              ['Più avversari insieme', '+2 PA'],
              ['Asilo Pokémon', 'fino a 6 PA al giorno'],
            ]}
          />
          <Muted>Manuale pp. 104-112. Serve partecipare almeno a un round intero della battaglia.</Muted>
        </Expand>
        </View>
      </Card>

      {ui}
    </View>
  );
}

const st = StyleSheet.create({
  wait: { borderRadius: 16, padding: 12 },
  cancel: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, justifyContent: 'center' },
  box: { borderRadius: 24, padding: 16 },
  center: { alignItems: 'center', gap: 6 },
  mono: { fontFamily: F.mono, fontSize: 10.5 },
  monoB: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  bar: { flexDirection: 'row', gap: 4, alignSelf: 'stretch', marginTop: 6 },
  seg: { flex: 1, height: 8, borderRadius: 4 },
  tpBtns: { flexDirection: 'row', gap: 8, marginTop: 6 },
  prog: { height: 8, borderRadius: 4, overflow: 'hidden' },
  big: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 14.5 },
  cardB: { fontFamily: F.bodyBold, fontSize: 15.5 },
  cardS: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 13 },
  in: { height: 46, borderRadius: 14, paddingHorizontal: 14, fontFamily: F.body, fontSize: 14.5 },
  rb: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  rbT: { fontFamily: F.bodyBold, fontSize: 22 },
  cost2: { flex: 1, textAlign: 'center', fontFamily: F.displayBold, fontSize: 30 },
  note: { fontFamily: F.body, fontSize: 11.5, lineHeight: 16 },
  path: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 1, marginTop: 14, marginBottom: 6 },
  pathRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  pathStep: { flex: 1, alignItems: 'center', gap: 4 },
  pathDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pathTick: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  pathNow: { width: 8, height: 8, borderRadius: 4 },
  pathT: { fontFamily: F.mono, fontSize: 9 },
  evoF: { fontFamily: F.body, fontSize: 12, marginTop: -2 },
  legend: { borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12 },
  tpRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 22, padding: 14 },
  tpB: { height: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tpW: { width: 52 },
  tpBT: { fontFamily: F.bodyBold, fontSize: 14 },
  tpV: { flex: 1, alignItems: 'center' },
  tpIn: { width: 120, paddingVertical: 0, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false, fontFamily: F.displayBold, fontSize: 48, lineHeight: 52, height: 52, backgroundColor: 'transparent' },
  tpS: { fontFamily: F.body, fontSize: 13 },
  goal: { borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14, gap: 12, marginTop: 14, flexDirection: 'row', alignItems: 'center' },
  goalR: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  goalS: { fontFamily: F.body, fontSize: 12, lineHeight: 16 },
  cost: { height: 30, borderRadius: 15, paddingHorizontal: 12, justifyContent: 'center' },
  goalH: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  goalL: { fontFamily: F.bodyBold, fontSize: 14, flex: 1 },
  goalN: { fontFamily: F.bodyBold, fontSize: 13 },
  h3: { fontFamily: F.display, fontSize: 16, marginTop: 16, marginBottom: 6 },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8, paddingHorizontal: 6, gap: 8 },
  th: { flex: 1.2, fontSize: 15 },
  td: { flex: 1, fontSize: 15, textAlign: 'right' },
  evoCh: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  evoO: { width: 130, alignItems: 'center', borderRadius: 16, padding: 10 },
  evoN: { fontFamily: F.bodyBold, fontSize: 15, marginTop: 4 },
});
