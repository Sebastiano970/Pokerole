// Immagine dell'app: come quella di expo-image, ma le illustrazioni dei Pokémon arrivano dal sito.
// La prima volta si scaricano e restano salvate sul telefono (vedi artCache.ts); finché non ci sono
// (o senza rete) si vede la miniatura che è dentro l'app.
import { useEffect, useState } from 'react';
import { Image as ExpoImage, type ImageProps } from 'expo-image';
import { artNow, artUri } from './artCache';

/** illustrazione da scaricare: numero dell'immagine + miniatura da mostrare intanto */
export type ArtSrc = { hi: number; ph: number };
/** quello che accettano le scene: immagine dell'app, illustrazione da scaricare o (sito) immagine grande */
export type ImgSrc = number | ArtSrc | { hi: number } | null | undefined;

/** come le proprietà di expo-image, ma la sorgente può essere anche un'illustrazione da scaricare */
export type ImgProps = Omit<ImageProps, 'source'> & { source?: ImageProps['source'] | ImgSrc };

const isArt = (s: unknown): s is ArtSrc => !!s && typeof s === 'object' && 'ph' in (s as object) && 'hi' in (s as object);

function ArtImage({ src, p }: { src: ArtSrc; p: ImgProps }) {
  const [uri, setUri] = useState<string | null>(() => artNow(src.hi));
  useEffect(() => {
    let alive = true;
    const now = artNow(src.hi);
    setUri(now);
    if (!now) artUri(src.hi).then((u) => alive && u && setUri(u));
    return () => {
      alive = false;
    };
  }, [src.hi]);
  return <ExpoImage {...p} source={uri ? { uri } : src.ph} transition={p.transition ?? (uri ? 180 : 0)} />;
}

export function Image(p: ImgProps) {
  const s = p.source as unknown;
  // sul sito {hi} lo gestisce il sostituto di expo-image; sul telefono arriva solo da isArt
  if (!isArt(s)) return <ExpoImage {...(p as ImageProps)} />;
  return <ArtImage src={s} p={p} />;
}

/** scarica in anticipo le illustrazioni (es. quelle della squadra, per averle anche senza rete) */
export function prefetchArt(list: unknown[]) {
  list.filter(isArt).forEach((s) => {
    if (!artNow(s.hi)) artUri(s.hi).catch(() => {});
  });
}
