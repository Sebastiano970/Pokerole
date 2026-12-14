// Sposta uno o più Pokémon a un altro dei tuoi allenatori (finiscono nel suo Box)
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSettings, useSheetActions, useSheets, useTrainer } from '../../state/store';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Muted } from '../../ui/kit';
import { F } from '../../ui/theme';
import { Avatar } from './PhotoEditor';

export function MoveToTrainer({ ids, onClose, onDone }: { ids: string[] | null; onClose: () => void; onDone?: () => void }) {
  const { c } = useSettings();
  const ov = useOverlay();
  const { list, t: cur } = useTrainer();
  const { moveSheets } = useSheetActions();
  const all = useSheets();
  const others = list.filter((t) => t.id !== cur.id);
  const n = ids?.length ?? 0;
  const first = n === 1 ? all.find((s) => s.id === ids![0]) : null;
  const what = first ? first.name || 'questo Pokémon' : n + ' Pokémon';
  return (
    <BottomSheet visible={!!ids} onClose={onClose} title={'Sposta ' + what}>
      {others.length ? (
        <>
          <Muted style={{ marginBottom: 12 }}>Scegli l'allenatore: {n === 1 ? 'finirà' : 'finiranno'} nel suo Box del PC.</Muted>
          <View style={{ gap: 8 }}>
            {others.map((t) => {
              const count = all.filter((s) => s.owner === t.id && !s.wild).length;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    if (!ids) return;
                    moveSheets(ids, t.id);
                    onClose();
                    onDone?.();
                    ov.toast((first ? first.name || 'Il Pokémon' : n + ' Pokémon') + ' ' + (n === 1 ? 'è passato' : 'sono passati') + ' a ' + (t.name || 'Senza nome') + ' (nel Box)');
                  }}
                  style={[st.row, { backgroundColor: c.soft }]}
                  accessibilityLabel={'Sposta a ' + (t.name || 'Senza nome')}
                >
                  <Avatar photo={t.photo} avatar={t.avatar} size={44} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.n, { color: c.ink }]} numberOfLines={1}>{t.name || 'Senza nome'}</Text>
                    <Text style={[st.s, { color: c.muted }]}>{count === 1 ? '1 Pokémon' : count + ' Pokémon'}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <Muted>Hai un solo allenatore. Creane un altro (sezione Allenatore, «+») per spostargli i Pokémon.</Muted>
      )}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 12 },
  n: { fontFamily: F.bodyBold, fontSize: 16 },
  s: { fontFamily: F.body, fontSize: 13 },
});
