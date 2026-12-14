// Scheda dell'allenatore: licenza in alto, poi tre schede come per i Pokémon:
// Scheda (stato, carattere, traguardi, squadra, medaglie, note), Statistiche (attributi e skill), Inventario (zaino)
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import Svg, { Circle, Path } from 'react-native-svg';
import { CrtBox } from '../../ui/CrtBox';
import { useShellMaybe } from '../shell/ShellCtx';
import { RankBall } from '../../ui/kit';
import { F } from '../../ui/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings, useMySheets, useSheetActions, useTrainer } from '../../state/store';
import { useNav } from '../../state/nav';
import { RANKS } from '../../core/constants';
import { NATURES } from '../../core/db';
import { rid } from '../../core/rules';
import {
  AGES, SUGGESTED_GOALS,
  type Trainer, trainerHpMax, trainerWpMax,
} from '../../core/trainer';
import { Btn, FadeIn, Input, Select } from '../../ui/kit';
import { IconCheck, IconClose } from '../../ui/icons';
import { useOverlay } from '../../ui/overlay';
import { PhotoEditor } from './PhotoEditor';
import { TrainerSwitcher } from './TrainerSwitcher';
import { useArea } from '../../ui/area';
import { DeleteTrainers } from './DeleteTrainers';
import { useRemote } from '../../state/remote';
import { PhotoViewer } from './PhotoViewer';
import { isPf, shrink, storePhoto, PF } from '../../core/photos';
import { useCloud } from '../../state/store';
import { Inventory } from './Inventory';
import { ChatPicCard } from './ChatPic';
import { CARD_GRADS, TrainerScene } from './TrainerCard';
import { LinearGradient } from 'expo-linear-gradient';
import { Avatar } from './PhotoEditor';
import { TrainerTeam, BadgeCase, TrainerStats } from './TrainerParts';

type TTab = 'main' | 'stats' | 'bag';

/** riquadro delle bozze T1: bianco, angoli 22, titolo Bricolage 17 */
function Sec({ title, children }: { title?: string; children: React.ReactNode }) {
  const { c } = useSettings();
  return (
    <View style={[st.sec, { backgroundColor: c.surface }]}>
      {title ? <Text style={[st.h2, { color: c.ink }]}>{title}</Text> : null}
      {children}
    </View>
  );
}

/** tessera ridotta della bozza T2: colori della licenza, ritratto, nome, natura · età, rango */
function MiniCard({ t, onPress }: { t: Trainer; onPress?: () => void }) {
  const g = CARD_GRADS[t.card?.col ?? 0] || CARD_GRADS[0];
  const ink = g[3] ? '#FFFFFF' : '#13202A';
  const nat = NATURES.find((n) => n.id === t.nature);
  const age = AGES.find((a) => a[0] === t.age);
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel="Apri lo studio della tessera">
      <LinearGradient colors={[g[1], g[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.mini}>
        <View style={st.miniAv}>
          <Avatar photo={t.photo} avatar={t.avatar} size={50} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.miniN, { color: ink }]} numberOfLines={1}>{t.name || 'Senza nome'}</Text>
          <Text style={[st.miniS, { color: ink }]} numberOfLines={1}>{[nat?.it, age?.[1]].filter(Boolean).join(' · ')}</Text>
        </View>
        <View style={st.miniR}>
          <RankBall rank={RANKS[t.rank]} size={22} />
          <Text style={st.miniRT}>{RANKS[t.rank]}</Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

/** campo con l'etichetta mono maiuscola */
function MField({ label, children }: { label: string; children: React.ReactNode }) {
  const { c } = useSettings();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
      <Text style={[st.monoS, { color: c.muted }]}>{label}</Text>
      {children}
    </View>
  );
}



export default function TrainerPanel() {
  const { c } = useSettings();
  const ins = useSafeAreaInsets();
  const nav = useNav();
  const { t, upd, remove, list } = useTrainer();
  /* aperto dal Master: niente cambio di allenatore, eliminazione o foto */
  const remote = useRemote();
  const [delMany, setDelMany] = useState(false);
  const { deleteOwned } = useSheetActions();
  const ov = useOverlay();
  const [editPhoto, setEditPhoto] = useState(false);
  const [viewPhoto, setViewPhoto] = useState(false);
  const cloud = useCloud();
  // foto vecchie (file del telefono): si riducono e si salvano come le nuove, così arrivano anche nel cloud
  const oldUri = !remote && t.photo && !isPf(t.photo.uri) && !t.photo.uri.startsWith('blob:') ? t.photo.uri : null;
  useEffect(() => {
    if (!oldUri || !t.photo) return;
    const ph = t.photo;
    let alive = true;
    shrink(oldUri, ph.w, ph.h)
      .then((sm) => storePhoto(sm.data).then((pid) => ({ pid, sm })))
      .then(({ pid, sm }) => {
        if (alive) upd((x) => x.photo && x.photo.uri === oldUri && (x.photo = { ...x.photo, uri: PF + pid, w: sm.w, h: sm.h }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oldUri]);
  const [tab, setTab] = useState<TTab>('main');
  const { width: AW } = useArea();
  const wide = AW >= 1050;
  const sheets = useMySheets();
  const team = sheets.filter((s) => s.team).slice(0, 6);
  const hm = trainerHpMax(t), wm = trainerWpMax(t);
  const goalsDone = t.goals.length > 0 && t.goals.every((g) => g.done);
  const nDone = t.goals.filter((g) => g.done).length;
  const next = t.rank < RANKS.length - 1 ? RANKS[t.rank + 1] : '';
  const nat = NATURES.find((n) => n.id === t.nature);
  const rotoMsg = !next
    ? 'Rango massimo: la tua licenza è al completo.'
    : !t.goals.length
      ? 'Scegli i traguardi per salire a ' + next + ': prova con «Suggeriti».'
      : goalsDone
        ? 'Traguardi completati! Tocca «Sali a ' + next + '».'
        : 'Ti mancano ' + (t.goals.length - nDone) + (t.goals.length - nDone === 1 ? ' traguardo' : ' traguardi') + ' per salire a ' + next + '. Completali tutti e la licenza sale di rango.';
  const sh = useShellMaybe();
  const set = (fn: (x: Trainer) => void) => upd(fn);
  const mainC = (
    <>
      {/* traguardi verso il prossimo rango (bozza T1) */}
      <Sec>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={56} height={56} style={StyleSheet.absoluteFill}>
              <Circle cx={28} cy={28} r={24} fill="none" stroke={c.dark ? c.line : '#E3EDF2'} strokeWidth={5} />
              <Circle cx={28} cy={28} r={24} fill="none" stroke="#FFB800" strokeWidth={5} strokeLinecap="round" strokeDasharray={[(2 * Math.PI * 24 * nDone) / Math.max(1, t.goals.length), 999].join(' ')} transform="rotate(-90 28 28)" />
            </Svg>
            {next ? <RankBall rank={next} size={26} /> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[st.monoB, { color: c.muted }]}>{'TRAGUARDI · ' + nDone + ' / ' + t.goals.length}</Text>
            <Text style={[st.h2, { color: c.ink, fontSize: 19 }]}>{next ? 'Verso ' + next : 'Rango massimo'}</Text>
          </View>
        </View>
        {t.goals.map((g, i) => (
          <View key={g.id} style={[st.goal, { borderTopColor: c.dark ? c.line : '#E3EDF2' }]}>
            <Pressable
              onPress={() => set((x) => (x.goals[i].done = !x.goals[i].done))}
              style={[st.check, g.done ? { backgroundColor: c.ok } : { borderWidth: 1.5, borderColor: c.line, backgroundColor: c.surface }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: g.done }}
              accessibilityLabel={g.text || 'Traguardo'}
            >
              {g.done ? <IconCheck color="#fff" size={15} /> : null}
            </Pressable>
            <TextInput value={g.text} placeholder="Scrivi il traguardo" placeholderTextColor={c.muted} onChangeText={(v) => set((x) => (x.goals[i].text = v))} style={[st.goalT, { color: g.done ? c.muted : c.ink, textDecorationLine: g.done ? 'line-through' : 'none' }]} />
            <Pressable hitSlop={6} onPress={() => set((x) => x.goals.splice(i, 1))} style={st.x} accessibilityLabel="Togli il traguardo">
              <IconClose color={c.muted} size={16} />
            </Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Pressable onPress={() => set((x) => x.goals.push({ id: rid(), text: '', done: false }))} style={[st.pill, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]} accessibilityRole="button">
            <Text style={[st.pillT, { color: c.ink }]}>Aggiungi</Text>
          </Pressable>
          {next ? (
            <Pressable onPress={() => set((x) => (x.goals = SUGGESTED_GOALS[x.rank + 1].map((text) => ({ id: rid(), text, done: false }))))} style={[st.pill, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]} accessibilityRole="button">
              <Text style={[st.pillT, { color: c.ink }]}>{'Suggeriti per ' + next}</Text>
            </Pressable>
          ) : null}
          {goalsDone && next ? (
            <Pressable
              onPress={() =>
                set((x) => {
                  x.rank++;
                  x.goals = x.rank < RANKS.length - 1 ? SUGGESTED_GOALS[x.rank + 1].map((text) => ({ id: rid(), text, done: false })) : [];
                })
              }
              style={[st.pill, st.up]}
              accessibilityRole="button"
            >
              <Text style={[st.pillT, { color: '#FFFFFF' }]}>{'Sali a ' + next}</Text>
            </Pressable>
          ) : null}
        </View>
      </Sec>

      {/* dati della licenza */}
      <Sec title="Licenza">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <MField label="RANGO">
            <Select title="Rango" value={t.rank} onChange={(v) => set((x) => (x.rank = v))} options={RANKS.map((r, i) => ({ value: i, label: r }))} />
          </MField>
          <MField label="ETÀ">
            <Select title="Età" value={t.age} onChange={(v) => set((x) => (x.age = v))} options={AGES.map(([k, l, [a, so]]) => ({ value: k, label: l, sub: '+' + a + ' attributi, +' + so + ' sociali' }))} />
          </MField>
        </View>
        <Text style={[st.note, { color: c.muted }]}>
          {'PS = 4 + Vitalità. Volontà = Percezione + 3.' + (t.rank >= 6 ? ' Master e Campione: +3 a entrambi.' : '') + ((a) => (a ? ' ' + a[1] + ': +' + a[2][0] + ' attributi, +' + a[2][1] + ' sociali.' : ''))(AGES.find((a) => a[0] === t.age))}
        </Text>
      </Sec>

      {/* natura e concetto */}
      <Sec title="Carattere">
        <MField label="NATURA">
          <Select
            title="Natura"
            value={t.nature}
            placeholder="Scegli una natura"
            onChange={(v) => set((x) => (x.nature = v))}
            options={NATURES.map((n) => ({ value: n.id, label: n.it + ' (' + n.id + ')', sub: n.keys }))}
          />
          {nat ? <Text style={[st.note, { color: c.muted }]}>{nat.keys}</Text> : null}
        </MField>
        <MField label="CONCETTO">
          <Input value={t.concept} placeholder="Es. aspirante capopalestra, ricercatrice, ex ranger…" onChangeText={(v) => set((x) => (x.concept = v))} />
        </MField>
      </Sec>

      {remote ? null : <ChatPicCard t={t} set={set} />}
      <TrainerTeam team={team} remote={remote} />
      <BadgeCase t={t} set={set} />

      <Sec title="Note">
        <Input value={t.notes} onChangeText={(v) => set((x) => (x.notes = v))} multiline placeholder="Storia, contatti, promemoria…" style={{ minHeight: 90, paddingTop: 10, textAlignVertical: 'top' }} />
      </Sec>
      {remote ? null : <View style={st.delRow}>
        <Btn
          kind="danger"
          label={'Elimina ' + (t.name || 'questo allenatore')}
          onPress={() =>
            ov.confirm('Eliminare ' + (t.name || 'questo allenatore') + '?', 'Verranno cancellate la scheda dell\'allenatore e tutti i suoi Pokémon (squadra, PC e incontri).', 'Elimina', () => {
              deleteOwned(t.id);
              remove(t.id);
            }, true)
          }
        />
        {list.length > 1 ? <Btn kind="ghost" label="Elimina più allenatori" onPress={() => setDelMany(true)} /> : null}
      </View>}
      <DeleteTrainers visible={delMany} onClose={() => setDelMany(false)} />

    </>
  );
  const statsC = <TrainerStats t={t} set={set} />;

  const vit = (label: string, v: number, max: number, col: string, step: (d: number) => void) => (
    <View style={[st.vit, { backgroundColor: c.surface }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={[st.monoB, { color: c.muted }]}>{label}</Text>
        <Text style={[st.vitV, { color: c.ink }]}>
          {v}
          <Text style={[st.vitM, { color: c.muted }]}>{' / ' + max}</Text>
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {Array.from({ length: max }, (_, k) => (
          <View key={k} style={[st.vitS, { backgroundColor: k < v ? col : c.dark ? c.line : '#E3EDF2' }]} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Pressable onPress={() => step(-1)} style={[st.vitB, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]} accessibilityLabel={label + ' meno uno'}>
          <Text style={[st.vitBT, { color: c.ink }]}>−</Text>
        </Pressable>
        <Pressable onPress={() => step(1)} style={[st.vitB, { backgroundColor: col }]} accessibilityLabel={label + ' più uno'}>
          <Text style={[st.vitBT, { color: '#FFFFFF' }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
  const vitals = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {vit('PS', t.hp, hm, '#2E9E62', (d) => set((x) => (x.hp = Math.max(0, Math.min(trainerHpMax(x), x.hp + d)))))}
      {vit('VOLONTÀ', t.wp, wm, '#0B6F8F', (d) => set((x) => (x.wp = Math.max(0, Math.min(trainerWpMax(x), x.wp + d)))))}
    </View>
  );
  const tabs = (
    <View style={[st.tabs, { backgroundColor: c.surface }]} accessibilityRole="tablist">
      {([['main', 'Scheda'], ['stats', 'Statistiche'], ['bag', 'Zaino']] as [TTab, string][]).map(([k, n]) => {
        const on = tab === k;
        const out = k === 'bag' && !!sh;
        return (
          <Pressable key={k} onPress={() => (out ? sh?.open('bag') : setTab(k))} style={[st.tab, on ? { backgroundColor: c.ink } : null]} accessibilityRole={out ? 'link' : 'tab'} accessibilityState={{ selected: on }}>
            <Text style={[st.tabT, { color: on ? c.surface : c.muted }]}>{n}</Text>
            {out ? (
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M7 17L17 7 M9 7h8v8" />
              </Svg>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 24 : 0, paddingBottom: wide ? ins.bottom + 40 : 0 }} keyboardShouldPersistTaps="handled">
      {nav.desk || remote || (tab === 'stats' && !wide) ? null : <View style={{ paddingHorizontal: wide ? 0 : 16 }}><TrainerSwitcher /></View>}
      {wide ? (
        // su PC le tre parti stanno affiancate: niente schede da cambiare
        <View style={st.cols}>
          <View style={st.col}>
            <TrainerScene t={t} comps={sheets} remote={!!remote} onPhoto={() => (t.photo ? (remote && t.photoFull === false ? ov.toast('Questo giocatore non mostra la foto a tutto schermo') : setViewPhoto(true)) : remote ? undefined : setEditPhoto(true))} round />
            {vitals}
            {remote ? null : <CrtBox tag="ROTO" text={rotoMsg} style={{ marginTop: 10 }} />}
            {mainC}
          </View>
          <View style={st.col}>{statsC}</View>
          <View style={st.col}>
            <Inventory />
          </View>
        </View>
      ) : (
        <>
          {tab === 'stats' ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
              <MiniCard t={t} onPress={remote ? undefined : () => nav.push({ name: 'studio' })} />
            </View>
          ) : (
            <TrainerScene t={t} comps={sheets} remote={!!remote} onPhoto={() => (t.photo ? (remote && t.photoFull === false ? ov.toast('Questo giocatore non mostra la foto a tutto schermo') : setViewPhoto(true)) : remote ? undefined : setEditPhoto(true))} />
          )}
          <View style={{ paddingHorizontal: 16, gap: 12, paddingBottom: ins.bottom + (nav.desk ? 40 : 130) }}>
            {tab === 'stats' ? null : vitals}
            {tabs}
            {tab === 'main' && !remote ? <CrtBox tag="ROTO" text={rotoMsg} style={{ marginTop: 10 }} /> : null}
            <FadeIn key={tab} dy={18} style={{ gap: 12 }}>
              {tab === 'main' ? mainC : tab === 'stats' ? statsC : <Inventory />}
            </FadeIn>
          </View>
        </>
      )}
      <PhotoViewer
        target={viewPhoto && t.photo ? { photo: t.photo, title: t.name || 'Senza nome', sub: remote ? 'Allenatore di ' + remote.player : cloud.nickname || undefined } : null}
        onClose={() => setViewPhoto(false)}
        onEdit={
          remote
            ? undefined
            : () => {
                setViewPhoto(false);
                setTimeout(() => setEditPhoto(true), 250);
              }
        }
      />
      <PhotoEditor
        visible={editPhoto}
        id={t.id}
        photo={t.photo}
        onClose={() => setEditPhoto(false)}
        onApply={(ph) => {
          set((x) => (x.photo = ph));
          setEditPhoto(false);
        }}
        onRemove={() => {
          set((x) => delete x.photo);
          setEditPhoto(false);
        }}
      />

    </ScrollView>
  );
}




const st = StyleSheet.create({
  mini: { height: 76, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, overflow: 'hidden' },
  miniAv: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#FFFFFF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  miniN: { fontFamily: F.display, fontSize: 22 },
  miniS: { fontFamily: F.body, fontSize: 12.5, opacity: 0.85 },
  miniR: { height: 30, paddingLeft: 4, paddingRight: 10, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.92)', flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniRT: { fontFamily: F.bodyBold, fontSize: 13, color: '#13202A' },
  sec: { borderRadius: 22, padding: 14, gap: 10 },
  h2: { fontFamily: F.display, fontSize: 17 },
  monoB: { fontFamily: F.monoBold, fontSize: 10.5 },
  monoS: { fontFamily: F.monoBold, fontSize: 10 },
  note: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderTopWidth: 1 },
  goalT: { flex: 1, fontFamily: F.body, fontSize: 14.5, paddingVertical: 8, backgroundColor: 'transparent' },
  x: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pill: { height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' },
  pillT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  up: { backgroundColor: '#D8402B', shadowColor: '#D8402B', shadowOpacity: 0.35, shadowRadius: 7, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  vit: { flex: 1, borderRadius: 22, padding: 12, gap: 8 },
  vitV: { fontFamily: F.display, fontSize: 20 },
  vitM: { fontFamily: F.display, fontSize: 13 },
  vitS: { flex: 1, height: 7, borderRadius: 4 },
  vitB: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  vitBT: { fontFamily: F.bodyBold, fontSize: 18 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22 },
  tab: { flex: 1, height: 38, borderRadius: 19, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabT: { fontFamily: F.bodyBold, fontSize: 14 },
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  col: { flex: 1, minWidth: 0, gap: 12 },
  body: { borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 20, paddingTop: 22 },
  delRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  checkOld: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
