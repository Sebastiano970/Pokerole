// ScrollView e FlatList dell'app: come quelli di React Native, ma dicono alla testata e alla barra di sistema
// se c'è contenuto nascosto sopra o sotto. Le sfumature compaiono solo allora: in cima o in fondo
// alla pagina non coprono più tasti e testi.
import { forwardRef, useEffect, useRef, useSyncExternalStore } from 'react';
import { Dimensions, FlatList as RNFlatList, ScrollView as RNScrollView, type FlatListProps, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from 'react-native';

type Edges = { top: boolean; bottom: boolean };
let edges: Edges = { top: false, bottom: false };
let owner = 0;
let seq = 0;
const subs = new Set<() => void>();
const emit = (e: Edges, id: number) => {
  owner = id;
  if (e.top === edges.top && e.bottom === edges.bottom) return;
  edges = e;
  subs.forEach((f) => f());
};

/** c'è contenuto nascosto sopra (top) o sotto (bottom) nella lista principale dello schermo */
export function useEdges(): Edges {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => edges,
  );
}

type Any = Record<string, unknown> & { horizontal?: boolean | null };

function useReport(p: Any) {
  const id = useRef(++seq).current;
  const m = useRef({ y: 0, h: 0, c: 0 });
  const main = () => !p.horizontal && m.current.h >= Dimensions.get('window').height * 0.4;
  const push = () => {
    if (!main()) return;
    const { y, h, c } = m.current;
    emit({ top: y > 2, bottom: y + h < c - 2 }, id);
  };
  useEffect(
    () => () => {
      if (owner === id) emit({ top: false, bottom: false }, 0);
    },
    [id],
  );
  return {
    scrollEventThrottle: (p.scrollEventThrottle as number) ?? 32,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      m.current.y = e.nativeEvent.contentOffset.y;
      if (e.nativeEvent.layoutMeasurement) m.current.h = e.nativeEvent.layoutMeasurement.height;
      if (e.nativeEvent.contentSize) m.current.c = e.nativeEvent.contentSize.height;
      push();
      (p.onScroll as ((e: NativeSyntheticEvent<NativeScrollEvent>) => void) | undefined)?.(e);
    },
    onLayout: (e: LayoutChangeEvent) => {
      m.current.h = e.nativeEvent.layout.height;
      push();
      (p.onLayout as ((e: LayoutChangeEvent) => void) | undefined)?.(e);
    },
    onContentSizeChange: (w: number, h: number) => {
      m.current.c = h;
      push();
      (p.onContentSizeChange as ((w: number, h: number) => void) | undefined)?.(w, h);
    },
  };
}

const SV = forwardRef(function ScrollView(p: ScrollViewProps, ref: unknown) {
  const r = useReport(p as Any);
  return <RNScrollView ref={ref as never} {...p} {...r} />;
});
export const ScrollView = SV as unknown as typeof RNScrollView;
export type ScrollView = RNScrollView;

const FL = forwardRef(function FlatList(p: FlatListProps<unknown>, ref: unknown) {
  const r = useReport(p as unknown as Any);
  return <RNFlatList ref={ref as never} {...p} {...r} />;
});
export const FlatList = FL as unknown as typeof RNFlatList;
export type FlatList<T> = RNFlatList<T>;
