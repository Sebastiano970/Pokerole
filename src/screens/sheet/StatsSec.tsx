// Sezione «Statistiche»: attributi, attributi sociali, skill
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors, useSettings } from '../../state/store';
import { permBonus } from '../../core/abilities';
import { abName } from '../../core/i18n';
import { ATTRS, RANKS, SKILL_LIMIT, SKILLS, SOCIAL } from '../../core/constants';
import { AttrLegend, AttrPips } from '../../ui/AttrPips';
import { attrCap, clamp, normalizeSheet, points } from '../../core/rules';
import { Btn, Card, Dots, Input, Muted, Pill, Stepper } from '../../ui/kit';
import { F } from '../../ui/theme';
import type { SecProps } from './common';
import { ITEM_BY } from '../../core/db';
import type { Sheet } from '../../core/types';

const TEAL = '#0B6F8F';
const GREEN = '#2E9E62';

/** «1 PUNTO DA DARE», «COMPLETO», «2 DI TROPPO» */
function left([used, tot]: [number, number]) {
  const l = tot - used;
  return l === 0 ? 'COMPLETO' : l < 0 ? -l + ' DI TROPPO' : l + (l === 1 ? ' PUNTO DA DARE' : ' PUNTI DA DARE');
}

/** pallini tondi da 16 px della bozza S3: pieni fino al valore, grigi gli altri; i punti dell'abilità in oro */
function Pips({ n, v, col, bonus = 0, onSet, label, sz = 16 }: { n: number; v: number; col: string; bonus?: number; onSet: (i: number) => void; label: string; sz?: number }) {
  const c = useColors();
  return (
    <View style={st.pips} accessibilityLabel={label + ': ' + v + ' su ' + n}>
      {Array.from({ length: n + bonus }, (_, k) => {
        const i = k + 1;
        const b = i > n;
        return (
          <Pressable key={k} disabled={b} hitSlop={3} onPress={() => onSet(i)} accessibilityRole="button" accessibilityLabel={label + ' ' + i}>
            <View style={[st.pip, { width: sz, height: sz, borderRadius: sz / 2, backgroundColor: b ? '#E8A33D' : i <= v ? col : c.dark ? '#2A3A45' : '#D5E2E8' }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

function Box({ h, right, children }: { h: string; right?: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[st.box, { backgroundColor: c.surface }]}>
      <View style={st.boxH}>
        <Text style={[st.mono, { color: c.muted }]}>{h}</Text>
        {right ? <Text style={[st.mono, { color: right.includes('TROPPO') ? c.danger : c.muted }]}>{right}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** bozza S3: attributi, sociali e abilità in riquadri compatti a pallini, poi abilità speciale e strumento */
function Compact({ s, upd, setSS, onItem }: SecProps & { onItem?: () => void }) {
  const c = useColors();
  const pt = points(s);
  const lim = SKILL_LIMIT[s.rank];
  const { lang } = useSettings();
  const perm = permBonus(s);
  const item = s.item ? ITEM_BY[s.item] : null;
  const skillRow = (k: keyof Sheet['skills'], label: string) => (
    <View key={k} style={st.sRow}>
      <Text style={[st.sName, { color: c.ink }]} numberOfLines={1}>
        {label}
      </Text>
      <Pips sz={Math.max(lim, s.skills[k]) > 3 ? 12 : 16} n={Math.max(lim, s.skills[k])} v={s.skills[k]} col={GREEN} label={label} onSet={(i) => upd((x) => (x.skills[k] = x.skills[k] === i ? i - 1 : i))} />
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <Box h="ATTRIBUTI" right={left(pt.a)}>
        <AttrLegend col={TEAL} />
        {ATTRS.map(([k, label]) => {
          const o = s.attrs[k];
          return (
            <View key={k} style={st.aRow}>
              <Text style={[st.aName, { color: c.ink }]}>{label}</Text>
              <AttrPips
                base={Math.max(1, s.base?.[k] ?? 1)}
                cap={attrCap(s, k)}
                v={o.v}
                col={TEAL}
                bonus={perm[k] || 0}
                label={label}
                onSet={(i) =>
                  upd((x) => {
                    const a = x.attrs[k];
                    a.v = a.v === i ? Math.max(x.base[k], i - 1) : Math.max(x.base[k], i);
                    normalizeSheet(x);
                  })
                }
              />
            </View>
          );
        })}
      </Box>
      <Box h="ATTRIBUTI SOCIALI" right={left(pt.s)}>
        {SOCIAL.map(([k, label]) => (
          <View key={k} style={st.aRow}>
            <Text style={[st.aName, { color: c.ink }]}>{label}</Text>
            <Pips n={5} v={s.social[k]} col={TEAL} label={label} onSet={(i) => upd((x) => (x.social[k] = x.social[k] === i ? Math.max(1, i - 1) : i))} />
          </View>
        ))}
      </Box>
      <Box h={'ABILITÀ · ' + SKILLS[0][0].toUpperCase() + ' E ' + SKILLS[1][0].toUpperCase()} right={left(pt.k)}>
        <View style={st.grid2}>{[...SKILLS[0][1], ...SKILLS[1][1]].map(([k, label]) => skillRow(k, label))}</View>
      </Box>
      <Box h={'ABILITÀ · ' + SKILLS[2][0].toUpperCase()}>
        <View style={st.grid2}>{SKILLS[2][1].map(([k, label]) => skillRow(k, label))}</View>
        <View style={[st.sRow, { marginTop: 4 }]}>
          <Input value={s.extra?.name ?? ''} onChangeText={(v) => upd((x) => (x.extra = { name: v, v: x.extra?.v ?? 0 }))} placeholder="Skill extra" style={[st.exIn, { backgroundColor: c.soft }]} />
          <Pips sz={Math.max(lim, s.extra?.v ?? 0) > 3 ? 12 : 16} n={Math.max(lim, s.extra?.v ?? 0)} v={s.extra?.v ?? 0} col={GREEN} label="Skill extra" onSet={(i) => upd((x) => (x.extra = { name: x.extra?.name ?? '', v: (x.extra?.v ?? 0) === i ? i - 1 : i }))} />
        </View>
      </Box>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={[st.tile, { backgroundColor: c.surface }]}>
          <Text style={[st.monoS, { color: c.muted }]}>ABILITÀ SPECIALE</Text>
          <Text style={[st.tileV, { color: c.ink }]} numberOfLines={1}>
            {s.ability ? abName(s.ability, lang) : '—'}
          </Text>
        </View>
        <Pressable onPress={onItem} style={[st.tile, { backgroundColor: c.surface }]} accessibilityRole="button" accessibilityLabel="Strumento tenuto: tocca per cambiarlo">
          <Text style={[st.monoS, { color: c.muted }]}>STRUMENTO</Text>
          <Text style={[st.tileV, { color: item ? c.ink : c.muted }]} numberOfLines={1}>
            {item ? item.it : 'Nessuno'}
          </Text>
        </Pressable>
      </View>
      <Pressable onPress={() => setSS((x) => ({ ...x, speciesEdit: true }))} style={st.unlock} accessibilityRole="button">
        <Text style={[st.unlockT, { color: c.muted }]}>Sblocca i dati della specie</Text>
      </Pressable>
    </View>
  );
}


function Counter({ c: [used, tot] }: { c: [number, number] }) {
  const left = tot - used;
  return <Pill text={left === 0 ? 'completo' : used + ' / ' + tot + ', ' + (left < 0 ? -left + ' di troppo' : 'restano ' + left)} tone={left < 0 ? 'bad' : left === 0 ? 'good' : 'warn'} />;
}

export default function StatsSec(props: SecProps & { onItem?: () => void }) {
  const { s, upd, ss, setSS } = props;
  if (!ss.speciesEdit) return <Compact {...props} />;
  const c = useColors();
  const pt = points(s);
  const edit = ss.speciesEdit;
  const lim = SKILL_LIMIT[s.rank];
  const { lang } = useSettings();
  const perm = permBonus(s);

  return (
    <View>
      <Card title="Attributi" right={<Counter c={pt.a} />}>
        {ATTRS.map(([k, label]) => {
          const o = s.attrs[k];
          const pb = perm[k] || 0;
          return (
            <View key={k} style={[st.stat, { borderBottomColor: c.line }]}>
              <View style={st.nameCol}>
                <Text style={[st.n, { color: c.ink }]}>{label}</Text>
                <Text style={[st.base, { color: c.muted }]}>base {s.base[k]}</Text>
                {pb ? <Text style={[st.base, { color: '#C7841F' }]}>+{pb} {abName(s.ability, lang)}</Text> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Dots
                  value={o.v}
                  limit={attrCap(s, k)}
                  bonus={pb}
                  base={s.base[k]}
                  lockBase={!edit}
                  onSet={(i) =>
                    upd((x) => {
                      const a = x.attrs[k];
                      if (edit) {
                        const spent = a.v - x.base[k];
                        const nb = x.base[k] === i ? Math.max(1, i - 1) : i;
                        x.base[k] = nb;
                        a.v = nb + spent;
                        a.l = clamp(Math.max(a.l, a.v), 1, 12);
                      } else a.v = a.v === i ? Math.max(x.base[k], i - 1) : i;
                      normalizeSheet(x);
                    })
                  }
                />
              </View>
              <View style={st.valCol}>
                <Text style={[st.val, { color: pb ? '#C7841F' : c.ink }]}>{o.v + pb}</Text>
                {edit ? (
                  <Stepper
                    value={o.l}
                    min={1}
                    max={12}
                    label="limite"
                    onChange={(v) =>
                      upd((x) => {
                        x.attrs[k].l = v;
                        x.attrs[k].v = Math.min(x.attrs[k].v, v);
                        normalizeSheet(x);
                      })
                    }
                  />
                ) : null}
              </View>
            </View>
          );
        })}
        <View style={st.subHead}>
          <Text style={[st.h2, { color: c.ink }]}>Sociali</Text>
          <Counter c={pt.s} />
        </View>
        {SOCIAL.map(([k, label]) => (
          <View key={k} style={[st.stat, { borderBottomColor: c.line }]}>
            <View style={st.nameCol}>
              <Text style={[st.n, { color: c.ink }]}>{label}</Text>
              <Text style={[st.base, { color: c.muted }]}>base 1</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Dots
                value={s.social[k]}
                limit={5}
                base={1}
                lockBase
                onSet={(i) => upd((x) => (x.social[k] = x.social[k] === i ? Math.max(1, i - 1) : i))}
              />
            </View>
            <View style={st.valCol}>
              <Text style={[st.val, { color: c.ink }]}>{s.social[k]}</Text>
            </View>
          </View>
        ))}
        <Muted style={{ marginTop: 10 }}>
          I cerchi grigi sono i punti della specie. Quelli colorati sono i punti del Rank: tocca per impostarli.
        </Muted>
        <Btn
          small
          kind={edit ? 'primary' : 'plain'}
          label={edit ? 'Blocca i dati della specie' : 'Sblocca i dati della specie'}
          onPress={() => setSS((x) => ({ ...x, speciesEdit: !x.speciesEdit }))}
          style={{ alignSelf: 'flex-start', marginTop: 10 }}
        />
        {edit ? <Muted style={{ marginTop: 6 }}>Stai modificando base, limiti, PS base, tipi.</Muted> : null}
      </Card>

      <Card title="Skill" right={<Counter c={pt.k} />}>
        <Muted>
          Massimo 5 per skill. Limite del Rank {s.rank + 1} ({RANKS[s.rank]}): {lim}. I cerchi tratteggiati sono oltre il limite del Rank.
        </Muted>
        {SKILLS.map(([g, list]) => (
          <View key={g} style={[st.grp, { backgroundColor: c.soft }]}>
            <Text style={[st.gt, { color: c.muted }]}>{g}</Text>
            {list.map(([k, label]) => (
              <View key={k} style={[st.skill, { borderBottomWidth: 0 }]}>
                <Text style={[st.sn, { color: c.ink }]} numberOfLines={1}>{label}</Text>
                <Dots value={s.skills[k]} limit={5} small rankLimit={lim} onSet={(i) => upd((x) => (x.skills[k] = x.skills[k] === i ? i - 1 : i))} />
                <Text style={[st.sv, { color: c.ink }]}>{s.skills[k]}</Text>
              </View>
            ))}
          </View>
        ))}
        {/* skill aggiuntiva a piacere (riquadro «Extra» della scheda di carta) */}
        <View style={[st.grp, { backgroundColor: c.soft }]}>
        <Text style={[st.gt, { color: c.muted }]}>Extra</Text>
        <View style={[st.skill, { borderBottomWidth: 0 }]}>
          <Input
            value={s.extra?.name ?? ''}
            onChangeText={(v) => upd((x) => (x.extra = { name: v, v: x.extra?.v ?? 0 }))}
            placeholder="Nome skill"
            style={[st.exIn, { backgroundColor: c.surface }]}
          />
          <Dots
            value={s.extra?.v ?? 0}
            limit={5}
            small
            rankLimit={lim}
            onSet={(i) => upd((x) => (x.extra = { name: x.extra?.name ?? '', v: (x.extra?.v ?? 0) === i ? i - 1 : i }))}
          />
          <Text style={[st.val, { color: c.ink }]}>{s.extra?.v ?? 0}</Text>
        </View>
        </View>
      </Card>
    </View>
  );
}

const st = StyleSheet.create({
  box: { borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12 },
  boxH: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4, gap: 8 },
  mono: { fontFamily: F.mono, fontSize: 10.5 },
  monoS: { fontFamily: F.mono, fontSize: 10 },
  aRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  aName: { fontFamily: F.body, fontSize: 14 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  sRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 26, width: '46%', flexGrow: 1, gap: 6 },
  sName: { fontFamily: F.body, fontSize: 13.5, flexShrink: 1 },
  pips: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  pip: { width: 16, height: 16, borderRadius: 8 },
  tile: { flex: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 10 },
  tileV: { fontFamily: F.bodyBold, fontSize: 15, marginTop: 2 },
  unlock: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  unlockT: { fontFamily: F.bodySemi, fontSize: 12.5, textDecorationLine: 'underline' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1 },
  nameCol: { width: 92 },
  n: { fontFamily: F.bodySemi, fontSize: 15 },
  base: { fontFamily: F.body, fontSize: 11 },
  valCol: { alignItems: 'flex-end', minWidth: 30 },
  val: { fontFamily: F.displayBold, fontSize: 20 },
  max: { fontFamily: F.body, fontSize: 12 },
  subHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 6, gap: 8 },
  h2: { fontFamily: F.displayBold, fontSize: 20 },
  h3: { fontFamily: F.bodyBold, fontSize: 14, marginTop: 16, marginBottom: 2 },
  grp: { borderRadius: 22, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, marginTop: 10 },
  gt: { fontFamily: F.bodyBold, fontSize: 13, marginBottom: 2 },
  skill: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36, borderBottomWidth: StyleSheet.hairlineWidth },
  sv: { fontFamily: F.bodyBold, fontSize: 14, width: 16, textAlign: 'right' },
  sn: { flex: 1, fontFamily: F.bodySemi, fontSize: 14 },
  exIn: { width: 88, height: 36, fontSize: 13, paddingHorizontal: 8 },
});
