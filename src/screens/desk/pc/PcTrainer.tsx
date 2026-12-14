// PC · giocatore · Allenatore (bozza PCG5): tessera viola, attributi e abilità, tiro veloce e traguardi.
// I pallini si toccano per cambiare il valore (come nella scheda del telefono); la riga scelta va nel tiro veloce.
import { TrainerSwitcher } from '../../trainer/TrainerSwitcher';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView } from '../../../ui/scroll';
import { useCloud, useColors, useMySheets, useSettings, useTrainer } from '../../../state/store';
import { useNav } from '../../../state/nav';
import { useRollReport } from '../../../state/rollReport';
import { RANKS } from '../../../core/constants';
import { ChatPicCard } from '../../trainer/ChatPic';
import { AGES, T_ATTRS, T_SKILL_GROUPS, T_SOCIAL, attrLimit, skillLimit, type Trainer } from '../../../core/trainer';
import { rollFree, type FreeRoll } from '../../../core/dice';
import { BADGE_COLORS } from '../../trainer/TrainerParts';
import { F } from '../../../ui/theme';
import { CARD_RATIO, LookCard } from '../../../ui/LookCard';
import { lookOf } from '../../../core/look';
import { useOverlay } from '../../../ui/overlay';
import { Lab, P, PcCard, pc } from './pcTheme';

const VIOLA = '#7A4FB5';
type Pick = { k: string; label: string; n: number } | null;

function Dots({ v, max, size, onSet, label }: { v: number; max: number; size: number; onSet: (n: number) => void; label: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: size > 12 ? 4 : 3 }}>
      {Array.from({ length: max }, (_, i) => (
        <Pressable key={i} hitSlop={2} onPress={() => onSet(v === i + 1 ? i : i + 1)} accessibilityRole="adjustable" accessibilityLabel={label + ': ' + (i + 1)}>
          <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: i < v ? VIOLA : c.dark ? c.line : '#E3ECF0' }} />
        </Pressable>
      ))}
    </View>
  );
}

function Card({ t }: { t: Trainer }) {
  const cloud = useCloud();
  const nav = useNav();
  const mine = useMySheets();
  const { upd } = useTrainer();
  const ov = useOverlay();
  const seen = t.dexSeen?.length ?? 0;
  const caught = new Set(mine.filter((s) => !s.wild).map((s) => s.sk)).size;
  const lobby = cloud.lobbies.find((l) => l.id === t.lobby);
  const age = AGES.find((a) => a[0] === t.age)?.[1];
  const tiles: [string, string][] = [
    ['RANK', RANKS[t.rank] ?? ''],
    ['SOLDI', t.money + ' ₽'],
    ['VISTI · PRESI', seen + ' · ' + caught],
    ['SESSIONI', lobby ? String(lobby.session.no) : '—'],
  ];
  return (
    <View style={{ gap: 12 }}>
      <LinearGradient colors={[VIOLA, P.ink]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={st.card}>
        <Text style={st.cardLab}>ALLENATORE</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* nome, giocatore ed età si cambiano qui (come sul telefono): basta cliccarci sopra e scrivere */}
            <TextInput
              value={t.name}
              onChangeText={(v) => upd((x) => (x.name = v.slice(0, 24)))}
              placeholder="Nome dell'allenatore"
              placeholderTextColor="rgba(230,224,242,0.55)"
              style={[st.cardN, st.edit]}
              accessibilityLabel="Nome dell'allenatore"
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <Text style={st.cardS}>GIOCATO DA</Text>
              <TextInput
                value={t.player}
                onChangeText={(v) => upd((x) => (x.player = v.slice(0, 24)))}
                placeholder={(cloud.nickname || 'il tuo nome').toUpperCase()}
                placeholderTextColor="rgba(216,200,242,0.55)"
                style={[st.cardS, st.edit, { width: 110 }]}
                accessibilityLabel="Nome del giocatore"
              />
              <Pressable
                onPress={() =>
                  ov.select(
                    'Età',
                    AGES.map(([k, l, [a, so]]) => ({ value: k, label: l, sub: '+' + a + ' attributi, +' + so + ' sociali' })),
                    t.age,
                    (v) => upd((x) => (x.age = v)),
                  )
                }
                style={st.ageB}
                accessibilityRole="button"
                accessibilityLabel={'Età: ' + (age ?? '')}
              >
                <Text style={[st.cardS, { textDecorationLine: 'underline' }]}>{(age ?? 'ETÀ').toUpperCase()}</Text>
              </Pressable>
            </View>
          </View>
          <Pressable onPress={() => nav.push({ name: 'studio' }, 'fade')} style={st.studioB} accessibilityRole="link">
            <Text style={st.studioT}>STUDIO ›</Text>
          </Pressable>
        </View>
        <View style={st.tiles}>
          {tiles.map(([k, v]) =>
            k === 'RANK' ? (
              // il Rank si sceglie qui (come «Rango» sul telefono)
              <Pressable
                key={k}
                onPress={() =>
                  ov.select(
                    'Rango',
                    RANKS.map((r, i) => ({ value: i, label: r })),
                    t.rank,
                    (n) => upd((x) => (x.rank = n)),
                  )
                }
                style={({ pressed }) => [st.tile, pressed ? { backgroundColor: 'rgba(255,255,255,0.18)' } : null]}
                accessibilityRole="button"
                accessibilityLabel={'Rango: ' + v + '. Cambia'}
              >
                <Text style={st.tileK}>RANK · CAMBIA</Text>
                <Text style={st.tileV}>{v}</Text>
              </Pressable>
            ) : (
              <View key={k} style={st.tile}>
                <Text style={st.tileK}>{k}</Text>
                <Text style={st.tileV}>{v}</Text>
              </View>
            ),
          )}
        </View>
        <Text style={st.cardLab}>MEDAGLIE</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {t.badges.map((b, i) => (
            <Pressable key={i} onPress={() => upd((x) => (x.badges[i] = !x.badges[i]))} accessibilityRole="checkbox" accessibilityState={{ checked: b }} accessibilityLabel={'Medaglia ' + (i + 1)}>
              <View style={[st.badge, { backgroundColor: b ? BADGE_COLORS[i % 8] : P.line }]} />
            </Pressable>
          ))}
        </View>
        <View style={st.goal}>
          <TextInput
            value={t.concept}
            onChangeText={(v) => upd((x) => (x.concept = v))}
            placeholder="Obiettivo del personaggio: chi vuole diventare, cosa cerca…"
            placeholderTextColor="rgba(230,224,242,0.6)"
            multiline
            style={st.goalT}
            accessibilityLabel="Obiettivo del personaggio"
          />
        </View>
      </LinearGradient>
    </View>
  );
}

/** la licenza allenatore creata nello Studio (come sul telefono e nella lobby): cliccala per cambiarla */
function Tessera({ t, w }: { t: Trainer; w: number }) {
  const cloud = useCloud();
  const nav = useNav();
  const mine = useMySheets();
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <Pressable onPress={() => nav.push({ name: 'studio' }, 'fade')} accessibilityRole="button" accessibilityLabel="La tua tessera: aprila nello Studio per cambiarla">
        <LookCard L={lookOf(t)} t={t.player ? t : { ...t, player: cloud.nickname || '' }} comps={mine.filter((x) => x.owner === t.id)} width={w} live />
      </Pressable>
      <Pressable
        onPress={() => nav.push({ name: 'studio' }, 'fade')}
        style={(ps) => [st.studioBig, { backgroundColor: c.surface, borderColor: c.line, opacity: (ps as { hovered?: boolean }).hovered ? 0.85 : 1 }]}
        accessibilityRole="button"
      >
        <Text style={[st.studioBigT, { color: c.ink }]}>Personalizza nello Studio ›</Text>
      </Pressable>
    </View>
  );
}

export function PcTrainer() {
  const c = useColors();
  const { height: H } = useWindowDimensions();
  const { rollMode } = useSettings();
  const { t, upd } = useTrainer();
  const report = useRollReport();
  const [pick, setPick] = useState<Pick>({ k: 'dex', label: 'Destrezza', n: t.attrs.dex });
  const [roll, setRoll] = useState<FreeRoll | null>(null);
  const [done, setDone] = useState(false);
  const live = rollMode === 'live';
  const lim = attrLimit(t);
  const sLim = skillLimit(t);
  const skills = useMemo(() => T_SKILL_GROUPS.flatMap((g) => g[1]), []);
  // il valore del tiro segue la scheda: se cambi i pallini cambia anche il numero di dadi
  const n = pick
    ? pick.k in t.attrs
      ? t.attrs[pick.k as keyof Trainer['attrs']]
      : pick.k in t.social
        ? t.social[pick.k as keyof Trainer['social']]
        : (t.skills[pick.k as keyof Trainer['skills']] ?? 0)
    : 0;
  const choose = (k: string, label: string, v: number) => {
    setPick({ k, label, n: v });
    setRoll(null);
    setDone(false);
  };
  const row = (k: string, label: string, v: number, max: number, set: (n: number) => void) => {
    const on = pick?.k === k;
    return (
      <Pressable
        key={k}
        onPress={() => choose(k, label, v)}
        style={[st.aRow, on && { backgroundColor: c.dark ? '#2A2140' : '#F1EAFB' }]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label + ' ' + v + ': scegli per il tiro veloce'}
      >
        <Text style={[st.aN, { color: c.ink }]}>{label}</Text>
        <Dots v={v} max={max} size={14} onSet={set} label={label} />
      </Pressable>
    );
  };
  // la tessera è verticale: la colonna di sinistra la mostra grande quanto l'altezza permette
  const tw = Math.max(260, Math.min(340, (H - 64 - 40 - 60 - 70) / CARD_RATIO));
  return (
    <View style={pc.page}>
      <ScrollView style={{ width: tw + 24, flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
        {/* i tuoi allenatori: scegli chi è in gioco o creane uno nuovo (uno per ogni campagna, se vuoi) */}
        <View>
          <TrainerSwitcher />
        </View>
        <Tessera t={t} w={tw} />
        <ChatPicCard t={t} set={upd} />
      </ScrollView>
      <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 12 }}>
          <Card t={t} />
        </ScrollView>
        <PcCard style={{ flex: 1, minHeight: 180 }}>
          <Lab>{'TRAGUARDI · ' + t.goals.filter((g) => g.done).length + ' / ' + t.goals.length}</Lab>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>
            {t.goals.map((g, i) => (
              <View key={g.id} style={[st.goalRow, { backgroundColor: c.dark ? c.bg : P.soft }]}>
                <Pressable
                  onPress={() => upd((x) => (x.goals[i].done = !x.goals[i].done))}
                  style={[st.check, { backgroundColor: g.done ? '#2E9E62' : '#93A7B2' }]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: g.done }}
                  accessibilityLabel={g.text || 'Traguardo'}
                >
                  <Text style={st.checkT}>{g.done ? '✓' : '·'}</Text>
                </Pressable>
                <TextInput
                  value={g.text}
                  onChangeText={(v) => upd((x) => (x.goals[i].text = v))}
                  placeholder="Scrivi il traguardo"
                  placeholderTextColor={c.muted}
                  style={[st.goalIn, { color: c.ink }]}
                />
                <Text style={[pc.mono, { color: c.muted, fontSize: 9.5 }]}>{g.done ? 'FATTO' : 'DA FARE'}</Text>
                <Pressable hitSlop={6} onPress={() => upd((x) => void x.goals.splice(i, 1))} accessibilityRole="button" accessibilityLabel="Togli il traguardo">
                  <Text style={[st.x, { color: c.muted }]}>×</Text>
                </Pressable>
              </View>
            ))}
            <Pressable
              onPress={() => upd((x) => void x.goals.push({ id: Math.random().toString(36).slice(2, 8), text: '', done: false }))}
              style={[st.add, { borderColor: c.line }]}
              accessibilityRole="button"
            >
              <Text style={[st.addT, { color: c.muted }]}>+ Aggiungi un traguardo</Text>
            </Pressable>
          </ScrollView>
        </PcCard>
      </View>
      <View style={{ flex: 1.25, minWidth: 0, gap: 12 }}>
        <PcCard>
          <Lab>{'TIRO VELOCE · ' + (live ? 'DAL VIVO' : 'NELL’APP')}</Lab>
          <Text style={[st.s, { color: c.muted }]}>{pick ? 'Scegli un attributo a sinistra: ' + pick.label + ' · ' + n + (n === 1 ? ' dado' : ' dadi') : 'Scegli un attributo a sinistra.'}</Text>
          {roll ? (
            <View style={st.dice}>
              {roll.dice.map((d, i) => (
                <View key={i} style={[st.die, { backgroundColor: d >= 4 ? P.ink : c.bg }]}>
                  <Text style={[st.dieT, { color: d >= 4 ? '#FFFFFF' : c.muted }]}>{d}</Text>
                </View>
              ))}
              <Text style={[st.succ, { color: c.ink }]}>{roll.successes === 1 ? '1 successo' : roll.successes + ' successi'}</Text>
            </View>
          ) : null}
          <Pressable
            disabled={!pick || n < 1}
            onPress={() => {
              if (!pick) return;
              const label = t.name ? pick.label + ' di ' + t.name : pick.label;
              if (live) {
                if (!done) report({ kind: 'prova', label, mode: 'live', dice: null, pool: n });
                setDone(true);
                return;
              }
              const r = rollFree(n);
              setRoll(r);
              report({ kind: 'prova', label, mode: 'app', dice: r.dice, pool: n });
            }}
            style={[st.btn, { backgroundColor: !pick || n < 1 ? c.line : done ? '#2E9E62' : c.dark ? '#FFFFFF' : P.ink }]}
            accessibilityRole="button"
          >
            <Text style={[st.btnT, { color: c.dark && !done ? P.ink : '#FFFFFF' }]}>
              {live
                ? done
                  ? 'Fatto · il risultato si dice al tavolo'
                  : 'Tira ' + n + (n === 1 ? ' dado' : ' dadi') + ' dal vivo'
                : roll
                  ? 'Tira di nuovo'
                  : 'Tira ' + n + (n === 1 ? ' dado' : ' dadi')}
            </Text>
          </Pressable>
        </PcCard>
        <PcCard style={{ flex: 1, minHeight: 0, gap: 10 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 4 }}>
            <View style={st.twoCol}>
              <View style={st.col}>
                <Lab>ATTRIBUTI</Lab>
                {T_ATTRS.map(([k, label]) => row(k, label, t.attrs[k], lim, (v) => upd((x) => (x.attrs[k] = Math.max(1, v)))))}
              </View>
              <View style={st.col}>
                <Lab>ATTRIBUTI SOCIALI</Lab>
                {T_SOCIAL.map(([k, label]) => row(k, label, t.social[k], lim, (v) => upd((x) => (x.social[k] = Math.max(1, v)))))}
              </View>
            </View>
            <Lab style={{ marginTop: 10 }}>ABILITÀ</Lab>
            <View style={st.skills}>
              {skills.map(([k, label]) => {
                const on = pick?.k === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => choose(k, label, t.skills[k])}
                    style={[st.sRow, on && { backgroundColor: c.dark ? '#2A2140' : '#F1EAFB' }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[st.sN, { color: c.ink }]} numberOfLines={1}>
                      {label}
                    </Text>
                    <Dots v={t.skills[k]} max={Math.max(5, sLim)} size={10} onSet={(v) => upd((x) => (x.skills[k] = Math.min(sLim, v)))} label={label} />
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </PcCard>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 24, padding: 20, gap: 12 },
  twoCol: { flexDirection: 'row', gap: 18 },
  col: { flex: 1, minWidth: 0, gap: 2 },
  studioBig: { height: 40, paddingHorizontal: 18, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  studioBigT: { fontFamily: F.bodyBold, fontSize: 13 },
  cardLab: { fontFamily: F.mono, fontSize: 10, letterSpacing: 1.4, color: '#D8C8F2' },
  ring: { width: 76, height: 76, borderRadius: 38, borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: P.red },
  cardN: { fontFamily: F.display, fontSize: 30, color: '#FFFFFF' },
  cardS: { fontFamily: F.mono, fontSize: 10, color: '#D8C8F2' },
  edit: { padding: 0, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.18)' },
  ageB: { paddingVertical: 2 },
  studioB: { alignSelf: 'flex-start', paddingVertical: 4 },
  studioT: { fontFamily: F.monoBold, fontSize: 10, color: '#E6D9FA' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48.5%', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.1)', paddingVertical: 10, paddingHorizontal: 12 },
  tileK: { fontFamily: F.mono, fontSize: 9, color: '#D8C8F2' },
  tileV: { fontFamily: F.display, fontSize: 20, color: '#FFFFFF' },
  badge: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  goal: { marginTop: 4, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', paddingVertical: 10, paddingHorizontal: 12 },
  goalT: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18, color: '#E6E0F2', minHeight: 40, padding: 0 },
  aRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12 },
  aN: { flex: 1, fontFamily: F.bodyBold, fontSize: 14 },
  skills: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 },
  sRow: { width: '47%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 10 },
  sN: { flex: 1, fontFamily: F.body, fontSize: 13 },
  s: { fontFamily: F.body, fontSize: 13 },
  dice: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  die: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dieT: { fontFamily: F.display, fontSize: 15 },
  succ: { fontFamily: F.display, fontSize: 18, marginLeft: 6 },
  btn: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 14 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12 },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  checkT: { fontFamily: F.bodyBold, fontSize: 12, color: '#FFFFFF' },
  goalIn: { flex: 1, fontFamily: F.body, fontSize: 13, padding: 0 },
  x: { fontFamily: F.bodyBold, fontSize: 16 },
  add: { height: 40, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  addT: { fontFamily: F.bodyBold, fontSize: 12.5 },
});
