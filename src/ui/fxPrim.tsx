// Mattoni delle decorazioni animate (tessera e anelli del ritratto): FxView al posto di Animated.View / View,
// FxSvg al posto di Svg. Normalmente sono proprio quelli; dentro una tela Skia (solo app) diventano gruppi e disegni Skia.
import { useContext, type ReactNode } from 'react';
import { Animated } from 'react-native';
import Svg from 'react-native-svg';
import { SkiaModeCtx } from './fxkit';
import { SkFxSvg, SkFxView } from './fxSkia';

type ViewProps = { style?: unknown; children?: ReactNode; pointerEvents?: 'none' | 'box-none' | 'auto' | 'box-only'; renderToHardwareTextureAndroid?: boolean };

export function FxView({ style, children, ...rest }: ViewProps) {
  const sk = useContext(SkiaModeCtx);
  if (sk) return <SkFxView style={style}>{children}</SkFxView>;
  return (
    <Animated.View {...rest} style={style as never}>
      {children}
    </Animated.View>
  );
}

export function FxSvg({ width, height, viewBox, style, children }: { width: number; height: number; viewBox?: string; style?: unknown; children?: ReactNode }) {
  const sk = useContext(SkiaModeCtx);
  if (sk)
    return (
      <SkFxSvg width={width} height={height} viewBox={viewBox} style={style}>
        {children}
      </SkFxSvg>
    );
  return (
    <Svg width={width} height={height} viewBox={viewBox} style={style as never}>
      {children}
    </Svg>
  );
}
