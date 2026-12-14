// Note di campo (bozza NC1): elenco con ricerca, filtri Tutte/Fissate, schede col nastro colorato e la puntina;
// la nota aperta è un foglio a righe con il margine rosso, titolo grande, «SALVATA», e in basso Lista · Punto · Ora.
// Gli appunti veloci di Strumenti arrivano qui. Animazioni della bozza ×1.7 (Animated, driver nativo).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ScrollView } from '../../ui/scroll';
import { useColors } from '../../state/store';
import { NOTE_TAGS, noteTitle, useNotes, type FieldNote } from '../../state/notes';
import { F } from '../../ui/theme';
import { Capsule } from '../shell/Capsule';
import { useShellMaybe } from '../shell/ShellCtx';
import { BottomSheet } from '../../ui/overlays/BottomSheet';
import { useBackClose } from '../../state/nav';

const K = 1.7;
/** dove inizia il testo della nota sotto il titolo (le righe partono da qui) */
const BODY_TOP = 74;
const PINK = '#C9477A';
const TAPES = ['#F7A6C6', '#9FD8E8', '#F6D77A', '#B9E3B0', '#C9B8F0'];
const MESI = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
const hhmm = (d: Date) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
/** OGGI 21:40 · IERI · 19 NOV */
function when(ms: number) {
  const d = new Date(ms);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return 'OGGI ' + hhmm(d);
  if (diff === 1) return 'IERI';
  return d.getDate() + ' ' + MESI[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : '');
}
const tagOf = (n: FieldNote) => (n.tag ? (NOTE_TAGS.find((x) => x[0] === n.tag)?.[1] ?? '').toUpperCase() : n.quick ? 'APPUNTO VELOCE' : '');
/** corpo senza la prima riga quando quella fa da titolo */
const bodyOf = (n: FieldNote) => (n.title?.trim() ? n.text : n.text.split('\n').slice(1).join('\n')) || (n.title?.trim() ? '' : '');
const tapeOf = (id: string) => TAPES[[...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TAPES.length];

function PinIcon({ size = 15, on = true, color }: { size?: number; on?: boolean; color?: string }) {
  const col = color ?? (on ? PINK : '#13202A');
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={on ? col : 'none'} stroke={col} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M9 3h6l-1 6 4 4H6l4-4z M12 13v8" />
    </Svg>
  );
}

/** entrata della bozza: dal basso con un piccolo rimbalzo (ntSk 380 ms), in fila */
function Sk({ i, children, style, base = 0 }: { i: number; children: React.ReactNode; style?: object; base?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 380 * K, delay: (base + Math.min(i, 8) * 60) * K, easing: Easing.bezier(0.2, 0.9, 0.3, 1.15), useNativeDriver: true }).start();
  }, [a, i, base]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: a.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
          transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function Card({ n, i, onOpen, base }: { n: FieldNote; i: number; onOpen: () => void; base: number }) {
  const c = useColors();
  const body = bodyOf(n);
  const tag = tagOf(n);
  return (
    <Sk i={i} base={base}>
      <Pressable
        onPress={onOpen}
        style={({ pressed }) => [st.card, { backgroundColor: c.surface, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
        accessibilityRole="button"
        accessibilityLabel={'Apri la nota ' + noteTitle(n)}
      >
        <View style={[st.tape, { backgroundColor: tapeOf(n.id) }]} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Text style={[st.cardT, { color: c.ink }]}>{noteTitle(n)}</Text>
          {n.pin ? (
            <View style={{ marginTop: 1 }}>
              <PinIcon />
            </View>
          ) : null}
        </View>
        {body || !n.text.trim() ? (
          <Text style={[st.cardB, { color: c.muted }]} numberOfLines={2}>
            {body || 'Nota vuota'}
          </Text>
        ) : null}
        <View style={st.cardF}>
          <Text style={st.cardW}>{when(n.at)}</Text>
          {tag ? (
            <View style={[st.tag, { backgroundColor: c.dark ? '#3A2030' : '#F3E4EB' }]}>
              <Text style={st.tagT}>{tag}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    </Sk>
  );
}

/** il foglio a righe della nota aperta */
function Sheet({ id, onBack, onDeleted }: { id: string; onBack: () => void; onDeleted: (n: FieldNote) => void }) {
  const c = useColors();
  const sh = useShellMaybe();
  const { notes, patch, remove } = useNotes();
  const n = notes.find((x) => x.id === id);
  // titolo e testo separati: le note senza titolo (appunti veloci) restano com'erano finché non si scrive un titolo
  // le note senza titolo (appunti veloci, note vecchie): la prima riga diventa il titolo
  const [title, setTitle] = useState(n ? (n.title?.trim() ? n.title : n.text.split('\n')[0]) : '');
  const [body, setBody] = useState(n ? (n.title?.trim() ? n.text : n.text.split('\n').slice(1).join('\n')) : '');
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(open, { toValue: 1, duration: 380 * K, easing: Easing.bezier(0.2, 0.9, 0.3, 1), useNativeDriver: true }).start();
  }, [open]);
  useEffect(() => () => void (t.current && clearTimeout(t.current)), []);
  if (!n) return null;
  const save = (p: { title?: string; text?: string }) => {
    setSaving(true);
    if (t.current) clearTimeout(t.current);
    patch(n.id, { title: p.title ?? title, text: p.text ?? body });
    t.current = setTimeout(() => setSaving(false), 1500);
  };
  const add = (s: string) => {
    const b = body + (body && !body.endsWith('\n') ? '\n' : '') + s;
    setBody(b);
    save({ text: b });
  };
  const tag = tagOf(n);
  const meta = (Date.now() - n.at < 60000 ? 'MODIFICATA ORA' : 'MODIFICATA ' + when(n.at)) + (tag ? ' · ' + tag : '') + ' · SOLO TU';
  const paper = c.dark ? '#1F1C16' : '#FBF8F1';
  const line = c.dark ? '#3A3428' : '#E6DECB';
  const LH = 28;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: paper,
          opacity: open.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }),
          transform: [{ translateY: open.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
        },
      ]}
    >
      {/* righe del quaderno e margine rosso */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ position: 'absolute', left: 44, top: 0, bottom: 0, width: 2, backgroundColor: c.dark ? '#5A2F2E' : '#F1C4C0' }} />
      </View>
      <View style={st.sTop}>
        <Pressable onPress={onBack} style={[st.round, { backgroundColor: c.surface, borderColor: line }]} accessibilityRole="button" accessibilityLabel="Torna all'elenco">
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M15 5l-7 7 7 7" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <View style={[st.saved, { backgroundColor: saving ? '#FFF3D1' : '#E3F5EA' }]}>
            <View style={[st.dot, { backgroundColor: saving ? '#8A6400' : '#1E7A47' }]} />
            <Text style={[st.savedT, { color: saving ? '#8A6400' : '#1E7A47' }]}>{saving ? 'SALVATAGGIO…' : 'SALVATA'}</Text>
          </View>
        </View>
        <Pressable
          onPress={() => patch(n.id, { pin: !n.pin })}
          style={[st.round, { backgroundColor: n.pin ? (c.dark ? '#3A2030' : '#F3E4EB') : c.surface, borderColor: line }]}
          accessibilityRole="button"
          accessibilityLabel={n.pin ? 'Togli dalle fissate' : 'Fissa in cima'}
        >
          <PinIcon size={18} on={!!n.pin} color={n.pin ? PINK : c.ink} />
        </Pressable>
        <Pressable onPress={() => setMenu(true)} style={[st.round, { backgroundColor: c.surface, borderColor: line }]} accessibilityRole="button" accessibilityLabel="Opzioni della nota">
          <Text style={{ fontSize: 18, fontFamily: F.bodyBold, color: c.ink, letterSpacing: 1 }}>⋯</Text>
        </Pressable>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <View style={{ paddingTop: 6, paddingRight: 18, paddingLeft: 58, height: BODY_TOP }}>
          <TextInput
            value={title}
            onChangeText={(v) => {
              setTitle(v);
              save({ title: v });
            }}
            placeholder="Titolo"
            placeholderTextColor={c.dark ? '#7D745F' : '#B8AE94'}
            style={[st.title, { color: c.ink }]}
            accessibilityLabel="Titolo della nota"
          />
          <Text style={[st.meta, { color: c.dark ? '#A89C80' : '#8A7F66' }]}>{meta}</Text>
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, top: BODY_TOP, height: LH * 60 }} pointerEvents="none">
          {Array.from({ length: 60 }, (_, k) => (
            <View key={k} style={{ position: 'absolute', left: 0, right: 0, top: LH * (k + 1) - 1, height: 1, backgroundColor: line }} />
          ))}
        </View>
        <TextInput
          value={body}
          onChangeText={(v) => {
            setBody(v);
            save({ text: v });
          }}
          multiline
          placeholder="Scrivi qui…"
          placeholderTextColor={c.dark ? '#7D745F' : '#8A98A3'}
          style={[st.body, { color: c.ink, lineHeight: LH, minHeight: LH * 14 }]}
          accessibilityLabel="Testo della nota"
        />
      </ScrollView>
      <View style={[st.tools, { paddingBottom: (sh?.barH ?? 0) + 12 }]}>
        {(
          [
            ['☐', 'Lista', () => add('☐ ')],
            ['•', 'Punto', () => add('• ')],
            ['⏱', 'Ora', () => add('[' + hhmm(new Date()) + '] ')],
          ] as [string, string, () => void][]
        ).map(([i, l, go]) => (
          <Pressable key={l} onPress={go} style={[st.tool, { backgroundColor: c.surface, borderColor: line }]} accessibilityRole="button" accessibilityLabel={'Aggiungi ' + l}>
            <Text style={st.toolI}>{i}</Text>
            <Text style={[st.toolT, { color: c.ink }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <BottomSheet visible={menu} onClose={() => setMenu(false)}>
        <View style={{ gap: 6 }}>
          <Pressable
            onPress={() => {
              patch(n.id, { pin: !n.pin });
              setMenu(false);
            }}
            style={[st.mItem, { backgroundColor: c.soft }]}
            accessibilityRole="button"
          >
            <PinIcon size={18} on={false} color={c.ink} />
            <Text style={[st.mT, { color: c.ink }]}>{n.pin ? 'Togli dalle fissate' : 'Fissa in cima'}</Text>
          </Pressable>
          <Text style={[st.mLab, { color: c.muted }]}>CATEGORIA</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {NOTE_TAGS.map(([k, l]) => {
              const on = n.tag === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => patch(n.id, { tag: on ? undefined : k })}
                  style={[st.chip, { backgroundColor: on ? PINK : c.soft }]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <Text style={[st.chipT, { color: on ? '#FFFFFF' : c.ink }]}>{l}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={() => {
              setMenu(false);
              remove(n.id);
              onDeleted(n);
            }}
            style={[st.mItem, { backgroundColor: c.dark ? '#3A1A16' : '#FDECEA', marginTop: 6 }]}
            accessibilityRole="button"
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#C2311E" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13" />
            </Svg>
            <Text style={[st.mT, { color: '#C2311E' }]}>Elimina la nota</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </Animated.View>
  );
}

export function FieldNotes() {
  const c = useColors();
  const sh = useShellMaybe();
  const { notes, create, remove } = useNotes();
  const [q, setQ] = useState('');
  const [filt, setFilt] = useState(0);
  const [cur, setCur] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; undo?: FieldNote } | null>(null);
  const tt = useRef<ReturnType<typeof setTimeout> | null>(null);
  // aperta adesso dall'Hub: come nella bozza, tutto entra quando il foglio del quaderno vola via (1000 ms)
  const base = useRef(sh?.entering === 'notes' ? 1000 : 0).current;
  const fab = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fab, { toValue: 1, duration: 420 * K, delay: (base + 180) * K, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }).start();
  }, [fab]);
  useEffect(() => () => void (tt.current && clearTimeout(tt.current)), []);
  const showToast = (msg: string, undo?: FieldNote) => {
    setToast({ msg, undo });
    if (tt.current) clearTimeout(tt.current);
    tt.current = setTimeout(() => setToast(null), 3200);
  };
  const nq = q.trim().toLowerCase();
  const vis = useMemo(() => {
    let v = notes.filter((n) => !nq || ((n.title ?? '') + ' ' + n.text).toLowerCase().includes(nq));
    if (filt === 1) v = v.filter((n) => n.pin);
    return v;
  }, [notes, nq, filt]);
  const pins = vis.filter((n) => n.pin);
  const oth = vis.filter((n) => !n.pin);
  const filters: [string, number][] = [
    ['Tutte', notes.length],
    ['Fissate', notes.filter((n) => n.pin).length],
  ];
  const newNote = () => {
    setQ('');
    setFilt(0);
    setCur(create());
  };
  const back = () => {
    // una nota lasciata vuota non resta nell'elenco
    const n = notes.find((x) => x.id === cur);
    if (n && !n.text.trim() && !n.title?.trim()) remove(n.id);
    setCur(null);
  };
  // «Indietro» (barra in basso o tasto di Android) con una nota aperta torna all'elenco
  useBackClose(!!cur, back);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Capsule title="Note di campo" sub={(notes.length === 1 ? '1 NOTA' : notes.length + ' NOTE') + ' · SOLO TU'} />
      <View style={{ flex: 1 }}>
        <Sk i={0} base={base} style={[st.search, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.2} strokeLinecap="round">
            <Path d="M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14 M20 20l-4-4" />
          </Svg>
          <TextInput value={q} onChangeText={setQ} placeholder="Cerca nelle note" placeholderTextColor={c.muted} style={[st.searchIn, { color: c.ink }]} accessibilityLabel="Cerca nelle note" />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel="Cancella la ricerca">
              <Text style={{ color: c.muted, fontSize: 16 }}>×</Text>
            </Pressable>
          ) : null}
        </Sk>
        <Sk i={0} base={base} style={st.filters}>
          {filters.map(([l, n], i) => {
            const on = filt === i;
            return (
              <Pressable key={l} onPress={() => setFilt(i)} style={[st.filt, { backgroundColor: on ? c.ink : c.surface }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Text style={[st.filtT, { color: on ? c.bg : c.ink }]}>{l}</Text>
                <Text style={[st.filtN, { color: on ? c.bg : c.ink }]}>{n}</Text>
              </Pressable>
            );
          })}
        </Sk>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: (sh?.barH ?? 0) + 110, gap: 12 }} keyboardShouldPersistTaps="handled">
          {pins.length ? <Text style={[st.sec, { color: c.muted }]}>FISSATE</Text> : null}
          {pins.map((n, i) => (
            <Card key={n.id} n={n} i={i + 1} onOpen={() => setCur(n.id)} base={base} />
          ))}
          {oth.length ? <Text style={[st.sec, { color: c.muted }]}>{pins.length ? 'TUTTE LE ALTRE' : 'NOTE'}</Text> : null}
          {oth.map((n, i) => (
            <Card key={n.id} n={n} i={i + 1 + pins.length} onOpen={() => setCur(n.id)} base={base} />
          ))}
          {notes.length && !vis.length && nq ? (
            <Text style={[st.none, { color: c.muted }]}>
              {'Nessuna nota con «' + q.trim() + '».\n'}
              <Text style={{ fontSize: 12.5 }}>Cerco nei titoli e nel testo.</Text>
            </Text>
          ) : null}
          {!notes.length ? (
            <Sk i={1} base={base} style={{ alignItems: 'center', paddingTop: 30, gap: 8 }}>
              <Text style={[st.emptyT, { color: c.ink }]}>Ancora nessuna nota</Text>
              <Text style={[st.emptyS, { color: c.muted }]}>
                Scrivi qui indizi, nomi e cose da ricordare durante la sessione. Le vedi solo tu. Anche da Strumenti puoi scriverne una veloce, da qualsiasi app.
              </Text>
              <Pressable onPress={newNote} style={[st.first, { backgroundColor: c.ink }]} accessibilityRole="button">
                <Text style={[st.firstT, { color: c.bg }]}>Scrivi la prima nota</Text>
              </Pressable>
            </Sk>
          ) : null}
        </ScrollView>
        {notes.length ? (
          <Animated.View style={[st.fabW, { bottom: (sh?.barH ?? 0) + 18, opacity: fab, transform: [{ scale: fab.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
            <Pressable onPress={newNote} style={({ pressed }) => [st.fab, { transform: [{ scale: pressed ? 0.95 : 1 }] }]} accessibilityRole="button" accessibilityLabel="Nuova nota">
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round">
                <Path d="M12 5v14 M5 12h14" />
              </Svg>
              <Text style={st.fabT}>Nuova nota</Text>
            </Pressable>
          </Animated.View>
        ) : null}
        {cur ? (
          <Sheet
            key={cur}
            id={cur}
            onBack={back}
            onDeleted={(n) => {
              setCur(null);
              showToast('Nota eliminata', n);
            }}
          />
        ) : null}
      </View>
      {toast ? (
        <View style={[st.toast, { bottom: (sh?.barH ?? 0) + 16 }]}>
          <Text style={st.toastT}>{toast.msg}</Text>
          {toast.undo ? (
            <Pressable
              onPress={() => {
                const u = toast.undo;
                if (u) create({ text: u.text, title: u.title, tag: u.tag, pin: u.pin, quick: u.quick, links: u.links });
                setToast(null);
              }}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={st.toastU}>Annulla</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  search: { marginHorizontal: 14, marginTop: 4, height: 46, borderRadius: 23, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
  searchIn: { flex: 1, fontFamily: F.body, fontSize: 15, minWidth: 0 },
  filters: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  filt: { height: 32, paddingHorizontal: 13, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  filtT: { fontFamily: F.bodyBold, fontSize: 13 },
  filtN: { fontFamily: F.mono, fontSize: 10, opacity: 0.7 },
  sec: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1, marginTop: 4 },
  card: {
    borderRadius: 20,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 12,
    shadowColor: '#13202A',
    shadowOpacity: 0.06,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tape: { position: 'absolute', left: 18, top: -5, width: 44, height: 12, borderRadius: 2, opacity: 0.9, transform: [{ rotate: '-3deg' }] },
  cardT: { flex: 1, fontFamily: F.bodyBold, fontSize: 15, lineHeight: 19.5 },
  cardB: { fontFamily: F.body, fontSize: 13, lineHeight: 18.8, marginTop: 4 },
  cardF: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8 },
  cardW: { fontFamily: F.mono, fontSize: 9.5, color: '#8A98A3', letterSpacing: 0.6 },
  tag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  tagT: { fontFamily: F.monoBold, fontSize: 9.5, color: PINK },
  none: { paddingVertical: 40, paddingHorizontal: 20, textAlign: 'center', fontFamily: F.body, fontSize: 14, lineHeight: 21 },
  emptyT: { fontFamily: F.display, fontSize: 21, marginTop: 6 },
  emptyS: { fontFamily: F.body, fontSize: 14, lineHeight: 21, textAlign: 'center', maxWidth: 290 },
  first: { marginTop: 10, height: 48, paddingHorizontal: 22, borderRadius: 24, justifyContent: 'center' },
  firstT: { fontFamily: F.bodyBold, fontSize: 15 },
  fabW: { position: 'absolute', right: 16 },
  fab: {
    height: 54,
    paddingLeft: 16,
    paddingRight: 20,
    borderRadius: 27,
    backgroundColor: PINK,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: PINK,
    shadowOpacity: 0.35,
    shadowRadius: 11,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  fabT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  sTop: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 26, paddingHorizontal: 10, borderRadius: 13 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  savedT: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.8 },
  title: { fontFamily: F.display, fontSize: 25, padding: 0 },
  meta: { fontFamily: F.mono, fontSize: 10, letterSpacing: 0.6, marginTop: 4 },
  body: { paddingTop: 0, paddingBottom: 0, paddingRight: 18, paddingLeft: 58, fontFamily: F.body, fontSize: 15.5, textAlignVertical: 'top' },
  tools: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 10 },
  tool: { height: 38, paddingHorizontal: 13, borderRadius: 19, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolI: { fontFamily: F.mono, fontSize: 13, color: PINK },
  toolT: { fontFamily: F.bodyBold, fontSize: 13 },
  mItem: { height: 50, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  mT: { fontFamily: F.bodyBold, fontSize: 15 },
  mLab: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 1, marginTop: 6 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 13 },
  toast: { position: 'absolute', left: 16, right: 16, minHeight: 48, borderRadius: 24, backgroundColor: '#13202A', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 12 },
  toastT: { flex: 1, fontFamily: F.bodyBold, fontSize: 14, color: '#FFFFFF' },
  toastU: { fontFamily: F.bodyBold, fontSize: 14, color: '#7FD8F2' },
});
