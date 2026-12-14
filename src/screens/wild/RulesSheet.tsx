// Regole e ricerca (Master): un foglio che si apre da Selvatici e dalla finestra dei turni.
// Senza testo mostra le regole per sezione; scrivendo cerca insieme regole, mosse e abilità (italiano e inglese).
// Toccando una mossa o un'abilità si apre la scheda completa lì dentro (senza lasciare la pagina in cui sei).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSettings } from '../../state/store';
import { BottomSheet } from '../../ui/overlay';
import { KwText, Muted, TypeTag } from '../../ui/kit';
import { IconClose, IconSearch } from '../../ui/icons';
import { F } from '../../ui/theme';
import { RULES, searchRef, type RuleItem, type RuleSection } from '../../core/rulesRef';
import Svg, { Path } from 'react-native-svg';
import { AtTable, EffectCalc } from '../rules/AtTable';
import { A, M } from '../../core/db';
import { abDesc, abEffect, abName, altName, attrText, mvDesc, mvEffect, mvName } from '../../core/i18n';

// apertura del foglio da qualsiasi punto dell'app
let open = false;
const ls = new Set<() => void>();
export const openRules = () => {
  open = true;
  ls.forEach((f) => f());
};
const closeRules = () => {
  open = false;
  ls.forEach((f) => f());
};
const useRulesOpen = () =>
  useSyncExternalStore(
    (f) => {
      ls.add(f);
      return () => {
        ls.delete(f);
      };
    },
    () => open,
  );

const RECENT = 'pokerole-regole-recenti';
const CAT_IT: Record<string, string> = { Physical: 'Fisica', Special: 'Speciale', Support: 'Supporto' };

function Rule({ item, sec }: { item: RuleItem; sec?: string }) {
  const { c } = useSettings();
  return (
    <View style={[st.rule, { backgroundColor: c.soft }]}>
      <Text style={[st.ruleT, { color: c.ink }]}>
        {item.t}
        {sec ? <Text style={{ color: c.muted, fontFamily: F.body }}>{'  ' + sec}</Text> : null}
      </Text>
      <Text style={[st.ruleD, { color: c.ink }]}>{item.d}</Text>
    </View>
  );
}

const SEC_COL = ['#D8402B', '#1BA6CF', '#2E9E62', '#7A4FB0', '#D93A4A', '#B07A00', '#0B6F8F', '#13202A', '#FF5C8A', '#2B93C8'];

/** una sezione del manuale (bozza R1): numero colorato, titolo, quante regole e pagine; si apre a tendina */
function SecCard({ sec, i }: { sec: RuleSection; i: number }) {
  const { c } = useSettings();
  const [on, setOn] = useState(false);
  return (
    <View style={[st.sec, { backgroundColor: c.surface }]}>
      <Pressable onPress={() => setOn((v) => !v)} style={st.secRow} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={sec.title}>
        <View style={[st.secNo, { backgroundColor: SEC_COL[i % SEC_COL.length] }]}>
          <Text style={st.secNoT}>{String(i + 1).padStart(2, '0')}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.secT, { color: c.ink }]} numberOfLines={1}>
            {sec.title}
          </Text>
          <Text style={[st.secS, { color: c.muted }]}>{sec.items.length + (sec.items.length === 1 ? ' REGOLA' : ' REGOLE') + (sec.p ? ' · ' + sec.p.toUpperCase() : '')}</Text>
        </View>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}>
          <Path d="M6 9l6 6 6-6" />
        </Svg>
      </Pressable>
      {on ? (
        <View style={{ gap: 6, paddingHorizontal: 12, paddingBottom: 12 }}>
          {sec.items.map((it) => (
            <Rule key={it.t} item={it} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** contenuto delle Regole: ricerca, sezioni, mosse e abilità (si usa nel foglio e nell'app Regole) */
export function RulesBody({ table }: { table?: boolean } = {}) {
  const { c, lang } = useSettings();
  const [openK, setOpenK] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(RECENT)
      .then((v) => v && setRecent(JSON.parse(v)))
      .catch(() => {});
  }, []);
  const found = useMemo(() => searchRef(q), [q]);
  const remember = (v: string) => {
    const t = v.trim();
    if (t.length < 2) return;
    const next = [t, ...recent.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8);
    setRecent(next);
    AsyncStorage.setItem(RECENT, JSON.stringify(next)).catch(() => {});
  };
  // tocco su un risultato: si apre (o si chiude) la scheda completa
  const toggle = (k: string) => {
    remember(q);
    setOpenK((x) => (x === k ? null : k));
  };
  const empty = q.trim().length > 0 && !found.rules.length && !found.moves.length && !found.abils.length;

  return (
    <>
      <View style={[st.search, { backgroundColor: c.surface, borderColor: '#1BA6CF' }]}>
        <IconSearch size={18} color="#0B6F8F" />
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => remember(q)}
          placeholder="Regola, mossa o abilità"
          placeholderTextColor={c.muted}
          style={[st.in, { color: c.ink }]}
          accessibilityLabel="Cerca regole, mosse e abilità"
          autoCorrect={false}
          returnKeyType="search"
        />
        {q ? (
          <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Cancella la ricerca">
            <IconClose size={16} color={c.muted} />
          </Pressable>
        ) : null}
      </View>

      {!q.trim() ? (
        <>
          {recent.length ? (
            <View style={st.chips}>
              {recent.map((r) => (
                <Pressable key={r} onPress={() => setQ(r)} style={[st.chip, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel={'Cerca di nuovo ' + r}>
                  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18 M12 7v5l3 2" />
                  </Svg>
                  <Text style={[st.chipT, { color: c.ink }]}>{r}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {table ? (
            <View style={{ gap: 14, marginBottom: 14 }}>
              <AtTable />
              <EffectCalc />
            </View>
          ) : null}
          <View style={st.secHead}>
            <Text style={[st.secH, { color: c.ink }]}>Regole per sezione</Text>
            <Text style={[st.secN, { color: c.muted }]}>{RULES.length + ' SEZIONI'}</Text>
          </View>
          <View style={{ gap: 8 }}>
            {RULES.map((sec, i) => (
              <SecCard key={sec.k} sec={sec} i={i} />
            ))}
          </View>
          <Muted style={{ marginTop: 14 }}>Riassunto del manuale base: le pagine indicano dove leggere la regola completa. L’efficacia segue la regola del vostro gruppo.</Muted>
        </>
      ) : (
        <View style={{ gap: 6, marginTop: 4 }}>
          {found.rules.length ? <Text style={[st.h, { color: c.muted }]}>Regole</Text> : null}
          {found.rules.map((r) => (
            <Rule key={r.sec.k + r.item.t} item={r.item} sec={r.sec.title} />
          ))}
          {found.moves.length ? <Text style={[st.h, { color: c.muted }]}>Mosse</Text> : null}
          {found.moves.map((i) => {
            const m = M[i];
            const alt = altName(m.n, false, lang);
            const on = openK === 'm' + i;
            return (
              <Pressable key={'m' + i} onPress={() => toggle('m' + i)} style={({ pressed }) => [st.res, { backgroundColor: c.soft, opacity: pressed ? 0.8 : 1 }]} accessibilityRole="button" accessibilityState={{ expanded: on }}>
                <View style={st.resTop}>
                  <Text style={[st.resN, { color: c.ink }]} numberOfLines={1}>{mvName(m.n, lang)}</Text>
                  {alt ? <Text style={[st.resS, { color: c.muted }]} numberOfLines={1}>{alt}</Text> : null}
                </View>
                <View style={st.resMeta}>
                  <TypeTag t={m.t} small />
                  <Text style={[st.resS, { color: c.muted }]}>{(CAT_IT[m.c] || m.c) + (m.pw && m.pw !== '0' && m.pw !== '-' ? ' · Potenza ' + m.pw : '')}</Text>
                </View>
                {on ? (
                  <View style={{ gap: 6, marginTop: 2 }}>
                    <Text style={[st.resD, { color: c.ink }]}>
                      <Text style={{ fontFamily: F.bodyBold }}>Precisione </Text>
                      {attrText(m.ac, lang) || '–'}
                    </Text>
                    <Text style={[st.resD, { color: c.ink }]}>
                      <Text style={{ fontFamily: F.bodyBold }}>Danni </Text>
                      {attrText(m.dm, lang) || '–'}
                    </Text>
                    <KwText text={mvEffect(m, lang) || 'Nessun effetto aggiunto.'} style={[st.resD, { color: c.ink }]} />
                    {mvDesc(m, lang) ? <Text style={[st.resS, { color: c.muted, lineHeight: 18 }]}>{mvDesc(m, lang)}</Text> : null}
                  </View>
                ) : (
                  <Text style={[st.resD, { color: c.ink }]} numberOfLines={2}>{mvEffect(m, lang)}</Text>
                )}
              </Pressable>
            );
          })}
          {found.abils.length ? <Text style={[st.h, { color: c.muted }]}>Abilità</Text> : null}
          {found.abils.map((i) => {
            const a = A[i];
            const alt = altName(a.n, true, lang);
            const on = openK === 'a' + i;
            return (
              <Pressable key={'a' + i} onPress={() => toggle('a' + i)} style={({ pressed }) => [st.res, { backgroundColor: c.soft, opacity: pressed ? 0.8 : 1 }]} accessibilityRole="button" accessibilityState={{ expanded: on }}>
                <View style={st.resTop}>
                  <Text style={[st.resN, { color: c.ink }]} numberOfLines={1}>{abName(a.n, lang)}</Text>
                  {alt ? <Text style={[st.resS, { color: c.muted }]} numberOfLines={1}>{alt}</Text> : null}
                </View>
                {on ? (
                  <View style={{ gap: 6 }}>
                    <KwText text={abEffect(a, lang)} style={[st.resD, { color: c.ink }]} />
                    {abDesc(a, lang) ? <Text style={[st.resS, { color: c.muted, lineHeight: 18 }]}>{abDesc(a, lang)}</Text> : null}
                  </View>
                ) : (
                  <Text style={[st.resD, { color: c.ink }]} numberOfLines={2}>{abEffect(a, lang)}</Text>
                )}
              </Pressable>
            );
          })}
          {empty ? <Muted style={{ marginTop: 10 }}>Nessun risultato per «{q.trim()}». Prova con un’altra parola, anche in inglese.</Muted> : null}
        </View>
      )}
    </>
  );
}

export function RulesSheet() {
  const visible = useRulesOpen();
  return (
    <BottomSheet visible={visible} onClose={closeRules} title="Regole e ricerca" full>
      <RulesBody table />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 24, paddingHorizontal: 14, marginBottom: 10, borderWidth: 1.5 },
  in: { flex: 1, fontFamily: F.body, fontSize: 15, padding: 0, height: 44 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  chip: { height: 32, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1 },
  chipT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  secHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 },
  secH: { fontFamily: F.display, fontSize: 19 },
  secN: { fontFamily: F.mono, fontSize: 10.5 },
  sec: { borderRadius: 20, overflow: 'hidden' },
  secRow: { minHeight: 54, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  secNo: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  secNoT: { fontFamily: F.monoBold, fontSize: 11, color: '#FFFFFF' },
  secT: { fontFamily: F.bodyBold, fontSize: 15 },
  secS: { fontFamily: F.mono, fontSize: 10 },
  h: { fontFamily: F.bodyBold, fontSize: 13, marginTop: 10, marginBottom: 2 },
  rule: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  ruleT: { fontFamily: F.bodyBold, fontSize: 14, marginBottom: 2 },
  ruleD: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19.5 },
  res: { borderRadius: 16, padding: 12, gap: 5 },
  resTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  resN: { fontFamily: F.bodyBold, fontSize: 15, flexShrink: 1 },
  resS: { fontFamily: F.body, fontSize: 12.5, flexShrink: 1 },
  resMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resD: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
});
