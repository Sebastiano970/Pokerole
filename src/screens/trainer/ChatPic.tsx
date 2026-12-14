// Immagine del profilo della chat della lobby: per il gioco di ruolo la chat è il «telefono» del personaggio,
// quindi può avere una sua immagine (diversa dalla foto della tessera). Si sceglie qui, nella scheda allenatore;
// parte con ogni messaggio e la vede chi è nella lobby (stesso sistema delle foto dei personaggi).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSettings } from '../../state/store';
import { F } from '../../ui/theme';
import { FONTS, GRADS, lookOf } from '../../core/look';
import type { Trainer } from '../../core/trainer';
import { Placed, PhotoEditor } from './PhotoEditor';

const SCAN = '#1BA6CF';

export function ChatPicCard({ t, set }: { t: Trainer; set: (fn: (x: Trainer) => void) => void }) {
  const { c } = useSettings();
  const [edit, setEdit] = useState(false);
  const L = lookOf(t);
  const col = L.bgMode === 'custom' || L.bgMode === 'solid' ? L.c1 : (GRADS[L.grad]?.[1] ?? SCAN);
  const font = FONTS[L.font]?.[1] ?? F.display;
  const p = t.chatPic;
  return (
    <View style={[st.sec, { backgroundColor: c.surface }]}>
      <Text style={[st.h2, { color: c.ink }]}>Profilo della chat</Text>
      {/* anteprima: come appare un tuo messaggio agli altri */}
      <View style={[st.prev, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]}>
        <Pressable onPress={() => setEdit(true)} accessibilityRole="button" accessibilityLabel={p ? 'Cambia l’immagine della chat' : 'Scegli l’immagine della chat'}>
          <View style={[st.face, { borderColor: col, backgroundColor: p ? '#FFFFFF' : col }]}>
            {p ? <Placed p={p} d={48} /> : <Text style={st.ini}>{(t.name || '?').slice(0, 1).toUpperCase()}</Text>}
          </View>
        </Pressable>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ fontFamily: font, fontSize: 15, color: c.ink }} numberOfLines={1}>
            {t.name || 'Senza nome'}
          </Text>
          <View style={[st.bubble, { backgroundColor: c.surface, borderLeftColor: col }]}>
            <Text style={{ fontFamily: F.body, fontSize: 14, color: c.ink }}>
              Eccomi! <Text style={{ fontStyle: 'italic' }}>*saluta con la mano*</Text>
            </Text>
          </View>
        </View>
      </View>
      <Text style={[st.note, { color: c.muted }]}>Nella chat della lobby è il «telefono» del tuo personaggio: scegli l’immagine che vedono gli altri accanto ai tuoi messaggi. La vedono su tutti i tuoi messaggi appena ne mandi uno nuovo.</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Pressable onPress={() => setEdit(true)} style={[st.pill, { backgroundColor: c.ink }]} accessibilityRole="button">
          <Text style={[st.pillT, { color: c.surface }]}>{p ? 'Cambia immagine' : 'Scegli un’immagine'}</Text>
        </Pressable>
        {p ? (
          <Pressable onPress={() => set((x) => delete x.chatPic)} style={[st.pill, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]} accessibilityRole="button">
            <Text style={[st.pillT, { color: c.ink }]}>Togli</Text>
          </Pressable>
        ) : null}
      </View>
      <PhotoEditor
        visible={edit}
        id={t.id + '-chat'}
        photo={p}
        title="Immagine della chat"
        hint="Scegli dalla galleria l’immagine del profilo della chat"
        onClose={() => setEdit(false)}
        onApply={(ph) => {
          set((x) => (x.chatPic = ph));
          setEdit(false);
        }}
        onRemove={() => {
          set((x) => delete x.chatPic);
          setEdit(false);
        }}
      />
    </View>
  );
}

const st = StyleSheet.create({
  sec: { borderRadius: 22, padding: 14, gap: 10 },
  h2: { fontFamily: F.display, fontSize: 17 },
  prev: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, borderRadius: 18, padding: 12 },
  face: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ini: { fontFamily: F.display, fontSize: 22, color: '#FFFFFF' },
  bubble: { alignSelf: 'flex-start', borderRadius: 16, borderBottomLeftRadius: 6, borderLeftWidth: 4, paddingHorizontal: 12, paddingVertical: 8 },
  note: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  pill: { height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' },
  pillT: { fontFamily: F.bodyBold, fontSize: 13.5 },
});
