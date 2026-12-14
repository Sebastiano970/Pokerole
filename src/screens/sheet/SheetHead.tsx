// Testata della scheda (bozza S2): la sfumatura del colore del tipo parte dalla cima dello schermo, capsula col nome,
// immagine grande nel cerchio tratteggiato azzurro con le frecce < > per il Pokémon precedente o successivo,
// sfera Rank sul cerchio, tipi, Vita e Volontà a segmenti con − e +.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { Image, type ImgSrc } from '../../ui/Img';
import { RankBall } from '../../ui/kit';
import { F, mix, pastel } from '../../ui/theme';
import { typePill } from '../../ui/poster';
import { TYPE_IT } from '../../core/constants';
import { IconChevron } from '../../ui/icons';
import { usePopOnChange } from '../../ui/motion';

const SCANNER = '#1BA6CF';

/** anello tratteggiato che gira piano attorno al Pokémon, come quello del ritratto dell'allenatore (12 s × 1,7 a giro) */
function SpinRing({ size }: { size: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 12000 * 1.7, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [spin]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Svg width={size} height={size} viewBox="0 0 124 124">
        <Circle cx={62} cy={62} r={60} fill="none" stroke={SCANNER} strokeWidth={1.6} strokeDasharray="4 6" strokeLinecap="round" opacity={0.75} />
        <Circle cx={62} cy={2.4} r={2.4} fill={SCANNER} />
      </Svg>
    </Animated.View>
  );
}

/** un riquadro Vita o Volontà: numero, − e +, segmenti */
function Vital({ label, value, max, color, onStep }: { label: string; value: number; max: number; color: string; onStep: (d: number) => void }) {
  const c = useColors();
  const pop = usePopOnChange(value, 0.75);
  const btn = (d: number) => {
    const off = d < 0 ? value <= 0 : value >= max;
    return (
      <Pressable
        onPress={() => onStep(d)}
        disabled={off}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={(d < 0 ? 'Meno ' : 'Più ') + label}
        style={({ pressed }) => [
          st.vb,
          {
            backgroundColor: c.soft,
            opacity: off ? 0.4 : 1,
            transform: [{ scale: pressed ? 0.9 : 1 }],
          },
        ]}
      >
        <Text style={[st.vbT, { color: c.ink }]}>{d < 0 ? '−' : '+'}</Text>
      </Pressable>
    );
  };
  const segs = Math.max(1, max);
  return (
    <View style={[st.vital, { backgroundColor: c.surface }]}>
      <View style={st.vRow}>
        <Text style={[st.vL, { color: c.muted }]}>{label}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {btn(-1)}
          {btn(1)}
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <Animated.Text style={[st.vN, { color: c.ink, transform: [{ scale: pop }] }]}>{value}</Animated.Text>
        <Text style={[st.vOf, { color: c.muted }]}>{'di ' + max}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: segs > 14 ? 2 : 4 }}>
        {Array.from({ length: segs }, (_, k) => (
          <View
            key={k}
            style={{
              flex: 1,
              height: 6,
              borderRadius: 4,
              backgroundColor: k < value ? color : c.line,
            }}
          />
        ))}
      </View>
    </View>
  );
}

export interface SheetHeadProps {
  k: string;
  name: string;
  onName?: (v: string) => void;
  /** «N. 001 · ROOKIE · 1 DI 4» */
  sub: string;
  pos: string;
  type: string;
  types: string[];
  art: ImgSrc;
  rank: string;
  hp: number;
  hpMax: number;
  wp: number;
  wpMax: number;
  onHp: (d: number) => void;
  onWp: (d: number) => void;
  onBack?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  /** pulsanti a destra della capsula (squadra, elimina) */
  right?: React.ReactNode;
  /** sotto i tipi: genere, strumento, stati */
  chips?: React.ReactNode;
  onTypes?: () => void;
  /** su PC la testata sta in una colonna e non arriva sotto la barra di stato */
  inset?: boolean;
  /** su PC largo: testata orizzontale come la bozza PCG1 (Pokémon a sinistra, nome e tipi al centro, Vita e Volontà a destra) */
  row?: boolean;
}

function HeadRow(p: SheetHeadProps) {
  const c = useColors();
  const col = typePill(p.type)[0];
  const tint = pastel(col, c.dark, -0.08);
  const [edit, setEdit] = useState(false);
  const arrow = (dir: 'left' | 'right') => {
    const fn = dir === 'left' ? p.onPrev : p.onNext;
    return (
      <Pressable
        onPress={fn}
        disabled={!fn}
        style={(ps) => [
          st.arrow,
          {
            backgroundColor: c.surface,
            borderColor: c.line,
            opacity: fn ? ((ps as { hovered?: boolean }).hovered ? 0.8 : 1) : 0.35,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={dir === 'left' ? 'Pokémon precedente' : 'Pokémon successivo'}
      >
        <IconChevron dir={dir} size={18} color={c.ink} />
      </Pressable>
    );
  };
  return (
    <LinearGradient colors={[tint, mix(tint, c.surface, 0.55), c.surface]} locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }} style={st.rowBox}>
      <View style={st.rowArt}>
        {arrow('left')}
        <View style={st.circleWrapS}>
          <SpinRing size={176} />
          <LinearGradient colors={['#FFFFFF', tint]} start={{ x: 0.5, y: 0.5 }} end={{ x: 1, y: 1 }} style={st.circleS}>
            <Image source={p.art} style={{ width: '88%', height: '88%' }} contentFit="contain" />
          </LinearGradient>
          <View style={[st.rank, { right: 4, bottom: 2 }]}>
            <RankBall rank={p.rank} size={32} />
          </View>
        </View>
        {arrow('right')}
      </View>
      <View style={st.rowMid}>
        {p.onBack ? (
          <Pressable
            onPress={p.onBack}
            style={(ps) => [
              st.rowBack,
              {
                backgroundColor: c.surface,
                borderColor: c.line,
                opacity: (ps as { hovered?: boolean }).hovered ? 0.85 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Indietro"
          >
            <IconChevron dir="left" size={16} color={c.ink} />
            <Text style={[st.rowBackT, { color: c.ink }]}>Indietro</Text>
          </Pressable>
        ) : null}
        <Text style={[st.sub, { color: c.muted }]} numberOfLines={1}>
          {p.sub}
        </Text>
        {edit && p.onName ? (
          <TextInput
            value={p.name}
            onChangeText={p.onName}
            autoFocus
            onBlur={() => setEdit(false)}
            onSubmitEditing={() => setEdit(false)}
            placeholder="Nome"
            placeholderTextColor={c.muted}
            style={[st.rowName, { color: c.ink, padding: 0 }]}
            accessibilityLabel="Nome"
          />
        ) : (
          <Pressable
            onPress={p.onName ? () => setEdit(true) : undefined}
            accessibilityRole={p.onName ? 'button' : 'text'}
            accessibilityLabel={(p.name || 'Senza nome') + (p.onName ? ': clicca per cambiare il nome' : '')}
            style={{ alignSelf: 'flex-start', maxWidth: '100%' }}
          >
            <Text style={[st.rowName, { color: c.ink }]} numberOfLines={1}>
              {p.name || 'Senza nome'}
            </Text>
          </Pressable>
        )}
        <View style={st.rowTags}>
          <Pressable onPress={p.onTypes} disabled={!p.onTypes} style={st.types} accessibilityRole="button" accessibilityLabel="Debolezze e resistenze">
            {p.types.filter(Boolean).map((t) => {
              const [bg, fg] = typePill(t);
              return (
                <View key={t} style={[st.type, { backgroundColor: bg }]}>
                  <Text style={[st.typeT, { color: fg }]}>{TYPE_IT[t] || t}</Text>
                </View>
              );
            })}
          </Pressable>
          {p.chips}
        </View>
      </View>
      <View style={st.rowVit}>
        {p.right ? <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}>{p.right}</View> : null}
        <View style={st.vitals}>
          <Vital label="Vita" value={p.hp} max={p.hpMax} color={p.hp / Math.max(1, p.hpMax) > 0.5 ? '#2E9E62' : p.hp / Math.max(1, p.hpMax) > 0.25 ? '#D99A00' : '#D8402B'} onStep={p.onHp} />
          <Vital label="Volontà" value={p.wp} max={p.wpMax} color={c.dark ? mix('#0B6F8F', '#FFFFFF', 0.3) : '#0B6F8F'} onStep={p.onWp} />
        </View>
      </View>
    </LinearGradient>
  );
}

export function SheetHead(p: SheetHeadProps) {
  if (p.row) return <HeadRow {...p} />;
  return <SheetHeadCol {...p} />;
}

function SheetHeadCol(p: SheetHeadProps) {
  const c = useColors();
  const ins = useSafeAreaInsets();
  const col = typePill(p.type)[0];
  const tint = pastel(col, c.dark, -0.08);
  const [edit, setEdit] = useState(false);
  const top = p.inset ? 10 : ins.top + 10;
  return (
    <LinearGradient
      colors={[tint, tint, c.bg]}
      locations={[0, 0.55, 1]}
      style={{
        paddingTop: top,
        paddingBottom: 4,
        borderRadius: p.inset ? 26 : 0,
      }}
    >
      <View style={st.hdr}>
        {p.onBack ? (
          <Pressable onPress={p.onBack} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Indietro" hitSlop={6}>
            <IconChevron dir="left" size={18} color={c.ink} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={p.onName ? () => setEdit(true) : undefined}
          style={st.cap}
          accessibilityRole={p.onName ? 'button' : 'text'}
          accessibilityLabel={(p.name || 'Senza nome') + (p.onName ? ': tocca per cambiare il nome' : '')}
        >
          <View style={st.led} />
          {edit && p.onName ? (
            <TextInput
              value={p.name}
              onChangeText={p.onName}
              autoFocus
              onBlur={() => setEdit(false)}
              onSubmitEditing={() => setEdit(false)}
              placeholder="Nome"
              placeholderTextColor="#93A7B2"
              style={[st.capT, st.capIn]}
              accessibilityLabel="Nome"
            />
          ) : (
            <Text style={st.capT} numberOfLines={1}>
              {p.name || 'Senza nome'}
            </Text>
          )}
          {p.pos ? <Text style={st.capS}>{p.pos}</Text> : null}
        </Pressable>
        <View style={st.right}>{p.right}</View>
      </View>
      <View style={st.body}>
        <Text style={[st.sub, { color: c.muted }]}>{p.sub}</Text>
        <View style={st.artRow}>
          <Pressable
            onPress={p.onPrev}
            disabled={!p.onPrev}
            style={[
              st.arrow,
              {
                backgroundColor: c.surface,
                borderColor: c.line,
                opacity: p.onPrev ? 1 : 0.35,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Pokémon precedente"
          >
            <IconChevron dir="left" size={18} color={c.ink} />
          </Pressable>
          <View style={st.circleWrap}>
            <SpinRing size={210} />
            <LinearGradient colors={['#FFFFFF', tint]} start={{ x: 0.5, y: 0.5 }} end={{ x: 1, y: 1 }} style={st.circle}>
              <Image source={p.art} style={{ width: '88%', height: '88%' }} contentFit="contain" />
            </LinearGradient>
            <View style={st.rank}>
              <RankBall rank={p.rank} size={34} />
            </View>
          </View>
          <Pressable
            onPress={p.onNext}
            disabled={!p.onNext}
            style={[
              st.arrow,
              {
                backgroundColor: c.surface,
                borderColor: c.line,
                opacity: p.onNext ? 1 : 0.35,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Pokémon successivo"
          >
            <IconChevron dir="right" size={18} color={c.ink} />
          </Pressable>
        </View>
        <Pressable onPress={p.onTypes} disabled={!p.onTypes} style={st.types} accessibilityRole="button" accessibilityLabel="Debolezze e resistenze">
          {p.types.filter(Boolean).map((t) => {
            const [bg, fg] = typePill(t);
            return (
              <View key={t} style={[st.type, { backgroundColor: bg }]}>
                <Text style={[st.typeT, { color: fg }]}>{TYPE_IT[t] || t}</Text>
              </View>
            );
          })}
        </Pressable>
        {p.chips ? <View style={st.chips}>{p.chips}</View> : null}
        <View style={st.vitals}>
          <Vital label="Vita" value={p.hp} max={p.hpMax} color={p.hp / Math.max(1, p.hpMax) > 0.5 ? '#2E9E62' : p.hp / Math.max(1, p.hpMax) > 0.25 ? '#D99A00' : '#D8402B'} onStep={p.onHp} />
          <Vital label="Volontà" value={p.wp} max={p.wpMax} color={c.dark ? mix('#0B6F8F', '#FFFFFF', 0.3) : '#0B6F8F'} onStep={p.onWp} />
        </View>
      </View>
    </LinearGradient>
  );
}

/** linguette Lotta · Scheda · Allenamento */
export function SheetTabs<K extends string>({ items, value, onChange }: { items: [K, string][]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  return (
    <View style={[st.tabs, { backgroundColor: c.surface }]} accessibilityRole="tablist">
      {items.map(([k, n]) => {
        const on = k === value;
        return (
          <Pressable key={k} onPress={() => onChange(k)} style={[st.tab, on ? { backgroundColor: c.ink } : null]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[st.tabT, { color: on ? c.bg : c.ink }]}>{n}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  hdr: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
  },
  round: {
    position: 'absolute',
    left: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  right: { position: 'absolute', right: 12, flexDirection: 'row', gap: 6 },
  cap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#13202A',
    maxWidth: '58%',
  },
  led: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#3FD483' },
  capT: {
    fontFamily: F.display,
    fontSize: 15,
    color: '#FFFFFF',
    flexShrink: 1,
  },
  capIn: { minWidth: 90, padding: 0 },
  capS: { fontFamily: F.mono, fontSize: 10.5, color: '#93A7B2' },
  body: { paddingHorizontal: 14, paddingTop: 10, alignItems: 'center', gap: 8 },
  sub: { fontFamily: F.mono, fontSize: 10.5 },
  artRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleWrap: {
    width: 210,
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderRadius: 105,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: SCANNER,
    opacity: 0.7,
  },
  circle: {
    width: 184,
    height: 184,
    borderRadius: 92,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rank: { position: 'absolute', right: 8, bottom: 6 },
  types: { flexDirection: 'row', gap: 6 },
  type: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    justifyContent: 'center',
  },
  typeT: { fontFamily: F.bodyBold, fontSize: 12 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  vitals: { width: '100%', flexDirection: 'row', gap: 8 },
  vital: {
    flex: 1,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 6,
  },
  vRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  vL: { fontFamily: F.body, fontSize: 12.5 },
  vb: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vbT: { fontFamily: F.bodyBold, fontSize: 15, marginTop: -1 },
  vN: { fontFamily: F.display, fontSize: 22 },
  vOf: { fontFamily: F.body, fontSize: 12 },
  rowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
    borderRadius: 26,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  rowBack: {
    alignSelf: 'flex-start',
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
    paddingLeft: 8,
    paddingRight: 12,
    borderRadius: 17,
    borderWidth: 1,
  },
  rowBackT: { fontFamily: F.bodyBold, fontSize: 13 },
  rowArt: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circleWrapS: {
    width: 176,
    height: 176,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleS: {
    width: 154,
    height: 154,
    borderRadius: 77,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowMid: { flex: 1, minWidth: 0, gap: 8 },
  rowName: { fontFamily: F.display, fontSize: 36, lineHeight: 42 },
  rowTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  rowVit: { width: 380, gap: 8 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22 },
  tab: {
    flex: 1,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabT: { fontFamily: F.bodyBold, fontSize: 13.5 },
});
