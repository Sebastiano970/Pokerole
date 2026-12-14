// PC · giocatore · Squadra (bozza PCG1): squadra a sinistra, scheda larga al centro, allenamento e note a destra.
// La scheda completa (modifiche, tiri, mosse nuove) resta quella del telefono: si apre sopra con «Scheda completa».
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView } from '../../../ui/scroll';
import { useBattle, useColors, useMySheets, useSettings, useSheetActions, useTrainer } from '../../../state/store';
import { BattleCard } from '../../sheet/BattleCard';
import { newSession, type Session } from '../../sheet/common';
import { useNav } from '../../../state/nav';
import { useShell } from '../../shell/ShellCtx';
import { Image } from '../../../ui/Img';
import { ART, ITEM_IMG, SPRITES } from '../../../data/images';
import { A, aIdx, ITEM_BY, M, mIdx, NATURES, P as DEX, spByKey } from '../../../core/db';
import { abEffect, abName, mvName } from '../../../core/i18n';
import { ATTRS, CONDS, RANKS, TYPE_IT, catName, typeColor } from '../../../core/constants';
import { AttrLegend, AttrPips, attrNote } from '../../../ui/AttrPips';
import { attrCap, clamp, clash, defense, evasion, hpMax, initiative, spDefense, wpMax } from '../../../core/rules';
import { movePools } from '../../../core/rolls';
import type { Sheet } from '../../../core/types';
import { mix, F } from '../../../ui/theme';
import { useTraining } from '../../sheet/TrainSec';
import { ColHead, GAP, Lab, P, PcCard, pc, TutTarget } from './pcTheme';
import { artOf, thumbOf } from '../../../ui/shiny';

const hpCol = (v: number, max: number) => (max && v / max <= 0.25 ? P.red : max && v / max <= 0.5 ? P.yellow : P.green);
const condText = (s: Sheet) => CONDS.filter(([k]) => s.cond?.[k]).map(([, n]) => n.toUpperCase());

function TeamRow({ s, on, onPress }: { s: Sheet; on: boolean; onPress: () => void }) {
  const c = useColors();
  const si = spByKey[s.sk];
  const max = hpMax(s);
  const line = [RANKS[s.rank]?.toUpperCase(), 'PS ' + s.hp + '/' + max, ...condText(s)].join(' · ');
  return (
    <Pressable onPress={onPress} style={[st.row, { backgroundColor: on ? P.ink : c.surface }]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={(s.name || s.species) + ', ' + line}>
      <Image source={thumbOf(si, s.sh)} style={st.rowImg} contentFit="contain" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.rowN, { color: on ? '#FFFFFF' : c.ink }]} numberOfLines={1}>
          {s.name || s.species}
        </Text>
        <View style={st.hpBar}>
          <View style={{ height: '100%', width: (max ? clamp(s.hp / max, 0, 1) * 100 : 0) + '%', backgroundColor: hpCol(s.hp, max) }} />
        </View>
        <Text style={[st.rowS, { color: on ? '#FFFFFF' : c.ink }]} numberOfLines={1}>
          {line}
        </Text>
      </View>
    </Pressable>
  );
}

function Step({ label, value, onStep }: { label: string; value: string; onStep: (d: number) => void }) {
  const c = useColors();
  return (
    <View style={[st.step, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Text style={[pc.mono, { color: c.muted, fontSize: 9.5 }]}>{label}</Text>
      <Pressable onPress={() => onStep(-1)} style={[st.stepB, { backgroundColor: c.bg }]} accessibilityRole="button" accessibilityLabel={'Togli 1 ' + label}>
        <Text style={[st.stepBT, { color: c.ink }]}>−</Text>
      </Pressable>
      <Text style={[st.stepV, { color: c.ink }]}>{value}</Text>
      <Pressable onPress={() => onStep(1)} style={[st.stepB, { backgroundColor: c.bg }]} accessibilityRole="button" accessibilityLabel={'Aggiungi 1 ' + label}>
        <Text style={[st.stepBT, { color: c.ink }]}>+</Text>
      </Pressable>
    </View>
  );
}

function Center({ s }: { s: Sheet }) {
  const c = useColors();
  const { lang } = useSettings();
  const nav = useNav();
  const sh = useShell();
  const { updateSheet } = useSheetActions();
  const upd = (fn: (x: Sheet) => void) => updateSheet(s.id, fn);
  // dadi già calcolati con il campo di battaglia (meteo, abilità, statistiche alzate/abbassate…), come sul telefono
  const ctx = useBattle().ctxFor(s.id);
  const [ss, setSS] = useState<Session>(newSession);
  const si = spByKey[s.sk];
  const sp = si != null ? DEX[si] : null;
  const tc = typeColor(s.types[0]);
  const nat = NATURES.find((n) => n.id === s.nature);
  const ab = aIdx[s.ability] != null ? A[aIdx[s.ability]] : null;
  const head = ['N. ' + String(sp?.d ?? 0).padStart(4, '0'), RANKS[s.rank]?.toUpperCase(), nat?.it.toUpperCase()].filter(Boolean).join(' · ');
  const tiles: [number, string][] = [
    [initiative(s), 'INIZIATIVA'],
    [defense(s), 'DIFESA'],
    [spDefense(s), 'DIF. SPEC.'],
    [evasion(s), 'EVASIONE'],
    [clash(s), 'CONTRASTO'],
    [s.skills.alert || 0, 'ALLERTA'],
  ];
  return (
    <View style={[st.center, { backgroundColor: c.surface }]}>
      <LinearGradient colors={[mix(tc, c.surface, 0.73), c.surface]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.7 }} style={st.hero}>
        <Image source={artOf(si, s.sh)} style={st.art} contentFit="contain" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[pc.mono, { color: c.muted }]}>{head}</Text>
          <Text style={[st.name, { color: c.ink }]} numberOfLines={1}>
            {s.name || s.species}
          </Text>
          <View style={st.chips}>
            {s.types.map((t) => (
              <View key={t} style={[st.type, { backgroundColor: typeColor(t) }]}>
                <Text style={st.typeT}>{TYPE_IT[t] || t}</Text>
              </View>
            ))}
            {condText(s).map((n) => (
              <View key={n} style={st.cond}>
                <Text style={st.condT}>{n}</Text>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 12 }}>
            <Step label="PS" value={s.hp + '/' + hpMax(s)} onStep={(d) => upd((x) => (x.hp = clamp(x.hp + d, 0, hpMax(x))))} />
            <Step label="VOLONTÀ" value={s.wp + '/' + wpMax(s)} onStep={(d) => upd((x) => (x.wp = clamp(x.wp + d, 0, wpMax(x))))} />
          </View>
        </View>
        <Pressable onPress={() => nav.push({ name: 'sheet', id: s.id, sec: 'main' }, 'fade')} style={[st.full, { backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel="Apri la scheda completa per modificarla">
          <Text style={[st.fullT, { color: c.ink }]}>Scheda completa ›</Text>
        </Pressable>
      </LinearGradient>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={st.grid}>
        <View style={st.half}>
          <Lab>ATTRIBUTI</Lab>
          <AttrLegend col={tc} />
          {ATTRS.map(([k, label]) => {
            const a = s.attrs[k];
            const cap = attrCap(s, k);
            const b = Math.max(1, s.base?.[k] ?? 1);
            return (
              <View key={k} style={st.attr}>
                <Text style={[st.attrN, { color: c.ink }]}>{label}</Text>
                <AttrPips base={b} v={a.v} cap={cap} col={tc} sz={14} label={label} />
                <Text style={[st.attrV, { color: c.muted }]} numberOfLines={1}>{attrNote(b, a.v, cap)}</Text>
              </View>
            );
          })}
          <Lab style={{ marginTop: 6 }}>ABILITÀ E DIFESE</Lab>
          <View style={st.tiles}>
            {tiles.map(([v, l]) => (
              <View key={l} style={[st.tile, { backgroundColor: c.bg }]}>
                <Text style={[st.tileV, { color: c.ink }]}>{v}</Text>
                <Text style={[st.tileL, { color: c.muted }]}>{l}</Text>
              </View>
            ))}
          </View>
          {ab ? (
            <View style={[st.abil, { backgroundColor: c.dark ? '#2E2A1C' : '#FFF6E3' }]}>
              <Text style={[st.abilT, { color: c.ink }]}>
                <Text style={{ fontFamily: F.bodyBold }}>{abName(ab.n, lang)}</Text>
                {' · ' + abEffect(ab, lang)}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={st.half}>
          <Lab>MOSSE · SOLO CONSULTAZIONE</Lab>
          {s.moves.map((m, i) => {
            const md = mIdx[m.n] != null ? M[mIdx[m.n]] : null;
            const pools = movePools(s, m, ctx, (n) => abName(n, lang));
            const t = md?.t || s.types[0];
            const col = typeColor(t);
            return (
              <View key={i} style={[st.move, { backgroundColor: c.dark ? c.bg : P.soft, borderLeftColor: col }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[st.moveN, { color: c.ink }]} numberOfLines={1}>
                    {md ? mvName(m.n, lang) : m.n}
                  </Text>
                  <View style={[st.mType, { backgroundColor: col }]}>
                    <Text style={st.mTypeT}>{TYPE_IT[t] || t}</Text>
                  </View>
                  <Text style={[pc.mono, { color: c.muted, fontSize: 9.5 }]}>{catName(m.c).toUpperCase()}</Text>
                </View>
                <Text style={[pc.mono, { color: c.ink }]}>{'PRECISIONE ' + pools.acc.pool + ' DADI · DANNO ' + (pools.dmg ? pools.dmg.pool + ' DADI − DIF.' : '—')}</Text>
                <Text style={[pc.mono, { color: c.muted, fontSize: 9.5 }]} numberOfLines={2}>
                  {(pools.acc.parts.map(([l, v]) => l + ' ' + v).join(' + ') + (pools.dmg ? '  |  ' + pools.dmg.parts.map(([l, v]) => l + (v < 0 ? ' −' + -v : ' ' + v)).join(' + ') : '')).toUpperCase()}
                </Text>
                {pools.lowAcc || pools.accDown || pools.pain ? (
                  <Text style={[pc.mono, { color: '#C2311E', fontSize: 9.5 }]}>
                    {[pools.lowAcc ? '−' + pools.lowAcc + ' SUCC. BASSA PRECISIONE' : '', pools.accDown ? '−' + pools.accDown + ' SUCC. PRECISIONE RIDOTTA' : '', pools.pain ? 'DOLORE −' + pools.pain + ' SUCC.' : ''].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
                {md ? (
                  <Text style={[st.moveD, { color: c.dark ? c.muted : P.body }]} numberOfLines={3}>
                    {(lang === 'it' && md.ei) || md.e}
                  </Text>
                ) : null}
              </View>
            );
          })}
          <BattleCard
            s={s}
            actionsUsed={ss.actionsUsed}
            foeDef={ss.dmg.foe}
            setFoeDef={(v) => setSS((x) => ({ ...x, dmg: { ...x.dmg, foe: Math.max(0, Math.min(12, v)) } }))}
            onRoundChange={(reset) => {
              setSS((x) => ({ ...x, actionsUsed: 0, wpMode: '', msg: '', critMove: reset ? {} : x.critMove }));
              if (reset) upd((x) => (x.ignored = 0));
            }}
          />
          <Pressable onPress={() => sh.open('enc')} style={[st.hint, { backgroundColor: c.bg }]} accessibilityRole="link">
            <Text style={[st.hintT, { color: c.muted }]}>
              Qui le mosse si consultano soltanto. Si usano in lotta, da <Text style={{ fontFamily: F.bodyBold, color: c.ink }}>Incontri</Text> ›
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function Right({ s }: { s: Sheet }) {
  const c = useColors();
  const nav = useNav();
  const { lang } = useSettings();
  const tr = useTrainer();
  const { updateSheet } = useSheetActions();
  const t = useTraining(s, (fn) => updateSheet(s.id, fn), { onStats: () => nav.push({ name: 'sheet', id: s.id, sec: 'main' }, 'fade') });
  const item = s.item ? ITEM_BY[s.item] : null;
  const si = spByKey[s.sk];
  const sp = si != null ? DEX[si] : null;
  const voce = (lang === 'it' ? sp?.pd : sp?.pde) || sp?.pde || sp?.pd || '';
  const owner = tr.list.find((x) => x.id === s.owner) ?? tr.t;
  const next = t.nextRank;
  const pend = s.evoReq;
  return (
    <View style={[pc.col, { width: 330, gap: 12 }]}>
      <TutTarget id="team-pa">
      <PcCard dark style={{ gap: 10 }}>
        <Lab color="#FFD27A">PUNTI ALLENAMENTO</Lab>
        <Text style={st.tp}>{t.tp}</Text>
        <View style={st.tpBar}>
          <View style={{ height: '100%', width: (next ? Math.min(1, t.tp / next) : 1) * 100 + '%', backgroundColor: P.yellow }} />
        </View>
        {next != null ? (
          <Pressable onPress={t.rankUpNow} style={[st.big, { backgroundColor: t.tp >= next ? P.yellow : 'rgba(255,255,255,0.12)' }]} accessibilityRole="button">
            <Text style={[st.bigT, { color: t.tp >= next ? P.ink : '#9FB3BF' }]}>{'Sali a ' + RANKS[s.rank + 1] + ' · −' + next + ' PA'}</Text>
          </Pressable>
        ) : (
          <Text style={[pc.mono, { color: '#9FB3BF', textAlign: 'center' }]}>RANK MASSIMO RAGGIUNTO</Text>
        )}
        {t.ev.kids.length ? (
          pend && !t.remote ? (
            <View style={st.wait}>
              <View style={{ flex: 1 }}>
                <Text style={st.waitT}>{'In attesa del Master · ' + (DEX[pend.pi]?.n ?? '')}</Text>
                <Text style={st.waitS}>{'Hai speso ' + pend.cost + ' PA.'}</Text>
              </View>
              <Pressable onPress={t.cancelReq} style={st.waitB} accessibilityRole="button">
                <Text style={st.waitBT}>Annulla</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={t.askEvolve} style={[st.big, { backgroundColor: P.red }]} accessibilityRole="button">
              <Text style={[st.bigT, { color: '#FFFFFF' }]}>{(t.gated ? 'Chiedi al Master' : 'Attiva l’evoluzione') + (t.ev.cost ? ' · −' + t.ev.cost + ' PA' : '')}</Text>
            </Pressable>
          )
        ) : null}
        <Pressable onPress={() => nav.push({ name: 'sheet', id: s.id, sec: 'dice' }, 'fade')} accessibilityRole="link">
          <Text style={[pc.mono, { color: '#9FB3BF', textAlign: 'center' }]}>TOGLI PA A MANO · LINEA EVOLUTIVA ›</Text>
        </Pressable>
      </PcCard>
      </TutTarget>
      <PcCard>
        <Lab>STRUMENTO TENUTO</Lab>
        <Pressable onPress={() => nav.push({ name: 'sheet', id: s.id, sec: 'main' }, 'fade')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="button" accessibilityLabel={item ? 'Strumento tenuto: ' + item.it : 'Nessuno strumento: aprilo nella scheda completa'}>
          <View style={[st.itemBox, { backgroundColor: c.dark ? c.bg : '#FFF1E0' }]}>{item && ITEM_IMG[item.id] ? <Image source={ITEM_IMG[item.id]} style={{ width: 30, height: 30 }} contentFit="contain" /> : null}</View>
          <View style={{ flex: 1 }}>
            <Text style={[st.itemN, { color: c.ink }]}>{item ? item.it : 'Nessuno strumento'}</Text>
            <Text style={[st.itemS, { color: c.muted }]} numberOfLines={2}>
              {item ? item.fx : 'Si sceglie dalla scheda completa.'}
            </Text>
          </View>
        </Pressable>
      </PcCard>
      <PcCard style={{ flex: 1 }}>
        <Lab>VOCE DEL POKÉDEX</Lab>
        <Text style={[st.voce, { color: c.dark ? c.ink : P.body }]}>{voce || 'Nessuna voce per questa specie.'}</Text>
        <Lab style={{ marginTop: 6 }}>ALLENATORE</Lab>
        <Text style={[st.itemS, { color: c.ink, fontSize: 13 }]}>{owner.name || 'Allenatore'}</Text>
        {s.notes ? (
          <>
            <Lab style={{ marginTop: 6 }}>NOTE</Lab>
            <Text style={[st.itemS, { color: c.ink, fontSize: 13 }]}>{s.notes}</Text>
          </>
        ) : null}
      </PcCard>
      {t.ui}
    </View>
  );
}

export function PcTeam() {
  const c = useColors();
  const sh = useShell();
  const mine = useMySheets();
  const team = useMemo(() => mine.filter((s) => s.team && !s.wild), [mine]);
  const [sel, setSel] = useState<string | null>(team[0]?.id ?? null);
  useEffect(() => {
    if (!team.some((s) => s.id === sel)) setSel(team[0]?.id ?? null);
  }, [team, sel]);
  const s = team.find((x) => x.id === sel) ?? null;
  return (
    <View style={pc.page}>
      <View style={[pc.col, { width: 250 }]}>
        <ColHead
          title="Squadra"
          right={
            <Pressable onPress={() => sh.open('box')} accessibilityRole="link">
              <Text style={pc.link}>BOX ›</Text>
            </Pressable>
          }
        />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
          {team.map((x) => (
            <TeamRow key={x.id} s={x} on={x.id === sel} onPress={() => setSel(x.id)} />
          ))}
          {Array.from({ length: Math.max(0, 6 - team.length) }, (_, i) => (
            <Pressable key={'f' + i} onPress={() => sh.open('box')} style={[st.row, st.free, { borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Posto libero: prendi un Pokémon dal Box">
              <View style={st.rowImg} />
              <View style={{ flex: 1, opacity: 0.45 }}>
                <Text style={[st.rowN, { color: c.ink }]}>Posto libero</Text>
                <View style={st.hpBar} />
                <Text style={[st.rowS, { color: c.ink }]}>CATTURA O PRENDI DAL BOX</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {s ? (
        <>
          <TutTarget id="team-sheet" style={{ flex: 1, minWidth: 0 }}>
            <Center s={s} />
          </TutTarget>
          <Right s={s} />
        </>
      ) : (
        <PcCard style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[st.name, { color: c.ink, fontSize: 24 }]}>Squadra vuota</Text>
          <Text style={[st.voce, { color: c.muted, textAlign: 'center' }]}>Cattura un Pokémon da Incontri o portane uno dal Box.</Text>
          <Pressable onPress={() => sh.open('box')} style={[st.big, { backgroundColor: P.ink, paddingHorizontal: 22, marginTop: 6 }]} accessibilityRole="button">
            <Text style={[st.bigT, { color: '#FFFFFF' }]}>Apri il Box</Text>
          </Pressable>
        </PcCard>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  row: { borderRadius: 18, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  free: { borderWidth: 1.5, backgroundColor: 'transparent' },
  rowImg: { width: 44, height: 44 },
  rowN: { fontFamily: F.bodyBold, fontSize: 14 },
  rowS: { fontFamily: F.mono, fontSize: 9, opacity: 0.75 },
  hpBar: { height: 5, borderRadius: 3, backgroundColor: 'rgba(127,140,150,0.25)', marginTop: 5, marginBottom: 2, overflow: 'hidden' },
  center: { flex: 1, minWidth: 0, borderRadius: 20, overflow: 'hidden' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingVertical: 16, paddingHorizontal: 20 },
  art: { width: 150, height: 150 },
  name: { fontFamily: F.display, fontSize: 32, lineHeight: 34 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  type: { height: 26, paddingHorizontal: 11, borderRadius: 13, justifyContent: 'center' },
  typeT: { fontFamily: F.bodyBold, fontSize: 12, color: '#FFFFFF' },
  cond: { height: 26, paddingHorizontal: 11, borderRadius: 13, justifyContent: 'center', backgroundColor: '#FFE3DC' },
  condT: { fontFamily: F.monoBold, fontSize: 10, color: '#C2311E' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 10, borderWidth: 1 },
  stepB: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepBT: { fontFamily: F.bodyBold, fontSize: 17 },
  stepV: { fontFamily: F.display, fontSize: 22, minWidth: 44, textAlign: 'center' },
  full: { position: 'absolute', right: 18, top: 16, height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: 'center' },
  fullT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  grid: { flexDirection: 'row', gap: GAP, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18 },
  half: { flex: 1, gap: 8, minWidth: 0 },
  attr: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  attrN: { width: 92, fontFamily: F.bodyBold, fontSize: 13 },
  attrV: { marginLeft: 'auto', fontFamily: F.mono, fontSize: 11 },
  dot: { width: 16, height: 16, borderRadius: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { width: '31.8%', borderRadius: 12, padding: 8, alignItems: 'center' },
  tileV: { fontFamily: F.display, fontSize: 20 },
  tileL: { fontFamily: F.mono, fontSize: 8.5 },
  abil: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  abilT: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18 },
  move: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, gap: 6, borderLeftWidth: 3 },
  moveN: { flex: 1, fontFamily: F.bodyBold, fontSize: 14 },
  mType: { height: 20, paddingHorizontal: 8, borderRadius: 10, justifyContent: 'center' },
  mTypeT: { fontFamily: F.bodyBold, fontSize: 10.5, color: '#FFFFFF' },
  moveD: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17.5 },
  hint: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  hintT: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18 },
  tp: { fontFamily: F.display, fontSize: 40, lineHeight: 42, color: '#FFFFFF' },
  tpBar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  big: { height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 12, backgroundColor: 'rgba(255,255,255,0.08)' },
  waitT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
  waitS: { fontFamily: F.body, fontSize: 12, color: '#9FB3BF' },
  waitB: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'center' },
  waitBT: { fontFamily: F.bodyBold, fontSize: 12, color: '#FFFFFF' },
  itemBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  itemN: { fontFamily: F.bodyBold, fontSize: 13.5 },
  itemS: { fontFamily: F.body, fontSize: 12 },
  voce: { fontFamily: F.body, fontSize: 13, lineHeight: 20 },
});
