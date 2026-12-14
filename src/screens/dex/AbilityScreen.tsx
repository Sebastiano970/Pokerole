// Pagina di un'abilità
import { StyleSheet, Text, View } from 'react-native';
import { useSettings } from '../../state/store';
import { useNav } from '../../state/nav';
import { A, owners, P } from '../../core/db';
import { abDesc, abEffect, abName, altName } from '../../core/i18n';
import Hero, { HeroPanel, HeroText } from '../../ui/Hero';
import { Card, FadeIn, KwText, Muted, Pill } from '../../ui/kit';
import { F } from '../../ui/theme';
import { IconStar } from '../../ui/icons';
import { MiniPokes, Page } from './shared';

/* ================= Abilità ================= */
export function AbilityScreen({ i }: { i: number }) {
  const { c, lang } = useSettings();
  const nav = useNav();
  const a = A[i];
  const alt = altName(a.n, true, lang);
  const list = owners[i];
  return (
    <Page>
      <Hero type="Normal" color="#6b5fd3" onBack={nav.pop} compact>
        <View style={st.dxHead}>
          <View style={[st.dxIc, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
            <IconStar size={36} />
          </View>
          <View style={{ flex: 1 }}>
            <HeroText kind="kind">Abilità</HeroText>
            <HeroText kind="name">{abName(a.n, lang)}</HeroText>
            {alt ? <HeroText kind="sub">{alt}</HeroText> : null}
          </View>
        </View>
      </Hero>
      <HeroPanel style={{ backgroundColor: c.bg }}>
        <FadeIn>
          <Card title="Effetto">
            <KwText text={abEffect(a, lang) || '–'} />
          </Card>
        </FadeIn>
        {a.d ? (
          <FadeIn delay={80}>
            <Card title="Descrizione">
              <Text style={[st.desc, { color: c.muted }]}>{abDesc(a, lang)}</Text>
            </Card>
          </FadeIn>
        ) : null}
        <FadeIn delay={140}>
          <Card title="Pokémon con questa abilità" right={<Pill text={String(list.length)} />}>
            {list.length ? <MiniPokes ids={list} sub={(id) => '#' + P[id].d} /> : <Muted>Nessun Pokémon nel Pokédex.</Muted>}
          </Card>
        </FadeIn>
      </HeroPanel>
    </Page>
  );
}

const st = StyleSheet.create({
  dxHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 },
  dxIc: { width: 76, height: 76, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  desc: { fontFamily: F.body, fontSize: 16, lineHeight: 24, fontStyle: 'italic' },
});
