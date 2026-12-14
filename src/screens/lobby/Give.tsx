// Il Master consegna a un giocatore un suo Pokémon (anche un incontro catturato) o un suo allenatore
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { inkOn } from '../../ui/components/accent';
import { Image } from '../../ui/Img';
import { useCloud, useSettings, useSheetActions, useSheets, useTrainer } from '../../state/store';
import { spByKey } from '../../core/db';
import { SPRITES } from '../../data/images';
import { RANKS } from '../../core/constants';
import type { Sheet } from '../../core/types';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Btn, Muted, useAccent } from '../../ui/kit';
import { IconCheck } from '../../ui/icons';
import { F } from '../../ui/theme';
import { Avatar } from '../trainer/PhotoEditor';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Check({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { c } = useSettings();
  const tint = useAccent();
  return (
    <Pressable onPress={onPress} style={st.check} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
      <View style={[st.box, { borderColor: on ? tint : c.line, backgroundColor: on ? tint : 'transparent' }]}>{on ? <IconCheck color={inkOn(tint)} size={14} /> : null}</View>
      <Text style={[st.checkT, { color: c.ink }]}>{label}</Text>
    </Pressable>
  );
}

function Row({ s, on, onPress, sub }: { s: Sheet; on: boolean; onPress: () => void; sub: string }) {
  const { c } = useSettings();
  const tint = useAccent();
  const si = spByKey[s.sk];
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, { backgroundColor: on ? c.line : pressed ? c.line : c.soft, borderColor: on ? tint : 'transparent' }]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      {si != null ? <Image source={SPRITES[si]} style={{ width: 40, height: 40 }} contentFit="contain" /> : <View style={{ width: 40 }} />}
      <View style={{ flex: 1 }}>
        <Text style={[st.rowT, { color: c.ink }]} numberOfLines={1}>{s.name || s.species}</Text>
        <Text style={[st.rowS, { color: c.muted }]} numberOfLines={1}>{sub}</Text>
      </View>
    </Pressable>
  );
}

/** consegna un Pokémon all'allenatore di un giocatore */
export function GivePokemon({ visible, onClose, lobby, toUser, toTrainer, who }: { visible: boolean; onClose: () => void; lobby: string; toUser: string; toTrainer: string; who: string }) {
  const { c } = useSettings();
  const all = useSheets();
  const { list } = useTrainer();
  const { deleteSheet } = useSheetActions();
  const cloud = useCloud();
  const ov = useOverlay();
  const [sel, setSel] = useState<string | null>(null);
  const [move, setMove] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setSel(null);
  }, [visible]);
  // prima gli incontri (di solito si consegna un Pokémon appena catturato), poi le schede di ogni tuo allenatore
  const groups = useMemo(() => {
    const name = (id?: string) => list.find((t) => t.id === id)?.name || 'Senza nome';
    const g: { title: string; items: Sheet[] }[] = [];
    const enc = all.filter((s) => s.wild);
    if (enc.length) g.push({ title: 'Incontri', items: enc });
    list.forEach((t) => {
      const items = all.filter((s) => !s.wild && s.owner === t.id);
      if (items.length) g.push({ title: 'Allenatore: ' + name(t.id), items });
    });
    return g;
  }, [all, list]);
  const chosen = all.find((s) => s.id === sel);
  const go = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    try {
      await cloud.giveSheet(lobby, toUser, toTrainer, chosen);
      if (move) deleteSheet(chosen.id);
      onClose();
      ov.toast((chosen.name || chosen.species) + ' consegnato a ' + who);
    } catch (e) {
      ov.toast(msg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={'Consegna un Pokémon a ' + who}>
      <Muted>Scegli uno dei tuoi Pokémon: arriva nel Box del PC del giocatore, con tutta la sua scheda.</Muted>
      <View style={{ gap: 6, marginTop: 12 }}>
        {!groups.length ? <Muted>Non hai Pokémon da consegnare. Crea una scheda o genera un incontro in «Selvatici».</Muted> : null}
        {groups.map((g) => (
          <View key={g.title} style={{ gap: 6 }}>
            <Text style={[st.gT, { color: c.muted }]}>{g.title}</Text>
            {g.items.map((s) => (
              <Row key={s.id} s={s} on={sel === s.id} onPress={() => setSel(s.id)} sub={(s.name !== s.species ? s.species + ' · ' : '') + (RANKS[s.rank] ?? '')} />
            ))}
          </View>
        ))}
      </View>
      <Check on={move} onPress={() => setMove((m) => !m)} label="Toglilo dalle mie schede dopo la consegna" />
      <Btn kind="primary" label={busy ? 'Attendi…' : chosen ? 'Consegna ' + (chosen.name || chosen.species) : 'Scegli un Pokémon'} disabled={!chosen || busy} onPress={go} style={{ marginTop: 12 }} />
    </BottomSheet>
  );
}

/** consegna uno dei tuoi allenatori (con i suoi Pokémon) a un giocatore */
export function GiveTrainer({ visible, onClose, lobby, toUser, who }: { visible: boolean; onClose: () => void; lobby: string; toUser: string; who: string }) {
  const { c } = useSettings();
  const tint = useAccent();
  const all = useSheets();
  const { list, remove } = useTrainer();
  const { deleteOwned } = useSheetActions();
  const cloud = useCloud();
  const ov = useOverlay();
  const [sel, setSel] = useState<string | null>(null);
  const [withMons, setWithMons] = useState(true);
  const [move, setMove] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setSel(null);
  }, [visible]);
  const chosen = list.find((t) => t.id === sel);
  const mons = chosen ? all.filter((s) => s.owner === chosen.id && !s.wild) : [];
  const go = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    try {
      await cloud.giveTrainer(lobby, toUser, chosen, withMons ? mons : []);
      if (move) {
        if (withMons) deleteOwned(chosen.id);
        remove(chosen.id);
      }
      onClose();
      ov.toast((chosen.name || 'Allenatore') + ' consegnato a ' + who);
    } catch (e) {
      ov.toast(msg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={'Consegna un allenatore a ' + who}>
      <Muted>Per esempio un personaggio nuovo quando il giocatore cambia personaggio. Arriva già in questa lobby.</Muted>
      <View style={{ gap: 6, marginTop: 12 }}>
        {list.map((t) => {
          const on = sel === t.id;
          const n = all.filter((s) => s.owner === t.id && !s.wild).length;
          return (
            <Pressable
              key={t.id}
              onPress={() => setSel(t.id)}
              style={({ pressed }) => [st.row, { backgroundColor: on || pressed ? c.line : c.soft, borderColor: on ? tint : 'transparent' }]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
            >
              <Avatar photo={t.photo} avatar={t.avatar} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={[st.rowT, { color: c.ink }]} numberOfLines={1}>{t.name || 'Senza nome'}</Text>
                <Text style={[st.rowS, { color: c.muted }]}>{(RANKS[t.rank] ?? '') + ' · ' + (n === 1 ? '1 Pokémon' : n + ' Pokémon')}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Check on={withMons} onPress={() => setWithMons((m) => !m)} label={'Con i suoi Pokémon' + (chosen ? ' (' + mons.length + ')' : '')} />
      <Check on={move} onPress={() => setMove((m) => !m)} label="Toglilo dai miei allenatori dopo la consegna" />
      <Btn kind="primary" label={busy ? 'Attendi…' : chosen ? 'Consegna ' + (chosen.name || 'l’allenatore') : 'Scegli un allenatore'} disabled={!chosen || busy} onPress={go} style={{ marginTop: 12 }} />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  gT: { fontFamily: F.bodyBold, fontSize: 13, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 8, borderWidth: 2 },
  rowT: { fontFamily: F.bodyBold, fontSize: 15 },
  rowS: { fontFamily: F.body, fontSize: 12.5 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  checkT: { flex: 1, fontFamily: F.bodySemi, fontSize: 14 },
});
