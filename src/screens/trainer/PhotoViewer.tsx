// Foto del personaggio a schermo intero: l'immagine completa, non solo il cerchio
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from '../../ui/Img';
import type { Photo } from '../../core/trainer';
import { usePhotoSrc } from '../../core/photos';
import { F } from '../../ui/theme';

export interface ViewTarget {
  photo: Photo;
  title: string;
  sub?: string;
}

export function PhotoViewer({ target, onClose, onEdit }: { target: ViewTarget | null; onClose: () => void; onEdit?: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const src = usePhotoSrc(target?.photo.uri);
  if (!target) return null;
  const p = target.photo;
  const turned = p.r % 180 !== 0;
  // spazio per la foto: quasi tutto lo schermo, tolti titolo e pulsanti
  const bw = W - 24, bh = H - 190;
  const ratio = turned ? p.h / p.w : p.w / p.h;
  let w = bw, h = bw / ratio;
  if (h > bh) {
    h = bh;
    w = bh * ratio;
  }
  // l'immagine si disegna nel verso originale e poi si ruota
  const iw = turned ? h : w, ih = turned ? w : h;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={st.back} onPress={onClose} accessibilityLabel="Chiudi la foto">
        <View style={st.head} pointerEvents="none">
          <Text style={st.t} numberOfLines={1}>{target.title}</Text>
          {target.sub ? <Text style={st.s} numberOfLines={1}>{target.sub}</Text> : null}
        </View>
        <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center' }}>
          {src ? (
            <Image source={{ uri: src }} contentFit="contain" style={{ width: iw, height: ih, transform: [{ rotate: p.r + 'deg' }] }} />
          ) : (
            <Text style={st.s}>Carico la foto…</Text>
          )}
        </View>
        <View style={st.acts}>
          {onEdit ? (
            <Pressable onPress={onEdit} style={[st.b, { backgroundColor: 'rgba(255,255,255,0.16)' }]} accessibilityRole="button">
              <Text style={st.bt}>Modifica foto</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={onClose} style={[st.b, { backgroundColor: '#fff' }]} accessibilityRole="button">
            <Text style={[st.bt, { color: '#111' }]}>Chiudi</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

const st = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(8,8,14,0.94)', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 12 },
  head: { alignItems: 'center', maxWidth: '100%' },
  t: { color: '#fff', fontFamily: F.display, fontSize: 22 },
  s: { color: 'rgba(255,255,255,0.75)', fontFamily: F.bodySemi, fontSize: 14 },
  acts: { flexDirection: 'row', gap: 10 },
  b: { height: 44, borderRadius: 22, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  bt: { color: '#fff', fontFamily: F.bodyBold, fontSize: 15 },
});
