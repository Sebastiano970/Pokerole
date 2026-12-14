// «Campo di battaglia»: round, efficacia, meteo, campo, abilità e modificatori temporanei delle statistiche
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useBattle, useSettings } from '../../state/store';
import type { AttrKey, Sheet } from '../../core/types';
import { battleAttr, battleDef, battleSpDef, bonusFor, EFFECTS, type ModKey, passiveBonuses, sheetAttr, TERRAINS, WEATHERS } from '../../core/battle';
import { abilityInfo, permBonus } from '../../core/abilities';
import { abName } from '../../core/i18n';
import { Btn, Card, Muted, Press, useAccent } from '../../ui/kit';
import { usePopOnChange } from '../../ui/motion';
import { F } from '../../ui/theme';
import { CondChip } from './CondChip';

const MODS: [ModKey, string][] = [
  ['str', 'Forza'], ['dex', 'Destrezza'], ['vit', 'Vitalità'], ['spe', 'Speciale'], ['ins', 'Percezione'],
  ['def', 'Difesa'], ['spdef', 'Difesa Sp.'], ['acc', 'Precisione'],
];

/** numero che "salta" quando cambia */
function PopNum({ v, style }: { v: string | number; style: object }) {
  const pop = usePopOnChange(v, 0.7);
  return <Animated.Text style={[style, { transform: [{ scale: pop }] }]}>{v}</Animated.Text>;
}

export function BattleCard({ s, actionsUsed, onRoundChange, foeDef, setFoeDef }: {
  s: Sheet;
  actionsUsed: number;
  /** il round è cambiato o ripartito: la sessione azzera le azioni */
  onRoundChange: (reset: boolean) => void;
  foeDef: number;
  setFoeDef: (v: number) => void;
}) {
  const { c, lang } = useSettings();
  const tint = useAccent();
  const bt = useBattle();
  const ctx = bt.ctxFor(s.id);
  const bonuses = passiveBonuses(s, ctx, (n) => abName(n, lang));
  const weather = WEATHERS.find((w) => w.k === ctx.weather);
  const terrain = TERRAINS.find((t) => t.k === ctx.terrain);
  const info = abilityInfo(s, ctx);
  const perm = permBonus(s);
  const AB = abName(s.ability, lang);
  const value = (k: ModKey) => (k === 'acc' ? bonusFor(s, ctx, 'acc') : k === 'def' ? battleDef(s, ctx) : k === 'spdef' ? battleSpDef(s, ctx) : battleAttr(s, ctx, k as AttrKey));
  const baseOf = (k: ModKey) => (k === 'acc' ? 0 : k === 'def' ? sheetAttr(s, 'vit') : k === 'spdef' ? sheetAttr(s, 'ins') : sheetAttr(s, k as AttrKey));

  const step = (label: string, onPress: () => void, disabled?: boolean) => (
    <Press onPress={onPress} disabled={disabled} style={[st.sb, { backgroundColor: c.surface, opacity: disabled ? 0.4 : 1 }]} accessibilityLabel={label}>
      <Text style={[st.sbT, { color: c.ink }]}>{label.startsWith('Meno') ? '−' : '+'}</Text>
    </Press>
  );

  return (
    <Card title="Campo di battaglia">
      {/* tutto in un riquadro morbido, come nel prototipo */}
      <View style={[st.box, { backgroundColor: c.soft }]}>
      {/* round */}
      <View style={st.round}>
        <View style={{ flex: 1 }}>
          <Text style={[st.k, { color: c.ink }]}>Round</Text>
          <Text style={[st.small, { color: c.muted }]}>Azioni usate {actionsUsed} su 5</Text>
        </View>
        {step('Meno un round', () => {
          bt.setRound(bt.b.round - 1);
          onRoundChange(false);
        }, bt.b.round <= 1)}
        <PopNum v={bt.b.round} style={[st.roundV, { color: c.ink }]} />
        {step('Più un round', () => {
          bt.setRound(bt.b.round + 1);
          // Acceleratore: +1 Destrezza a ogni fine round, fino a 3
          if (info.trig?.kind === 'count' && info.trig.perRound) bt.setAb(s.id, Math.min(info.trig.max, info.level + 1));
          onRoundChange(false);
        })}
      </View>
      <Btn
        small
        label="Azzera round"
        style={{ alignSelf: 'flex-start', marginTop: 8, backgroundColor: c.surface }}
        onPress={() => {
          bt.resetRound();
          onRoundChange(true);
        }}
      />

      {/* efficacia */}
      <Text style={[st.h, { color: c.ink }]}>Efficacia della prossima mossa</Text>
      <View style={st.chips}>
        {EFFECTS.map((e) => (
          <CondChip key={e.k} label={e.label + (e.dmg > 0 ? ' +' : ' −') + Math.abs(e.dmg)} bg={tint} fg="#fff" on={ctx.eff === e.k} onPress={() => bt.setEff(s.id, e.k)} />
        ))}
      </View>

      {/* meteo */}
      <Text style={[st.h, { color: c.ink }]}>Meteo</Text>
      <View style={st.chips}>
        {WEATHERS.map((w) => (
          <CondChip key={w.k} label={w.label} bg={w.color} fg={w.ink} on={ctx.weather === w.k} onPress={() => bt.setWeather(w.k)} />
        ))}
      </View>
      <Text style={[st.h, { color: c.ink }]}>Campo</Text>
      <View style={st.chips}>
        {TERRAINS.map((t) => (
          <CondChip key={t.k} label={t.label} bg={t.color} fg={t.ink} on={ctx.terrain === t.k} onPress={() => bt.setTerrain(t.k)} />
        ))}
      </View>

      {/* abilità */}
      <Text style={[st.h, { color: c.ink }]}>Abilità: {AB}</Text>
      <View style={[st.ab, { borderColor: info.active ? c.ok : c.line }]}>
        <View style={st.abRow}>
          <Text style={[st.fxT, { color: c.muted, flex: 1 }]}>
            {info.known ? info.when : 'Non cambia statistiche né dadi: leggi l\'effetto nella Scheda.'}
          </Text>
          {info.known && !info.trig ? (
            <View style={[st.state, { backgroundColor: info.active ? c.okSoft : c.surface }]}>
              <Text style={[st.stateT, { color: info.active ? c.ok : c.muted }]}>{info.active ? 'Attiva' : 'Spenta'}</Text>
            </View>
          ) : null}
        </View>
        {Object.keys(perm).length ? (
          <Text style={[st.fxT, { color: c.ok }]}>
            {Object.entries(perm).map(([k, v]) => MODS.find((m) => m[0] === k)?.[1] + ' +' + v).join(', ')} sempre, anche oltre il massimo
          </Text>
        ) : null}
        {info.trig?.kind === 'toggle' ? (
          <View style={st.chips}>
            <CondChip label={info.trig.label} bg={c.ok} fg="#fff" on={info.level > 0} onPress={() => bt.setAb(s.id, info.level ? 0 : 1)} />
          </View>
        ) : null}
        {info.trig?.kind === 'count' ? (
          <View style={st.round}>
            <Text style={[st.fxT, { color: c.ink, flex: 1 }]}>{info.trig.label}</Text>
            {step('Meno attivazioni', () => bt.setAb(s.id, info.level - 1), info.level <= 0)}
            <PopNum v={info.level + ' / ' + info.trig.max} style={[st.modM, { color: c.ink, minWidth: 48 }]} />
            {step('Più attivazioni', () => bt.setAb(s.id, info.level + 1), info.level >= info.trig.max)}
          </View>
        ) : null}
        {info.trig?.kind === 'choice' ? (
          <View style={st.chips}>
            {info.trig.options.map((o, i) => (
              <CondChip key={o} label={o} bg={c.ok} fg="#fff" on={info.level === i + 1} onPress={() => bt.setAb(s.id, info.level === i + 1 ? 0 : i + 1)} />
            ))}
          </View>
        ) : null}
      </View>

      {weather || terrain || bonuses.length ? (
        <View style={[st.fx, { backgroundColor: c.surface }]}>
          {weather ? <Text style={[st.fxT, { color: c.ink }]}>{weather.label}: {weather.note}.</Text> : null}
          {terrain ? <Text style={[st.fxT, { color: c.ink }]}>{terrain.label}: {terrain.note}.</Text> : null}
          {s.ability === 'Cloud Nine' || s.ability === 'Air Lock' ? (
            <Text style={[st.fxT, { color: c.ink }]}>{abName(s.ability, lang)}: il meteo non ha effetto su questo Pokémon.</Text>
          ) : null}
          {bonuses.map((b, i) => (
            <Text key={i} style={[st.fxT, { color: c.ok }]}>
              {b.from}: {MODS.find((m) => m[0] === b.key)?.[1]} +{b.value}
            </Text>
          ))}
        </View>
      ) : null}

      {/* modificatori */}
      <Text style={[st.h, { color: c.ink }]}>Modificatori</Text>
      <View style={{ gap: 6 }}>
        {MODS.map(([k, l]) => {
          const mod = ctx.mods[k] || 0;
          const v = value(k);
          const diff = v - baseOf(k);
          return (
            <View key={k} style={[st.mod, { borderColor: c.line }]}>
              <Text style={[st.modL, { color: c.ink }]}>{l}</Text>
              <PopNum v={k === 'acc' ? '' : v} style={[st.modV, { color: diff > 0 ? c.ok : diff < 0 ? c.danger : c.ink }]} />
              <Text style={[st.modB, { color: c.muted }]}>{k === 'acc' ? (v > 0 ? '+' + v + ' dadi' : v < 0 ? '−' + -v + ' succ.' : '') : diff ? 'base ' + baseOf(k) : ''}</Text>
              {step('Meno ' + l, () => bt.addMod(s.id, k, -1), mod <= -6)}
              <PopNum v={mod > 0 ? '+' + mod : mod < 0 ? '−' + -mod : '0'} style={[st.modM, { color: mod > 0 ? c.ok : mod < 0 ? c.danger : c.muted }]} />
              {step('Più ' + l, () => bt.addMod(s.id, k, 1), mod >= 6)}
            </View>
          );
        })}
      </View>
      <Muted style={{ marginTop: 8 }}>Valgono fino a «Azzera round», che toglie anche efficacia e modificatori di tutti i Pokémon.</Muted>

      {/* difesa del bersaglio per i tiri di danno fatti nell'app */}
      <View style={[st.round, { marginTop: 14 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[st.k, { color: c.muted }]}>Difesa del bersaglio</Text>
          <Text style={[st.small, { color: c.muted }]}>Tolta ai dadi quando tiri il danno qui</Text>
        </View>
        {step('Meno difesa', () => setFoeDef(foeDef - 1), foeDef <= 0)}
        <PopNum v={foeDef} style={[st.roundV, { color: c.ink, fontSize: 20 }]} />
        {step('Più difesa', () => setFoeDef(foeDef + 1), foeDef >= 12)}
      </View>
      </View>
    </Card>
  );
}

const st = StyleSheet.create({
  box: { borderRadius: 28, padding: 16 },
  round: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  k: { fontFamily: F.bodyBold, fontSize: 14 },
  small: { fontFamily: F.body, fontSize: 12.5 },
  roundV: { fontFamily: F.display, fontSize: 26, minWidth: 36, textAlign: 'center' },
  sb: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sbT: { fontFamily: F.bodyBold, fontSize: 20, marginTop: -2 },
  h: { fontFamily: F.display, fontSize: 16, marginTop: 16, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fx: { borderRadius: 12, padding: 10, gap: 3, marginTop: 10 },
  ab: { borderWidth: 1.5, borderRadius: 14, padding: 10, gap: 8 },
  abRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  state: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  stateT: { fontFamily: F.bodyBold, fontSize: 12 },
  fxT: { fontFamily: F.bodySemi, fontSize: 13, lineHeight: 18 },
  mod: { flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, paddingBottom: 6 },
  modL: { flex: 1, fontFamily: F.bodySemi, fontSize: 15 },
  modV: { fontFamily: F.display, fontSize: 18, minWidth: 22, textAlign: 'right' },
  modB: { fontFamily: F.body, fontSize: 11, minWidth: 44 },
  modM: { fontFamily: F.display, fontSize: 16, minWidth: 30, textAlign: 'center' },
});
