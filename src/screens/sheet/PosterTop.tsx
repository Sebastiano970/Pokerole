// Parte alta della scheda (stile Poster): scena del tipo con il Pokémon, nome, tipi, rango, fascia con la Poké Ball
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image, type ImgSrc } from '../../ui/Img';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { F } from '../../ui/theme';
import { EASE, Float } from '../../ui/motion';
import { typeDeep, typeDeepDay } from '../../ui/poster';
import { Blur, SceneBg } from '../../ui/Scene';
import { BeltBall, RankBall, TypeTag } from '../../ui/kit';
import { IconBack, IconShield } from '../../ui/icons';

export const SCENE_H = 430;
/** sfera della fascia: diametro e quanto scende sotto la scena */
const BALL = 56;
export const BALL_BELOW = BALL / 2 - 6;
const INK = '#1B1A20';

/** tasto tondo bianco sopra la scena */
export function SceneBtn({ onPress, label, children, size = 44 }: { onPress: () => void; label: string; children: React.ReactNode; size?: number }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.9 : 1 }] }]}
    >
      {children}
    </Pressable>
  );
}

const GLOW: [string, string][] = [['b1', '#FF6A1A'], ['b2', '#FF4A1A'], ['b3', '#E0260A'], ['poi', '#A33EA1'], ['poi2', '#7A2A8F'], ['lov', '#FF6FA8'], ['frz', '#7FD8E6'], ['par', '#F7D02C']];

/**
 * effetti delle condizioni sul Pokémon: alone colorato, scossa della paralisi, dondolio della confusione, «Z» del sonno.
 * L'alone dietro sporge oltre la figura, e il Pokémon stesso si colora a ondate: così si vede anche
 * sui Pokémon grandi che riempiono tutto il riquadro e coprirebbero la luce dietro.
 */
function CondFx({ conds, art, children }: { conds?: string[]; art?: ImgSrc; children: React.ReactNode }) {
  const t = useRef(new Animated.Value(0)).current;
  const on = !!conds?.length;
  useEffect(() => {
    if (!on) return;
    t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [on, t]);
  if (!on || !conds) return <>{children}</>;
  const glow = GLOW.find(([k]) => conds.includes(k))?.[1];
  const par = conds.includes('par'), cnf = conds.includes('cnf'), slp = conds.includes('slp');
  return (
    <View style={{ flex: 1 }}>
      {glow ? (
        <Animated.View pointerEvents="none" style={[st.glow, { opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.25, 0.85, 0.25] }), transform: [{ scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.92, 1.06, 0.92] }) }] }]}>
          <Blur w={400} h={380} color={glow} opacity={0.95} />
        </Animated.View>
      ) : null}
      <Animated.View
        style={{
          flex: 1,
          opacity: slp ? 0.82 : 1,
          transform: [
            { translateX: par ? t.interpolate({ inputRange: [0, 0.84, 0.87, 0.9, 0.93, 0.96, 1], outputRange: [0, 0, -6, 6, -4, 3, 0] }) : 0 },
            { rotate: cnf ? t.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-5deg', '5deg', '-5deg'] }) : slp ? '-4deg' : '0deg' },
          ],
        }}
      >
        {children}
        {glow && art ? (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.05, 0.42, 0.05] }) }]}>
            <Image source={art} tintColor={glow} style={{ width: '100%', height: '100%' }} contentFit="contain" />
          </Animated.View>
        ) : null}
      </Animated.View>
      {slp
        ? [0, 1, 2].map((k) => {
            const a = k / 3, b = a + 0.33;
            return (
              <Animated.Text
                key={k}
                style={[st.zz, { fontSize: 18 + k * 6, opacity: t.interpolate({ inputRange: [a, a + 0.1, b - 0.02, b], outputRange: [0, 0.95, 0, 0], extrapolate: 'clamp' }), transform: [{ translateX: t.interpolate({ inputRange: [a, b], outputRange: [0, 46], extrapolate: 'clamp' }) }, { translateY: t.interpolate({ inputRange: [a, b], outputRange: [40, -50], extrapolate: 'clamp' }) }] }]}
              >
                Z
              </Animated.Text>
            );
          })
        : null}
    </View>
  );
}

export function PosterTop({
  type, types, art, name, onName, sub, rank, onBack, onDefs, right, left, belt = true, ball, hp, conds, round, gender, dots,
}: {
  type: string;
  types: string[];
  art: ImgSrc;
  name: string;
  onName?: (v: string) => void;
  sub: string;
  rank: string;
  onBack: () => void;
  onDefs: () => void;
  /** tasti in alto a destra */
  right?: React.ReactNode;
  /** colonna a sinistra sotto il tasto indietro: strumento, condizioni */
  left?: React.ReactNode;
  belt?: boolean;
  /** Poké Ball a cavallo della fascia (telefono): la metà sotto sta su una striscia del colore della pagina */
  ball?: boolean;
  /** PS attuali: quando scendono il Pokémon trema, quando salgono si illumina */
  hp?: number;
  /** condizioni attive (chiavi): danno un effetto al Pokémon */
  conds?: string[];
  /** su PC: scena con tutti gli angoli tondi, in una colonna a sé */
  round?: boolean;
  /** simbolo del sesso, accanto al nome */
  gender?: React.ReactNode;
  /** posizione nel gruppo di schede: puntini sotto la specie, si toccano per cambiare scheda */
  dots?: { n: number; i: number; onGo: (i: number) => void; labels: string[] };
}) {
  const c = useColors();
  const ins = useSafeAreaInsets();
  const deep = typeDeep(type, c.dark);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    pop.setValue(0);
    // il Pokémon «salta fuori» quando la sfera si riapre
    Animated.timing(pop, { toValue: 1, duration: 550, delay: 120, easing: Easing.bezier(0.2, 1.3, 0.4, 1), useNativeDriver: true }).start();
  }, [art, pop]);
  const hit = useRef(new Animated.Value(0)).current;
  const heal = useRef(new Animated.Value(0)).current;
  const lastHp = useRef(hp);
  useEffect(() => {
    const was = lastHp.current;
    lastHp.current = hp;
    if (hp == null || was == null || hp === was) return;
    if (hp < was) {
      hit.setValue(0);
      Animated.timing(hit, { toValue: 1, duration: 460, easing: EASE, useNativeDriver: true }).start();
    } else {
      heal.setValue(0);
      Animated.timing(heal, { toValue: 1, duration: 700, easing: EASE, useNativeDriver: true }).start();
    }
  }, [hp, hit, heal]);
  const H = SCENE_H + ins.top;
  const [rowW, setRowW] = useState(0);
  return (
    // la sfera sta tutta dentro questo blocco (niente parti fuori dai bordi: su Android finivano spostate)
    <View style={{ height: H + (ball ? BALL_BELOW : 0) }}>
      <View style={[st.scene, { height: H }, round && { borderRadius: 32 }]}>
        <SceneBg type={type} />
        <View style={[st.halo, { top: ins.top + 110 }]} pointerEvents="none">
          <Blur w={300} h={260} color="#FFFFFF" opacity={c.dark ? 0.28 : 0.75} />
        </View>
        <View style={[st.shadow, { top: ins.top + 336 }]} pointerEvents="none">
          <Blur w={220} h={34} color={c.dark ? '#000000' : typeDeepDay(type)} opacity={c.dark ? 0.5 : 0.28} />
        </View>
        {art ? (
          <Animated.View
            pointerEvents="none"
            style={[st.art, { top: ins.top + 78, opacity: pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }, { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }]}
          >
            <Animated.View pointerEvents="none" style={[st.healRing, { opacity: heal.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.9, 0] }), transform: [{ scale: heal.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.25] }) }] }]} />
            <Animated.View
              style={{
                flex: 1,
                opacity: hit.interpolate({ inputRange: [0, 0.15, 0.3, 0.45, 1], outputRange: [1, 0.35, 1, 0.5, 1] }),
                transform: [
                  { translateX: hit.interpolate({ inputRange: [0, 0.15, 0.35, 0.55, 0.75, 1], outputRange: [0, -14, 12, -8, 5, 0] }) },
                  { scale: heal.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 1.06, 1] }) },
                ],
              }}
            >
              <Float dy={7} ms={2250}>
                <CondFx conds={conds} art={art}>
                  <Image source={art} style={{ width: '100%', height: '100%' }} contentFit="contain" transition={120} />
                </CondFx>
              </Float>
            </Animated.View>
          </Animated.View>
        ) : null}
        <View style={[st.top, { top: ins.top + 12 }]}>
          <SceneBtn onPress={onBack} label="Indietro">
            <IconBack color={INK} />
          </SceneBtn>
          <View style={st.mid}>
            <View style={st.nameRow}>
              {onName ? (
                // il campo è largo quanto il nome (lo misura il testo invisibile), così il sesso gli sta accanto
                <View style={{ flexShrink: 1 }}>
                  <Text style={[st.name, { opacity: 0, minWidth: 40 }]} numberOfLines={1}>{(name || 'Nome') + ' '}</Text>
                  <TextInput value={name} onChangeText={onName} placeholder="Nome" placeholderTextColor={deep} accessibilityLabel="Nome" style={[st.name, StyleSheet.absoluteFill, { color: c.dark ? '#FFFFFF' : INK, minWidth: 0 }]} />
                </View>
              ) : (
                <Text style={[st.name, { color: c.dark ? '#FFFFFF' : INK, flexShrink: 1 }]} numberOfLines={1}>{name}</Text>
              )}
              {gender}
            </View>
            <Text style={[st.sub, { color: deep }]} numberOfLines={1}>{sub}</Text>
            {dots && dots.n > 1 ? (
              <View style={st.dots}>
                {Array.from({ length: dots.n }, (_, k) => (
                  <Pressable key={k} onPress={() => k !== dots.i && dots.onGo(k)} hitSlop={4} style={st.dotB} accessibilityRole="button" accessibilityLabel={(dots.labels[k] || 'Scheda') + ', ' + (k + 1) + ' di ' + dots.n} accessibilityState={{ selected: k === dots.i }}>
                    <View style={[st.dot, { borderColor: deep }, k === dots.i && { backgroundColor: deep, width: 16, borderRadius: 5 }]} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
          <View style={st.right}>{right}</View>
        </View>
        {left ? <View style={[st.left, { top: ins.top + 66 }]}>{left}</View> : null}
        {/* in basso: tipi e scudo a sinistra, rango a destra; ognuno resta nella sua metà (la sfera sta in mezzo),
            la riga è ancorata in basso, quindi se non ci sta cresce verso l'alto */}
        <View style={[st.chips, { bottom: H - (ins.top + 406) }]} onLayout={(e) => setRowW(e.nativeEvent.layout.width)}>
          <View style={[st.half, { maxWidth: rowW ? rowW / 2 - 34 : undefined }]}>
            {types.map((t) => <TypeTag key={t} t={t} />)}
            <SceneBtn onPress={onDefs} label="Difese: debolezze, resistenze e immunità" size={30}>
              <IconShield color={INK} size={16} />
            </SceneBtn>
          </View>
          <View style={{ flex: 1 }} />
          <View style={[st.half, { justifyContent: 'flex-end', maxWidth: rowW ? rowW / 2 - 34 : undefined }]}>
            <RankBall rank={rank} size={24} />
            <Text style={[st.rank, { color: deep, flexShrink: 1 }]} numberOfLines={1}>{rank}</Text>
          </View>
        </View>
        {belt ? <View style={st.belt} /> : null}
      </View>
      {ball ? (
        <>
          <View style={[st.below, { top: H, backgroundColor: c.surface }]} />
          <View style={[st.ball, { top: H - 6 - BALL / 2 }]} pointerEvents="none">
            <BeltBall size={BALL} color={typeDeepDay(type)} />
          </View>
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  half: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  glow: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  zz: { position: 'absolute', left: '62%', top: 30, fontFamily: F.displayBold, color: '#FFFFFF' },
  healRing: { position: 'absolute', left: '10%', right: '10%', top: '10%', bottom: '10%', borderRadius: 999, borderWidth: 10, borderColor: '#5BE08F' },
  scene: { overflow: 'hidden' },
  halo: { position: 'absolute', left: '50%', marginLeft: -150 },
  shadow: { position: 'absolute', left: '50%', marginLeft: -110 },
  art: { position: 'absolute', left: '50%', marginLeft: -135, width: 270, height: 288 },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  mid: { flex: 1, alignItems: 'center', paddingTop: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, maxWidth: '100%' },
  dots: { flexDirection: 'row', gap: 2, marginTop: 4 },
  dotB: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  name: { fontFamily: F.display, fontSize: 22, lineHeight: 26, padding: 0, margin: 0, textAlign: 'center', minWidth: 80, maxWidth: '100%', backgroundColor: 'transparent' },
  sub: { fontFamily: F.bodySemi, fontSize: 13, marginTop: 1 },
  right: { flexDirection: 'row', gap: 6 },
  left: { position: 'absolute', left: 16, alignItems: 'flex-start', gap: 6 },
  chips: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  rank: { fontFamily: F.bodyBold, fontSize: 13 },
  belt: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 12, backgroundColor: INK },
  ball: { position: 'absolute', left: '50%', marginLeft: -BALL / 2, zIndex: 3 },
  below: { position: 'absolute', left: 0, right: 0, height: BALL_BELOW },
});
