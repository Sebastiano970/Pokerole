// Scheda completa di un Pokémon avversario (selvatico generato o Pokémon di un NPC): la vede SOLO il Master, negli
// Incontri, mentre prepara la lotta e durante la lotta. Si consulta soltanto: attributi, PS, Volontà, difese,
// iniziativa, abilità, natura, strumento, mosse con i dadi da tirare, debolezze e resistenze.
// Telefono: a tutto schermo. PC: pannello a destra.
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView } from '../../ui/scroll';
import { Image } from '../../ui/Img';
import { useSettings } from '../../state/store';
import type { Sheet } from '../../core/types';
import { ATTRS, RANKS, SKILL_KEYS, SKILL_LIMIT, SOCIAL, TYPE_COLORS, TYPE_IT } from '../../core/constants';
import { Counter } from '../trainer/TrainerParts';
import { A, aIdx, ITEM_BY, M, mIdx, NATURES } from '../../core/db';
import itemsJson from '../../data/items.json';
import { attrCap, canSwitchGender, points, clash, defense, evasion, hpMax, initiative, matchups, moveFromData, spDefense, speciesOf, wpMax } from '../../core/sheetRules';
import { useOverlay } from '../../ui/overlay';
import { movePools } from '../../core/rolls';
import { abEffect, abName, mvEffect, mvName } from '../../core/i18n';
import { artOf } from '../../ui/shiny';
import { F } from '../../ui/theme';
import { CAT } from '../sheet/moveLabels';
import { SlashCtx } from '../desk/pc/pcTheme';
import { useBackClose } from '../../state/nav';
import { useGmFight } from '../../state/fight';
import { useShellMaybe } from '../shell/ShellCtx';
import MovePicker from '../../modals/MovePicker';
import { AttrLegend, AttrPips } from '../../ui/AttrPips';

const K = 1.7;
const INK = '#13202A';
const TEAL = '#0B6F8F';
const GREEN = '#2E9E62';

function TypeChip({ t }: { t: string }) {
  const [bg, fg] = TYPE_COLORS[t] ?? ['#A8A77A', '#FFFFFF'];
  return (
    <View style={[st.type, { backgroundColor: bg }]}>
      <Text style={[st.typeT, { color: fg }]}>{(TYPE_IT[t] || t).toUpperCase()}</Text>
    </View>
  );
}

/** − valore + (modifica del Master) */
function Step({ v, onDown, onUp, label, light }: { v: number | string; onDown: () => void; onUp: () => void; label: string; light?: boolean }) {
  const b = light ? 'rgba(19,32,42,0.08)' : 'rgba(255,255,255,0.14)';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Pressable onPress={onDown} hitSlop={4} style={[st.stB, { backgroundColor: b }]} accessibilityRole="button" accessibilityLabel={label + ' meno'}>
        <Text style={st.stT}>−</Text>
      </Pressable>
      <Text style={st.stV}>{v}</Text>
      <Pressable onPress={onUp} hitSlop={4} style={[st.stB, { backgroundColor: b }]} accessibilityRole="button" accessibilityLabel={label + ' più'}>
        <Text style={st.stT}>+</Text>
      </Pressable>
    </View>
  );
}

const ITEMS = (itemsJson as unknown as { id: string; it: string; cat: string }[]).slice().sort((a, b) => a.it.localeCompare(b.it));

export function FoeSheet({ s, sh, who, onClose, onChange }: { s: Sheet; sh?: boolean; who: string; onClose: () => void; onChange?: (s: Sheet) => void }) {
  const { c, lang } = useSettings();
  const ov = useOverlay();
  const [edit, setEdit] = useState(false);
  const [mp, setMp] = useState(false);
  const ed = edit && !!onChange;
  /** modifica una copia e la passa a chi tiene il Pokémon (preparazione o lotta) */
  const up = (fn: (x: Sheet) => void) => {
    if (!onChange) return;
    const x: Sheet = JSON.parse(JSON.stringify(s));
    fn(x);
    onChange(x);
  };
  const lim = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const pc = useContext(SlashCtx) != null;
  const shl = useShellMaybe();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 300 * K, easing: Easing.bezier(0.2, 0.9, 0.3, 1), useNativeDriver: true }).start();
  }, [a]);
  useBackClose(true, onClose);
  const sp = speciesOf(s);
  const t0 = s.types[0] || 'Normal';
  const [tc] = TYPE_COLORS[t0] ?? ['#A8A77A'];
  const ab = aIdx[s.ability] != null ? A[aIdx[s.ability]] : null;
  const item = s.item ? ITEM_BY[s.item] : null;
  const nat = NATURES.find((n) => n.id === s.nature);
  const mu = matchups(s.types);
  const weak = Object.entries(mu)
    .filter(([, v]) => v > 1)
    .sort((x, y) => y[1] - x[1]);
  const res = Object.entries(mu)
    .filter(([, v]) => v < 1)
    .sort((x, y) => x[1] - y[1]);
  // punti da dare secondo il Rank (come le statistiche degli NPC e le schede normali)
  const pt = points(s);
  const sLim = SKILL_LIMIT[s.rank] ?? 5;
  const vit: [string, number | string][] = [
    ['PS', s.hp != null && s.hp < hpMax(s) ? s.hp + '/' + hpMax(s) : hpMax(s)],
    ['VOLONTÀ', s.wp != null && s.wp < wpMax(s) ? s.wp + '/' + wpMax(s) : wpMax(s)],
    ['DIFESA', defense(s)],
    ['DIF. SP.', spDefense(s)],
    ['INIZIATIVA', initiative(s) + ' + 1d6'],
    ['EVASIONE', evasion(s)],
    ['CONTRASTO', clash(s)],
  ];
  const Lab = ({ t }: { t: string }) => <Text style={[st.lab, { color: c.muted }]}>{t}</Text>;
  const mult = (v: number) => (v >= 4 ? '×4' : v >= 2 ? '×2' : v === 0 ? '×0' : v <= 0.25 ? '×¼' : '×½');
  const body = (
    <ScrollView contentContainerStyle={{ paddingBottom: 30 + (pc ? 0 : (shl?.barH ?? 0)) }}>
      <View style={st.hero}>
        <LinearGradient colors={[tc, c.dark ? '#13202A' : '#FFFFFF']} start={{ x: 0.2, y: 0 }} end={{ x: 0.5, y: 1.2 }} style={StyleSheet.absoluteFill} />
        {sp ? <Image source={artOf(sp.i, sh)} style={st.art} contentFit="contain" /> : null}
        <View style={st.heroInf}>
          <View style={st.only}>
            <Text style={st.onlyT}>SOLO MASTER</Text>
          </View>
          {ed ? (
            <TextInput
              value={s.name}
              onChangeText={(v) => up((x) => (x.name = v.slice(0, 24)))}
              placeholder={s.species}
              placeholderTextColor="rgba(255,255,255,0.6)"
              style={[st.name, st.nameIn]}
              accessibilityLabel="Nome del Pokémon"
            />
          ) : (
            <Text style={st.name} numberOfLines={2}>
              {(sh ? '✦ ' : '') + (s.name || s.species)}
              <Text style={{ fontFamily: F.body, fontSize: 18 }}>{s.gender === 'm' ? ' ♂' : s.gender === 'f' ? ' ♀' : ''}</Text>
            </Text>
          )}
          <Text style={st.sub}>{(who + ' · ' + (RANKS[s.rank] ?? '')).toUpperCase() + (s.name && s.name !== s.species ? ' · ' + s.species.toUpperCase() : '')}</Text>
          {ed ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <Pressable
                onPress={() =>
                  ov.select(
                    'Rank',
                    RANKS.slice(0, 6).map((r, i) => ({ value: i, label: r })),
                    s.rank,
                    (v) => up((x) => (x.rank = v)),
                  )
                }
                style={st.heroB}
                accessibilityRole="button"
              >
                <Text style={st.heroBT}>{'RANK · ' + (RANKS[s.rank] ?? '').toUpperCase()}</Text>
              </Pressable>
              {canSwitchGender(s) ? (
                <Pressable onPress={() => up((x) => (x.gender = x.gender === 'm' ? 'f' : 'm'))} style={st.heroB} accessibilityRole="button" accessibilityLabel="Cambia sesso">
                  <Text style={st.heroBT}>{s.gender === 'f' ? '♀ FEMMINA' : '♂ MASCHIO'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
            {s.types.filter(Boolean).map((t) => (
              <TypeChip key={t} t={t} />
            ))}
          </View>
        </View>
      </View>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {ed ? (
          // PS e Volontà: attuali e massimo (il massimo dei PS cambia i PS base; quello della Volontà un extra del Master)
          <View style={st.grid}>
            {(
              [
                [
                  'PS',
                  s.hp,
                  hpMax(s),
                  (d: number) => up((x) => (x.hp = lim(x.hp + d, 0, hpMax(x)))),
                  (d: number) =>
                    up((x) => {
                      const was = hpMax(x);
                      x.baseHP = Math.max(1, x.baseHP + d);
                      if (x.hp === was || x.hp > hpMax(x)) x.hp = hpMax(x);
                    }),
                ],
                [
                  'VOLONTÀ',
                  s.wp,
                  wpMax(s),
                  (d: number) => up((x) => (x.wp = lim(x.wp + d, 0, wpMax(x)))),
                  (d: number) =>
                    up((x) => {
                      const was = wpMax(x);
                      x.wpPlus = Math.max(-(wpMax(x) - (x.wpPlus || 0) - 1), (x.wpPlus || 0) + d);
                      if (x.wp === was || x.wp > wpMax(x)) x.wp = wpMax(x);
                    }),
                ],
              ] as [string, number, number, (d: number) => void, (d: number) => void][]
            ).map(([k, cur, max, setCur, setMax]) => (
              <View key={k} style={[st.tile, st.tileEd, { backgroundColor: c.surface }]}>
                <Text style={[st.tileK, { color: c.muted }]}>{k}</Text>
                <View style={st.edRow}>
                  <Text style={[st.edK, { color: c.muted }]}>ATTUALI</Text>
                  <Step light v={cur + '/' + max} label={k + ' attuali'} onDown={() => setCur(-1)} onUp={() => setCur(1)} />
                </View>
                <View style={st.edRow}>
                  <Text style={[st.edK, { color: c.muted }]}>MASSIMO</Text>
                  <Step light v={max} label={k + ' massimo'} onDown={() => setMax(-1)} onUp={() => setMax(1)} />
                </View>
              </View>
            ))}
          </View>
        ) : null}
        <View style={st.grid}>
          {(ed ? vit.slice(2) : vit).map(([k, v]) => (
            <View key={k} style={[st.tile, { backgroundColor: c.surface }]}>
              <Text style={[st.tileK, { color: c.muted }]}>{k}</Text>
              <Text style={[st.tileV, { color: c.ink }]}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={[st.card, { backgroundColor: c.surface }]}>
          <Lab t="ABILITÀ" />
          <Pressable
            disabled={!ed}
            onPress={() => {
              const opts = [...new Set([...(sp?.a ?? []), s.ability].filter(Boolean))];
              ov.select(
                'Abilità',
                opts.map((n) => ({ value: n, label: abName(n, lang) })),
                s.ability,
                (v) => up((x) => (x.ability = v)),
              );
            }}
          >
            <Text style={[st.b15, { color: c.ink }]}>{(abName(s.ability, lang) || '—') + (ed ? '  ▾' : '')}</Text>
          </Pressable>
          {ab ? <Text style={[st.p, { color: c.muted }]}>{abEffect(ab, lang)}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 18, marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <Lab t="NATURA" />
              <Pressable
                disabled={!ed}
                onPress={() =>
                  ov.select<string>(
                    'Natura',
                    NATURES.map((n) => ({ value: String(n.id), label: n.it })),
                    s.nature ?? null,
                    (v) => up((x) => (x.nature = v)),
                  )
                }
              >
                <Text style={[st.b14, { color: c.ink }]}>{(nat ? nat.it : '—') + (ed ? '  ▾' : '')}</Text>
              </Pressable>
            </View>
            <View style={{ flex: 1 }}>
              <Lab t="STRUMENTO" />
              <Pressable
                disabled={!ed}
                onPress={() => ov.select('Strumento', [{ value: '', label: 'Nessuno' }, ...ITEMS.map((i) => ({ value: i.id, label: i.it, sub: i.cat }))], s.item ?? '', (v) => up((x) => (x.item = v || undefined)))}
              >
                <Text style={[st.b14, { color: c.ink }]}>{(item ? item.it : 'Nessuno') + (ed ? '  ▾' : '')}</Text>
              </Pressable>
            </View>
          </View>
          {item ? <Text style={[st.p, { color: c.muted }]}>{item.fx}</Text> : null}
        </View>

        <View style={[st.card, { backgroundColor: c.surface }]}>
          <View style={st.cHead}>
            <Lab t="ATTRIBUTI" />
            <Counter c={pt.a} />
          </View>
          {/* pallini come nelle schede normali: pieni = base della specie, chiari = aggiunti, vuoti = spazio fino al massimo.
              In modifica si toccano i pallini (non si scende sotto la base). */}
          <AttrLegend col={TEAL} />
          {ATTRS.map(([k, l]) => {
            const b = Math.max(1, s.base?.[k] ?? 1);
            return (
              <View key={k} style={st.aRow}>
                <Text style={[st.aName, { color: c.ink }]}>{l}</Text>
                <AttrPips base={b} cap={attrCap(s, k)} v={s.attrs[k].v} col={TEAL} label={l} onSet={ed ? (n) => up((x) => (x.attrs[k].v = lim(x.attrs[k].v === n ? n - 1 : n, b, attrCap(x, k)))) : undefined} />
              </View>
            );
          })}
          <View style={[st.cHead, { marginTop: 10 }]}>
            <Lab t="ATTRIBUTI SOCIALI" />
            <Counter c={pt.s} />
          </View>
          {SOCIAL.map(([k, l]) => (
            <View key={k} style={st.aRow}>
              <Text style={[st.aName, { color: c.ink }]}>{l}</Text>
              <AttrPips base={s.social[k] ?? 1} cap={5} v={s.social[k] ?? 1} col={TEAL} label={l} onSet={ed ? (n) => up((x) => (x.social[k] = lim((x.social[k] ?? 1) === n ? n - 1 : n, 1, 5))) : undefined} />
            </View>
          ))}
          {/* abilità d'azione: tutte, a pallini sulla stessa riga del nome (come nelle schede normali); limite del Rank */}
          <View style={[st.cHead, { marginTop: 10 }]}>
            <Lab t="ABILITÀ D'AZIONE" />
            <Counter c={pt.k} />
          </View>
          <View style={st.grid2}>
            {SKILL_KEYS.map(([k, l]) => {
              const v = s.skills[k] || 0;
              return (
                <View key={k} style={st.sRow}>
                  <Text style={[st.sName, { color: c.ink }]} numberOfLines={1}>
                    {l}
                  </Text>
                  <AttrPips
                    sz={12}
                    base={v}
                    cap={Math.max(sLim, v)}
                    v={v}
                    col={GREEN}
                    label={l}
                    onSet={ed ? (n) => up((x) => (x.skills[k] = lim((x.skills[k] || 0) === n ? n - 1 : n, 0, Math.max(sLim, x.skills[k] || 0)))) : undefined}
                  />
                </View>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <Lab t={'MOSSE · ' + s.moves.length} />
          {s.moves.length ? null : <Text style={[st.p, { color: c.muted }]}>Nessuna mossa al suo Rank.</Text>}
          {s.moves.map((m, i) => {
            const mv = mIdx[m.n] != null ? M[mIdx[m.n]] : null;
            const p = movePools(s, m);
            const [mc] = TYPE_COLORS[m.t] ?? ['#A8A77A'];
            return (
              <View key={m.n + i} style={[st.move, { backgroundColor: c.surface, borderLeftColor: mc }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[st.b15, { color: c.ink, flex: 1 }]} numberOfLines={1}>
                    {mvName(m.n, lang)}
                  </Text>
                  <TypeChip t={m.t} />
                  {ed ? (
                    <Pressable onPress={() => up((x) => x.moves.splice(i, 1))} style={[st.rm, { backgroundColor: c.soft }]} accessibilityRole="button" accessibilityLabel={'Togli ' + mvName(m.n, lang)}>
                      <Text style={{ color: c.ink, fontSize: 16 }}>×</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={[st.mono, { color: c.muted }]}>{(CAT[m.c] + (m.c !== 'sup' ? ' · POTENZA ' + m.pw : '') + (p.stab ? ' · STAB' : '')).toUpperCase()}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={[st.pool, { backgroundColor: c.soft }]}>
                    <Text style={[st.poolK, { color: c.muted }]}>PRECISIONE</Text>
                    <Text style={[st.poolV, { color: c.ink }]}>{p.acc.pool + ' dadi'}</Text>
                    <Text style={[st.poolS, { color: c.muted }]} numberOfLines={2}>
                      {p.acc.parts.map(([l, v]) => l + ' ' + v).join(' + ') + (p.lowAcc ? ' · −' + p.lowAcc + ' successi' : '')}
                    </Text>
                  </View>
                  {p.dmg ? (
                    <View style={[st.pool, { backgroundColor: c.soft }]}>
                      <Text style={[st.poolK, { color: c.muted }]}>DANNO</Text>
                      <Text style={[st.poolV, { color: c.ink }]}>{p.dmg.pool + ' dadi'}</Text>
                      <Text style={[st.poolS, { color: c.muted }]} numberOfLines={2}>
                        {p.dmg.parts.map(([l, v]) => l + ' ' + v).join(' + ')}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {mv ? <Text style={[st.p, { color: c.muted }]}>{mvEffect(mv, lang) || m.ex || ''}</Text> : m.ex ? <Text style={[st.p, { color: c.muted }]}>{m.ex}</Text> : null}
              </View>
            );
          })}
        </View>

        {ed ? (
          <Pressable
            // tutte le mosse che vuoi: della specie o dall'intero Movedex, con la ricerca
            onPress={() => setMp(true)}
            style={[st.add, { borderColor: c.line }]}
            accessibilityRole="button"
          >
            <Text style={[st.b14, { color: c.ink }]}>+ Aggiungi una mossa</Text>
          </Pressable>
        ) : null}
        <View style={[st.card, { backgroundColor: c.surface }]}>
          <Lab t="DEBOLE A" />
          <View style={st.wrap}>
            {weak.length ? (
              weak.map(([t, v]) => (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <TypeChip t={t} />
                  <Text style={[st.mono, { color: '#C2311E' }]}>{mult(v)}</Text>
                </View>
              ))
            ) : (
              <Text style={[st.p, { color: c.muted }]}>Nessuna debolezza.</Text>
            )}
          </View>
          <Lab t="RESISTE A" />
          <View style={st.wrap}>
            {res.length ? (
              res.map(([t, v]) => (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <TypeChip t={t} />
                  <Text style={[st.mono, { color: '#1E7A47' }]}>{mult(v)}</Text>
                </View>
              ))
            ) : (
              <Text style={[st.p, { color: c.muted }]}>Nessuna resistenza.</Text>
            )}
          </View>
        </View>
        <MovePicker
          s={s}
          visible={mp}
          onClose={() => setMp(false)}
          onAdd={(k) => {
            if (s.moves.some((m) => m.n === M[k].n)) return;
            up((x) => x.moves.push(moveFromData(k)));
          }}
        />
        <Text style={[st.note, { color: c.muted }]}>I giocatori non vedono questa scheda: in lotta sanno solo quale Pokémon è, e i tipi se l’hanno già visto.</Text>
      </View>
    </ScrollView>
  );
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,18,24,0.45)', opacity: a }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Chiudi la scheda" />
      </Animated.View>
      <Animated.View
        style={[
          pc ? st.panel : StyleSheet.absoluteFill,
          {
            backgroundColor: c.bg,
            opacity: a,
            transform: [pc ? { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) } : { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
          },
        ]}
      >
        {body}
        <Pressable onPress={onClose} style={[st.x, { backgroundColor: 'rgba(19,32,42,0.55)' }]} accessibilityRole="button" accessibilityLabel="Chiudi la scheda">
          <Text style={st.xT}>×</Text>
        </Pressable>
        {onChange ? (
          <Pressable
            onPress={() => setEdit((x) => !x)}
            style={[st.editB, { backgroundColor: edit ? '#F2C81E' : 'rgba(19,32,42,0.55)' }]}
            accessibilityRole="button"
            accessibilityState={{ selected: edit }}
            accessibilityLabel={edit ? 'Fine modifiche' : 'Modifica la scheda'}
          >
            <Text style={[st.editT, { color: edit ? INK : '#FFFFFF' }]}>{edit ? 'Fatto' : 'Modifica'}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 470,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  hero: { height: 260, overflow: 'hidden', marginBottom: 14 },
  art: { position: 'absolute', right: -10, top: 18, width: 210, height: 210 },
  heroInf: { position: 'absolute', left: 18, top: 60, right: 170, gap: 2 },
  only: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: INK, marginBottom: 8 },
  onlyT: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 1, color: '#F2C81E' },
  name: { fontFamily: F.display, fontSize: 28, color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.25)', textShadowRadius: 6 },
  sub: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 0.8, color: 'rgba(255,255,255,0.92)' },
  type: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  typeT: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, minWidth: 96, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  tileEd: { minWidth: 150, gap: 6 },
  edRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  edK: { fontFamily: F.monoBold, fontSize: 8.5, letterSpacing: 0.6 },
  tileK: { fontFamily: F.monoBold, fontSize: 9, letterSpacing: 0.8 },
  tileV: { fontFamily: F.display, fontSize: 20, marginTop: 2 },
  card: { borderRadius: 20, padding: 14, gap: 6 },
  lab: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1 },
  b15: { fontFamily: F.bodyBold, fontSize: 15 },
  b14: { fontFamily: F.bodyBold, fontSize: 14 },
  p: { fontFamily: F.body, fontSize: 13, lineHeight: 19 },
  row5: { flexDirection: 'row', gap: 6 },
  cHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 2 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  sRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28, width: '46%', flexGrow: 1, gap: 6 },
  sName: { fontFamily: F.body, fontSize: 13.5, flexShrink: 1 },
  aRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  aName: { fontFamily: F.body, fontSize: 14 },
  attr: { flex: 1, borderRadius: 12, paddingVertical: 7, alignItems: 'center' },
  attrK: { fontFamily: F.bodyBold, fontSize: 10.5 },
  attrV: { fontFamily: F.display, fontSize: 18 },
  attrL: { fontFamily: F.body, fontSize: 11 },
  move: { borderRadius: 18, padding: 12, gap: 6, borderLeftWidth: 5 },
  mono: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.6 },
  pool: { flex: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 },
  poolK: { fontFamily: F.monoBold, fontSize: 9, letterSpacing: 0.8 },
  poolV: { fontFamily: F.display, fontSize: 17 },
  poolS: { fontFamily: F.body, fontSize: 11, lineHeight: 15 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  note: { fontFamily: F.body, fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 10 },
  editB: { position: 'absolute', top: 14, right: 60, height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' },
  editT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  nameIn: { padding: 0, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.5)' },
  heroB: { height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: 'rgba(19,32,42,0.45)', justifyContent: 'center' },
  heroBT: { fontFamily: F.monoBold, fontSize: 10, color: '#FFFFFF', letterSpacing: 0.6 },
  stB: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stT: { fontFamily: F.bodyBold, fontSize: 15, color: '#3A4A55' },
  stV: { fontFamily: F.display, fontSize: 14, minWidth: 22, textAlign: 'center', color: '#3A4A55' },
  skill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10, minWidth: 190, flexGrow: 1 },
  rm: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  add: { height: 48, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  x: { position: 'absolute', top: 14, right: 14, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  xT: { color: '#FFFFFF', fontSize: 22, lineHeight: 24 },
});

/** la scheda di un avversario della lotta in corso, aperta da fuori dagli Incontri (Plancia): legge e salva la lotta */
export function FightFoeSheet({ lobby, fkey, onClose }: { lobby: string; fkey: string; onClose: () => void }) {
  const G = useGmFight(lobby);
  const gm = G.gm;
  const t = gm?.fight.list.find((x) => x.key === fkey);
  const fs = gm?.sheets[fkey];
  if (!gm || !t || !fs) return null;
  return (
    <FoeSheet
      s={{ ...fs, hp: t.hp }}
      sh={t.sh}
      who={t.who}
      onClose={onClose}
      onChange={(ns) => {
        const max = hpMax(ns);
        // PS cambiati a mano dal Master: valgono quelli; altrimenti il danno subito resta uguale col nuovo massimo
        const hp = ns.hp !== t.hp ? Math.max(0, Math.min(max, ns.hp)) : Math.max(0, Math.min(max, t.hp + (max - t.max)));
        G.save({
          ...gm,
          sheets: { ...gm.sheets, [t.key]: { ...ns, hp } },
          fight: { ...gm.fight, list: gm.fight.list.map((x) => (x.key === t.key ? { ...x, name: ns.name || ns.species, max, hp, rank: ns.rank, types: ns.types } : x)) },
        }).catch(() => {});
      }}
    />
  );
}
