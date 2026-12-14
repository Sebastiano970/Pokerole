// Foto del personaggio: si mostra nel cerchio con zoom, rotazione e posizione (come l'editor dell'avatar di Discord)
import { pauseFx } from '../../ui/fxkit';
import { DrawnAvatar } from '../../ui/DrawnAvatar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from '../../ui/Img';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import type { Photo } from '../../core/trainer';
import { photoFrame } from '../../core/photoFrame';
export { photoFrame };
import { useSettings } from '../../state/store';
import { useOverlay } from '../../ui/overlay';
import { Btn, useAccent } from '../../ui/kit';
import { F } from '../../ui/theme';
import { PokeBall } from '../../ui/icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { PF, shrink, storePhoto, usePhotoSrc } from '../../core/photos';

const ZMAX = 4;

const frame = photoFrame;
/** sposta e zooma senza lasciare scoperta la cornice (ar = altezza / larghezza; spostamenti in larghezze) */
export function clamp(p: Photo, ar = 1): Photo {
  const f = frame(p, 1, ar);
  const turned = p.r % 180 !== 0;
  const hw = Math.max(0, ((turned ? f.h : f.w) * p.z) / 2 - 0.5);
  const hh = Math.max(0, ((turned ? f.w : f.h) * p.z) / 2 - ar / 2);
  return { ...p, x: Math.max(-hw, Math.min(hw, p.x)), y: Math.max(-hh, Math.min(hh, p.y)) };
}

/** l'immagine posizionata come deciso nell'editor, dentro un contenitore di lato d centrato sul cerchio */
export function Placed({ p, d, h = d, opacity = 1 }: { p: Photo; d: number; h?: number; opacity?: number }) {
  const f = frame(p, d, h);
  const src = usePhotoSrc(p.uri);
  if (!src) return null;
  return (
    <Image
      source={{ uri: src }}
      contentFit="fill"
      style={{
        position: 'absolute', left: (d - f.w) / 2, top: (h - f.h) / 2, width: f.w, height: f.h, opacity,
        transform: [{ translateX: p.x * d }, { translateY: p.y * d }, { rotate: p.r + 'deg' }, { scale: p.z }],
      }}
    />
  );
}

type Live = { x: Animated.Value; y: Animated.Value; z: Animated.Value };
/**
 * Come Placed, ma segue valori animati: durante il trascinamento e lo zoom l'immagine si muove
 * senza ridisegnare la finestra a ogni movimento (molto più fluido, soprattutto sul telefono).
 */
function LivePlaced({ p, d, h = d, live, opacity = 1 }: { p: Photo; d: number; h?: number; live: Live; opacity?: number }) {
  const f = frame(p, d, h);
  const src = usePhotoSrc(p.uri);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: (d - f.w) / 2, top: (h - f.h) / 2, width: f.w, height: f.h, opacity,
        transform: [{ translateX: live.x }, { translateY: live.y }, { rotate: p.r + 'deg' }, { scale: live.z }],
      }}
    >
      {src ? <Image source={{ uri: src }} contentFit="fill" style={{ width: f.w, height: f.h }} /> : null}
    </Animated.View>
  );
}

/** sagoma di una persona: segnaposto quando manca la foto */
function Person({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={8.2} r={4.3} fill={color} />
      <Path d="M3.5 21.5c0-4.6 3.8-7.6 8.5-7.6s8.5 3 8.5 7.6z" fill={color} />
    </Svg>
  );
}

/** avatar rotondo dell'allenatore (una sagoma se non c'è la foto) */
export function Avatar({ photo, size, ring, avatar }: { photo?: Photo; size: number; ring?: string; avatar?: number }) {
  const { c } = useSettings();
  if (!photo && avatar != null) {
    const d = size - (ring ? 6 : 0);
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: ring ? '#FFFFFF' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        <DrawnAvatar i={avatar} size={d} />
      </View>
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: ring ? '#FFFFFF' : c.surface, borderWidth: ring ? 3 : 0, borderColor: ring, alignItems: 'center', justifyContent: 'center' }}>
      {photo ? <Placed p={photo} d={size - (ring ? 6 : 0)} /> : <Person size={size * 0.6} color={ring ? '#B4B3BE' : c.muted} />}
    </View>
  );
}

/** apre la galleria e copia la foto scelta nella memoria dell'app */
export async function pickPhoto(id: string): Promise<Photo | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error("serve il permesso per le foto");
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (r.canceled || !r.assets?.length) return null;
  const a = r.assets[0];
  // ridotta e compressa (~100 KB): così si salva nel cloud e la vedono anche gli altri dispositivi e la lobby
  try {
    const sm = await shrink(a.uri, a.width || 1000, a.height || 1000);
    const pid = await storePhoto(sm.data);
    return { uri: PF + pid, w: sm.w, h: sm.h, x: 0, y: 0, z: 1, r: 0 };
  } catch {
    // se non si riesce a ridurla, si tiene il file come prima (resta solo su questo dispositivo)
  }
  let uri = a.uri;
  try {
    const dest = new File(Paths.document, 'allenatore-' + id + '-' + Date.now() + '.jpg');
    new File(a.uri).copy(dest);
    uri = dest.uri || uri;
  } catch {
    // resta il file originale
  }
  return { uri, w: a.width || 1000, h: a.height || 1000, x: 0, y: 0, z: 1, r: 0 };
}

/** cursore dello zoom: la manopola segue il valore animato, la foto si aggiorna senza ridisegni */
function ZoomSlider({ z, onChange, onEnd }: { z: Animated.Value; onChange: (z: number) => void; onEnd: () => void }) {
  const { c } = useSettings();
  const tint = useAccent();
  const [w, setW] = useState(1);
  const wr = useRef(1);
  const cb = useRef({ onChange, onEnd });
  cb.current = { onChange, onEnd };
  const toZ = (x: number) => 1 + Math.max(0, Math.min(1, x / wr.current)) * (ZMAX - 1);
  const x0 = useRef(0);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          x0.current = e.nativeEvent.locationX;
          cb.current.onChange(toZ(x0.current));
        },
        // si usa lo spostamento dall'inizio (dx): locationX salta quando il dito passa sopra la manopola
        onPanResponderMove: (_e, g) => cb.current.onChange(toZ(x0.current + g.dx)),
        onPanResponderRelease: () => cb.current.onEnd(),
        onPanResponderTerminate: () => cb.current.onEnd(),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const pos = z.interpolate({ inputRange: [1, ZMAX], outputRange: [0, w], extrapolate: 'clamp' });
  return (
    <View style={st.zoomRow}>
      <View style={[st.icoS, { borderColor: c.muted }]} />
      <View
        style={st.track}
        onLayout={(e) => {
          wr.current = Math.max(1, e.nativeEvent.layout.width);
          setW(wr.current);
        }}
        {...pan.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel="Zoom"
      >
        <View style={[st.rail, { backgroundColor: c.line }]} pointerEvents="none" />
        <Animated.View style={[st.fill, { width: pos, backgroundColor: tint }]} pointerEvents="none" />
        <Animated.View style={[st.thumb, { left: -11, transform: [{ translateX: pos }] }]} pointerEvents="none" />
      </View>
      <View style={[st.icoB, { borderColor: c.muted }]} />
    </View>
  );
}

export function PhotoEditor({ visible, photo, onApply, onRemove, onClose, id, ar, title, hint }: {
  visible: boolean;
  photo?: Photo;
  id: string;
  /** cornice rettangolare (altezza / larghezza) al posto del cerchio: per lo sfondo della tessera */
  ar?: number;
  title?: string;
  /** scritta quando non c'è ancora la foto */
  hint?: string;
  onApply: (p: Photo) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { c } = useSettings();
  const ov = useOverlay();
  const { width } = useWindowDimensions();
  const S = Math.min(width - 32, 420);
  const A = ar ?? 1;
  // cornice: cerchio per il profilo, rettangolo per lo sfondo (sempre dentro il riquadro di lavoro)
  const D = Math.round(S * (ar ? Math.min(0.86, 0.86 / A) : 0.78));
  const DH = Math.round(D * A);
  const [p, setP] = useState<Photo | undefined>(photo);
  const pr = useRef(p);
  pr.current = p;
  // la foto di partenza si prende solo quando l'editor si apre: se intanto la scheda dietro si aggiorna
  // (salvataggio nel cloud, sincronizzazione) non deve riportare la foto indietro mentre la trascini
  const wasOpen = useRef(false);
  useEffect(() => {
    if (visible && !wasOpen.current) setP(photo);
    wasOpen.current = visible;
  }, [visible, photo]);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [visible, fade]);
  // mentre l'editor è aperto le animazioni in ciclo dietro (anelli, decorazioni, Roto) si fermano:
  // sul telefono rubavano fotogrammi e il trascinamento andava a scatti
  useEffect(() => {
    if (!visible) return;
    pauseFx(true);
    return () => pauseFx(false);
  }, [visible]);

  /*
   * Posizione "dal vivo": durante i gesti cambiano solo i valori animati (niente ridisegni),
   * la foto salvata nello stato si aggiorna quando lasci il dito.
   */
  const live = useRef<Live>({ x: new Animated.Value(0), y: new Animated.Value(0), z: new Animated.Value(1) }).current;
  const cur = useRef<Photo | undefined>(p);
  const setLive = (q: Photo) => {
    const c2 = clamp(q, A);
    cur.current = c2;
    live.x.setValue(c2.x * D);
    live.y.setValue(c2.y * D);
    live.z.setValue(c2.z);
  };
  const commit = () => {
    if (cur.current) setP(cur.current);
  };
  useEffect(() => {
    if (p) setLive(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, D]);

  // trascina con un dito, pizzica con due per lo zoom; quando cambia il numero di dita si riparte da dove sei, senza salti
  const g = useRef<{ x: number; y: number; z: number; dist: number; n: number; dx: number; dy: number } | null>(null);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          const q = cur.current;
          if (q) g.current = { x: q.x, y: q.y, z: q.z, dist: 0, n: 1, dx: 0, dy: 0 };
        },
        onPanResponderMove: (e, gs) => {
          const q = cur.current;
          const s0 = g.current;
          if (!q || !s0) return;
          const t = e.nativeEvent.touches;
          const n = t && t.length >= 2 ? 2 : 1;
          if (n !== s0.n) {
            // cambio di dita: nuova base
            g.current = { x: q.x, y: q.y, z: q.z, dist: 0, n, dx: gs.dx, dy: gs.dy };
            return;
          }
          if (n === 2) {
            const dist = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
            if (!s0.dist) s0.dist = dist;
            setLive({ ...q, z: Math.max(1, Math.min(ZMAX, (s0.z * dist) / s0.dist)) });
          } else {
            setLive({ ...q, x: s0.x + (gs.dx - s0.dx) / D, y: s0.y + (gs.dy - s0.dy) / D });
          }
        },
        onPanResponderRelease: () => {
          g.current = null;
          commit();
        },
        onPanResponderTerminate: () => {
          g.current = null;
          commit();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [D],
  );

  // rotellina del mouse (versione per PC): zoom
  const wheelT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onWheel = (e: { deltaY?: number; preventDefault?: () => void; nativeEvent?: { deltaY?: number } }) => {
    const q = cur.current;
    if (!q) return;
    const dy = e.deltaY ?? e.nativeEvent?.deltaY ?? 0;
    e.preventDefault?.();
    setLive({ ...q, z: Math.max(1, Math.min(ZMAX, q.z * Math.exp(-dy * 0.0015))) });
    if (wheelT.current) clearTimeout(wheelT.current);
    wheelT.current = setTimeout(commit, 250);
  };

  const choose = async () => {
    try {
      const n = await pickPhoto(id);
      if (n) setP(n);
    } catch (e) {
      ov.toast('Foto non caricata: ' + (e instanceof Error ? e.message : String(e)));
    }
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[st.back, { opacity: fade }]}>
        <View style={[st.box, { backgroundColor: '#24222F', width: S + 32 }]}>
          <View style={st.head}>
            <Text style={st.title}>{title ?? "Modifica l'immagine"}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Chiudi">
              <Text style={st.x}>✕</Text>
            </Pressable>
          </View>
          <View style={[st.stage, { width: S, height: S }]} {...(p ? pan.panHandlers : {})} {...({ onWheel } as object)}>
            {p ? (
              <>
                {/* fuori dal cerchio l'immagine si vede attenuata */}
                <View style={{ position: 'absolute', left: (S - D) / 2, top: (S - DH) / 2, width: D, height: DH }} pointerEvents="none">
                  <LivePlaced p={p} d={D} h={DH} live={live} opacity={0.35} />
                </View>
                <View style={[st.circle, { left: (S - D) / 2, top: (S - DH) / 2, width: D, height: DH, borderRadius: ar ? 18 : D / 2 }]} pointerEvents="none">
                  <LivePlaced p={p} d={D} h={DH} live={live} />
                </View>
                <View style={[st.ring, { left: (S - D) / 2 - 3, top: (S - DH) / 2 - 3, width: D + 6, height: DH + 6, borderRadius: ar ? 21 : D / 2 + 3 }]} pointerEvents="none" />
              </>
            ) : (
              <Pressable onPress={choose} style={st.empty}>
                <PokeBall size={64} />
                <Text style={st.emptyT}>{hint ?? 'Scegli una foto del tuo personaggio'}</Text>
              </Pressable>
            )}
          </View>
          {p ? (
            <View style={st.tools}>
              <View style={{ flex: 1 }}>
                <ZoomSlider z={live.z} onChange={(z) => cur.current && setLive({ ...cur.current, z })} onEnd={commit} />
              </View>
              <Pressable onPress={() => setP(clamp({ ...(cur.current || p), r: (p.r + 90) % 360 }, A))} style={st.rot} accessibilityLabel="Ruota di 90 gradi">
                <Text style={st.rotT}>↻</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={st.foot}>
            {p ? (
              <Pressable onPress={() => setP({ ...p, x: 0, y: 0, z: 1, r: 0 })} hitSlop={8}>
                <Text style={[st.link, { color: '#9C92FF' }]}>Ripristina</Text>
              </Pressable>
            ) : null}
            {p ? (
              <Pressable onPress={choose} hitSlop={8}>
                <Text style={[st.link, { color: '#9C92FF' }]}>Cambia foto</Text>
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }} />
          </View>
          <View style={st.foot}>
            {photo ? <Btn small kind="danger" label="Togli la foto" onPress={onRemove} /> : null}
            <View style={{ flex: 1 }} />
            <Btn small label="Annulla" onPress={onClose} />
            <Btn small kind="primary" label="Applica" disabled={!p} onPress={() => p && onApply(cur.current || p)} />
          </View>
          <Text style={[st.hint, { color: c.muted }]}>Trascina per spostare; pizzica, usa il cursore o la rotellina del mouse per lo zoom; ↻ per ruotare.</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(8,6,16,0.7)', alignItems: 'center', justifyContent: 'center' },
  box: { borderRadius: 22, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontFamily: F.display, fontSize: 20, color: '#F3F1FA' },
  x: { fontSize: 20, color: '#C9C5DA' },
  stage: { backgroundColor: '#15131D', borderRadius: 14, overflow: 'hidden' },
  circle: { position: 'absolute', overflow: 'hidden' },
  ring: { position: 'absolute', borderWidth: 3, borderColor: '#fff' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyT: { fontFamily: F.bodySemi, fontSize: 15, color: '#C9C5DA' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  zoomRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icoS: { width: 12, height: 10, borderRadius: 2, borderWidth: 2 },
  icoB: { width: 20, height: 16, borderRadius: 3, borderWidth: 2 },
  track: { flex: 1, height: 30, justifyContent: 'center' },
  rail: { position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 3 },
  fill: { position: 'absolute', left: 0, height: 5, borderRadius: 3 },
  thumb: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  rot: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#34313F', alignItems: 'center', justifyContent: 'center' },
  rotT: { fontSize: 22, color: '#F3F1FA', marginTop: -2 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  link: { fontFamily: F.bodySemi, fontSize: 15 },
  hint: { fontFamily: F.body, fontSize: 12.5 },
});
