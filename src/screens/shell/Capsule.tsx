// Testata delle app: capsula di stato al centro (LED, titolo, sotto-testo mono) e sfumatura di 20 px sotto
import { Chevron } from '../../ui/Chevron';
import { createContext, type ReactNode, useContext, useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../state/store';
import { alpha, F, SHELL } from '../../ui/theme';
import { useCloud } from '../../state/cloud';
import { openSys, type SysKind } from '../../state/sysBus';
import { SLOW } from '../../ui/fx/kf';
import Svg, { Path } from 'react-native-svg';
import { useShellMaybe } from './ShellCtx';
import { useEdges } from '../../ui/scroll';

/** stato del cloud da mostrare nella capsula (solo con l'account): LED, sotto-testo e schermata da aprire */
export function useSysState(): { led: string; sub: string; kind: SysKind; pulse: boolean } | null {
  const cloud = useCloud();
  if (!cloud.user) return null;
  if (cloud.status === 'offline' || !cloud.net) return { led: '#D8402B', sub: cloud.pending ? 'OFFLINE · ' + cloud.pending + ' IN ATTESA' : 'OFFLINE', kind: 'offline', pulse: true };
  if (cloud.status === 'maintenance') return { led: '#F2C81E', sub: 'MANUTENZIONE', kind: 'maintenance', pulse: false };
  if (cloud.status === 'outdated') return { led: '#F2C81E', sub: 'DA AGGIORNARE', kind: 'outdated', pulse: false };
  if (cloud.status === 'error') return { led: '#D8402B', sub: 'ERRORE · TOCCA', kind: 'error', pulse: true };
  return null;
}

/** LED che pulsa piano (1,6 s ×1,7) quando qualcosa non va */
function PulseLed({ color, on }: { color: string; on: boolean }) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on) {
      a.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 0.35, duration: 800 * SLOW, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true }),
        Animated.timing(a, { toValue: 1, duration: 800 * SLOW, easing: Easing.bezier(0.42, 0, 0.58, 1), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, on]);
  return <Animated.View style={[st.led, { backgroundColor: color, shadowColor: color, opacity: a }]} />;
}

/** dentro una pagina del PC che ospita una schermata del telefono: niente freccia «indietro» */
export const HideBackCtx = createContext(false);

export function Capsule({
  title,
  sub,
  led = SHELL.led,
  left,
  right,
  noBack,
  bg,
  noFade,
  onPress,
  pressLabel,
}: {
  title: string;
  sub?: string;
  led?: string;
  left?: ReactNode;
  right?: ReactNode;
  noBack?: boolean;
  bg?: string;
  noFade?: boolean;
  /** tocco sulla capsula (es. cambiare lobby); un avviso di sistema ha la precedenza */
  onPress?: () => void;
  pressLabel?: string;
}) {
  const c = useColors();
  const sh = useShellMaybe();
  const edge = useEdges();
  const hide = useContext(HideBackCtx);
  // telefono: in ogni app, a sinistra, il tondo «‹» per tornare indietro
  if (!left && sh && !noBack && !hide)
    left = (
      <Pressable onPress={sh.back} style={[st.back, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Indietro">
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 5 L8 12 L15 19" />
        </Svg>
      </Pressable>
    );
  const ins = useSafeAreaInsets();
  const sys = useSysState();
  if (sys) {
    led = sys.led;
    sub = sys.sub;
  }
  return (
    <View style={[st.hdr, { paddingTop: ins.top + 10, backgroundColor: bg ?? c.bg }]}>
      {left ? <View style={[st.side, { left: 12, top: ins.top + 10 }]}>{left}</View> : null}
      <Pressable
        onPress={sys ? () => openSys(sys.kind) : onPress}
        disabled={!sys && !onPress}
        style={[st.pill, { backgroundColor: SHELL.pill }]}
        accessibilityRole={sys || onPress ? 'button' : 'header'}
        accessibilityLabel={sys ? title + ', ' + sys.sub.toLowerCase() + ': tocca per i dettagli' : onPress ? pressLabel || title : undefined}
      >
        <PulseLed color={led} on={!!sys?.pulse} />
        <Text style={st.title} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={st.sub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
        {!sys && onPress ? <Chevron /> : null}
      </Pressable>
      {right ? <View style={[st.side, { right: 14, top: ins.top + 10 }]}>{right}</View> : null}
      {/* sfumatura sotto la testata: scorrendo il contenuto non si «taglia» */}
      {bg || noFade || !edge.top ? null : <LinearGradient pointerEvents="none" colors={[c.bg, alpha(c.bg, 0)]} style={st.fade} />}
    </View>
  );
}

/** PC: la stessa informazione della capsula, come pillola nella barra laterale (solo quando qualcosa non va) */
export function SysChip({ slim }: { slim?: boolean }) {
  const sys = useSysState();
  if (!sys) return null;
  return (
    <Pressable
      onPress={() => openSys(sys.kind)}
      style={[st.pill, st.chip, { backgroundColor: SHELL.pill }, slim && st.chipSlim]}
      accessibilityRole="button"
      accessibilityLabel={sys.sub.toLowerCase() + ': tocca per i dettagli'}
    >
      <PulseLed color={sys.led} on={sys.pulse} />
      {slim ? null : (
        <Text style={st.sub} numberOfLines={1}>
          {sys.sub}
        </Text>
      )}
    </Pressable>
  );
}

/** sfumatura da mettere sopra una lista che scorre sotto una testata disegnata dall'app */
export function HeaderFade({ top }: { top: number }) {
  const c = useColors();
  const ins = useSafeAreaInsets();
  const edge = useEdges();
  if (!edge.top) return null;
  return <LinearGradient pointerEvents="none" colors={[c.bg, alpha(c.bg, 0)]} style={[st.fade, { top: ins.top + top, bottom: undefined }]} />;
}

const st = StyleSheet.create({
  hdr: { alignItems: 'center', paddingBottom: 12, zIndex: 5 },
  side: { position: 'absolute', flexDirection: 'row', gap: 8, zIndex: 2 },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingHorizontal: 16, borderRadius: 20, maxWidth: '66%' },
  led: { width: 9, height: 9, borderRadius: 5, shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  title: { fontFamily: F.display, fontSize: 15, color: '#FFFFFF', flexShrink: 1 },
  sub: { fontFamily: F.mono, fontSize: 10.5, color: SHELL.pillSub, flexShrink: 1 },
  chipSlim: { width: 40, height: 40, borderRadius: 20, paddingHorizontal: 0, justifyContent: 'center', alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  chip: { height: 34, maxWidth: '100%', paddingHorizontal: 12, gap: 8, marginBottom: 10 },
  fade: { position: 'absolute', left: 0, right: 0, top: '100%', height: 20 },
});
