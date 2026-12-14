// Miniatura di una scheda (squadra / PC): pastello del tipo, Pokémon grande, PS in basso
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from '../../ui/Img';
import type { Sheet } from '../../core/types';
import { CONDS, RANKS, TYPE_IT } from '../../core/constants';
import { ITEM_BY, spByKey } from '../../core/db';
import { hpMax } from '../../core/rules';
import { ART, ITEM_IMG, SPRITES } from '../../data/images';
import { F, pastel } from '../../ui/theme';
import { RankBall } from '../../ui/kit';
import { hpColor, typePill } from '../../ui/poster';
import { SceneBg } from '../../ui/Scene';
import { useColors } from '../../state/store';
import { IconFemale, IconMale } from '../../ui/icons';

export const TILE_H = 96;

/** carta della Squadra (bozza S1): immagine nel cerchio del colore del tipo, nome e Rank, tipi e stato, PS a segmenti */
function SheetTileBase({ s, w }: { s: Sheet; w: number }) {
  const c = useColors();
  const t0 = s.types[0] || 'Normal';
  const si = spByKey[s.sk];
  const hm = Math.max(1, hpMax(s));
  const item = s.item ? ITEM_BY[s.item] : null;
  const tint = pastel(typePill(t0)[0], c.dark, -0.08);
  const cond = s.hp <= 0 ? (['ko', 'Esausto', '#13202A', '#FFFFFF'] as const) : CONDS.find(([k]) => s.cond?.[k]);
  const segs = Math.min(hm, 20);
  const on = Math.round((Math.max(0, s.hp) / hm) * segs);
  return (
    <View style={[st.tile, { width: w, backgroundColor: c.surface }]}>
      <View style={[st.disc, { backgroundColor: tint }]}>
        {si != null ? <Image source={ART[si] || SPRITES[si]} style={st.art} contentFit="contain" recyclingKey={s.id} /> : null}
        {item && ITEM_IMG[item.id] ? (
          <View style={[st.item, { backgroundColor: c.surface }]}>
            <Image source={ITEM_IMG[item.id]} style={{ width: 16, height: 16 }} contentFit="contain" />
          </View>
        ) : null}
      </View>
      <View style={st.inf}>
        <View style={st.nameRow}>
          <Text style={[st.name, { color: c.ink }]} numberOfLines={1}>
            {s.name || 'Senza nome'}
          </Text>
          {s.gender ? (
            <View style={[st.g, { backgroundColor: s.gender === 'm' ? '#5b8def' : '#ef6f9f' }]}>
              {s.gender === 'm' ? <IconMale size={10} /> : <IconFemale size={10} />}
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <Text style={[st.rank, { color: c.muted }]}>{(RANKS[s.rank] ?? '').toUpperCase()}</Text>
        </View>
        <View style={st.types}>
          {s.types.filter(Boolean).map((t) => {
            const [bg, fg] = typePill(t);
            return (
              <View key={t} style={[st.pill, { backgroundColor: bg }]}>
                <Text style={[st.pillT, { color: fg }]}>{TYPE_IT[t] || t}</Text>
              </View>
            );
          })}
          {cond ? (
            <View style={[st.pill, { backgroundColor: cond[2] }]}>
              <Text style={[st.pillT, { color: cond[3] }]}>{cond[1]}</Text>
            </View>
          ) : null}
        </View>
        <View style={st.hpRow}>
          <View style={{ flex: 1, flexDirection: 'row', gap: segs > 12 ? 2 : 4 }}>
            {Array.from({ length: segs }, (_, k) => (
              <View key={k} style={{ flex: 1, height: 6, borderRadius: 4, backgroundColor: k < on ? hpColor(s.hp, hm) : c.line }} />
            ))}
          </View>
          <Text style={[st.hpV, { color: c.muted }]}>{'PS ' + Math.max(0, s.hp) + '/' + hm}</Text>
        </View>
      </View>
    </View>
  );
}

export const SheetTile = memo(SheetTileBase);

/** casella del Box: sfumatura del tipo, Pokémon al centro, sfera del rango e nome in basso (thumb: solo l'immagine) */
function BoxTileBase({ s, w, thumb }: { s: Sheet; w: number; thumb?: boolean }) {
  const c = useColors();
  const t0 = s.types[0] || 'Normal';
  const si = spByKey[s.sk];
  const a = thumb ? w - 8 : Math.min(76, w - 24);
  return (
    <View style={{ width: w, height: thumb ? w : 138, borderRadius: thumb ? 0 : 26, overflow: 'hidden' }}>
      <SceneBg type={t0} glyph={thumb ? 70 : 130} gx={thumb ? 4 : w - 100} gy={thumb ? -10 : -30} angle={150} />
      {si != null ? <Image source={ART[si] || SPRITES[si]} style={{ position: 'absolute', left: (w - a) / 2, top: thumb ? 4 : 14, width: a, height: a }} contentFit="contain" recyclingKey={s.id} /> : null}
      {thumb ? null : (
        <View style={st.bxF}>
          <RankBall rank={RANKS[s.rank]} size={18} />
          <Text style={[st.bxN, { color: c.dark ? '#FFFFFF' : '#1B1A20' }]} numberOfLines={1}>{s.name || 'Senza nome'}</Text>
        </View>
      )}
    </View>
  );
}
export const BoxTile = memo(BoxTileBase);

const st = StyleSheet.create({
  tile: { height: TILE_H, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, overflow: 'hidden' },
  disc: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center' },
  art: { width: '86%', height: '86%' },
  item: { position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  inf: { flex: 1, minWidth: 0, gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontFamily: F.display, fontSize: 18, lineHeight: 22, flexShrink: 1 },
  rank: { fontFamily: F.mono, fontSize: 10.5 },
  g: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  types: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  pill: { height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center' },
  pillT: { fontFamily: F.bodyBold, fontSize: 11.5 },
  bxF: { position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  bxN: { fontFamily: F.bodyBold, fontSize: 13, flexShrink: 1 },
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hpV: { fontFamily: F.mono, fontSize: 10.5, minWidth: 30, textAlign: 'right' },
});
