// Una mossa della scheda: chiusa è una riga compatta con i dadi da tirare, aperta mostra effetto, tiri e modifica
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from '../../ui/Img';
import { useSettings } from '../../state/store';
import type { MoveCat, Sheet, SheetMove, SkillKey } from '../../core/types';
import { SKILL_KEYS, TYPE_IT, TYPES } from '../../core/constants';
import { M, mIdx } from '../../core/db';
import { attrLabel, movePools, skillLabel } from '../../core/rules';
import type { BattleCtx } from '../../core/battle';
import { EASE_OUT } from '../../ui/motion';
import { abName, attrText, mvDesc, mvEffect, mvName } from '../../core/i18n';
import { ICONS } from '../../data/images';
import { Btn, Field, Input, KwText, NumInput, Pill, Select, TypeIcon, TypeTag } from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconChevron } from '../../ui/icons';
import { type SecProps, type Session } from './common';
import { ALL_ATTR, CAT } from './moveLabels';

export function MoveCard({ s, m, i, ss, ctx, onAcc, onDmg, onDel, upd }: {
  s: Sheet; m: SheetMove; i: number; ss: Session; ctx: BattleCtx;
  onAcc: () => void; onDmg: () => void; onDel: () => void; upd: SecProps['upd'];
}) {
  const { c, lang } = useSettings();
  const [edit, setEdit] = useState(false);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (open) {
      setShown(true);
      Animated.timing(a, { toValue: 1, duration: 300, easing: EASE_OUT, useNativeDriver: true }).start();
    } else {
      Animated.timing(a, { toValue: 0, duration: 180, easing: EASE_OUT, useNativeDriver: true }).start(({ finished }) => finished && setShown(false));
    }
  }, [open, a]);
  const k = mIdx[m.n];
  const md = k != null ? M[k] : null;
    const ex = (md && mvEffect(md, lang)) || m.ex || '';
  const ac = m.ac || md?.ac || attrLabel(m.aa) + (m.as ? ' + ' + skillLabel(m.as) : '');
  const setM = (fn: (x: SheetMove) => void) => upd((x) => fn(x.moves[i]));
  const pools = movePools(s, m, ctx, (n) => abName(n, lang));
  const stab = pools.stab;
  const bt = pools.battle;
  return (
    <View style={[st.mc, { backgroundColor: c.soft }]}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={st.mcH}>
        <TypeIcon t={bt.type} size={36} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.mcN, { color: c.ink }]} numberOfLines={1}>{md ? mvName(m.n, lang) : m.n}</Text>
          <Text style={[st.sub, { color: c.muted }]} numberOfLines={1}>
            {CAT[m.c]}{m.c === 'sup' ? '' : ' · Pot. ' + m.pw}{stab ? ' · STAB' : ''}
          </Text>
        </View>
        {bt.fails ? (
          <View style={[st.chip, { backgroundColor: c.dangerSoft }]}>
            <Text style={[st.chipV, { color: c.danger, fontSize: 13 }]}>Fallisce</Text>
          </View>
        ) : null}
        <Animated.View style={{ transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }] }}>
          <IconChevron dir="right" size={18} color={c.muted} />
        </Animated.View>
      </Pressable>
      <View style={st.always}>
        {bt.notes.length ? (
          <View style={[st.notes, { backgroundColor: c.warnSoft }]}>
            {bt.notes.map((n) => <Text key={n} style={[st.noteT, { color: c.warn }]}>{n}</Text>)}
          </View>
        ) : null}
        {/* dadi già calcolati: utile anche giocando con i dadi veri */}
        <View style={st.pools}>
          <Pressable onPress={onAcc} style={({ pressed }) => [st.pool, { backgroundColor: pressed ? c.line : c.surface }]} accessibilityLabel={'Tira Precisione: ' + pools.acc.pool + ' dadi'}>
            <Text style={[st.poolK, { color: c.muted }]}>Precisione</Text>
            <Text style={[st.poolV, { color: c.ink }]}>
              {pools.acc.pool}
              <Text style={[st.poolU, { color: c.muted }]}> dadi</Text>
            </Text>
            <Text style={[st.poolS, { color: c.muted }]}>{pools.acc.parts.map(([l, v]) => l + ' ' + v).join(' + ')}</Text>
            {bt.neverMiss ? <Text style={[st.poolN, { color: c.ok }]}>Non manca mai il bersaglio</Text> : null}
            {pools.lowAcc ? <Text style={[st.poolN, { color: c.warn }]}>−{pools.lowAcc} {pools.lowAcc === 1 ? 'successo' : 'successi'} (Bassa precisione)</Text> : null}
            {pools.accDown ? <Text style={[st.poolN, { color: c.danger }]}>Precisione ridotta: −{pools.accDown} {pools.accDown === 1 ? 'successo' : 'successi'}</Text> : null}
            {pools.pain ? <Text style={[st.poolN, { color: c.danger }]}>Dolore: −{pools.pain} {pools.pain === 1 ? 'successo' : 'successi'}</Text> : null}
          </Pressable>
          {pools.dmg ? (
            <Pressable onPress={onDmg} style={({ pressed }) => [st.pool, { backgroundColor: pressed ? c.line : c.surface }]} accessibilityLabel={'Tira Danno: ' + pools.dmg.pool + ' dadi'}>
              <Text style={[st.poolK, { color: c.muted }]}>Danni</Text>
              <Text style={[st.poolV, { color: c.ink }]}>
                {pools.dmg.pool}
                <Text style={[st.poolU, { color: c.muted }]}> dadi</Text>
              </Text>
              <Text style={[st.poolS, { color: c.muted }]}>{pools.dmg.parts.map(([l, v]) => l + (v < 0 ? ' −' + -v : ' ' + v)).join(' + ')}</Text>
              <Text style={[st.poolN, { color: c.muted }]}>− Difesa del bersaglio{bt.dmgMinus ? ', −' + bt.dmgMinus + ' al totale' : ''}{bt.effDmg ? ', −' + Math.abs(bt.effDmg) + ' al danno (resistenza, minimo 1)' : ''}</Text>
              {pools.pain ? <Text style={[st.poolN, { color: c.danger }]}>Dolore: −{pools.pain} {pools.pain === 1 ? 'successo' : 'successi'}</Text> : null}
            </Pressable>
          ) : (
            <View style={[st.pool, { backgroundColor: c.surface, justifyContent: 'center' }]}>
              <Text style={[st.poolK, { color: c.muted }]}>Danni</Text>
              <Text style={[st.poolS, { color: c.muted }]}>Mossa di supporto: nessun tiro di danno</Text>
            </View>
          )}
        </View>
        {!open && ex ? <Text style={[st.short, { color: c.muted }]} numberOfLines={2}>{ex}</Text> : null}
      </View>
      {shown ? (
      <Animated.View style={[st.mcB, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }]}>
        <View style={st.f}>
          <Text style={[st.fk, { color: c.muted }]}>Tipo</Text>
          <View style={st.fv}>
            <TypeTag t={bt.type} dark />
            <Text style={[st.fvt, { color: c.ink }]}>{CAT[m.c]}{stab ? ' · STAB +1' : ''}</Text>
          </View>
        </View>
        <View style={st.f}>
          <Text style={[st.fk, { color: c.muted }]}>Precisione</Text>
          <Text style={[st.fvt, { color: c.ink }]}>{attrText(ac, lang)}</Text>
        </View>
        {md?.dm ? (
          <View style={st.f}>
            <Text style={[st.fk, { color: c.muted }]}>Danni</Text>
            <Text style={[st.fvt, { color: c.ink }]}>{attrText(md.dm, lang)}</Text>
          </View>
        ) : null}
        {ex ? (
          <View style={st.f}>
            <Text style={[st.fk, { color: c.muted }]}>Effetto</Text>
            <KwText text={ex} style={{ fontSize: 15, lineHeight: 22 }} />
          </View>
        ) : null}
        {md?.ig?.length ? (
          <View style={st.icons}>
            {md.ig.map((h) => (ICONS[h] ? <Image key={h} source={ICONS[h]} style={{ width: 40, height: 40 }} contentFit="contain" /> : null))}
          </View>
        ) : md?.ii && ICONS[md.ii] ? (
          <Image source={ICONS[md.ii]} style={{ height: 44, width: '100%', marginTop: 6 }} contentFit="contain" />
        ) : null}
        {md?.d ? <Text style={[st.desc, { color: c.muted }]}>{mvDesc(md, lang)}</Text> : null}
        <View style={st.acts}>
          <Btn small kind="primary" label="Precisione" onPress={onAcc} />
          <Btn small label="Danno" onPress={onDmg} disabled={m.c === 'sup'} />
          {ss.critMove[i] ? <Pill text="critico pronto +2" tone="good" /> : null}
          <View style={{ flex: 1 }} />
          <Btn small kind="danger" label="Rimuovi" onPress={onDel} />
        </View>
        <Pressable onPress={() => setEdit(!edit)} style={st.editH}>
          <IconChevron dir={edit ? 'down' : 'right'} size={16} color={c.muted} />
          <Text style={[st.editT, { color: c.muted }]}>Modifica la mossa</Text>
        </Pressable>
        {edit ? (
          <View style={st.editBox}>
            <Field label="Mossa" style={{ minWidth: '100%' }}>
              <Input value={m.n} onChangeText={(v) => setM((x) => (x.n = v))} />
            </Field>
            <Field label="Tipo">
              <Select title="Tipo" value={m.t} onChange={(v) => setM((x) => (x.t = v))} options={TYPES.map((t) => ({ value: t as string, label: TYPE_IT[t] }))} />
            </Field>
            <Field label="Categoria">
              <Select title="Categoria" value={m.c} onChange={(v) => setM((x) => (x.c = v))} options={(['phys', 'spec', 'sup'] as MoveCat[]).map((k2) => ({ value: k2, label: CAT[k2] }))} />
            </Field>
            <Field label="Potenza">
              <NumInput value={m.pw} min={0} max={10} onChange={(v) => setM((x) => (x.pw = v))} />
            </Field>
            <Field label="Precisione: attributo">
              <Select title="Attributo" value={m.aa} onChange={(v) => setM((x) => (x.aa = v))} options={ALL_ATTR.map(([v, l]) => ({ value: v, label: l }))} />
            </Field>
            <Field label="Precisione: skill">
              <Select
                title="Skill"
                value={m.as}
                onChange={(v) => setM((x) => (x.as = v))}
                options={[{ value: '' as SkillKey | '', label: '-' }, ...SKILL_KEYS.map(([v, l]) => ({ value: v as SkillKey | '', label: l }))]}
              />
            </Field>
          </View>
        ) : null}
      </Animated.View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  always: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  short: { fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  pools: { flexDirection: 'row', gap: 8 },
  pool: { flex: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
  poolK: { fontFamily: F.bodySemi, fontSize: 13 },
  poolV: { fontFamily: F.displayBold, fontSize: 24, lineHeight: 28 },
  poolU: { fontFamily: F.bodySemi, fontSize: 14 },
  poolS: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  poolN: { fontFamily: F.bodySemi, fontSize: 12, marginTop: 3 },
  mc: { borderRadius: 22, marginBottom: 10, overflow: 'hidden' },
  mcH: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 10 },
  mcN: { fontFamily: F.display, fontSize: 18, lineHeight: 22 },
  sub: { fontFamily: F.bodySemi, fontSize: 12.5 },
  chip: { alignItems: 'center', minWidth: 46, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 14 },
  chipK: { fontFamily: F.bodyBold, fontSize: 10.5 },
  chipV: { fontFamily: F.display, fontSize: 18, lineHeight: 21 },
  notes: { borderRadius: 12, padding: 10, gap: 2 },
  noteT: { fontFamily: F.bodySemi, fontSize: 13 },
  mcB: { padding: 14, paddingTop: 2, gap: 8 },
  f: { gap: 3 },
  fk: { fontFamily: F.bodySemi, fontSize: 13 },
  fv: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  fvt: { fontFamily: F.bodySemi, fontSize: 15 },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  desc: { fontFamily: F.body, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  acts: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  editH: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  editT: { fontFamily: F.bodyBold, fontSize: 14 },
  editBox: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
