// Sezione «Scheda»: dati, natura, strumento, stato in battaglia, condizioni, note
import { CAN_SHARE_IMAGE, ShareCard } from './ShareCard';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useBattle, useSettings } from '../../state/store';
import { battleAttr, battleDef, battleSpDef } from '../../core/battle';
import { COND_EXCLUDE, CONDS, RANKS, TYPE_IT, TYPES } from '../../core/constants';
import { A, aIdx, NATURES } from '../../core/db';
import { clamp, clash, defense, evasion, hpMax, initiative, pain, painNet, rankBonus, skillDice, skillRankDice, spDefense, speciesOf, wpMax } from '../../core/rules';
import { abEffect, abName } from '../../core/i18n';
import {
  Btn, Dots, Expand, Input, KwText, Muted, NumInput, Pill, RankBall, Select, StatCarousel, TypeIcon, TypeTag,
} from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconClose, IconPlus } from '../../ui/icons';
import type { SecProps } from './common';
import { CondChip } from './CondChip';
import { CondLegend } from './CondLegend';
import { useColors } from '../../state/store';
import type { StyleProp, ViewStyle } from 'react-native';

/** riquadro come nelle bozze S3/S7: bianco, angoli 22, intestazione mono maiuscola */
function Card({ title, right, children, style }: { title?: string; right?: React.ReactNode; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[st.box, { backgroundColor: c.surface }, style]}>
      {title ? (
        <View style={st.boxH}>
          <Text style={[st.boxT, { color: c.muted }]}>{title.toUpperCase()}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** campo con etichetta mono piccola, come nelle bozze */
function Field({ label, children, style }: { label: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[{ flex: 1, minWidth: 130 }, style]}>
      <Text style={[st.fl, { color: c.muted }]}>{label.toUpperCase()}</Text>
      {children}
    </View>
  );
}

export default function MainSec({ s, upd, ss, onItem }: SecProps & { onItem: () => void }) {
  const { c, lang } = useSettings();
  const [share, setShare] = useState(false);
  const accs = (s.acc ?? []).filter(Boolean);
  const [accNew, setAccNew] = useState('');
  const addAcc = () => {
    const v = accNew.trim();
    if (!v) return;
    upd((x) => (x.acc = [...(x.acc ?? []).filter(Boolean), v].slice(0, 5)));
    setAccNew('');
  };
  const sp = speciesOf(s);
  // taglia e peso del Pokédex (parte metrica, es. «0,7 m» e «7 kg»): valori di partenza finché non li scrivi tu
  const dexHt = (() => {
    const m = /([\d.,]+)\s*m\b/.exec(sp?.ht ?? '');
    return m ? m[1].replace('.', ',') + ' m' : '';
  })();
  const dexWt = (() => {
    const m = /([\d.,]+)\s*kg/.exec((sp?.w ?? '') + ' ' + (sp?.ht ?? ''));
    return m ? m[1].replace('.', ',') + ' kg' : '';
  })();
  const hm = hpMax(s), w = wpMax(s), pn = pain(s), pnet = painNet(s), fainted = s.hp <= 0;
  // valori in battaglia (meteo, abilità e modificatori +/− della scheda Lotta)
  const bctx = useBattle().ctxFor(s.id);
  const dDex = battleAttr(s, bctx, 'dex') - s.attrs.dex.v;
  const clashB = Math.max(battleAttr(s, bctx, 'str'), battleAttr(s, bctx, 'spe')) + skillDice(s, 'clash');
  // dal Rank Master: +3 a PS, Volontà, Iniziativa e Difese, +2 dadi con le Skill
  const rb = rankBonus(s), mR = rb ? ' + ' + rb + ' Master' : '', mS = skillRankDice(s) ? ' + 2 Master' : '';
  const tag = (base: number, now: number, sub: string) => (now === base ? sub : sub + ' · ' + (now > base ? '+' : '−') + Math.abs(now - base) + ' in battaglia');
  const abOpts = (sp ? sp.a : []).slice();
  if (s.ability && abOpts.indexOf(s.ability) < 0) abOpts.push(s.ability);
  const ab = aIdx[s.ability] != null ? A[aIdx[s.ability]] : null;
  const nat = NATURES.find((n) => n.id === s.nature);
  const edit = ss.speciesEdit;
  const typeOpts = TYPES.map((t) => ({ value: t as string, label: TYPE_IT[t] }));

  return (
    <View>
      <Card title="Dati">
        <View style={st.fields}>
          <Field label="Specie">
            <Input value={s.species} onChangeText={(v) => upd((x) => (x.species = v))} editable={edit} />
          </Field>
          <Field label="Rank">
            <Select
              title="Rank"
              value={s.rank}
              onChange={(v) => upd((x) => (x.rank = v))}
              options={RANKS.map((r, i) => ({ value: i, label: r }))}
              icon={<RankBall rank={RANKS[s.rank]} size={22} />}
            />
          </Field>
          {edit ? (
            <>
              <Field label="Tipo 1">
                <Select title="Tipo 1" value={s.types[0]} onChange={(v) => upd((x) => (x.types[0] = v))} options={typeOpts} icon={<TypeIcon t={s.types[0]} size={22} />} />
              </Field>
              <Field label="Tipo 2">
                <Select
                  title="Tipo 2"
                  value={s.types[1] || ''}
                  onChange={(v) =>
                    upd((x) => {
                      if (v) x.types[1] = v;
                      else x.types.length = 1;
                    })
                  }
                  options={[{ value: '', label: 'Nessuno' }, ...typeOpts]}
                  icon={s.types[1] ? <TypeIcon t={s.types[1]} size={22} /> : undefined}
                />
              </Field>
            </>
          ) : (
            // tipi della specie: si vedono come nel prototipo, ma si cambiano solo modificando la specie
            <>
              <Field label="Tipo 1">
                <View style={[st.typeBox, { backgroundColor: c.soft }]}>
                  <TypeTag t={s.types[0] || 'Normal'} />
                </View>
              </Field>
              <Field label="Tipo 2">
                <View style={[st.typeBox, { backgroundColor: c.soft }]}>
                  {s.types[1] ? <TypeTag t={s.types[1]} /> : <Text style={[st.typeNone, { color: c.muted }]}>Nessuno</Text>}
                </View>
              </Field>
            </>
          )}
          <Field label="PS base">
            <NumInput value={s.baseHP} min={0} max={20} editable={edit} onChange={(v) => upd((x) => (x.baseHP = v))} />
          </Field>
          <Field label="Abilità">
            <Select
              title="Abilità"
              value={s.ability}
              onChange={(v) => upd((x) => (x.ability = v))}
              options={abOpts.map((a, i) => ({ value: a, label: abName(a, lang) + (i === 0 && sp ? ' (primaria)' : '') }))}
            />
          </Field>
          <Field label="Felicità">
            <View style={[st.dotBox, { backgroundColor: c.soft }]}>
              <Dots value={s.happiness} limit={5} onSet={(i) => upd((x) => (x.happiness = x.happiness === i ? i - 1 : i))} />
            </View>
          </Field>
          <Field label="Lealtà">
            <View style={[st.dotBox, { backgroundColor: c.soft }]}>
              <Dots value={s.loyalty} limit={5} onSet={(i) => upd((x) => (x.loyalty = x.loyalty === i ? i - 1 : i))} />
            </View>
          </Field>
          <Field label="Taglia">
            <Input value={s.size ?? dexHt} onChangeText={(v) => upd((x) => (x.size = v))} placeholder="Es. 0,4 m" />
          </Field>
          <Field label="Peso">
            <Input value={s.weight ?? dexWt} onChangeText={(v) => upd((x) => (x.weight = v))} placeholder="Es. 6 kg" />
          </Field>
        </View>
        <View style={{ marginTop: 12 }}>
          <Field label="Natura">
            <Select
              title="Natura"
              value={s.nature || NATURES[0].id}
              onChange={(v) => upd((x) => (x.nature = v))}
              options={NATURES.map((n) => ({ value: n.id, label: n.id + ' (' + n.it + ')', sub: n.keys }))}
            />
          </Field>
          {nat ? <Text style={[st.natK, { color: c.muted }]}>{nat.keys}</Text> : null}
          {nat ? (
            <Expand title={'Carattere ' + nat.it}>
              <Muted>{nat.desc} Interpretare la propria natura può far recuperare punti Volontà.</Muted>
            </Expand>
          ) : null}
        </View>
        {ab ? (
          <Expand title={'Effetto di ' + abName(s.ability, lang)}>
            <KwText text={abEffect(ab, lang)} style={{ fontSize: 15, lineHeight: 22 }} />
          </Expand>
        ) : null}
      </Card>

      <StatCarousel
        items={[
          { k: 'PS totali', v: hm, s: 'base ' + s.baseHP + ' + Vit. ' + s.attrs.vit.v + mR },
          { k: 'Difesa', v: battleDef(s, bctx), s: tag(defense(s), battleDef(s, bctx), 'Vitalità' + mR) },
          { k: 'Difesa Sp.', v: battleSpDef(s, bctx), s: tag(spDefense(s), battleSpDef(s, bctx), 'Percezione' + mR) },
          { k: 'Volontà', v: w, s: 'Percezione + 3' + mR },
          { k: 'Iniziativa', v: initiative(s) + dDex, s: tag(initiative(s), initiative(s) + dDex, 'Destr. + Allerta' + mR + ', +1d6') },
          { k: 'Elusione', v: evasion(s) + dDex, s: tag(evasion(s), evasion(s) + dDex, 'Destr. + Evasione' + mS) },
          { k: 'Contrasto', v: clashB, s: tag(clash(s), clashB, (s.attrs.spe.v > s.attrs.str.v ? 'Speciale' : 'Forza') + ' + Contrasto' + mS) },
        ]}
      />

      <Card
        title="Stato in battaglia"
        right={fainted ? <Pill text="Svenuto" tone="bad" /> : pnet > 0 ? <Pill text={'Dolore −' + pnet + ' successi'} tone="warn" /> : <Pill text="Nessuna penalità" tone="good" />}
      >
        <View style={st.btnRow}>
          {[-3, -1, 1, 3].map((d) => (
            <Btn key={d} small label={(d > 0 ? '+' : '−') + Math.abs(d)} onPress={() => upd((x) => (x.hp = clamp(x.hp + d, 0, hpMax(x))))} style={{ flex: 1 }} />
          ))}
          <Btn small kind="primary" label="Piena" onPress={() => upd((x) => (x.hp = hpMax(x)))} style={{ flex: 1.3 }} />
        </View>
        <Muted style={{ marginTop: 6 }}>
          Sotto metà dei PS (arrotondata per difetto): −1 successo. A 1 PS: −2. Non si applica ai tiri di Vitalità e Volontà. Cura massima in battaglia: 3 PS per round.
        </Muted>
        <Btn
          small
          label="Ignora 1 penalità (1 Volontà)"
          disabled={pn - s.ignored <= 0 || s.wp < 1 || s.ignored >= 3}
          onPress={() =>
            upd((x) => {
              if (x.wp >= 1 && x.ignored < 3) {
                x.wp--;
                x.ignored++;
              }
            })
          }
          style={{ alignSelf: 'flex-start', marginTop: 8 }}
        />
        <Muted style={{ marginTop: 4 }}>Penalità ignorate nella scena: {s.ignored} su 3.</Muted>
        <Text style={[st.h3, { color: c.ink }]}>Condizioni</Text>
        <View style={st.conds}>
          {CONDS.map(([k, label, bg, fg]) => {
            const on = !!s.cond?.[k];
            return (
              <CondChip
                key={k}
                label={label}
                bg={bg}
                fg={fg}
                on={on}
                onPress={() =>
                  upd((x) => {
                    x.cond = x.cond || {};
                    if (x.cond[k]) delete x.cond[k];
                    else {
                      x.cond[k] = true;
                      (COND_EXCLUDE[k] || []).forEach((e) => delete x.cond![e]);
                    }
                  })
                }
              />
            );
          })}
        </View>
        <CondLegend active={s.cond || {}} />
      </Card>

      <Card title="Accessori">
        <View style={st.acc}>
          {accs.map((a, i) => (
            <Pressable key={i + a} onPress={() => upd((x) => (x.acc = (x.acc ?? []).filter(Boolean).filter((_, k) => k !== i)))} style={[st.accChip, { borderColor: c.line }]} accessibilityLabel={'Togli ' + a}>
              <Text style={[st.accT, { color: c.ink }]}>{a}</Text>
              <IconClose size={12} color={c.muted} />
            </Pressable>
          ))}
          {accs.length < 5 ? (
            <View style={[st.accChip, { backgroundColor: c.soft, borderColor: 'transparent', paddingRight: 4 }]}>
              <TextInput value={accNew} onChangeText={setAccNew} onSubmitEditing={addAcc} placeholder="Aggiungi" placeholderTextColor={c.muted} accessibilityLabel="Nuovo accessorio" style={[st.accT, st.accIn, { color: c.ink }]} />
              {accNew.trim() ? (
                <Pressable onPress={addAcc} style={[st.accOk, { backgroundColor: c.ink }]} accessibilityLabel="Aggiungi l'accessorio">
                  <IconPlus size={14} color={c.bg} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
        <Muted style={{ marginTop: 8 }}>Fiocchi, nastri, collane… oggetti che il Pokémon indossa (non lo strumento tenuto).</Muted>
      </Card>

      <Card title="Note">
        <Input
          value={s.notes}
          onChangeText={(v) => upd((x) => (x.notes = v))}
          placeholder="Appunti sul Pokémon"
          multiline
          textAlignVertical="top"
          style={{ minHeight: 110, height: undefined, paddingTop: 10 }}
        />
      </Card>
      {CAN_SHARE_IMAGE ? (
        <>
          <Btn label="Invia la scheda come immagine" onPress={() => setShare(true)} style={{ marginTop: 4 }} />
          <ShareCard s={s} visible={share} onClose={() => setShare(false)} />
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  box: { borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, marginTop: 10, gap: 8 },
  boxH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  boxT: { fontFamily: F.mono, fontSize: 10.5 },
  fl: { fontFamily: F.mono, fontSize: 10, marginBottom: 4 },
  dotBox: { height: 54, borderRadius: 20, paddingHorizontal: 16, justifyContent: 'center' },
  typeBox: { height: 54, borderRadius: 20, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' },
  typeNone: { fontFamily: F.bodyBold, fontSize: 15 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  natK: { fontFamily: F.bodySemi, fontSize: 14, marginTop: 6 },
  acc: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, borderRadius: 19, borderWidth: 1.5, paddingHorizontal: 14 },
  accT: { fontFamily: F.bodyBold, fontSize: 14 },
  accIn: { width: 110, padding: 0, backgroundColor: 'transparent' },
  accOk: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 10, marginTop: 12 },
  itemIc: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemN: { fontFamily: F.bodyBold, fontSize: 16 },
  itemE: { fontFamily: F.body, fontSize: 14, lineHeight: 19 },
  gauges: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 6 },
  hpHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  k: { fontFamily: F.display, fontSize: 17 },
  btnRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  h3: { fontFamily: F.display, fontSize: 16, marginTop: 16, marginBottom: 8 },
  conds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
