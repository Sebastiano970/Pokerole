// Scheda come immagine da mandare in chat: una cartolina col Pokémon, i valori principali e le mosse.
// Si vede l'anteprima e «Condividi» ne fa una foto (PNG) e apre la condivisione di Android.
// Solo telefono: sul sito il pulsante non compare.
import { type ComponentRef, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Image } from '../../ui/Img';
import { useSettings } from '../../state/store';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Btn, RankBall, TypeTag } from '../../ui/kit';
import { SceneBg } from '../../ui/Scene';
import { F } from '../../ui/theme';
import { spByKey, P, NATURES } from '../../core/db';
import { ART, SPRITES } from '../../data/images';
import { ATTRS, RANKS, TYPE_IT } from '../../core/constants';
import { clash, defense, evasion, hpMax, initiative, spDefense, wpMax } from '../../core/rules';
import { abName, mvName } from '../../core/i18n';
import type { Sheet } from '../../core/types';
import { artOf } from '../../ui/shiny';

/** il pulsante c'è solo dove si può fare la foto (telefono) */
export const CAN_SHARE_IMAGE = typeof (globalThis as { document?: unknown }).document === 'undefined';

const W = 340;

export function ShareCard({ s, visible, onClose }: { s: Sheet; visible: boolean; onClose: () => void }) {
  const { c, lang } = useSettings();
  const ov = useOverlay();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const i = spByKey[s.sk];
  const t0 = s.types[0] || 'Normal';
  const ink = c.dark ? '#FFFFFF' : '#1B1A20';
  const nat = NATURES.find((n) => n.id === s.nature);
  const rank = RANKS[s.rank] || RANKS[0];
  const stats: [string, number][] = [
    ['PS', hpMax(s)], ['Volontà', wpMax(s)], ['Difesa', defense(s)], ['Dif. Sp.', spDefense(s)],
    ['Iniziativa', initiative(s)], ['Elusione', evasion(s)], ['Contrasto', clash(s)],
  ];

  const share = async () => {
    if (!ref.current || busy) return;
    setBusy(true);
    try {
      const uri = await ViewShot.captureRef(ref as Parameters<typeof ViewShot.captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Invia la scheda di ' + (s.name || s.species) });
      onClose();
    } catch {
      ov.toast('Non riesco a creare l’immagine');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Scheda come immagine">
      <View style={{ alignItems: 'center' }}>
        {/* collapsable={false}: su Android la vista deve esistere davvero per essere fotografata */}
        <View ref={ref} collapsable={false} style={[st.card, { backgroundColor: c.surface }]}>
          <View style={st.scene}>
            <SceneBg type={t0} glyph={300} gx={130} gy={-70} />
            <View style={st.head}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.name, { color: ink }]} numberOfLines={1}>{s.name || s.species}</Text>
                <Text style={[st.sub, { color: ink }]} numberOfLines={1}>
                  {s.species}{i != null ? ', n. ' + String(P[i].d).padStart(3, '0') : ''}
                </Text>
              </View>
              <View style={[st.rank, { backgroundColor: c.dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.7)' }]}>
                <RankBall rank={rank} size={18} />
                <Text style={[st.rankT, { color: ink }]}>{rank}</Text>
              </View>
            </View>
            {i != null ? <Image source={artOf(i, s.sh)} style={st.art} contentFit="contain" /> : null}
            <View style={st.types}>
              {s.types.filter(Boolean).map((t) => <TypeTag key={t} t={t} small />)}
            </View>
          </View>
          <View style={st.body}>
            <View style={st.grid}>
              {ATTRS.map(([k, label]) => (
                <View key={k} style={[st.attr, { backgroundColor: c.soft }]}>
                  <Text style={[st.attrV, { color: c.ink }]}>{s.attrs[k].v}</Text>
                  <Text style={[st.attrK, { color: c.muted }]} numberOfLines={1}>{label}</Text>
                </View>
              ))}
            </View>
            <View style={st.stats}>
              {stats.map(([k, v]) => (
                <Text key={k} style={[st.stat, { color: c.muted }]}>
                  {k} <Text style={{ color: c.ink, fontFamily: F.bodyBold }}>{v}</Text>
                </Text>
              ))}
            </View>
            <Text style={[st.line, { color: c.muted }]} numberOfLines={2}>
              {s.ability ? <>Abilità <Text style={{ color: c.ink, fontFamily: F.bodyBold }}>{abName(s.ability, lang)}</Text>{'   '}</> : null}
              {nat ? <>Natura <Text style={{ color: c.ink, fontFamily: F.bodyBold }}>{nat.it}</Text></> : null}
            </Text>
            {s.moves.length ? (
              <View style={st.moves}>
                {s.moves.slice(0, 10).map((m, k) => (
                  <View key={k} style={[st.move, { backgroundColor: c.soft }]}>
                    <Text style={[st.moveN, { color: c.ink }]} numberOfLines={1}>{mvName(m.n, lang)}</Text>
                    <Text style={[st.moveT, { color: c.muted }]} numberOfLines={1}>{(TYPE_IT[m.t] || m.t) + (m.c !== 'sup' ? ' · ' + m.pw : '')}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={[st.foot, { color: c.muted }]}>Tallgrass</Text>
          </View>
        </View>
      </View>
      <Btn kind="primary" label={busy ? 'Preparo l’immagine…' : 'Condividi'} disabled={busy} style={{ marginTop: 16 }} onPress={share} />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  card: { width: W, borderRadius: 28, overflow: 'hidden' },
  scene: { height: 300, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 18, paddingTop: 16 },
  name: { fontFamily: F.displayBold, fontSize: 26, lineHeight: 30 },
  sub: { fontFamily: F.bodySemi, fontSize: 13.5, opacity: 0.75 },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, borderRadius: 16, paddingHorizontal: 10 },
  rankT: { fontFamily: F.bodyBold, fontSize: 13 },
  art: { position: 'absolute', left: (W - 210) / 2, top: 74, width: 210, height: 210 },
  types: { position: 'absolute', left: 16, bottom: 14, flexDirection: 'row', gap: 6 },
  body: { padding: 16, gap: 12 },
  grid: { flexDirection: 'row', gap: 6 },
  attr: { flex: 1, borderRadius: 16, paddingVertical: 8, alignItems: 'center' },
  attrV: { fontFamily: F.displayBold, fontSize: 22, lineHeight: 26 },
  attrK: { fontFamily: F.bodySemi, fontSize: 10.5 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  stat: { fontFamily: F.body, fontSize: 13 },
  line: { fontFamily: F.body, fontSize: 13 },
  moves: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  move: { width: (W - 32 - 6) / 2, borderRadius: 14, paddingVertical: 7, paddingHorizontal: 11 },
  moveN: { fontFamily: F.bodyBold, fontSize: 13.5 },
  moveT: { fontFamily: F.body, fontSize: 11.5 },
  foot: { fontFamily: F.bodyBold, fontSize: 11, textAlign: 'right', opacity: 0.7 },
});
