// Immagini in chat (fase 9.5, bozza L4): le manda solo il Master, a tutta la lobby. Bolla con anteprima,
// foglio «Mostra un'immagine» (galleria, anteprima, didascalia), galleria della lobby, visore a tutto schermo
// e, per i giocatori, il banner in alto quando ne arriva una nuova.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { pickImage, type Picked, useLobbyImage } from '../../state/lobbyImages';
import { BottomSheet } from '../../ui/overlays/BottomSheet';
import { Image } from '../../ui/Img';
import { F } from '../../ui/theme';
import { bz, SLOW } from '../../ui/fx/kf';
import type { Msg } from '../../core/chat';

const INK = '#13202A';
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
export const imgId = (m: Msg) => (typeof m.extra?.img === 'string' ? m.extra.img : null);

/** luccichio mentre l'immagine arriva (ci-shim, 1 s ×1,7) */
function Shim({ w }: { w: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1000 * SLOW, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { width: w * 3, transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, -w * 2] }) }] }]} pointerEvents="none">
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)']} locations={[0.3, 0.5, 0.7]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** l'immagine di un messaggio, con il luccichio finché arriva e un piccolo rimbalzo quando c'è (ci-pop) */
function Pic({ id, w, h, radius = 14, fit = 'cover' }: { id: string | null; w: number; h: number; radius?: number; fit?: 'cover' | 'contain' }) {
  const src = useLobbyImage(id);
  const a = useRef(new Animated.Value(src ? 1 : 0)).current;
  useEffect(() => {
    if (src) Animated.timing(a, { toValue: 1, duration: 500 * SLOW, easing: bz(0.3, 1.6, 0.5, 1), useNativeDriver: true }).start();
  }, [a, src]);
  return (
    <View style={{ width: w, height: h, borderRadius: radius, overflow: 'hidden', backgroundColor: '#1F3442' }}>
      {src ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}>
          <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit={fit} />
        </Animated.View>
      ) : src === '' ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={st.monoL}>IMMAGINE NON DISPONIBILE</Text>
        </View>
      ) : (
        <>
          <Shim w={w} />
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <Text style={st.monoL}>SCARICO…</Text>
          </View>
        </>
      )}
    </View>
  );
}

/** bolla con l'immagine del Master */
export function ImgBubble({ m, me, isNew, onOpen, face }: { m: Msg; me: boolean; isNew: boolean; onOpen: () => void; face: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const w = Math.min(260, width - 110);
  return (
    <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', flexDirection: me ? 'row-reverse' : 'row', gap: 8, maxWidth: '92%' }}>
      {face}
      <View style={[st.imgB, me ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[st.monoL, { color: '#FF8A80' }]}>IMMAGINE · A TUTTI</Text>
          {isNew ? (
            <View style={st.newTag}>
              <Text style={st.newT}>NUOVA</Text>
            </View>
          ) : null}
        </View>
        <Pressable onPress={onOpen} accessibilityRole="imagebutton" accessibilityLabel={'Apri l’immagine' + (m.body ? ': ' + m.body : '')} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
          <Pic id={imgId(m)} w={w} h={Math.round((w * 3) / 4)} />
        </Pressable>
        {m.body ? <Text style={st.cap}>{m.body}</Text> : null}
        <Text style={[st.monoL, { color: '#BFE9F7', alignSelf: 'flex-end' }]}>{hhmm(m.created_at)}</Text>
      </View>
    </View>
  );
}

/** foglio del Master: scegli dalla galleria, guarda l'anteprima, scrivi la didascalia, manda a tutti */
export function ImageSend({ visible, players, onClose, onSend }: { visible: boolean; players: number; onClose: () => void; onSend: (p: Picked, caption: string) => Promise<void> }) {
  const c = useColors();
  const [p, setP] = useState<Picked | null>(null);
  const [cap, setCap] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) {
      setP(null);
      setCap('');
      setErr('');
      setBusy(false);
    }
  }, [visible]);
  const pick = async () => {
    setErr('');
    try {
      const x = await pickImage(1280);
      if (x) setP(x);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <BottomSheet visible={visible} onClose={busy ? () => {} : onClose} title={p ? 'Anteprima' : 'Mostra un’immagine'} right={<Text style={[st.monoL, { color: c.muted }]}>ARRIVA A TUTTI</Text>}>
      {!p ? (
        <View style={{ gap: 12 }}>
          <Pressable onPress={pick} style={({ pressed }) => [st.pickB, { backgroundColor: c.soft, transform: [{ scale: pressed ? 0.98 : 1 }] }]} accessibilityRole="button">
            <Text style={[st.pickT, { color: c.ink }]}>Scegli dalla galleria</Text>
          </Pressable>
          <Text style={[st.p, { color: c.muted }]}>Solo il Master può mandare immagini. Prima di partire vengono ridotte (lato lungo 1280 px, circa 150 KB).</Text>
          {err ? <Text style={[st.p, { color: '#C2311E' }]}>{err}</Text> : null}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ borderRadius: 18, overflow: 'hidden', backgroundColor: INK, aspectRatio: Math.max(0.6, Math.min(2, p.w / Math.max(1, p.h))) }}>
            <Image source={{ uri: p.data }} style={StyleSheet.absoluteFill} contentFit="contain" />
          </View>
          <Text style={[st.monoL, { color: c.muted }]}>{p.w + ' × ' + p.h + ' · ~' + p.kb + ' KB'}</Text>
          <TextInput value={cap} onChangeText={setCap} maxLength={300} placeholder="Didascalia (facoltativa)" placeholderTextColor={c.muted} style={[st.input, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Didascalia" />
          <Text style={[st.p, { color: c.muted, fontSize: 12.5 }]}>{'La vedranno ' + (players === 1 ? 'il giocatore' : 'i ' + players + ' giocatori') + ' della lobby, con un avviso.'}</Text>
          {err ? <Text style={[st.p, { color: '#C2311E' }]}>{err}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => !busy && setP(null)} style={[st.btn, { backgroundColor: c.soft }]} accessibilityRole="button">
              <Text style={[st.btnT, { color: c.ink }]}>Cambia</Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                if (busy) return;
                setBusy(true);
                setErr('');
                try {
                  await onSend(p, cap.trim());
                } catch (e) {
                  setErr(e instanceof Error ? e.message : String(e));
                  setBusy(false);
                }
              }}
              style={[st.btn, { backgroundColor: '#D8402B', opacity: busy ? 0.7 : 1 }]}
              accessibilityRole="button"
              accessibilityState={{ busy }}
            >
              <Text style={[st.btnT, { color: '#FFFFFF' }]}>{busy ? 'Invio a tutti…' : 'Invia a tutti'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </BottomSheet>
  );
}

/** galleria delle immagini della lobby (dalla più nuova) */
export function ImageGallery({ visible, list, onClose, onOpen }: { visible: boolean; list: Msg[]; onClose: () => void; onOpen: (m: Msg) => void }) {
  const c = useColors();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Immagini della lobby" right={<Text style={[st.monoL, { color: c.muted }]}>{list.length + ' · DAL MASTER'}</Text>}>
      <View style={{ gap: 8 }}>
        {[...list].reverse().map((m) => (
          <Pressable key={m.id} onPress={() => onOpen(m)} style={({ pressed }) => [st.gRow, { backgroundColor: c.soft, transform: [{ scale: pressed ? 0.98 : 1 }] }]} accessibilityRole="button" accessibilityLabel={'Apri: ' + (m.body || 'immagine')}>
            <Pic id={imgId(m)} w={64} h={48} radius={10} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.gT, { color: c.ink }]} numberOfLines={2}>
                {m.body || 'Immagine'}
              </Text>
              <Text style={[st.monoL, { color: c.muted }]}>{'ORE ' + hhmm(m.created_at)}</Text>
            </View>
          </Pressable>
        ))}
        {!list.length ? <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>Ancora nessuna immagine.</Text> : null}
      </View>
    </BottomSheet>
  );
}

/** visore a tutto schermo (ci-view / ci-zoom), con le frecce per passare alle altre */
export function ImageViewer({ list, at, who, onClose, onAt }: { list: Msg[]; at: number; who: string; onClose: () => void; onAt: (i: number) => void }) {
  const ins = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const m = list[at];
  const fade = useRef(new Animated.Value(0)).current;
  const zoom = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 300 * SLOW, useNativeDriver: true }).start();
  }, [fade]);
  useEffect(() => {
    zoom.setValue(0);
    Animated.timing(zoom, { toValue: 1, duration: 450 * SLOW, easing: bz(0.2, 0.9, 0.3, 1), useNativeDriver: true }).start();
  }, [zoom, at]);
  if (!m) return null;
  const iw = Math.min(width, 1100);
  const ih = Math.min(height - ins.top - ins.bottom - 200, (iw * 3) / 4 + 200);
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[st.view, { opacity: fade, paddingTop: ins.top + 10, paddingBottom: ins.bottom + 20 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[st.monoL, { color: '#FFFFFF' }]}>{who + ' · ' + hhmm(m.created_at)}</Text>
            <Text style={[st.monoL, { color: '#93A7B2' }]}>{at + 1 + ' / ' + list.length}</Text>
          </View>
          <Pressable onPress={onClose} style={st.close} accessibilityRole="button" accessibilityLabel="Chiudi">
            <Text style={{ color: '#FFFFFF', fontSize: 22 }}>×</Text>
          </Pressable>
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={{ opacity: zoom.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }), transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
            <Pic id={imgId(m)} w={iw} h={Math.max(200, ih)} radius={0} fit="contain" />
          </Animated.View>
        </View>
        {m.body ? <Text style={[st.cap, { textAlign: 'center', paddingHorizontal: 20, fontSize: 15 }]}>{m.body}</Text> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 12 }}>
          <Pressable disabled={at <= 0} onPress={() => onAt(at - 1)} style={[st.nav, { opacity: at <= 0 ? 0.3 : 1 }]} accessibilityRole="button" accessibilityLabel="Immagine precedente">
            <Text style={st.navT}>‹</Text>
          </Pressable>
          <Pressable disabled={at >= list.length - 1} onPress={() => onAt(at + 1)} style={[st.nav, { opacity: at >= list.length - 1 ? 0.3 : 1 }]} accessibilityRole="button" accessibilityLabel="Immagine successiva">
            <Text style={st.navT}>›</Text>
          </Pressable>
        </View>
      </Animated.View>
    </Modal>
  );
}

/** banner in alto per i giocatori: «Ha mandato un'immagine» (ci-ban, 0,5 s ×1,7), sparisce da solo */
export function ImageBanner({ m, who, onOpen, onClose }: { m: Msg; who: string; onOpen: () => void; onClose: () => void }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 500 * SLOW, easing: bz(0.2, 1.3, 0.35, 1), useNativeDriver: true }).start();
    const t = setTimeout(onClose, 7000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, m.id]);
  return (
    <Animated.View style={[st.ban, { transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-140, 0] }) }] }]} accessibilityRole="alert">
      <Pic id={imgId(m)} w={52} h={52} radius={12} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.monoL, { color: '#FF8A80' }]}>{who}</Text>
        <Text style={st.banT}>Ha mandato un’immagine</Text>
        {m.body ? (
          <Text style={[st.p, { color: '#BFD3DD', fontSize: 12 }]} numberOfLines={1}>
            {m.body}
          </Text>
        ) : null}
      </View>
      <Pressable onPress={onOpen} style={st.banB} accessibilityRole="button">
        <Text style={st.banBT}>Apri</Text>
      </Pressable>
      <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Chiudi l'avviso">
        <Text style={{ color: '#93A7B2', fontSize: 18 }}>×</Text>
      </Pressable>
    </Animated.View>
  );
}

/** tiene il segno «NUOVA» sulle immagini non ancora aperte (finché l'app è aperta) */
const opened = new Set<number>();
export const markOpened = (id: number) => opened.add(id);
export const isOpened = (id: number) => opened.has(id);

const st = StyleSheet.create({
  p: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
  monoL: { fontFamily: F.monoBold, fontSize: 9.5, letterSpacing: 0.8, color: '#BFE9F7' },
  imgB: { backgroundColor: INK, borderRadius: 18, padding: 10, gap: 8 },
  cap: { fontFamily: F.body, fontSize: 14, lineHeight: 19, color: '#FFFFFF' },
  newTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: '#D8402B' },
  newT: { fontFamily: F.monoBold, fontSize: 9, color: '#FFFFFF' },
  pickB: { height: 96, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  pickT: { fontFamily: F.bodyBold, fontSize: 15 },
  input: { height: 48, borderRadius: 16, paddingHorizontal: 14, fontFamily: F.body, fontSize: 15 },
  btn: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 14.5 },
  gRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 16 },
  gT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  view: { flex: 1, backgroundColor: 'rgba(5,10,14,0.96)' },
  close: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  nav: { width: 52, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  navT: { fontFamily: F.display, fontSize: 26, color: '#FFFFFF', lineHeight: 30 },
  ban: { position: 'absolute', left: 10, right: 10, top: 6, zIndex: 40, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 20, backgroundColor: INK, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  banT: { fontFamily: F.bodyBold, fontSize: 14, color: '#FFFFFF' },
  banB: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#D8402B', justifyContent: 'center' },
  banBT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
});
