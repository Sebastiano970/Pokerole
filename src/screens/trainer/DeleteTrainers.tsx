// Elimina più allenatori insieme (con tutti i loro Pokémon)
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSettings, useSheetActions, useSheets, useTrainer } from '../../state/store';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Btn, Muted } from '../../ui/kit';
import { IconCheck } from '../../ui/icons';
import { RANKS } from '../../core/constants';
import { F } from '../../ui/theme';
import { Avatar } from './PhotoEditor';

export function DeleteTrainers({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useSettings();
  const ov = useOverlay();
  const { list, removeMany } = useTrainer();
  const sheets = useSheets();
  const { deleteOwned } = useSheetActions();
  const [sel, setSel] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (visible) setSel({});
  }, [visible]);
  const ids = list.filter((t) => sel[t.id]).map((t) => t.id);
  const count = (id: string) => sheets.filter((s) => s.owner === id).length;

  const go = () => {
    const mons = ids.reduce((n, id) => n + count(id), 0);
    onClose();
    setTimeout(
      () =>
        ov.confirm(
          ids.length === 1 ? 'Eliminare 1 allenatore?' : 'Eliminare ' + ids.length + ' allenatori?',
          'Verranno cancellati anche i loro Pokémon' + (mons ? ' (' + mons + (mons === 1 ? ' scheda' : ' schede') + ', compresi gli incontri)' : '') + '. Non si può annullare.',
          'Elimina',
          () => {
            deleteOwned(ids);
            removeMany(ids);
            ov.toast(ids.length === 1 ? '1 allenatore eliminato' : ids.length + ' allenatori eliminati');
          },
          true,
        ),
      320,
    );
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Elimina allenatori"
      right={<Btn small kind="danger" label={ids.length ? 'Elimina ' + ids.length : 'Elimina'} disabled={!ids.length} onPress={go} />}
    >
      <Muted style={{ marginBottom: 10 }}>Scegli gli allenatori da eliminare: con loro se ne vanno anche squadra, PC e incontri.</Muted>
      <View style={{ gap: 6 }}>
        {list.map((t) => {
          const on = !!sel[t.id];
          const n = count(t.id);
          return (
            <Pressable
              key={t.id}
              onPress={() => setSel((x) => ({ ...x, [t.id]: !on }))}
              style={({ pressed }) => [st.row, { backgroundColor: pressed ? c.line : c.soft }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[st.box, { borderColor: on ? c.danger : c.line, backgroundColor: on ? c.danger : 'transparent' }]}>{on ? <IconCheck color="#fff" size={14} /> : null}</View>
              <Avatar photo={t.photo} avatar={t.avatar} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={[st.t, { color: c.ink }]} numberOfLines={1}>{t.name || 'Senza nome'}</Text>
                <Text style={[st.s, { color: c.muted }]} numberOfLines={1}>{RANKS[t.rank] + ' · ' + (n === 1 ? '1 Pokémon' : n + ' Pokémon')}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 8 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  t: { fontFamily: F.bodyBold, fontSize: 15 },
  s: { fontFamily: F.body, fontSize: 12.5 },
});
