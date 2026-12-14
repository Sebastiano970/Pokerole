// Pagina di una mossa
import { StyleSheet, Text, View } from 'react-native';
import { Image } from '../../ui/Img';
import { useSettings } from '../../state/store';
import { useNav } from '../../state/nav';
import { learned, M } from '../../core/db';
import { catName } from '../../core/constants';
import { altName, attrText, mvDesc, mvEffect, mvName } from '../../core/i18n';
import { ICONS } from '../../data/images';
import Hero, { HeroPanel, heroStyles, HeroText } from '../../ui/Hero';
import { Card, FadeIn, KwText, Muted, Pill, Tile, TypeIcon, TypeTag } from '../../ui/kit';
import { F } from '../../ui/theme';
import { MiniPokes, Page } from './shared';

/* ================= Mossa ================= */
export function MoveScreen({ i }: { i: number }) {
  const { c, lang } = useSettings();
  const nav = useNav();
  const m = M[i];
  const sup = (m.c || '').slice(0, 3).toLowerCase() === 'sup';
  const alt = altName(m.n, false, lang);
  const list = learned[i];
  return (
    <Page>
      <Hero type={m.t} onBack={nav.pop} compact>
        <View style={st.dxHead}>
          <View style={[st.dxIc, { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
            <TypeIcon t={m.t} size={54} />
          </View>
          <View style={{ flex: 1 }}>
            <HeroText kind="kind">Mossa</HeroText>
            <HeroText kind="name">{mvName(m.n, lang)}</HeroText>
            {alt ? <HeroText kind="sub">{alt}</HeroText> : null}
            <View style={heroStyles.chips}>
              <TypeTag t={m.t} />
              <View style={st.catPill}><Text style={st.catT}>{catName(m.c)}</Text></View>
            </View>
          </View>
          {m.ci && ICONS[m.ci] ? <Image source={ICONS[m.ci]} style={st.dxCat} contentFit="contain" /> : null}
        </View>
      </Hero>
      <HeroPanel style={{ backgroundColor: c.bg }}>
        <FadeIn>
          <View style={st.tiles}>
            <Tile k="Potenza" v={sup ? '–' : m.pw || '–'} />
            <Tile k="Precisione" v={attrText(m.ac, lang) || '–'} />
            <Tile k="Danni" v={attrText(m.dm, lang) || '–'} />
          </View>
        </FadeIn>
        <FadeIn delay={80}>
          <Card title="Effetto">
            {m.ig?.length ? (
              <View style={st.icons}>
                {m.ig.map((h) => (ICONS[h] ? <Image key={h} source={ICONS[h]} style={{ height: 44, width: 44 }} contentFit="contain" /> : null))}
              </View>
            ) : null}
            <KwText text={mvEffect(m, lang) || 'Nessun effetto aggiunto.'} />
          </Card>
        </FadeIn>
        {m.d ? (
          <FadeIn delay={140}>
            <Card title="Descrizione">
              <Text style={[st.desc, { color: c.muted }]}>{mvDesc(m, lang)}</Text>
            </Card>
          </FadeIn>
        ) : null}
        <FadeIn delay={200}>
          <Card title="La imparano" right={<Pill text={String(list.length)} />}>
            {list.length ? <MiniPokes ids={list.map((x) => x[0])} sub={(_, k) => list[k][1]} /> : <Muted>Nessun Pokémon nel Pokédex.</Muted>}
          </Card>
        </FadeIn>
      </HeroPanel>
    </Page>
  );
}

const st = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  dxHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 },
  dxIc: { width: 76, height: 76, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dxCat: { width: 54, height: 30 },
  catPill: { backgroundColor: 'rgba(10,16,28,0.4)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, justifyContent: 'center' },
  catT: { fontFamily: F.bodyBold, color: '#fff', fontSize: 13 },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  desc: { fontFamily: F.body, fontSize: 16, lineHeight: 24, fontStyle: 'italic' },
});
