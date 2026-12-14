// Pezzi della scheda dell'allenatore: squadra, portamedaglie e linguetta Statistiche
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from '../../ui/Img';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { typeGrad } from '../../ui/poster';
import { useSettings } from '../../state/store';
import { useNav } from '../../state/nav';
import { RANKS } from '../../core/constants';
import { spByKey } from '../../core/db';
import {
  attrLimit, skillLimit, T_ATTRS, T_SKILL_GROUPS, T_SOCIAL,
  type Trainer, trainerPoints,
} from '../../core/trainer';
import { ART, SPRITES } from '../../data/images';
import { Card, Input, Muted, Pill } from '../../ui/kit';
import type { Sheet } from '../../core/types';
import { type Remote, sheetRoute } from '../../state/remote';
import { F } from '../../ui/theme';
import { artOf } from '../../ui/shiny';

/** otto forme diverse per le otto medaglie */
export const BADGE_SHAPES = [
  'M50 0 L100 38 L82 100 L18 100 L0 38 Z', 'M50 0 L100 50 L50 100 L0 50 Z', 'M25 0 L75 0 L100 50 L75 100 L25 100 L0 50 Z',
  'M50 0 A50 50 0 1 0 50 100 A50 50 0 1 0 50 0 Z', 'M50 0 L100 100 L0 100 Z', 'M6 6 L94 6 L94 94 L6 94 Z',
  'M50 0 L62 38 L100 50 L62 62 L50 100 L38 62 L0 50 L38 38 Z', 'M50 0 L100 25 L100 75 L50 100 L0 75 L0 25 Z',
];

export const BADGE_COLORS = ['#B8862A', '#3F74D8', '#D9601A', '#2FA36B', '#C0353F', '#8A56D8', '#E0569A', '#2B9CC2'];

export function Counter({ c: [used, tot] }: { c: [number, number] }) {
  const left = tot - used;
  const [bg, fg] = left < 0 ? ['#FBE1E3', '#9B1F2A'] : left === 0 ? ['#DDF3E6', '#17663B'] : ['#FFF0CC', '#7A5600'];
  return (
    <View style={[st.cnt, { backgroundColor: bg }]}>
      <Text style={[st.cntT, { color: fg }]}>{used + ' / ' + tot + (left < 0 ? ' · ' + -left + ' DI TROPPO' : left === 0 ? ' · COMPLETO' : ' · RESTANO ' + left)}</Text>
    </View>
  );
}

/** riga della bozza T2: nome, pallini da 26 (pieni del colore della sezione, vuoti bianchi con il bordo), valore */
export function StatRow({ label, value, limit, onSet, rankLimit, col = '#13202A' }: { label: string; value: number; limit: number; onSet: (i: number) => void; rankLimit?: number; col?: string }) {
  const { c } = useSettings();
  const n = rankLimit != null ? Math.max(rankLimit, value) : limit;
  return (
    <View style={[st.stat, { borderBottomColor: c.dark ? c.line : '#E3EDF2' }]}>
      <Text style={[st.statN, { color: c.ink }]}>{label}</Text>
      <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
        {Array.from({ length: n }, (_, k) => {
          const i = k + 1;
          const on = i <= value;
          return (
            <Pressable key={k} onPress={() => onSet(i)} hitSlop={2} accessibilityRole="button" accessibilityLabel={label + ' ' + i}>
              <View style={[st.pip, on ? { backgroundColor: col } : { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]} />
            </Pressable>
          );
        })}
      </View>
      <Text style={[st.statV, { color: c.ink }]}>{value}</Text>
    </View>
  );
}

/** squadra dell'allenatore: tondi sovrapposti con la sfumatura del tipo; un tocco apre la scheda */
export function TrainerTeam({ team, remote }: { team: Sheet[]; remote: Remote | null }) {
  const { c } = useSettings();
  const nav = useNav();
  return (
          <Card title="Squadra Pokémon">
      {team.length ? (
        // come nel prototipo: tondi sovrapposti con la sfumatura del tipo e il Pokémon dentro
        <View style={st.thRow}>
          {team.slice(0, 6).map((s, k) => {
            const si = spByKey[s.sk];
            const g = typeGrad(s.types[0], c.dark);
            return (
              <Pressable key={s.id} onPress={() => nav.push(sheetRoute(remote, s.id))} style={({ pressed }) => [st.th, { marginLeft: k ? -8 : 0, borderColor: c.surface, zIndex: 10 - k, transform: [{ scale: pressed ? 0.92 : 1 }] }]} accessibilityLabel={(s.name || s.species) + ', apri la scheda'}>
                <LinearGradient colors={[g[0], g[1]]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
                {si != null ? <Image source={artOf(si, s.sh)} style={st.thImg} contentFit="contain" /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Muted>Nessun Pokémon in squadra.</Muted>
      )}
      <Muted style={{ marginTop: 10 }}>Tocca un Pokémon per aprire la sua scheda. La squadra si cambia con la Poké Ball in alto nella scheda.</Muted>
    </Card>
  );
}

/** portamedaglie: otto medaglie di forme diverse da toccare quando le vinci */
export function BadgeCase({ t, set }: { t: Trainer; set: (fn: (x: Trainer) => void) => void }) {
  const { c } = useSettings();
  return (
          <Card title="Portamedaglie" right={<Pill text={t.badges.filter(Boolean).length + ' / 8'} tone={t.badges.every(Boolean) ? 'good' : 'plain'} />}>
      <View style={[st.badges, { backgroundColor: c.soft }]}>
        {t.badges.map((b, i) => (
          <Pressable key={i} onPress={() => set((x) => (x.badges[i] = !x.badges[i]))} style={({ pressed }) => [st.badge, { transform: [{ scale: pressed ? 0.88 : 1 }] }]} accessibilityRole="checkbox" accessibilityState={{ checked: b }} accessibilityLabel={'Medaglia ' + (i + 1)}>
            <Svg width="100%" height="100%" viewBox="0 0 100 100">
              <Path d={BADGE_SHAPES[i % 8]} fill={b ? BADGE_COLORS[i % 8] : c.line} />
            </Svg>
          </Pressable>
        ))}
      </View>
      <Muted style={{ marginTop: 8 }}>Tocca una medaglia quando la vinci.</Muted>
    </Card>
  );
}

/** linguetta Statistiche: attributi, sociali e skill con i loro limiti */
export function TrainerStats({ t, set }: { t: Trainer; set: (fn: (x: Trainer) => void) => void }) {
  const { c } = useSettings();
  const pt = trainerPoints(t);
  const lim = attrLimit(t);
  const sLim = skillLimit(t);
  const toggleDot = (cur: number, i: number, min: number) => (cur === i ? Math.max(min, i - 1) : i);
  const bud = (k: string, [u, tot]: [number, number], col: string) => (
    <View key={k} style={[st.bud, { backgroundColor: c.surface }, u > tot ? { borderWidth: 1.5, borderColor: '#D93A4A' } : null]}>
      <Text style={[st.budK, { color: c.muted }]}>{k}</Text>
      <Text style={[st.budV, { color: c.ink }]}>
        {u}
        <Text style={[st.budT, { color: c.muted }]}>{' / ' + tot}</Text>
      </Text>
      <View style={[st.budBar, { backgroundColor: c.dark ? c.line : '#E3EDF2' }]}>
        <View style={{ height: '100%', width: Math.min(100, (u / Math.max(1, tot)) * 100) + '%', backgroundColor: u > tot ? '#D93A4A' : col, borderRadius: 3 }} />
      </View>
    </View>
  );
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {bud('ATTRIBUTI', pt.a, '#2E9E62')}
        {bud('SOCIALI', pt.s, '#2E9E62')}
        {bud('SKILL', pt.k, '#2E9E62')}
      </View>
      <View style={[st.sec, { backgroundColor: c.surface }]}>
        <View style={st.subHead}>
          <Text style={[st.h2, { color: c.ink }]}>Attributi</Text>
          <Counter c={pt.a} />
        </View>
        {T_ATTRS.map(([k, l]) => (
          <StatRow key={k} label={l} value={t.attrs[k]} limit={lim} col="#13202A" onSet={(i) => set((x) => (x.attrs[k] = toggleDot(x.attrs[k], i, 1)))} />
        ))}
        <View style={[st.subHead, { marginTop: 14 }]}>
          <Text style={[st.h2, { color: c.ink }]}>Attributi sociali</Text>
          <Counter c={pt.s} />
        </View>
        {T_SOCIAL.map(([k, l]) => (
          <StatRow key={k} label={l} value={t.social[k]} limit={lim} col="#7A4FB0" onSet={(i) => set((x) => (x.social[k] = toggleDot(x.social[k], i, 1)))} />
        ))}
        <Text style={[st.note, { color: c.muted }]}>{'Partono da 1, massimo ' + lim + '. Punti dati da età e rango.'}</Text>
      </View>

      <View style={[st.sec, { backgroundColor: c.surface, gap: 8 }]}>
        <View style={st.subHead}>
          <Text style={[st.h2, { color: c.ink }]}>Skill</Text>
          <Counter c={pt.k} />
        </View>
        {T_SKILL_GROUPS.map(([g, list]) => (
          <View key={g} style={[st.grp, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]}>
            <Text style={[st.group, { color: c.muted }]}>{g.toUpperCase()}</Text>
            {list.map(([k, l]) => (
              <StatRow key={k} label={l} value={t.skills[k]} limit={5} rankLimit={sLim} col="#0B6F8F" onSet={(i) => set((x) => (x.skills[k] = toggleDot(x.skills[k], i, 0)))} />
            ))}
          </View>
        ))}
        <View style={[st.grp, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]}>
          <Text style={[st.group, { color: c.muted }]}>EXTRA</Text>
          {t.extra.map((e, i) => (
            <View key={i} style={[st.stat, { borderBottomColor: c.dark ? c.line : '#D5E2E8' }]}>
              <Input value={e.name} placeholder="Skill a scelta" onChangeText={(v) => set((x) => (x.extra[i].name = v))} style={{ width: 92, height: 34, fontSize: 13.5, backgroundColor: c.surface }} />
              <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
                {Array.from({ length: Math.max(sLim, e.v) }, (_, k) => (
                  <Pressable key={k} onPress={() => set((x) => (x.extra[i].v = toggleDot(x.extra[i].v, k + 1, 0)))} accessibilityLabel={(e.name || 'Extra') + ' ' + (k + 1)}>
                    <View style={[st.pip, k < e.v ? { backgroundColor: '#0B6F8F' } : { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.line }]} />
                  </Pressable>
                ))}
              </View>
              <Text style={[st.statV, { color: c.ink }]}>{e.v}</Text>
            </View>
          ))}
        </View>
        <Text style={[st.note, { color: c.muted }]}>{'Limite del rango ' + RANKS[t.rank] + ': ' + sLim + ' per skill.'}</Text>
      </View>
    </>
  );
}

const st = StyleSheet.create({
  cnt: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  cntT: { fontFamily: F.monoBold, fontSize: 10.5 },
  pip: { width: 26, height: 26, borderRadius: 13 },
  sec: { borderRadius: 22, padding: 14, gap: 2 },
  note: { fontFamily: F.body, fontSize: 12.5, marginTop: 8 },
  bud: { flex: 1, borderRadius: 18, padding: 10, gap: 6 },
  budK: { fontFamily: F.monoBold, fontSize: 10 },
  budV: { fontFamily: F.display, fontSize: 20 },
  budT: { fontFamily: F.display, fontSize: 13 },
  budBar: { height: 5, borderRadius: 3, overflow: 'hidden' },
  thRow: { flexDirection: 'row', paddingLeft: 2 },
  th: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden', borderWidth: 2 },
  thImg: { position: 'absolute', left: '8%', top: '8%', width: '84%', height: '84%' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, borderBottomWidth: 1 },
  statN: { fontFamily: F.bodySemi, fontSize: 14.5, width: 92 },
  statV: { fontFamily: F.display, fontSize: 18, minWidth: 18, textAlign: 'right' },
  subHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  h2: { fontFamily: F.display, fontSize: 17 },
  group: { fontFamily: F.monoBold, fontSize: 10.5 },
  badges: { flexDirection: 'row', gap: 6, borderRadius: 22, padding: 12 },
  grp: { borderRadius: 18, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  badge: { flex: 1, aspectRatio: 1 },
});
