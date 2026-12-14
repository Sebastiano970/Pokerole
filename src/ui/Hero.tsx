// Testata colorata delle pagine (scheda, Pokédex, mossa, abilità)
import React, { createContext, useContext, useEffect, useRef } from 'react';
import {
  Animated, type LayoutChangeEvent, Pressable, type StyleProp, StyleSheet, Text, TextInput, type TextStyle, View, type ViewStyle,
} from 'react-native';
import { Image, type ImgSrc } from './Img';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../state/store';
import { alpha, F } from './theme';
import { SceneBg } from './Scene';
import { EASE, Float } from './motion';
import { IconBack } from './icons';

/** colore del testo sopra la testata (scuro sui tipi chiari) */
export const HeroInk = createContext('#ffffff');
export const useHeroInk = () => useContext(HeroInk);

export function HeroButton({ onPress, label, children, on }: { onPress: () => void; label: string; children: React.ReactNode; on?: boolean }) {
  const ink = useHeroInk();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [st.hb, { backgroundColor: on ? '#fff' : alpha(ink, 0.1), transform: [{ scale: pressed ? 0.9 : 1 }] }]}
    >
      {React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<{ color?: string }>, { color: on ? '#111B2B' : ink })
        : children}
    </Pressable>
  );
}

const hs = StyleSheet.create({
  name: { fontFamily: F.displayBold, fontSize: 32, lineHeight: 38 },
  sub: { fontFamily: F.bodySemi, fontSize: 14, marginTop: 2 },
  rk: { fontFamily: F.display, fontSize: 17, letterSpacing: 1 },
  kind: { fontFamily: F.bodyBold, fontSize: 12.5 },
});
/** testo della testata con il colore giusto per il tipo */
export function HeroText({ kind, style, children, numberOfLines }: { kind: keyof typeof hs; style?: StyleProp<TextStyle>; children: React.ReactNode; numberOfLines?: number }) {
  const ink = useHeroInk();
  return (
    <Text numberOfLines={numberOfLines} style={[hs[kind], { color: kind === 'sub' || kind === 'kind' ? alpha(ink, 0.82) : ink }, style]}>
      {children}
    </Text>
  );
}
/** nome modificabile nella testata della scheda */
export function HeroNameInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ink = useHeroInk();
  const [w, setW] = React.useState(0);
  const shown = value || 'Nome';
  return (
    <View style={{ flexShrink: 1, minWidth: 40 }}>
      {/* testo invisibile per misurare la larghezza reale del nome */}
      <Text
        style={[hs.name, { position: 'absolute', opacity: 0, left: 0, top: 0 }]}
        numberOfLines={1}
        onLayout={(e: LayoutChangeEvent) => setW(Math.ceil(e.nativeEvent.layout.width))}
      >
        {shown}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Nome"
        placeholderTextColor={alpha(ink, 0.55)}
        accessibilityLabel="Nome"
        style={[hs.name, { color: ink, padding: 0, margin: 0, width: w ? w + 2 : undefined, maxWidth: '100%', backgroundColor: 'transparent' }]}
      />
    </View>
  );
}

export default function Hero({
  type, onBack, right, art, children, compact, color, onHeight, artOver,
}: {
  onHeight?: (h: number) => void;
  /** l'immagine la disegna HeroArtOver sopra la scheda */
  artOver?: boolean;
  type: string;
  onBack: () => void;
  right?: React.ReactNode;
  art?: ImgSrc;
  children: React.ReactNode;
  compact?: boolean;
  color?: string;
}) {
  const ins = useSafeAreaInsets();
  const c = useColors();
  void color;
  const ink = c.dark ? '#FFFFFF' : '#1B1A20';
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: 480, delay: 60, easing: EASE, useNativeDriver: true }).start();
  }, [art, pop]);
  /*
   * Con artOver la testata è "a livelli" (vedi HeroBg e HeroArtOver): qui solo le scritte, su fondo trasparente,
   * sopra all'immagine del Pokémon; lo sfondo colorato lo disegna HeroBg sotto a tutto.
   */
  const Box = View as unknown as React.ComponentType<Record<string, unknown>>;
  const boxProps = artOver
    ? { pointerEvents: 'box-none', style: [st.hero, st.bare, { paddingTop: ins.top + 8 }] }
    : { style: [st.hero, { paddingTop: ins.top + 8 }] };
  return (
    <Box {...boxProps} onLayout={(e: LayoutChangeEvent) => onHeight?.(e.nativeEvent.layout.height)}>
      {artOver ? null : <SceneBg type={type} glyph={360} gx={120} gy={-110} angle={150} />}
      <HeroInk.Provider value={ink}>
      <View style={st.top}>
        <HeroButton onPress={onBack} label="Indietro" on>
          <IconBack color="#111B2B" />
        </HeroButton>
        <View style={{ flex: 1 }} />
        {right}
      </View>
      </HeroInk.Provider>
      <View style={[st.body, compact && { minHeight: 110 }]}>
        {art && !artOver ? (
          <Animated.View
            pointerEvents="none"
            style={[
              st.art,
              {
                opacity: pop,
                transform: [
                  { translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
                  { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
                ],
              },
            ]}
          >
            <Float>
              <Image source={art} style={st.artImg} contentFit="contain" transition={120} />
            </Float>
          </Animated.View>
        ) : null}
        <HeroInk.Provider value={ink}>
          <View style={[st.info, !art && { paddingRight: 0 }]}>{children}</View>
        </HeroInk.Provider>
      </View>
    </Box>
  );
}

/** sfondo colorato della testata a livelli: va messo prima di tutto, alto quanto la testata */
export function HeroBg({ type, color, height }: { type: string; color?: string; height: number }) {
  void color;
  if (!height) return null;
  return (
    <View style={[st.bg, { height }]} pointerEvents="none">
      <SceneBg type={type} glyph={360} gx={120} gy={-110} angle={150} />
    </View>
  );
}

/** immagine del Pokémon disegnata sopra la testata e la parte alta della scheda, come nell'HTML */
export function HeroArtOver({ art, heroH }: { art: ImgSrc; heroH: number }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: 480, delay: 60, easing: EASE, useNativeDriver: true }).start();
  }, [art, pop]);
  if (!art || !heroH) return null;
  const size = 210;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        st.over,
        {
          width: size,
          height: size,
          top: heroH - size + 4, // poggia sul pannello ma resta a destra delle scritte
          opacity: pop,
          transform: [
            { translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
            { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
          ],
        },
      ]}
    >
      <Float>
        <Image source={art} style={st.artImg} contentFit="contain" transition={120} />
      </Float>
    </Animated.View>
  );
}

export function HeroPanel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[st.panel, style]}>{children}</View>;
}

const st = StyleSheet.create({
  hero: { paddingHorizontal: 16, paddingBottom: 40, overflow: 'hidden' },
  // livelli: sfondo (0) < pannello della scheda (1) < immagine del Pokémon (2) < scritte e tipi (3)
  bare: { overflow: 'visible', backgroundColor: 'transparent', zIndex: 3 },
  bg: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden', zIndex: 0 },
  blob: { position: 'absolute', width: 260, height: 260, right: -50, top: 40, borderRadius: 130 },
  blob2: { position: 'absolute', width: 90, height: 90, left: -30, top: -20, borderRadius: 45 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 3 },
  hb: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  body: { minHeight: 180, marginTop: 6 },
  art: { position: 'absolute', right: -14, bottom: -40, width: 215, height: 215, zIndex: 1 },
  artImg: { width: '100%', height: '100%' },
  over: { position: 'absolute', right: 8, zIndex: 2 },
  shadow: { position: 'absolute', left: '26%', right: '26%', bottom: 10, height: 16, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.16)' },
  info: { zIndex: 2, paddingRight: 120 },
  panel: { zIndex: 1, marginTop: -28, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 20, paddingHorizontal: 16 },
});

/** stili condivisi dentro la testata: riga del rank e riga dei tipi */
export const heroStyles = StyleSheet.create({
  rk: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
});
