// Linguetta «Lotta» della scheda (bozza S2): iniziativa e difese, poi le mosse da consultare con i dadi GIÀ CALCOLATI
// (STAB, abilità, meteo, campo, efficacia, modificatori temporanei, dolore…), e sotto il «Campo di battaglia» della 3.0
// per alzare/abbassare le statistiche, scegliere meteo e campo, attivare l'abilità. Così dal vivo sai quanto tirare.
// Regola del gruppo: nella scheda le mosse si consultano soltanto, si usano in lotta da «Incontri».
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useBattle, useSettings } from '../../state/store';
import { battleDef, battleSpDef } from '../../core/battle';
import { movePools } from '../../core/rules';
import { abName } from '../../core/i18n';
import { BattleCard } from './BattleCard';
import type { Session } from './common';
import type { Sheet } from '../../core/types';
import { initiative } from '../../core/sheetRules';
import { M, mIdx } from '../../core/db';
import { mvEffect, mvName } from '../../core/i18n';
import { typePill } from '../../ui/poster';
import { TYPE_IT } from '../../core/constants';
import { useOverlay } from '../../ui/overlay';
import { F } from '../../ui/theme';
import { CAT } from './moveLabels';

export default function LottaSec({ s, upd, onAdd, onIncontri, remote, ss, setSS }: { s: Sheet; upd: (fn: (x: Sheet) => void) => void; onAdd: () => void; onIncontri?: () => void; remote?: boolean; ss: Session; setSS: (fn: (x: Session) => Session) => void }) {
  const { c, lang } = useSettings();
  const ov = useOverlay();
  const [open, setOpen] = useState<number | null>(null);
  const ctx = useBattle().ctxFor(s.id);
  const ab = (n: string) => abName(n, lang);
  const tiles: [string, number][] = [
    ['INIZIATIVA', initiative(s)],
    ['DIFESA', battleDef(s, ctx)],
    ['DIF. SPEC.', battleSpDef(s, ctx)],
  ];
  const parts = (p: [string, number][]) => p.map(([l, v]) => l + (v < 0 ? ' −' + -v : ' ' + v)).join(' + ');
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {tiles.map(([k, v]) => (
          <View key={k} style={[st.tile, { backgroundColor: c.surface }]}>
            <Text style={[st.tileK, { color: c.muted }]}>{k}</Text>
            <Text style={[st.tileV, { color: c.ink }]}>{v}</Text>
          </View>
        ))}
      </View>
      {s.moves.map((m, i) => {
        const md = mIdx[m.n] != null ? M[mIdx[m.n]] : null;
        const fx = (md && mvEffect(md, lang)) || m.ex || '';
        const pools = movePools(s, m, ctx, ab);
        const bt = pools.battle;
        // note che cambiano il tiro: successi in meno, mai mancare, critico…
        const notes: string[] = [];
        if (bt.neverMiss) notes.push('Non manca mai');
        if (pools.lowAcc) notes.push('−' + pools.lowAcc + ' succ. (bassa precisione)');
        if (pools.accDown) notes.push('−' + pools.accDown + ' succ. (precisione ridotta)');
        if (pools.pain) notes.push('Dolore −' + pools.pain + ' succ.');
        if (bt.alwaysCrit) notes.push('Sempre critico');
        const isOpen = open === i;
        return (
          <Pressable
            key={m.n + i}
            onPress={() => setOpen(isOpen ? null : i)}
            onLongPress={
              remote
                ? undefined
                : () =>
                    ov.confirm('Togli la mossa', 'Vuoi togliere ' + mvName(m.n, lang) + ' dalle mosse di ' + (s.name || s.species) + '?', 'Togli', () =>
                      upd((x) => void x.moves.splice(i, 1)),
                    true)
            }
            style={({ pressed }) => [st.move, { backgroundColor: c.surface, opacity: pressed ? 0.85 : 1 }]}
            accessibilityRole="button"
            accessibilityState={{ expanded: isOpen }}
            accessibilityLabel={mvName(m.n, lang) + ', ' + CAT[m.c] + (remote ? '' : '. Tieni premuto per toglierla')}
          >
            <View style={[st.stripe, { backgroundColor: typePill(m.t)[0] }]} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <Text style={[st.mN, { color: c.ink }]}>{mvName(m.n, lang)}</Text>
                <Text style={[st.mC, { color: c.muted }]}>{CAT[m.c] + ' · ' + (TYPE_IT[m.t] || m.t)}</Text>
              </View>
              <View style={st.pools}>
                <View style={[st.pool, { backgroundColor: c.soft }]}>
                  <Text style={[st.poolK, { color: c.muted }]}>PRECISIONE</Text>
                  <Text style={[st.poolV, { color: c.ink }]}>
                    {pools.acc.pool}
                    <Text style={[st.poolU, { color: c.muted }]}>{pools.acc.pool === 1 ? ' dado' : ' dadi'}</Text>
                  </Text>
                </View>
                <View style={[st.pool, { backgroundColor: c.soft }]}>
                  <Text style={[st.poolK, { color: c.muted }]}>DANNO</Text>
                  {pools.dmg ? (
                    <Text style={[st.poolV, { color: c.ink }]}>
                      {pools.dmg.pool}
                      <Text style={[st.poolU, { color: c.muted }]}>{(pools.dmg.pool === 1 ? ' dado' : ' dadi') + ' − Dif.'}</Text>
                    </Text>
                  ) : (
                    <Text style={[st.poolU, { color: c.muted, marginTop: 4 }]}>Supporto</Text>
                  )}
                </View>
              </View>
              {notes.length ? <Text style={[st.mA, { color: c.warn }]}>{notes.join(' · ').toUpperCase()}</Text> : null}
              {isOpen ? (
                <View style={{ gap: 3, marginTop: 4 }}>
                  <Text style={[st.mD, { color: c.muted }]}>{'Precisione: ' + parts(pools.acc.parts)}</Text>
                  {pools.dmg ? (
                    <Text style={[st.mD, { color: c.muted }]}>
                      {'Danno: ' + parts(pools.dmg.parts) + ' − Difesa del bersaglio' + (bt.dmgMinus ? ', −' + bt.dmgMinus + ' al totale' : '') + (bt.effDmg ? ', −' + Math.abs(bt.effDmg) + ' (resistenza, minimo 1)' : '')}
                    </Text>
                  ) : null}
                  {fx ? <Text style={[st.mFx, { color: c.ink }]}>{fx}</Text> : null}
                </View>
              ) : (
                <Text style={[st.mHint, { color: c.muted }]}>Tocca per il conto e l’effetto</Text>
              )}
            </View>
          </Pressable>
        );
      })}
      {!s.moves.length ? <Text style={[st.note, { color: c.muted, backgroundColor: c.soft }]}>Nessuna mossa per ora.</Text> : null}
      {remote ? null : (
        <Pressable onPress={onAdd} style={({ pressed }) => [st.add, { borderColor: c.line, opacity: pressed ? 0.7 : 1 }]} accessibilityRole="button">
          <Text style={[st.addT, { color: c.ink }]}>+ Aggiungi una mossa</Text>
        </Pressable>
      )}
      {/* campo di battaglia (come nella 3.0): meteo, campo, efficacia, abilità, statistiche alzate/abbassate, condizioni */}
      <BattleCard
        s={s}
        actionsUsed={ss.actionsUsed}
        foeDef={ss.dmg.foe}
        setFoeDef={(v) => setSS((x) => ({ ...x, dmg: { ...x.dmg, foe: Math.max(0, Math.min(12, v)) } }))}
        onRoundChange={(reset) => {
          setSS((x) => ({ ...x, actionsUsed: 0, wpMode: '', msg: '', critMove: reset ? {} : x.critMove }));
          if (reset && !remote) upd((x) => (x.ignored = 0));
        }}
      />
      <Pressable onPress={onIncontri} disabled={!onIncontri} style={[st.note, { backgroundColor: c.soft }]} accessibilityRole={onIncontri ? 'link' : 'text'}>
        <Text style={[st.noteT, { color: c.muted }]}>
          Qui le mosse si consultano soltanto. Si usano in lotta, da <Text style={{ fontFamily: F.bodyBold, color: c.ink }}>Incontri</Text>
          {onIncontri ? ' ›' : '.'}
        </Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  tile: { flex: 1, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 12 },
  tileK: { fontFamily: F.mono, fontSize: 10 },
  tileV: { fontFamily: F.display, fontSize: 20 },
  move: { borderRadius: 22, paddingVertical: 10, paddingRight: 10, paddingLeft: 14, flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  stripe: { width: 8, borderRadius: 4 },
  mN: { fontFamily: F.bodyBold, fontSize: 16 },
  mC: { fontFamily: F.body, fontSize: 12 },
  mA: { fontFamily: F.mono, fontSize: 10.5 },
  mD: { fontFamily: F.body, fontSize: 12.5 },
  pools: { flexDirection: 'row', gap: 8, marginTop: 4 },
  pool: { flex: 1, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 10 },
  poolK: { fontFamily: F.mono, fontSize: 9.5, letterSpacing: 0.5 },
  poolV: { fontFamily: F.display, fontSize: 22 },
  poolU: { fontFamily: F.body, fontSize: 12 },
  mHint: { fontFamily: F.body, fontSize: 11.5, marginTop: 2 },
  mFx: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18, marginTop: 4 },
  add: { height: 44, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  addT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  note: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
  noteT: { fontFamily: F.body, fontSize: 13, lineHeight: 19 },
});
