// Pagina di un Pokémon nel Pokédex
import { useState } from 'react';
import { BIOME_BY, biomesOf, expansionOf, homeOf } from '../../core/biomes';
import { StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { Image } from '../../ui/Img';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useSettings, useSheetActions, useMySheets, useTrainer } from '../../state/store';
import { useDexKnown } from '../home/DexList';
import Svg, { Circle, Path } from 'react-native-svg';
import { CrtBox } from '../../ui/CrtBox';
import { TypeGlyph } from '../../ui/components/TypeGlyph';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { A, aIdx, DEXI, mIdx, P, pname, speciesKey } from '../../core/db';
import { EVO_IT, RANKS, STATS, TYPE_IT } from '../../core/constants';
import { evoInfoFor, newSheet, teamCount } from '../../core/rules';
import { abDesc, abEffect, abName, mvName } from '../../core/i18n';
import { ART, SPRITES } from '../../data/images';
import { FadeIn, Press, RankBall } from '../../ui/kit';
import { typePill } from '../../ui/poster';
import { IconChevron } from '../../ui/icons';
import { Capsule } from '../shell/Capsule';
import { useShellMaybe } from '../shell/ShellCtx';
import { LinearGradient } from 'expo-linear-gradient';
import { baseOf, DEX_BASE, FORMS } from '../../core/search';
import type { Pokemon } from '../../core/types';
import { F, pastel } from '../../ui/theme';
import { useArea } from '../../ui/area';
import WeaknessSheet from '../../modals/Weakness';
import { artOf, SHINY_GOLD } from '../../ui/shiny';

/** altezza e peso in metri e chili (nei dati a volte il peso è finito nella riga dell'altezza) */
function measure(p: Pokemon, u: 'm' | 'kg') {
  const all = (p.ht || '') + ' ' + (p.w || '');
  const r = u === 'm' ? /([\d.,]+)\s*m\b/ : /([\d.,]+)\s*kg/;
  const x = r.exec(all);
  return x ? x[1].replace('.', ',') + ' ' + u : '–';
}

/** pillola del tipo con il suo simbolo (bozza P2) */
function TypePill({ t }: { t: string }) {
  const [bg, fg] = typePill(t);
  return (
    <View style={[st.type, { backgroundColor: bg }]}>
      <TypeGlyph t={t} size={14} color={fg} />
      <Text style={[st.typeT, { color: fg }]}>{TYPE_IT[t] || t}</Text>
    </View>
  );
}

/** segmenti degli attributi della specie: pieni fino alla base, bordati fino al massimo */
function Segs({ base, max }: { base: number; max: number }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: Math.max(5, max) }, (_, k) => {
        const i = k + 1;
        return <View key={k} style={[st.seg, i <= base ? { backgroundColor: TEAL } : { backgroundColor: c.surface, borderWidth: i <= max ? 1.5 : 1, borderColor: i <= max ? TEAL : c.line }]} />;
      })}
    </View>
  );
}

const TEAL = '#0B6F8F';
type Tab = 'stats' | 'moves' | 'info';

export function PokeScreen({ i, mine }: { i: number; mine?: boolean }) {
  const { c, lang } = useSettings();
  const sheets = useMySheets();
  const { addSheets } = useSheetActions();
  const nav = useNav();
  const ov = useOverlay();
  const { t: tr, upd: updT } = useTrainer();
  const known = useDexKnown();
  const p = P[i];
  const [tab, setTab] = useState<Tab>('stats');
  const ri = RANKS.indexOf(p.r as (typeof RANKS)[number]);
  const ev = evoInfoFor(p);
  const t0 = p.t[0] || 'Normal';
  const [tc] = typePill(t0);
  const soft = pastel(tc, c.dark, -0.05);
  const fav = (tr.dexFav ?? []).includes(speciesKey(p));
  const toggleFav = () => updT((x) => (x.dexFav = fav ? (x.dexFav ?? []).filter((k) => k !== speciesKey(p)) : [...(x.dexFav ?? []), speciesKey(p)]));

  const create = (team: boolean) => {
    if (team && teamCount(sheets) >= 6) return ov.toast('La squadra ha già 6 Pokémon: mettilo nel Box.');
    const s = newSheet(p, team ? teamCount(sheets) : 6);
    s.team = team;
    addSheets([s]);
    ov.toast(pname(p) + (team ? ' è entrato in squadra' : ' è nel Box'));
    nav.push({ name: 'sheet', id: s.id });
  };

  const { width: AW } = useArea();
  const wide = AW >= 880;
  const ins = useSafeAreaInsets();
  const sh = useShellMaybe();
  const [defs, setDefs] = useState(false);
  const [shy, setShy] = useState(false);
  const base = baseOf(p);
  const bi = DEX_BASE.indexOf(base);
  const goDex = (k: number) => nav.replace({ name: 'poke', i: DEX_BASE[(k + DEX_BASE.length) % DEX_BASE.length].i, mine }, k < bi ? 'right' : 'left');
  const forms = FORMS[p.d];
  const KIND = (x: Pokemon) => (!x.f ? 'BASE' : /mega|gigamax|archeo|primal/i.test(x.f) ? 'MEGA E ARCHEO' : /alola|galar|hisui|paldea/i.test(x.f) ? 'FORME REGIONALI' : 'ALTRE FORME');
  const groups = (['BASE', 'MEGA E ARCHEO', 'FORME REGIONALI', 'ALTRE FORME'] as const).map((g) => [g, forms.filter((x) => KIND(x) === g)] as const).filter(([, l]) => l.length);
  const formSeen = (x: Pokemon) => !mine || known.formSeen(x);
  const nSeenForms = forms.filter(formSeen).length;
  const voce = (lang === 'it' ? p.pd : p.pde) || p.pde || p.pd || '';
  const cat = ((lang === 'it' ? p.ci : p.c) || p.c || '').toUpperCase();
  const kids = ev.kids.map((d) => DEXI[d]).filter((x) => x != null) as number[];
  const grand = kids.length ? evoInfoFor(P[kids[0]]).kids.map((d) => DEXI[d]).filter((x) => x != null)[0] : undefined;

  const head = (
    <View>
      <View style={st.artRow}>
        <Press onPress={() => goDex(bi - 1)} style={st.arrow} accessibilityLabel="Specie precedente">
          <IconChevron dir="left" size={18} color="#13202A" />
        </Press>
        <View style={st.ringBox}>
          <Svg width={210} height={210} style={StyleSheet.absoluteFill}>
            <Circle cx={105} cy={105} r={102} fill="none" stroke="#1BA6CF" strokeWidth={2} strokeDasharray="5 6" />
          </Svg>
          <LinearGradient colors={['#FFFFFF', soft]} start={{ x: 0.5, y: 0.5 }} end={{ x: 1, y: 1 }} style={st.disc}>
            <Image source={artOf(i, shy)} style={{ width: 162, height: 162 }} contentFit="contain" />
          </LinearGradient>
          <Press onPress={() => setShy((v) => !v)} style={[st.shy, { backgroundColor: shy ? SHINY_GOLD : '#FFFFFF' }]} accessibilityLabel={shy ? 'Mostra la versione normale' : 'Mostra la versione cromatica'}>
            <Text style={{ fontSize: 15, color: shy ? '#5A4300' : '#93A7B2' }}>✦</Text>
          </Press>
          <View style={st.kind}>
            {p.f ? null : <View style={st.kindDot} />}
            <Text style={st.kindT}>{forms.length > 1 ? (p.f ? KIND(p).replace(' E ARCHEO', '') : 'FORMA BASE') : 'SCANSIONE COMPLETA'}</Text>
          </View>
        </View>
        <Press onPress={() => goDex(bi + 1)} style={st.arrow} accessibilityLabel="Specie successiva">
          <IconChevron dir="right" size={18} color="#13202A" />
        </Press>
      </View>
      <View style={{ alignItems: 'center', gap: 6, marginTop: 14 }}>
        <Text style={[st.no, { color: c.muted }]}>{'N. ' + String(p.d).padStart(3, '0') + (cat ? ' · ' + cat : '')}</Text>
        <Text style={[st.name, { color: c.ink }]}>{pname(p)}</Text>
        <Press onPress={() => setDefs(true)} style={st.chips} accessibilityLabel="Tipi: tocca per debolezze e resistenze">
          {p.t.filter(Boolean).map((ty) => (
            <TypePill key={ty} t={ty} />
          ))}
        </Press>
      </View>
      <View style={st.tiles3}>
        {(
          [
            ['ALTEZZA', measure(p, 'm')],
            ['PESO', measure(p, 'kg')],
            ['RANK', p.r || '–'],
          ] as [string, string][]
        ).map(([k, v]) => (
          <View key={k} style={[st.tile, { backgroundColor: c.surface }]}>
            <Text style={[st.tileK, { color: c.muted }]}>{k}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {k === 'RANK' && ri >= 0 ? <RankBall rank={p.r} size={18} /> : null}
              <Text style={[st.tileV, { color: c.ink }]} numberOfLines={1}>
                {v}
              </Text>
            </View>
          </View>
        ))}
      </View>
      {voce ? <CrtBox tag="VOCE" text={voce} style={{ marginTop: 20 }} /> : null}
      {forms.length > 1 ? (
        <View style={[st.forms, { backgroundColor: c.surface }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={[st.formsH, { color: c.ink }]}>Forme</Text>
            <Text style={[st.no, { color: c.muted }]}>{forms.length + ' FORME' + (mine ? ' · ' + nSeenForms + ' VISTE' : '')}</Text>
          </View>
          {groups.map(([g, l]) => (
            <View key={g} style={{ gap: 6 }}>
              <Text style={[st.formsK, { color: c.muted }]}>{g}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {l.map((x) => {
                  const on = x.i === p.i;
                  const seen = formSeen(x);
                  return (
                    <Press
                      key={x.i}
                      disabled={!seen || on}
                      onPress={() => nav.replace({ name: 'poke', i: x.i, mine }, 'fade')}
                      style={[st.form, { backgroundColor: on ? soft : c.surface, borderColor: on ? c.ink : c.line, borderWidth: on ? 2 : 1.5 }]}
                      accessibilityLabel={seen ? pname(x) + (on ? ', aperta' : '') : 'Forma non vista'}
                    >
                      <Image source={SPRITES[x.i]} style={{ width: 52, height: 52 }} tintColor={seen ? undefined : '#C9D6DD'} contentFit="contain" />
                      <Text style={[st.formN, { color: c.ink }]} numberOfLines={2}>
                        {seen ? pname(x) : '???'}
                      </Text>
                      <Text style={[st.formS, { color: c.muted }]}>{seen ? x.t.filter(Boolean).map((ty) => (TYPE_IT[ty] || ty).toUpperCase()).join(' · ') : 'NON VISTA'}</Text>
                    </Press>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  const stats = (
    <View style={{ gap: 8 }}>
      <View style={[st.box, { backgroundColor: c.surface }]}>
        <View style={st.boxH}>
          <Text style={[st.mono, { color: c.muted }]}>ATTRIBUTI · BASE / MASSIMO</Text>
          <Text style={[st.mono, { color: c.muted }]}>{'PS BASE ' + (p.h ?? '–')}</Text>
        </View>
        {STATS.map(([k, label]) => {
          const o = p.s[k] || [0, 0];
          return (
            <View key={k} style={st.stRow}>
              <Text style={[st.stN, { color: c.ink }]}>{label}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Segs base={o[0]} max={o[1]} />
                <Text style={[st.stL, { color: c.muted }]}>{o[0] + '/' + o[1]}</Text>
              </View>
            </View>
          );
        })}
      </View>
      {kids.length ? (
        <Press onPress={() => nav.push({ name: 'poke', i: kids[0], mine })} style={[st.evo, { backgroundColor: c.surface }]} accessibilityLabel={'Evolve in ' + pname(P[kids[0]])}>
          <Image source={SPRITES[kids[0]]} style={{ width: 44, height: 44 }} contentFit="contain" />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[st.monoS, { color: c.muted }]}>{'EVOLVE IN' + (ev.time ? ' · TEMPO ' + EVO_IT[ev.time].toUpperCase() : ev.method ? ' · ' + ev.method.toUpperCase() : '')}</Text>
            <Text style={[st.evoN, { color: c.ink }]}>{kids.map((k) => pname(P[k])).join(' / ')}</Text>
          </View>
          {grand != null ? <Image source={SPRITES[grand]} style={{ width: 40, height: 40, opacity: 0.55 }} contentFit="contain" /> : null}
        </Press>
      ) : null}
      {biomesOf(p).length ? (
        <View style={[st.box, { backgroundColor: c.surface }]}>
          <Text style={[st.mono, { color: c.muted }]}>HABITAT</Text>
          <View style={st.biomes}>
            {homeOf(p).map((b) => (
              <View key={b} style={[st.biome, { backgroundColor: BIOME_BY[b].color }]}>
                <Text style={[st.biomeT, { color: BIOME_BY[b].ink }]}>{BIOME_BY[b].label}</Text>
              </View>
            ))}
            {expansionOf(p).map((b) => (
              <View key={b} style={[st.biome, st.biomeEx, { borderColor: BIOME_BY[b].color }]}>
                <Text style={[st.biomeT, { color: c.ink }]}>{BIOME_BY[b].label}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );

  const byR: Record<string, [string, string, string][]> = {};
  p.m.forEach((x) => (byR[x[2]] = byR[x[2]] || []).push(x));
  const moves = (
    <View style={{ gap: 12 }}>
      {[...RANKS, '?'].filter((r) => byR[r]).map((r) => (
        <View key={r} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {r !== '?' ? <RankBall rank={r} size={16} /> : null}
            <Text style={[st.monoB, { color: c.muted }]}>{r.toUpperCase()}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {byR[r].map((x) => {
              const k = mIdx[x[0]];
              return (
                <Press key={x[0]} disabled={k == null} onPress={() => k != null && nav.push({ name: 'move', i: k })} style={[st.mv, { backgroundColor: c.surface, borderColor: c.line }]}>
                  <View style={[st.mvDot, { backgroundColor: typePill(x[1])[0] }]}>
                    <TypeGlyph t={x[1]} size={10} color={typePill(x[1])[1]} />
                  </View>
                  <Text style={[st.mvT, { color: c.ink }]}>{mvName(x[0], lang)}</Text>
                </Press>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );

  const abil = (
    <View style={{ gap: 8 }}>
      {p.a.length ? (
        p.a.map((n) => {
          const k = aIdx[n];
          const a = k != null ? A[k] : null;
          const txt = a ? abEffect(a, lang) || abDesc(a, lang) || '' : '';
          return (
            <Press key={n} disabled={k == null} onPress={() => k != null && nav.push({ name: 'abil', i: k })} style={[st.box, { backgroundColor: c.surface }]}>
              <Text style={[st.evoN, { color: c.ink }]}>{abName(n, lang)}</Text>
              {a ? <Text style={[st.abT, { color: c.muted }]} numberOfLines={4}>{txt}</Text> : null}
            </Press>
          );
        })
      ) : (
        <Text style={[st.abT, { color: c.muted }]}>Abilità non indicate.</Text>
      )}
    </View>
  );

  const tabs = (
    <View style={[st.tabs, { backgroundColor: c.surface }]} accessibilityRole="tablist">
      {([['stats', 'Dati'], ['moves', 'Mosse'], ['info', 'Abilità']] as [Tab, string][]).map(([k, n]) => {
        const on = tab === k;
        return (
          <Press key={k} onPress={() => setTab(k)} style={[st.tab, on ? { backgroundColor: c.ink } : null]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[st.tabT, { color: on ? c.surface : c.muted }]}>{n}</Text>
          </Press>
        );
      })}
    </View>
  );
  const body = <View style={{ marginTop: 12 }}>{tab === 'stats' ? stats : tab === 'moves' ? moves : abil}</View>;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <LinearGradient pointerEvents="none" colors={[tc, soft, c.bg]} locations={[0, 0.62, 1]} style={[st.band, { height: 330 + ins.top }]} />
      <Capsule
        title="Pokédex"
        sub={'N. ' + String(p.d).padStart(3, '0') + ' / ' + DEX_BASE.length}
        led={tc}
        bg="transparent"
        left={
          <Press onPress={nav.pop} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityLabel="Torna all’archivio">
            <IconChevron dir="left" size={18} color={c.ink} />
          </Press>
        }
        right={
          <Press onPress={toggleFav} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityLabel={fav ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'} accessibilityState={{ selected: fav }}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill={fav ? '#F2C81E' : 'none'} stroke={fav ? '#B07A12' : c.ink} strokeWidth={2} strokeLinejoin="round">
              <Path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />
            </Svg>
          </Press>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: ins.bottom + 130 + (sh?.barH ?? 0), paddingHorizontal: 16, width: '100%', maxWidth: wide ? 1100 : 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {wide ? (
          <View style={st.cols}>
            <View style={[st.col, { maxWidth: 420 }]}>{head}</View>
            <View style={st.col}>
              {tabs}
              <FadeIn key={tab} dy={16}>
                {body}
              </FadeIn>
            </View>
          </View>
        ) : (
          <>
            {head}
            <View style={{ marginTop: 16 }}>{tabs}</View>
            <FadeIn key={tab} dy={16}>
              {body}
            </FadeIn>
          </>
        )}
      </ScrollView>
      <View style={[st.foot, { paddingBottom: ins.bottom + 12 + (sh?.barH ?? 0) }]}>
        <Press onPress={() => create(true)} style={[st.big, { backgroundColor: '#D8402B', flex: 1 }]} accessibilityLabel={'Aggiungi ' + pname(p) + ' alla squadra'}>
          <Text style={[st.bigT, { color: '#FFFFFF' }]} numberOfLines={1}>
            + Aggiungi alla squadra
          </Text>
        </Press>
        <Press onPress={() => create(false)} style={[st.big, { backgroundColor: '#13202A', paddingHorizontal: 18 }]} accessibilityLabel={'Metti ' + pname(p) + ' nel Box'}>
          <Text style={[st.bigT, { color: '#FFFFFF' }]}>Nel Box</Text>
        </Press>
      </View>
      <WeaknessSheet types={p.t} visible={defs} onClose={() => setDefs(false)} />
    </View>
  );
}

const st = StyleSheet.create({
  band: { position: 'absolute', left: 0, right: 0, top: 0 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  artRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  arrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center' },
  ringBox: { width: 210, height: 210, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 184, height: 184, borderRadius: 92, alignItems: 'center', justifyContent: 'center' },
  shy: { position: 'absolute', top: 6, right: 6, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D5E2E8' },
  kind: { position: 'absolute', bottom: -4, height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#13202A', flexDirection: 'row', alignItems: 'center', gap: 6 },
  kindDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#2E9E62' },
  kindT: { fontFamily: F.monoBold, fontSize: 10, color: '#FFFFFF' },
  no: { fontFamily: F.mono, fontSize: 11 },
  name: { fontFamily: F.displayBold, fontSize: 32, lineHeight: 36 },
  chips: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  type: { height: 28, paddingLeft: 7, paddingRight: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  typeT: { fontFamily: F.bodyBold, fontSize: 13 },
  tiles3: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tile: { flex: 1, borderRadius: 18, padding: 10, gap: 3 },
  tileK: { fontFamily: F.mono, fontSize: 10 },
  tileV: { fontFamily: F.bodyBold, fontSize: 15, flexShrink: 1 },
  forms: { borderRadius: 22, paddingVertical: 14, paddingHorizontal: 14, gap: 10, marginTop: 16 },
  formsH: { fontFamily: F.display, fontSize: 18 },
  formsK: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  form: { width: 104, minHeight: 112, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 3 },
  formN: { fontFamily: F.bodyBold, fontSize: 13, textAlign: 'center', lineHeight: 16 },
  formS: { fontFamily: F.mono, fontSize: 8.5, textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22 },
  tab: { flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  tabT: { fontFamily: F.bodyBold, fontSize: 14 },
  box: { borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  boxH: { flexDirection: 'row', justifyContent: 'space-between' },
  mono: { fontFamily: F.mono, fontSize: 10.5 },
  monoS: { fontFamily: F.mono, fontSize: 10 },
  monoB: { fontFamily: F.monoBold, fontSize: 10.5 },
  stRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 30 },
  stN: { fontFamily: F.bodySemi, fontSize: 14 },
  stL: { fontFamily: F.mono, fontSize: 11, width: 30, textAlign: 'right' },
  seg: { width: 22, height: 10, borderRadius: 5 },
  evo: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 12 },
  evoN: { fontFamily: F.bodyBold, fontSize: 15 },
  mv: { height: 30, paddingLeft: 8, paddingRight: 11, borderRadius: 15, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  mvDot: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  mvT: { fontFamily: F.bodySemi, fontSize: 13 },
  abT: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
  biomes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  biome: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  biomeT: { fontFamily: F.bodyBold, fontSize: 13 },
  biomeEx: { borderWidth: 2, paddingVertical: 3, paddingHorizontal: 10 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, flexDirection: 'row', gap: 8, maxWidth: 560, alignSelf: 'center', width: '100%' },
  big: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, shadowColor: '#13202A', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  bigT: { fontFamily: F.bodyBold, fontSize: 15 },
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  col: { flex: 1, minWidth: 0 },
});
