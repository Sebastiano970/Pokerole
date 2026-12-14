// Sezione «Lotta»: mosse (chiuse a tendina, con i dadi già calcolati) e campo di battaglia
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useBattle, useSettings } from '../../state/store';
import { RANKS } from '../../core/constants';
import { mIdx } from '../../core/db';
import { attrValue, d6, damageRoll, makeRoll, movePools, scoreRoll, skillDice, speciesOf } from '../../core/rules';
import { abName, mvName } from '../../core/i18n';
import { Card, inkOn, Muted, useAccent } from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconPlus } from '../../ui/icons';
import { pushLog, RollBox, type SecProps } from './common';
import { MoveCard } from './MoveCard';
import { BattleCard } from './BattleCard';

export default function MovesSec({ s, upd, ss, setSS, onAdd }: SecProps & { onAdd: () => void }) {
  const { c, lang } = useSettings();
  const tint = useAccent();
  const nameOf = (n: string) => (mIdx[n] != null ? mvName(n, lang) : n);
  const ctx = useBattle().ctxFor(s.id);
  const sp = speciesOf(s);
  const rk: Record<string, number> = {};
  if (sp) sp.m.forEach((x) => (rk[x[0]] = RANKS.indexOf(x[2] as (typeof RANKS)[number])));
  const spAvail = sp ? sp.m.filter((x) => RANKS.indexOf(x[2] as (typeof RANKS)[number]) <= s.rank && mIdx[x[0]] != null && !s.moves.some((y) => y.n === x[0])).length : 0;
  const sorted = s.moves
    .map((m, i) => ({ m, i, r: rk[m.n] == null || rk[m.n] < 0 ? 99 : rk[m.n] }))
    .sort((a, b) => a.r - b.r || a.i - b.i);

  const acc = (i: number) =>
    setSS((x) => {
      if (x.actionsUsed >= 5) return { ...x, msg: 'Hai già usato le 5 azioni del round. Passa al round successivo.' };
      const m = s.moves[i];
      const req = x.actionsUsed + 1;
      // i modificatori temporanei entrano come dadi extra
      const pools = movePools(s, m, ctx);
      const bonus = pools.acc.pool - Math.max(0, attrValue(s, m.aa) + skillDice(s, m.as));
      let r = makeRoll(s, m.aa, m.as, bonus, req, true, nameOf(m.n) + ' (precisione, azione ' + req + ')');
      // Aiutofuoco & co.: il dolore non toglie successi alle mosse del loro tipo
      if (!pools.pain && r.painApplies) r = scoreRoll(s, { ...r, painApplies: false });
      // Bassa precisione e Precisione ridotta tolgono successi
      if (pools.lowAcc + pools.accDown) r = scoreRoll(s, { ...r, minus: pools.lowAcc + pools.accDown });
      // Alto tasso di critico: bastano 2 successi in più (1 con Fortunello)
      if (pools.battle.critAt !== 3) r = scoreRoll(s, { ...r, critAt: pools.battle.critAt });
      return {
        ...x, roll: r, rollN: x.rollN + 1, actionsUsed: x.actionsUsed + 1, critMove: { ...x.critMove, [i]: r.crit }, msg: '',
        log: pushLog(x, r.label + ': ' + r.pool + ' dadi [' + r.dice.join(' ') + '] = ' + r.net + ' succ. su ' + r.req + ' - ' + r.out),
      };
    });
  const dmg = (i: number) =>
    setSS((x) => {
      const m = s.moves[i];
      if (m.c === 'sup') return x;
      const r = { ...damageRoll(s, m, !!x.critMove[i], x.dmg.foe, x.dmg.extra, ctx, (n) => abName(n, lang)), label: nameOf(m.n) + ' (danno)' };
      return {
        ...x, roll: r, rollN: x.rollN + 1, critMove: { ...x.critMove, [i]: false }, msg: '',
        log: pushLog(x, nameOf(m.n) + ' danno: ' + r.pool + ' dadi [' + r.dice.join(' ') + '] = ' + r.net),
      };
    });
  const spendWP = (mode: 'chances' | 'fate') => {
    const r = ss.roll;
    if (!r || r.isDmg || s.wp < 1) return;
    if (ss.wpMode && ss.wpMode !== mode) {
      setSS((x) => ({ ...x, msg: 'Tentare la sorte e Sfidare il destino non si usano nello stesso round.' }));
      return;
    }
    const nr = { ...r, dice: r.dice.slice() };
    if (mode === 'chances') {
      const idx = nr.dice.findIndex((d) => d < 4);
      if (idx < 0 || r.rerolled) {
        setSS((x) => ({ ...x, msg: 'Nessun dado fallito da ritirare.' }));
        return;
      }
      nr.dice[idx] = d6(1)[0];
      nr.rerolled = true;
    } else {
      if (r.auto >= 1) {
        setSS((x) => ({ ...x, msg: 'Sfidare il destino già usato su questo tiro.' }));
        return;
      }
      nr.auto = 1;
    }
    upd((x) => (x.wp = Math.max(0, x.wp - 1)));
    const fin = scoreRoll({ ...s, wp: s.wp - 1 }, nr);
    setSS((x) => ({
      ...x, roll: fin, rollN: x.rollN + 1, wpMode: mode, msg: '',
      log: pushLog(x, fin.label + ': ' + fin.pool + ' dadi [' + fin.dice.join(' ') + '] = ' + fin.net + ' succ. su ' + fin.req + ' - ' + fin.out),
    }));
  };
  const box = <RollBox s={s} ss={ss} onChances={() => spendWP('chances')} onFate={() => spendWP('fate')} />;

  return (
    <View>
      <View style={st.addRow}>
        <Pressable onPress={onAdd} style={({ pressed }) => [st.big, { backgroundColor: tint, opacity: pressed ? 0.85 : 1 }]}>
          <View style={st.plus}>
            <IconPlus color={tint} size={22} stroke={3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[st.bigT, { color: inkOn(tint) }]}>Aggiungi una mossa</Text>
            <Text style={[st.bigS, { color: inkOn(tint), opacity: 0.85 }]}>{spAvail ? spAvail + ' disponibili per la specie al tuo Rank, oppure cerca nel Movedex' : 'Cerca nel Movedex'}</Text>
          </View>
        </Pressable>
      </View>
      {ss.msg ? (
        <View style={[st.banner, { backgroundColor: c.warnSoft }]}>
          <Text style={{ fontFamily: F.bodySemi, color: c.warn, fontSize: 15 }}>{ss.msg}</Text>
        </View>
      ) : null}
      {ss.roll && (ss.roll.isDmg || ss.roll.isAcc) ? <Card title="Ultimo tiro">{box}</Card> : null}
      {!s.moves.length ? <Muted style={{ textAlign: 'center', marginVertical: 16 }}>Nessuna mossa. Aggiungine una dall'elenco della specie o dal Movedex.</Muted> : null}
      {sorted.map(({ m, i }) => (
        <MoveCard
          key={i + m.n}
          s={s}
          m={m}
          i={i}
          ss={ss}
          ctx={ctx}
          upd={upd}
          onAcc={() => acc(i)}
          onDmg={() => dmg(i)}
          onDel={() => {
            upd((x) => x.moves.splice(i, 1));
            setSS((x) => ({ ...x, critMove: {} }));
          }}
        />
      ))}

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
    </View>
  );
}

const st = StyleSheet.create({
  addRow: { marginBottom: 10 },
  big: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14 },
  plus: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.display, fontSize: 18, color: '#fff' },
  bigS: { fontFamily: F.bodySemi, fontSize: 13, color: 'rgba(255,255,255,0.88)' },
  banner: { borderRadius: 12, padding: 12, marginBottom: 12 },
});
