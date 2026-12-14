// PC · Note (bozze PCG7 giocatore e PC7 Master): elenco con categorie, foglio a righe al centro, collegamenti e cose veloci.
// Sono le stesse note del telefono (Note di campo).
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../../ui/scroll';
import { useCloud, useColors } from '../../../state/store';
import { NOTE_TAGS, noteTitle, useNotes, type FieldNote, type NoteLink, type NoteTag } from '../../../state/notes';
import { useMasterLobby } from '../../../state/lobbyRows';
import { usePlayLobby } from '../../../state/rollReport';
import { useNpcs, useSeenNpcs } from '../../../state/npcs';
import { useOverlay } from '../../../ui/overlay';
import { useShell } from '../../shell/ShellCtx';
import { F } from '../../../ui/theme';
import { ICON_PATHS, Lab, P, RailIcon, pc, useSlash } from './pcTheme';

const ROSA = '#C9477A';
const MESI = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
function when(ms: number) {
  const d = new Date(ms);
  const now = new Date();
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  if (Date.now() - ms < 60_000) return 'ORA';
  if (d.toDateString() === now.toDateString()) return hm;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'IERI';
  return d.getDate() + ' ' + MESI[d.getMonth()];
}
const tagName = (t?: NoteTag) => NOTE_TAGS.find((x) => x[0] === t)?.[1] ?? '';

function Row({ n, on, onPress }: { n: FieldNote; on: boolean; onPress: () => void }) {
  const c = useColors();
  const body = n.title ? n.text.split('\n').find((l) => l.trim()) ?? '' : n.text.split('\n').slice(1).find((l) => l.trim()) ?? '';
  return (
    <Pressable onPress={onPress} style={[st.row, { backgroundColor: on ? (c.dark ? '#3A1F2C' : '#FBEFF4') : c.dark ? c.bg : P.soft }, on && { borderColor: ROSA, borderWidth: 2 }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {n.pin ? <Text style={{ color: ROSA, fontSize: 12 }}>●</Text> : null}
        <Text style={[st.rowT, { color: c.ink }]} numberOfLines={1}>
          {noteTitle(n)}
        </Text>
        <Text style={[st.rowW, { color: '#93A7B2' }]}>{when(n.at)}</Text>
      </View>
      {body ? (
        <Text style={[st.rowB, { color: c.muted }]} numberOfLines={1}>
          {body}
        </Text>
      ) : null}
      {n.tag || n.quick ? <Text style={st.rowTag}>{n.tag ? tagName(n.tag).toUpperCase() : 'APPUNTO VELOCE'}</Text> : null}
    </Pressable>
  );
}

export function PcNotes({ master }: { master?: boolean }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const sh = useShell();
  const { notes, patch, create, remove } = useNotes();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<NoteTag | ''>('');
  const [sel, setSel] = useState<string | null>(null);
  const [selN, setSelN] = useState({ start: 0, end: 0 });
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  const body = useRef<ComponentRef<typeof TextInput>>(null);
  useSlash(search);
  const [gm] = useMasterLobby();
  const play = usePlayLobby().lobby;
  const lobby = master ? gm : play ?? cloud.lobbies.find((l) => l.role === 'player') ?? null;
  const gmNpcs = useNpcs(master && gm ? gm.id : null).list;
  const seenNpcs = useSeenNpcs(!master && lobby ? lobby.id : null);
  const npcs: { id: string; name: string }[] = master ? (gmNpcs ?? []).map((n) => ({ id: n.id, name: n.data.name || '???' })) : (seenNpcs ?? []).map((n) => ({ id: n.id, name: n.name }));
  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return notes
      .filter((n) => (!tag || n.tag === tag) && (!qq || (n.title + ' ' + n.text).toLowerCase().includes(qq)))
      .sort((a, b) => Number(!!b.pin) - Number(!!a.pin) || b.at - a.at);
  }, [notes, q, tag]);
  const cur = notes.find((n) => n.id === sel) ?? list[0] ?? null;
  // la nota nuova lasciata vuota sparisce quando ne scegli un'altra
  const prev = useRef<string | null>(null);
  useEffect(() => {
    const p = prev.current;
    if (p && p !== cur?.id) {
      const x = notes.find((n) => n.id === p);
      if (x && !x.text.trim() && !x.title?.trim()) remove(p);
    }
    prev.current = cur?.id ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id]);

  const insert = (s: string) => {
    if (!cur) return;
    const t = cur.text;
    const a = Math.min(selN.start, t.length);
    const b = Math.min(selN.end, t.length);
    const before = t.slice(0, a);
    const lead = s.startsWith('☐') || s.startsWith('•') ? (before && !before.endsWith('\n') ? '\n' : '') : '';
    patch(cur.id, { text: before + lead + s + t.slice(b) });
    const pos = a + lead.length + s.length;
    setSelN({ start: pos, end: pos });
    setTimeout(() => body.current?.focus(), 0);
  };
  const now = () => {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' ';
  };
  // scorciatoie nel foglio: Ctrl+L casella, Ctrl+. punto, Ctrl+; ora
  const onKey = (e: { nativeEvent: { key: string; ctrlKey?: boolean; metaKey?: boolean }; preventDefault?: () => void }) => {
    const ne = e.nativeEvent;
    if (!(ne.ctrlKey || ne.metaKey)) return;
    const k = ne.key.toLowerCase();
    const s = k === 'l' ? '☐ ' : k === '.' ? '• ' : k === ';' ? now() : null;
    if (!s) return;
    e.preventDefault?.();
    insert(s);
  };
  const toggleLink = (l: NoteLink) => {
    if (!cur) return;
    const has = (cur.links ?? []).some((x) => x.k === l.k && x.id === l.id);
    patch(cur.id, { links: has ? (cur.links ?? []).filter((x) => !(x.k === l.k && x.id === l.id)) : [...(cur.links ?? []), l] });
  };
  const sessLink: NoteLink | null = lobby && lobby.session.no ? { k: 'sess', id: lobby.id + ':' + lobby.session.no, label: 'Sessione ' + lobby.session.no } : null;
  const linkable: NoteLink[] = [...npcs.map((n) => ({ k: 'npc' as const, id: n.id, label: n.name })), ...(sessLink ? [sessLink] : [])];
  const extra = (cur?.links ?? []).filter((l) => !linkable.some((x) => x.k === l.k && x.id === l.id));

  return (
    <View style={pc.page}>
      <View style={[st.col, { width: 320, backgroundColor: c.surface }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[st.h, { color: c.ink }]}>Note</Text>
          <Pressable
            onPress={() => {
              const id = create(tag ? { tag } : {});
              setSel(id);
              setQ('');
            }}
            style={st.new}
            accessibilityRole="button"
          >
            <Text style={st.newT}>+ Nuova</Text>
          </Pressable>
        </View>
        <TextInput ref={search} value={q} onChangeText={setQ} placeholder="Cerca nelle note  ( / )" placeholderTextColor={c.muted} style={[st.search, { backgroundColor: c.bg, color: c.ink }]} accessibilityLabel="Cerca nelle note" />
        <View style={st.chips}>
          {([['', 'Tutte'], ...NOTE_TAGS] as [NoteTag | '', string][]).map(([k, l]) => {
            const on = tag === k;
            return (
              <Pressable key={k || 'all'} onPress={() => setTag(k)} style={[st.chip, on ? { backgroundColor: c.dark ? '#FFFFFF' : P.ink } : { borderColor: c.line, borderWidth: 1.5 }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Text style={[st.chipT, { color: on ? (c.dark ? P.ink : '#FFFFFF') : c.ink }]}>{l}</Text>
              </Pressable>
            );
          })}
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 6 }}>
          {list.map((n) => (
            <Row key={n.id} n={n} on={n.id === cur?.id} onPress={() => setSel(n.id)} />
          ))}
          {!list.length ? <Text style={[st.hint, { color: c.muted }]}>{notes.length ? 'Nessuna nota con questo filtro.' : 'Ancora nessuna nota: premi «+ Nuova». Anche gli appunti veloci (tasto N) arrivano qui.'}</Text> : null}
        </ScrollView>
      </View>
      <View style={[st.col, { flex: 1, minWidth: 0, backgroundColor: c.surface, paddingVertical: 18, paddingHorizontal: 22 }]}>
        {cur ? (
          <>
            <TextInput value={cur.title ?? ''} onChangeText={(v) => patch(cur.id, { title: v })} placeholder={noteTitle({ ...cur, title: '' })} placeholderTextColor={c.muted} style={[st.title, { color: c.ink }]} accessibilityLabel="Titolo della nota" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Text style={[pc.mono, { color: c.muted }]}>{'MODIFICATA ' + (when(cur.at) === 'ORA' ? 'ORA' : 'IL ' + when(cur.at)) + (cur.tag ? ' · ' + tagName(cur.tag).toUpperCase() : '') + ' · SOLO TU'}</Text>
              <View style={{ flex: 1 }} />
              <View style={st.saved}>
                <Text style={st.savedT}>✓ SALVATA</Text>
              </View>
              <Pressable onPress={() => patch(cur.id, { pin: !cur.pin })} style={[st.small, { backgroundColor: c.bg }]} accessibilityRole="button">
                <Text style={[st.smallT, { color: c.ink }]}>{cur.pin ? 'Togli dalle fissate' : 'Fissa in cima'}</Text>
              </Pressable>
              <Pressable onPress={() => ov.confirm('Eliminare la nota?', 'Non si potrà recuperare.', 'Elimina', () => (remove(cur.id), setSel(null)), true)} style={[st.small, { backgroundColor: c.bg }]} accessibilityRole="button">
                <Text style={[st.smallT, { color: P.red }]}>Elimina</Text>
              </Pressable>
            </View>
            <View style={st.chips}>
              {NOTE_TAGS.map(([k, l]) => {
                const on = cur.tag === k;
                return (
                  <Pressable key={k} onPress={() => patch(cur.id, { tag: on ? undefined : k })} style={[st.chip, on ? { backgroundColor: ROSA } : { borderColor: c.line, borderWidth: 1.5 }]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                    <Text style={[st.chipT, { color: on ? '#FFFFFF' : c.muted }]}>{l}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={[st.paperBox, { backgroundColor: c.dark ? '#1E2A22' : '#FFFBF2' }]}>
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              {Array.from({ length: 40 }, (_, k) => (
                <View key={k} style={[st.rule, { top: 16 + 26 * (k + 1) - 1, backgroundColor: c.dark ? '#2C3A30' : '#F1E7D3' }]} />
              ))}
            </View>
            <TextInput
              ref={body}
              value={cur.text}
              onChangeText={(v) => patch(cur.id, { text: v })}
              onSelectionChange={(e) => setSelN(e.nativeEvent.selection)}
              onKeyPress={onKey as never}
              multiline
              placeholder="Scrivi…"
              placeholderTextColor={c.muted}
              style={[st.paper, { color: c.ink }]}
              accessibilityLabel="Testo della nota"
            />
            </View>
          </>
        ) : (
          <Text style={[st.hint, { color: c.muted }]}>Scegli una nota o creane una nuova.</Text>
        )}
      </View>
      <View style={{ width: 300, gap: 12 }}>
        <View style={[st.col, { backgroundColor: c.surface }]}>
          <Lab>COLLEGA A</Lab>
          {cur ? (
            <>
              {[...linkable, ...extra].map((l) => {
                const on = (cur.links ?? []).some((x) => x.k === l.k && x.id === l.id);
                return (
                  <Pressable key={l.k + l.id} onPress={() => toggleLink(l)} style={[st.link, { backgroundColor: c.dark ? c.bg : P.soft, opacity: on ? 1 : 0.6 }, on && { borderColor: ROSA, borderWidth: 1.5 }]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                    <View style={[st.linkI, { backgroundColor: l.k === 'npc' ? '#7A4FB5' : '#2E9E62' }]}>
                      <RailIcon d={l.k === 'npc' ? ICON_PATHS.npc : ICON_PATHS.notes} color="#FFFFFF" size={14} />
                    </View>
                    <Text style={[st.linkT, { color: c.ink }]} numberOfLines={1}>
                      {l.label}
                    </Text>
                    <Text style={[pc.mono, { color: c.muted, fontSize: 9 }]}>{l.k === 'npc' ? 'NPC' : 'REGISTRO'}</Text>
                  </Pressable>
                );
              })}
              {!linkable.length && !extra.length ? <Text style={[st.hint, { color: c.muted }]}>Qui compaiono i personaggi che conosci e la sessione in corso: tocca per collegarli alla nota.</Text> : null}
            </>
          ) : null}
        </View>
        <View style={[st.col, { flex: 1, backgroundColor: c.surface }]}>
          <Lab>COSE VELOCI</Lab>
          {(
            [
              ['☐', 'Casella', 'CTRL+L', () => insert('☐ ')],
              ['•', 'Punto', 'CTRL+.', () => insert('• ')],
              ['⏱', 'Ora attuale', 'CTRL+;', () => insert(now())],
              ...(master && gm && cur
                ? ([
                    [
                      '↗',
                      'Manda ai giocatori come annuncio',
                      '',
                      () =>
                        ov.confirm('Mandare la nota come annuncio?', 'Tutti i giocatori della lobby la ricevono negli Avvisi.', 'Manda', () => {
                          const txt = [cur.title?.trim(), cur.text.trim()].filter(Boolean).join('\n');
                          cloud
                            .sendNotice(gm.id, 'ann', txt, {}, null)
                            .then(() => ov.toast('Annuncio mandato.'))
                            .catch((e) => ov.toast('Non mandato: ' + (e instanceof Error ? e.message : String(e))));
                        }),
                    ],
                  ] as [string, string, string, () => void][])
                : []),
            ] as [string, string, string, () => void][]
          ).map(([i, l, k, f]) => (
            <Pressable key={l} onPress={f} disabled={!cur} style={[st.quick, { backgroundColor: c.bg, opacity: cur ? 1 : 0.5 }]} accessibilityRole="button">
              <Text style={[st.quickI, { color: c.ink }]}>{i}</Text>
              <Text style={[st.quickT, { color: c.ink }]}>{l}</Text>
              <View style={{ flex: 1 }} />
              <Text style={[pc.mono, { color: c.muted, fontSize: 9.5 }]}>{k}</Text>
            </Pressable>
          ))}
          <Text style={[st.hint, { color: c.muted, marginTop: 4 }]}>
            {master ? 'Le note del Master le vedi solo tu.' : 'Le tue note le vedi solo tu (il Master no).'} Sono le stesse del telefono; per ora restano su questo dispositivo: la copia nel cloud arriva con l’aggiornamento del database.
          </Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  col: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 10, minHeight: 0 },
  h: { fontFamily: F.display, fontSize: 20 },
  new: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: ROSA, justifyContent: 'center' },
  newT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
  search: { height: 38, paddingHorizontal: 14, borderRadius: 19, fontFamily: F.body, fontSize: 13.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 12 },
  row: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, gap: 3 },
  rowT: { flex: 1, fontFamily: F.bodyBold, fontSize: 13.5 },
  rowW: { fontFamily: F.mono, fontSize: 9 },
  rowB: { fontFamily: F.body, fontSize: 12 },
  rowTag: { fontFamily: F.monoBold, fontSize: 9, color: ROSA },
  hint: { fontFamily: F.body, fontSize: 12, lineHeight: 17.5 },
  title: { fontFamily: F.display, fontSize: 28, padding: 0 },
  saved: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: '#E3F5EA', justifyContent: 'center' },
  savedT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#1E7A47' },
  small: { height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center' },
  smallT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  paperBox: { flex: 1, minHeight: 0, borderRadius: 16, overflow: 'hidden' },
  rule: { position: 'absolute', left: 0, right: 0, height: 1 },
  paper: { flex: 1, paddingVertical: 16, paddingHorizontal: 18, fontFamily: F.body, fontSize: 15, lineHeight: 26, textAlignVertical: 'top', backgroundColor: 'transparent' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12 },
  linkI: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  linkT: { flex: 1, fontFamily: F.bodyBold, fontSize: 13 },
  quick: { height: 40, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  quickI: { width: 18, fontFamily: F.mono, fontSize: 14, textAlign: 'center' },
  quickT: { fontFamily: F.bodyBold, fontSize: 13 },
});
