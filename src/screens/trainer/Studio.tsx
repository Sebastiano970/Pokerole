// Studio della tessera (fase 3.6): anteprima dal vivo e cinque schede — Sfondo, Ritratto, Effetti, Adesivi, Testo.
// Ogni modifica si salva subito nell'allenatore (trainer.look) e si sincronizza: la tessera è uguale per tutta la lobby.
import { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useColors, useMySheets, useTrainer } from '../../state/store';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { DECOS, FOILS, FONTS, FRAMES, GRADS, LOOK0, MOTIFS, NCOL, PAL, PATS, RINGS, STICKERS, lookOf, parseLook, shuffleLook, type Look } from '../../core/look';
import { TYPE_IT } from '../../core/constants';
import { spByKey } from '../../core/db';
import { SPRITES } from '../../data/images';
import { CARD_H, CARD_RATIO, CARD_W, LookCard } from '../../ui/LookCard';
import { TypeGlyph } from '../../ui/components/TypeGlyph';
import { Image } from '../../ui/Img';
import { F } from '../../ui/theme';
import { Capsule } from '../shell/Capsule';
import { useShellMaybe } from '../shell/ShellCtx';
import { PhotoEditor } from './PhotoEditor';

const TABS = ['Sfondo', 'Ritratto', 'Effetti', 'Adesivi', 'Testo'] as const;
type Tab = (typeof TABS)[number];

/** cursore orizzontale (trascina o tocca) */
export function Slider({ label, value, min, max, unit = '', onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  const c = useColors();
  const w = useRef(1);
  const [, force] = useState(0);
  const x0 = useRef(0);
  const cb = useRef(onChange);
  cb.current = onChange;
  const to = (x: number) => Math.round(min + Math.max(0, Math.min(1, x / w.current)) * (max - min));
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          x0.current = e.nativeEvent.locationX;
          cb.current(to(x0.current));
        },
        onPanResponderMove: (_e, g) => cb.current(to(x0.current + g.dx)),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [min, max],
  );
  const p = (value - min) / (max - min);
  return (
    <View style={st.slRow}>
      <Text style={[st.slL, { color: c.ink }]}>{label}</Text>
      <View
        style={st.slTrack}
        onLayout={(e) => {
          w.current = Math.max(1, e.nativeEvent.layout.width);
          force((x) => x + 1);
        }}
        {...pan.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(Math.max(min, Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1) * Math.max(1, Math.round((max - min) / 20)))))}
      >
        <View style={[st.slBar, { backgroundColor: c.line }]} pointerEvents="none">
          <View style={{ width: p * w.current, height: '100%', borderRadius: 3, backgroundColor: c.ink }} />
        </View>
        <View pointerEvents="none" style={[st.slKnob, { left: p * w.current - 11, backgroundColor: c.surface, borderColor: c.ink }]} />
      </View>
      <Text style={[st.slV, { color: c.muted }]}>{value + unit}</Text>
    </View>
  );
}

function Seg<T extends string | number>({ items, value, onPick }: { items: [T, string][]; value: T; onPick: (v: T) => void }) {
  const c = useColors();
  return (
    <View style={[st.seg, { backgroundColor: c.soft }]}>
      {items.map(([k, n]) => (
        <Pressable
          key={String(k)}
          onPress={() => onPick(k)}
          style={[st.segB, value === k ? { backgroundColor: c.surface } : null]}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === k }}
        >
          <Text style={[st.segT, { color: value === k ? c.ink : c.muted }]}>{n}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Chips({ names, value, onPick }: { names: string[]; value: number; onPick: (i: number) => void }) {
  const c = useColors();
  return (
    <View style={st.wrap}>
      {names.map((n, i) => (
        <Pressable key={n} onPress={() => onPick(i)} style={[st.chip, { backgroundColor: value === i ? c.ink : c.soft }]} accessibilityRole="radio" accessibilityState={{ selected: value === i }}>
          <Text style={[st.chipT, { color: value === i ? c.bg : c.ink }]}>{n}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Swatches({ value, onPick, label }: { value: string; onPick: (v: string) => void; label: string }) {
  const c = useColors();
  return (
    <View style={st.wrap}>
      {PAL.map((col) => (
        <Pressable
          key={col}
          onPress={() => onPick(col)}
          style={[st.sw, { backgroundColor: col, borderColor: value === col ? c.ink : 'rgba(0,0,0,0.12)', borderWidth: value === col ? 3 : 1 }]}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === col }}
          accessibilityLabel={label + ' ' + col}
        />
      ))}
    </View>
  );
}

const H = ({ t, sub }: { t: string; sub?: string }) => {
  const c = useColors();
  return (
    <View style={st.hRow}>
      <Text style={[st.h, { color: c.ink }]}>{t}</Text>
      {sub ? <Text style={[st.hs, { color: c.muted }]}>{sub}</Text> : null}
    </View>
  );
};

export function Studio() {
  const c = useColors();
  const nav = useNav();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const { width, height } = useWindowDimensions();
  const { t, upd } = useTrainer();
  const mine = useMySheets();
  const comps = useMemo(() => [...mine.filter((s) => s.team), ...mine.filter((s) => !s.team)].filter((s) => !s.wild).slice(0, 24), [mine]);
  // bozza T3: le modifiche si vedono subito sulla tessera, ma restano una prova finché non tocchi «Salva la tessera»
  const [draft, setDraft] = useState<Look | null>(null);
  const L = draft ?? lookOf(t);
  const [tab, setTab] = useState<Tab>('Sfondo');
  const [bgEdit, setBgEdit] = useState(false);
  const [phEdit, setPhEdit] = useState(false);
  const set = (p: Partial<Look>) => setDraft((d) => parseLook({ ...(d ?? lookOf(t)), ...p }));
  const save = () => {
    if (!draft) return ov.toast('Nessuna modifica da salvare');
    upd((x) => (x.look = draft));
    setDraft(null);
    ov.toast('Tessera salvata');
  };
  const leave = () => (draft ? ov.confirm('Uscire senza salvare?', 'Le modifiche alla tessera andranno perse.', 'Esci', () => nav.pop(), true) : nav.pop());
  const wide = width >= 900;
  // tessera verticale: sul telefono resta piccola in alto, così sotto si vedono le opzioni
  // PC: la tessera sta grande al centro del «palco» a sinistra, le opzioni in un pannello a destra
  const PANEL = 540;
  const cardW = wide ? Math.max(240, Math.min(440, (width - 76 - PANEL - 120) * 0.8, (height - 64 - 80 - 130) / CARD_RATIO)) : Math.min(width - 32, (height * 0.3) / CARD_RATIO);
  const Comp = ({ id, on, onPick }: { id: string; on: boolean; onPick: () => void }) => {
    const s = comps.find((x) => x.id === id);
    const si = s ? spByKey[s.sk] : undefined;
    return (
      <Pressable
        onPress={onPick}
        style={[st.comp, { backgroundColor: c.soft, borderColor: on ? '#1BA6CF' : 'transparent' }]}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={s?.name}
      >
        {si != null ? <Image source={SPRITES[si]} style={{ width: 50, height: 50 }} contentFit="contain" /> : null}
      </Pressable>
    );
  };

  const foot = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pressable onPress={() => setDraft(null)} style={[st.reset, { backgroundColor: c.surface }]} accessibilityRole="button">
        <Text style={[st.btnT, { color: draft ? c.ink : c.muted }]}>Ripristina</Text>
      </Pressable>
      <Pressable onPress={save} style={[st.save, { flexGrow: 1, flexBasis: 0 }, !draft && { backgroundColor: c.line, shadowOpacity: 0 }]} accessibilityRole="button">
        <Text style={[st.btnT, { color: draft ? '#FFFFFF' : c.muted }]}>{draft ? 'Salva la tessera' : 'Nessuna modifica'}</Text>
      </Pressable>
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Capsule
        title="Studio tessera"
        noFade
        sub="LIVE"
        left={
          <Pressable onPress={leave} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Torna all'allenatore">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M15 6l-6 6 6 6" />
            </Svg>
          </Pressable>
        }
        right={
          <Pressable
            onPress={() =>
              set(
                shuffleLook(
                  L,
                  comps.map((s) => s.id),
                ),
              )
            }
            style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]}
            accessibilityRole="button"
            accessibilityLabel="Tessera a caso"
          >
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M4 4h16v16H4z M8.5 8.5h.01 M15.5 8.5h.01 M12 12h.01 M8.5 15.5h.01 M15.5 15.5h.01" />
            </Svg>
          </Pressable>
        }
      />
      <View style={wide ? { flex: 1, flexDirection: 'row', gap: 24, paddingHorizontal: 24, paddingBottom: 20 } : { flex: 1 }}>
        <View style={wide ? [st.stage, { backgroundColor: c.dark ? 'rgba(255,255,255,0.025)' : 'rgba(19,32,42,0.035)' }] : null}>
          <View style={{ alignItems: 'center', paddingHorizontal: wide ? 0 : 16, paddingBottom: 10 }}>
            <LookCard L={L} t={t} comps={comps} width={cardW} live />
          </View>
          {wide ? (
            <View style={[st.tabs, { justifyContent: 'center', flexWrap: 'wrap' }]} accessibilityRole="tablist">
              {TABS.map((x) => (
                <Pressable
                  key={x}
                  onPress={() => setTab(x)}
                  style={[st.tab, tab === x ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === x }}
                >
                  <Text style={[st.tabT, { color: tab === x ? c.surface : c.ink }]}>{x}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={[st.tabs, { paddingHorizontal: wide ? 0 : 16 }]} accessibilityRole="tablist">
              {TABS.map((x) => (
                <Pressable
                  key={x}
                  onPress={() => setTab(x)}
                  style={[st.tab, tab === x ? { backgroundColor: c.ink } : { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === x }}
                >
                  <Text style={[st.tabT, { color: tab === x ? c.surface : c.ink }]}>{x}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
        {/* bozza T3: il foglio bianco resta fermo e le opzioni scorrono dentro di lui */}
        <View style={wide ? { width: PANEL, gap: 12 } : { flex: 1 }}>
          <ScrollView
            style={[st.sheet, { backgroundColor: c.surface, marginHorizontal: wide ? 0 : 16, marginTop: wide ? 4 : 10, borderRadius: 22 }, wide && { maxWidth: undefined }]}
            contentContainerStyle={{ paddingHorizontal: wide ? 20 : 14, paddingTop: wide ? 10 : 4, paddingBottom: wide ? 24 : 20, gap: 12 }}
            keyboardShouldPersistTaps="handled"
          >
            {tab === 'Sfondo' ? (
              <>
                <H t="Sfondo" />
                <Seg<Look['bgMode']>
                  items={[
                    ['grad', 'Sfumatura'],
                    ['custom', 'Su misura'],
                    ['solid', 'Tinta'],
                    ['photo', 'Foto'],
                  ]}
                  value={L.bgMode}
                  onPick={(v) => set({ bgMode: v })}
                />
                {L.bgMode === 'grad' ? (
                  <View style={st.wrap}>
                    {GRADS.map(([n, a, b], i) => (
                      <Pressable
                        key={n}
                        onPress={() => set({ grad: i })}
                        style={[st.gr, { borderColor: L.grad === i ? c.ink : 'transparent', padding: 2 }]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: L.grad === i }}
                        accessibilityLabel={n}
                      >
                        <LinearGradient colors={[a, b]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {L.bgMode === 'custom' ? (
                  <>
                    <Text style={[st.lbl, { color: c.muted }]}>Primo colore</Text>
                    <Swatches value={L.c1} onPick={(v) => set({ c1: v })} label="Primo colore" />
                    <Text style={[st.lbl, { color: c.muted }]}>Secondo colore</Text>
                    <Swatches value={L.c2} onPick={(v) => set({ c2: v })} label="Secondo colore" />
                  </>
                ) : null}
                {L.bgMode === 'solid' ? <Swatches value={L.c1} onPick={(v) => set({ c1: v })} label="Colore" /> : null}
                {L.bgMode === 'photo' ? (
                  <>
                    <Pressable onPress={() => setBgEdit(true)} style={[st.btn, { backgroundColor: c.ink }]} accessibilityRole="button">
                      <Text style={[st.btnT, { color: c.bg }]}>{t.card?.bg ? 'Inquadra o cambia la foto di sfondo' : 'Scegli dalla galleria'}</Text>
                    </Pressable>
                    <Text style={[st.note, { color: c.muted }]}>
                      {t.card?.bg
                        ? 'Nell’editor trascina, ingrandisci e ruota: sulla tessera si vede esattamente il riquadro che scegli. Scuriscila per far leggere le scritte.'
                        : 'Scegli una foto: poi la inquadri come vuoi.'}
                    </Text>
                    <Slider label="Scurisci" value={L.phDark} min={0} max={80} unit="%" onChange={(v) => set({ phDark: v })} />
                  </>
                ) : null}
                {L.bgMode === 'grad' || L.bgMode === 'custom' ? <Slider label="Direzione" value={L.angle} min={0} max={360} unit="°" onChange={(v) => set({ angle: v })} /> : null}
                <H t="Motivo" sub="simbolo di un tipo" />
                <View style={st.wrap}>
                  {MOTIFS.map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => set({ motif: m })}
                      style={[st.mo, { backgroundColor: L.motif === m ? c.ink : c.soft }]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: L.motif === m }}
                      accessibilityLabel={m === 'none' ? 'Nessun motivo' : 'Motivo ' + TYPE_IT[m]}
                    >
                      {m === 'none' ? <Text style={[st.chipT, { color: L.motif === m ? c.bg : c.muted }]}>—</Text> : <TypeGlyph t={m} size={20} color={L.motif === m ? c.bg : c.muted} />}
                    </Pressable>
                  ))}
                </View>
                <Seg<number>
                  items={[
                    [0, 'Piccolo'],
                    [1, 'Medio'],
                    [2, 'Grande'],
                  ]}
                  value={L.mSize}
                  onPick={(v) => set({ mSize: v })}
                />
                <Seg<number>
                  items={[
                    [0, 'Angolo'],
                    [1, 'Centro'],
                    [2, 'In basso'],
                  ]}
                  value={L.mPos}
                  onPick={(v) => set({ mPos: v })}
                />
                <Slider label="Intensità" value={L.mOp} min={5} max={80} unit="%" onChange={(v) => set({ mOp: v })} />
                <H t="Trama" />
                <Chips names={PATS} value={L.pat} onPick={(i) => set({ pat: i })} />
              </>
            ) : null}
            {tab === 'Ritratto' ? (
              <>
                <H t="Ritratto" />
                <Seg<Look['avMode']>
                  items={[
                    ['sagoma', 'Sagoma'],
                    ['compagno', 'Compagno'],
                    ['foto', 'Foto'],
                  ]}
                  value={L.avMode}
                  onPick={(v) => set({ avMode: v })}
                />
                {L.avMode === 'compagno' ? (
                  comps.length ? (
                    <View style={st.wrap}>
                      {comps.map((s) => (
                        <Comp key={s.id} id={s.id} on={(L.comp || comps[0]?.id) === s.id} onPick={() => set({ comp: s.id })} />
                      ))}
                    </View>
                  ) : (
                    <Text style={[st.note, { color: c.muted }]}>Aggiungi un Pokémon alla squadra per usarlo come compagno.</Text>
                  )
                ) : null}
                {L.avMode === 'foto' ? (
                  <>
                    <Pressable onPress={() => setPhEdit(true)} style={[st.btn, { backgroundColor: c.ink }]} accessibilityRole="button">
                      <Text style={[st.btnT, { color: c.bg }]}>{t.photo ? 'Inquadra o cambia la foto' : 'Scegli dalla galleria'}</Text>
                    </Pressable>
                    <Text style={[st.note, { color: c.muted }]}>
                      {t.photo
                        ? 'Nell’editor trascina, ingrandisci e ruota: nel ritratto si vede esattamente la parte che scegli. Il file non si ritaglia.'
                        : t.avatar != null
                          ? 'Senza foto si vede il tuo avatar disegnato.'
                          : 'Senza foto si vede la sagoma.'}
                    </Text>
                  </>
                ) : null}
                {L.avMode === 'foto' && t.photo ? null : (
                  <>
                    <Slider label="Zoom" value={L.avZoom} min={60} max={180} unit="%" onChange={(v) => set({ avZoom: v })} />
                    <Slider label="Ruota" value={L.avRot} min={-45} max={45} unit="°" onChange={(v) => set({ avRot: v })} />
                  </>
                )}
                <H t="Decorazione" sub="attorno al ritratto" />
                <Chips names={RINGS.map((r) => r[0])} value={L.ring} onPick={(i) => set({ ring: i })} />
                <H t="Fondo del ritratto" />
                <Swatches value={L.avBg} onPick={(v) => set({ avBg: v })} label="Fondo del ritratto" />
              </>
            ) : null}
            {tab === 'Effetti' ? (
              <>
                <H t="Lamina" sub="riflesso sulla tessera" />
                <Chips names={FOILS} value={L.foil} onPick={(i) => set({ foil: i })} />
                <H t="Decorazione" sub="abbraccia la tessera" />
                <Chips names={DECOS} value={L.deco} onPick={(i) => set({ deco: i })} />
                <H t="Bordo" />
                <Chips names={FRAMES} value={L.frame} onPick={(i) => set({ frame: i })} />
                <H t="Impaginazione" />
                <Seg<number>
                  items={[
                    [0, 'Classica'],
                    [1, 'Centrata'],
                  ]}
                  value={L.layout}
                  onPick={(v) => set({ layout: v })}
                />
              </>
            ) : null}
            {tab === 'Adesivi' ? (
              <>
                <H t="Adesivi" sub={L.stickers.length + ' / 3'} />
                <View style={st.wrap}>
                  {STICKERS.map(([n, col, d], i) => {
                    const idx = L.stickers.indexOf(i);
                    const on = idx >= 0;
                    const off = !on && L.stickers.length >= 3;
                    return (
                      <Pressable
                        key={n}
                        onPress={() => set({ stickers: on ? L.stickers.filter((x) => x !== i) : off ? L.stickers : [...L.stickers, i] })}
                        style={[st.stk, { backgroundColor: on ? '#E3F4FA' : c.soft, borderColor: on ? '#1BA6CF' : 'transparent', opacity: off ? 0.4 : 1 }]}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: off }}
                        accessibilityLabel={'Adesivo ' + n}
                      >
                        <Svg width={30} height={30} viewBox="0 0 24 24">
                          <Path d={d} fill={col} />
                        </Svg>
                        {on ? (
                          <View style={st.stkN}>
                            <Text style={st.stkNT}>{idx + 1}</Text>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
                <H t="Compagno che sbuca" />
                <Seg<number>
                  items={[
                    [0, 'Nessuno'],
                    [1, 'Sì, sbuca'],
                  ]}
                  value={L.peek ? 1 : 0}
                  onPick={(v) => set({ peek: v === 1 })}
                />
                {L.peek ? (
                  comps.length ? (
                    <View style={st.wrap}>
                      {comps.map((s) => (
                        <Comp key={s.id} id={s.id} on={(L.peekComp || comps[0]?.id) === s.id} onPick={() => set({ peekComp: s.id })} />
                      ))}
                    </View>
                  ) : (
                    <Text style={[st.note, { color: c.muted }]}>Serve almeno un Pokémon tra le tue schede.</Text>
                  )
                ) : null}
              </>
            ) : null}
            {tab === 'Testo' ? (
              <>
                <Text style={[st.lbl, { color: c.muted }]}>NOME</Text>
                <TextInput
                  value={t.name}
                  onChangeText={(v) => upd((x) => (x.name = v.slice(0, 24)))}
                  placeholder="Nome"
                  placeholderTextColor={c.muted}
                  style={[st.in, { color: c.ink, backgroundColor: c.surface }]}
                />
                <Text style={[st.lbl, { color: c.muted }]}>TITOLO</Text>
                <TextInput
                  value={L.title}
                  onChangeText={(v) => set({ title: v })}
                  placeholder="Es. Aspirante capopalestra"
                  placeholderTextColor={c.muted}
                  style={[st.in, { color: c.ink, backgroundColor: c.surface }]}
                />
                <Text style={[st.lbl, { color: c.muted }]}>GIOCATORE</Text>
                <TextInput
                  value={t.player}
                  onChangeText={(v) => upd((x) => (x.player = v.slice(0, 24)))}
                  placeholder="Il tuo nome"
                  placeholderTextColor={c.muted}
                  style={[st.in, { color: c.ink, backgroundColor: c.surface }]}
                />
                <H t="Carattere" />
                <View style={st.wrap}>
                  {FONTS.map(([n, fam], i) => (
                    <Pressable
                      key={n}
                      onPress={() => set({ font: i })}
                      style={[st.font, { backgroundColor: L.font === i ? c.ink : c.surface }]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: L.font === i }}
                    >
                      <Text style={{ fontFamily: fam, fontSize: 18, color: L.font === i ? c.bg : c.ink }}>{n}</Text>
                    </Pressable>
                  ))}
                </View>
                <H t="Colore del nome" />
                <Chips names={NCOL.map((x) => x[0])} value={L.ncol} onPick={(i) => set({ ncol: i })} />
                <Pressable
                  onPress={() => ov.confirm('Ricominciare da capo?', 'La tessera torna all’aspetto di partenza.', 'Ricomincia', () => set({ ...LOOK0, title: L.title }))}
                  style={[st.btn, { backgroundColor: c.soft, marginTop: 8 }]}
                  accessibilityRole="button"
                >
                  <Text style={[st.btnT, { color: c.ink }]}>Ricomincia da capo</Text>
                </Pressable>
              </>
            ) : null}
          </ScrollView>
          {wide ? foot : null}
        </View>
      </View>
      {/* telefono: i pulsanti stanno SOTTO il foglio delle opzioni (non più sopra), appena sopra la barra di sistema */}
      {wide ? null : <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: (sh?.barH ?? 0) + 12, backgroundColor: c.bg }}>{foot}</View>}
      <PhotoEditor
        visible={phEdit}
        id={t.id}
        photo={t.photo}
        title="Foto del ritratto"
        hint="Scegli una foto per il ritratto"
        onClose={() => setPhEdit(false)}
        onApply={(ph) => {
          upd((x) => (x.photo = ph));
          setPhEdit(false);
        }}
        onRemove={() => {
          upd((x) => {
            delete x.photo;
          });
          setPhEdit(false);
        }}
      />
      <PhotoEditor
        visible={bgEdit}
        id={t.id + '-sfondo'}
        photo={t.card?.bg}
        ar={CARD_H / CARD_W}
        title="Foto di sfondo"
        hint="Scegli una foto per lo sfondo della tessera"
        onClose={() => setBgEdit(false)}
        onApply={(ph) => {
          upd((x) => {
            x.card = x.card ?? { col: 0, motif: 'Electric' };
            x.card.bg = ph;
          });
          setBgEdit(false);
        }}
        onRemove={() => {
          upd((x) => {
            if (x.card) delete x.card.bg;
          });
          setBgEdit(false);
        }}
      />
    </View>
  );
}

const st = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 6 },
  stage: { flex: 1, minWidth: 0, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 18, paddingVertical: 20, marginTop: 4 },
  tab: { height: 36, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabT: { fontFamily: F.bodyBold, fontSize: 14 },
  sheet: { flex: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxWidth: 640 },
  foot: { position: 'absolute', left: 16, flexDirection: 'row', gap: 8 },
  reset: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#13202A',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  save: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D8402B',
    shadowColor: '#D8402B',
    shadowOpacity: 0.35,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  hRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 6 },
  h: { fontFamily: F.display, fontSize: 19 },
  hs: { fontFamily: F.mono, fontSize: 11 },
  lbl: { fontFamily: F.mono, fontSize: 11.5 },
  note: { fontFamily: F.body, fontSize: 14, lineHeight: 19 },
  seg: { flexDirection: 'row', borderRadius: 18, padding: 3 },
  segB: { flex: 1, height: 34, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  segT: { fontFamily: F.bodyBold, fontSize: 14 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { height: 34, paddingHorizontal: 12, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  chipT: { fontFamily: F.bodyBold, fontSize: 14 },
  sw: { width: 40, height: 40, borderRadius: 20 },
  gr: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', borderWidth: 3 },
  mo: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  comp: { width: 60, height: 60, borderRadius: 16, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  stk: { width: 54, height: 54, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stkN: { position: 'absolute', top: -5, right: -5, width: 20, height: 20, borderRadius: 10, backgroundColor: '#1BA6CF', alignItems: 'center', justifyContent: 'center' },
  stkNT: { fontFamily: F.monoBold, fontSize: 10.5, color: '#FFFFFF' },
  font: { height: 44, paddingHorizontal: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  in: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontFamily: F.body, fontSize: 15 },
  btn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnT: { fontFamily: F.bodyBold, fontSize: 15.5 },
  slRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slL: { width: 88, fontFamily: F.bodySemi, fontSize: 14 },
  slTrack: { flex: 1, height: 34, justifyContent: 'center' },
  slBar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  slKnob: { position: 'absolute', top: 6, width: 22, height: 22, borderRadius: 11, borderWidth: 2.5 },
  slV: { width: 46, textAlign: 'right', fontFamily: F.mono, fontSize: 12 },
});
