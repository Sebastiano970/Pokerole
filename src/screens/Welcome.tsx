// Fase 1 · Accesso e primo profilo
//   Benvenuto con Roto (4 frasi al tocco) → Accedi / Registrati → Primo profilo in 4 passi (nome, foto, tessera, codice)
// Il Benvenuto si vede al primo avvio senza account e senza schede; il primo profilo dopo la registrazione
// (o per chi sceglie di usare l'app senza account). Chi lo finisce non lo rivede.
import { TallgrassLogo } from '../ui/Brand';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ScrollView } from '../ui/scroll';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud, useColors, useStore, useTrainer } from '../state/store';
import { useOverlay } from '../ui/overlay';
import { nicknameProblem, passwordProblem } from '../core/cloud';
import { AVATARS } from '../core/trainer';
import { F, SHELL } from '../ui/theme';
import { Roto } from '../ui/Roto';
import { DrawnAvatar } from '../ui/DrawnAvatar';
import { Avatar, pickPhoto } from './trainer/PhotoEditor';
import { CARD_GRADS } from './trainer/TrainerCard';
import { SLOW } from '../ui/fx/kf';
import { isNick } from '../core/cloud';

const SEEN = 'pokerole-benvenuto';
const PROFILE = 'pokerole-primo-profilo';
const mailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e.trim());
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

const LINES = ['Bzzt! Sono Roto-Rolè, il tuo dispositivo da campo.', 'Tengo in ordine la tua squadra, le schede e lo zaino.', 'Il Master ti aspetta in lobby: ti basta il suo codice.', 'Pronto? Creiamo il tuo profilo da allenatore!'];
/** stili di partenza della tessera: Viola, Mare, Bosco, Brace (colori 8–11 della tessera, con il loro motivo) */
const STYLES: { col: number; motif: 'Fairy' | 'Water' | 'Grass' | 'Fire' }[] = [
  { col: 8, motif: 'Fairy' },
  { col: 9, motif: 'Water' },
  { col: 10, motif: 'Grass' },
  { col: 11, motif: 'Fire' },
];

/* ---------- pezzi comuni ---------- */

function useShake() {
  const v = useRef(new Animated.Value(0)).current;
  const go = () => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 360, easing: Easing.linear, useNativeDriver: true }).start();
  };
  const tx = v.interpolate({ inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1], outputRange: [0, -7, 6, -5, 4, -2, 0] });
  return { go, style: { transform: [{ translateX: tx }] } };
}

function Cta({ label, onPress, busy, off, light }: { label: string; onPress: () => void; busy?: boolean; off?: boolean; light?: boolean }) {
  const c = useColors();
  const p = useRef(new Animated.Value(0)).current;
  return (
    <Pressable
      onPress={busy ? undefined : onPress}
      onPressIn={() => Animated.timing(p, { toValue: 1, duration: 90, useNativeDriver: true }).start()}
      onPressOut={() => Animated.timing(p, { toValue: 0, duration: 140, useNativeDriver: true }).start()}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={{ flex: 1 }}
    >
      <Animated.View
        style={[
          st.cta,
          light ? { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: c.line } : { backgroundColor: off ? '#93A7B2' : SHELL.pill },
          { transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] },
        ]}
      >
        <Text style={[st.ctaT, { color: light ? c.ink : '#FFFFFF' }]}>{busy ? 'Un attimo…' : label}</Text>
      </Animated.View>
    </Pressable>
  );
}

function Pill({ label, sub, onBack, led }: { label: string; sub?: string; onBack?: () => void; led?: string }) {
  const c = useColors();
  return (
    <View style={st.pillRow}>
      {onBack ? (
        <Pressable onPress={onBack} style={[st.back, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Indietro">
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M15 6l-6 6 6 6" />
          </Svg>
        </Pressable>
      ) : null}
      <View style={[st.pill, { backgroundColor: SHELL.pill }]}>
        <View style={[st.led, led ? { backgroundColor: led } : null]} />
        <Text style={st.pillT}>{label}</Text>
        {sub ? <Text style={st.pillS}>{sub}</Text> : null}
      </View>
    </View>
  );
}

function FieldBox({ label, error, children, shake }: { label: string; error?: string; children: React.ReactNode; shake?: { style: object } }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[st.lbl, { color: c.muted }]}>{label}</Text>
      <Animated.View style={[st.field, { backgroundColor: c.surface, borderColor: error ? SHELL.red : c.line, borderWidth: error ? 2 : 1.5 }, shake?.style]}>{children}</Animated.View>
      {error ? <Text style={[st.err, { color: SHELL.red }]}>{error}</Text> : null}
    </View>
  );
}

/* ---------- 1.1 Benvenuto ---------- */

function Hello({ onReg, onLogin, onLocal }: { onReg: () => void; onLogin: () => void; onLocal: () => void }) {
  const c = useColors();
  const [i, setI] = useState(0);
  // bozza G1: i tre blocchi entrano dal basso (0,5 s, ritardi 0 / 0,1 / 0,2 s, ×1,7); il fumetto «scoppia» a ogni frase (0,35 s ×1,7)
  const ins = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const bub = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    ins.forEach((v, k) => Animated.timing(v, { toValue: 1, duration: 500 * SLOW, delay: k * 100 * SLOW, easing: Easing.bezier(0.2, 0.9, 0.3, 1.1), useNativeDriver: true }).start());
  }, [ins]);
  useEffect(() => {
    bub.setValue(0);
    Animated.timing(bub, { toValue: 1, duration: 350 * SLOW, easing: Easing.bezier(0.3, 1.6, 0.5, 1), useNativeDriver: true }).start();
  }, [i, bub]);
  const inS = (v: Animated.Value) => ({ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] });
  return (
    <View style={{ flex: 1 }}>
      <View style={st.ready}>
        <View style={st.readyDot} />
        <Text style={[st.mono, { color: c.muted }]}>PRONTO</Text>
      </View>
      <Animated.View style={[{ marginTop: 56, alignItems: 'center' }, inS(ins[0])]}>
        <View style={{ width: 300 }}>
          <Animated.View
            style={[
              st.bubble,
              { backgroundColor: c.surface, opacity: bub, transformOrigin: '30% 100%', transform: [{ scale: bub.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] },
            ]}
          >
            <Text style={[st.bubbleT, { color: c.ink }]}>{LINES[i]}</Text>
          </Animated.View>
        </View>
        <Pressable onPress={() => setI((x) => (x + 1) % LINES.length)} style={{ marginTop: 6 }} accessibilityRole="button" accessibilityLabel="Parla con Roto-Rolè">
          <Roto size={150} />
        </Pressable>
        <Text style={[st.monoS, { color: c.muted }]}>{'Tocca Roto · ' + (i + 1) + ' / ' + LINES.length}</Text>
      </Animated.View>
      <Animated.View style={[{ marginTop: 18, paddingHorizontal: 4, alignItems: 'center' }, inS(ins[1])]}>
        <TallgrassLogo height={46} color={c.dark ? '#DAFC22' : '#063F32'} />
        <Text style={[st.p, { color: c.muted, textAlign: 'center', maxWidth: 300, marginTop: 6, lineHeight: 22 }]}>Il dispositivo da campo per le tue sessioni di Pokérole: squadra, schede, lobby con il Master, dadi e regole.</Text>
      </Animated.View>
      <View style={{ flex: 1, minHeight: 24 }} />
      <Animated.View style={[{ gap: 10 }, inS(ins[2])]}>
        <Big label="Crea un account" onPress={onReg} />
        <Big label="Ho già un account" onPress={onLogin} light />
        <Text style={[st.note, { color: c.muted }]}>Squadre e schede si salvano nel cloud: le ritrovi su ogni dispositivo.</Text>
        <Pressable onPress={onLocal} style={st.link} accessibilityRole="button">
          <Text style={[st.linkT, { color: c.muted }]}>Usa senza account</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** bottoni grandi della bozza G1: 54 px, scuro pieno o bianco con bordo scuro */
function Big({ label, onPress, light }: { label: string; onPress: () => void; light?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [st.big, light ? { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.ink } : { backgroundColor: c.ink }, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
      <Text style={[st.ctaT, { color: light ? c.ink : c.surface }]}>{label}</Text>
    </Pressable>
  );
}

/** sfondo della bozza G1: bagliore bianco in alto e un grande anello appena accennato */
function HelloBg() {
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="g1" cx="50%" cy="30%" r="75%" fx="50%" fy="30%">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.55" stopColor="#EEF5F8" />
            <Stop offset="1" stopColor="#DCEBF1" />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#g1)" />
        <Circle cx={width / 2} cy={120 + 285} r={285 - 31} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={60} />
        <Circle cx={width / 2} cy={120 + 285} r={284} fill="none" stroke="rgba(27,166,207,0.12)" strokeWidth={2} />
      </Svg>
    </View>
  );
}

/* ---------- 1.2b Controlla la posta (bozza G4) ---------- */

type MailMode = 'verify' | 'magic' | 'reset';
const MAIL: Record<MailMode, { title: string; txt: string; alt: string; dot: string }> = {
  verify: { title: 'Conferma la tua email', txt: 'Ti abbiamo mandato un link per attivare l’account. Toccalo, poi torna qui ed entra.', alt: 'Torna ad Accedi', dot: '#3FD483' },
  magic: { title: 'Controlla la posta', txt: 'Ti abbiamo mandato un link d’accesso. Funziona per 1 ora e una volta sola.', alt: 'Usa la password', dot: '#1BA6CF' },
  reset: { title: 'Reimposta la password', txt: 'Ti abbiamo mandato un link per scegliere una nuova password.', alt: 'Torna ad Accedi', dot: '#F2C81E' },
};

function Mail({ mode, email, onResend, onAlt, code, setCode, onCode, busy }: { mode: MailMode; email: string; onResend: () => Promise<void>; onAlt: () => void; code?: string; setCode?: (v: string) => void; onCode?: () => void; busy?: boolean }) {
  const c = useColors();
  const ov = useOverlay();
  const M = MAIL[mode];
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(pop, { toValue: 1, duration: 500 * SLOW, easing: Easing.bezier(0.3, 1.5, 0.5, 1), useNativeDriver: true }).start();
  }, [pop]);
  const mailApp = Platform.OS === 'ios' ? 'message://' : Platform.OS === 'android' ? 'mailto:' : null;
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingTop: 10 }}>
      <Animated.View style={[st.env, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: pop }]}>
        <View style={[st.envRing, { borderColor: '#F2D46B' }]} />
        <Svg width={128} height={92} viewBox="0 0 128 92" style={{ transform: [{ rotate: '-4deg' }] }}>
          <Path d="M8 14 Q8 6 16 6 H112 Q120 6 120 14 V78 Q120 86 112 86 H16 Q8 86 8 78 Z" fill="#FFFFFF" stroke="#13202A" strokeWidth={4} strokeLinejoin="round" />
          <Path d="M10 12 L64 50 L118 12" fill="none" stroke="#13202A" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
        <View style={[st.envDot, { backgroundColor: M.dot }]}>
          <Text style={st.envDotT}>1</Text>
        </View>
      </Animated.View>
      <Text style={[st.h2, { color: c.ink, textAlign: 'center' }]}>{M.title}</Text>
      <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>{M.txt}</Text>
      <View style={[st.mailChip, { backgroundColor: c.surface, borderColor: c.line }]}>
        <Text style={[st.mono, { color: c.ink, fontSize: 12.5 }]}>{email.trim()}</Text>
      </View>
      {mode === 'magic' && setCode ? (
        <View style={{ alignSelf: 'stretch', gap: 8 }}>
          <FieldBox label="OPPURE SCRIVI IL CODICE DELL’EMAIL">
            <TextInput
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
              placeholder="123456"
              placeholderTextColor={c.muted}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              style={[st.in, { color: c.ink, letterSpacing: 4 }]}
              accessibilityLabel="Codice dell’email"
            />
          </FieldBox>
          {(code ?? '').length >= 6 ? (
            <View style={{ flexDirection: 'row' }}>
              <Cta label="Entra con il codice" onPress={() => onCode?.()} busy={busy} />
            </View>
          ) : null}
        </View>
      ) : null}
      {mailApp ? (
        <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
          <Cta label="Apri l’app di posta" onPress={() => Linking.openURL(mailApp).catch(() => ov.toast('Apri la posta dal telefono'))} />
        </View>
      ) : null}
      <Pressable
        onPress={async () => {
          if (wait) return ov.toast('Aspetta qualche secondo prima di riprovare.');
          try {
            await onResend();
            setWait(30);
            ov.toast('Nuovo link inviato.');
          } catch (e) {
            ov.toast(errMsg(e));
          }
        }}
        style={[st.resend, { borderColor: wait ? c.line : c.ink, alignSelf: 'stretch' }]}
        accessibilityRole="button"
      >
        <Text style={[st.ctaT, { color: wait ? '#93A7B2' : c.ink }]}>{wait ? 'Link rimandato · riprova tra ' + wait + ' s' : 'Rimanda il link'}</Text>
      </Pressable>
      <Pressable onPress={onAlt} hitSlop={8} accessibilityRole="button">
        <Text style={[st.forgot, { color: '#0B6F8F' }]}>{M.alt}</Text>
      </Pressable>
      <Text style={[st.small, { color: c.muted, marginTop: 0 }]}>Non la trovi? Guarda anche nello spam o nella cartella Promozioni.</Text>
    </View>
  );
}

/* ---------- 1.2 Accedi / Registrati ---------- */

const STR_COL = ['#D8402B', '#EE8130', '#F2C81E', '#3FD483'];
const STR_TXT = ['Troppo corta', 'Debole', 'Discreta', 'Buona', 'Ottima'];

function Auth({ start, onBack }: { start: 'reg' | 'login'; onBack: () => void }) {
  const c = useColors();
  const cloud = useCloud();
  const [mode, setMode] = useState<'reg' | 'login' | 'forgot' | 'link'>(start);
  const [code, setCode] = useState('');
  const [mail, setMail] = useState<MailMode | null>(null);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [eye, setEye] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [server, setServer] = useState('');
  const shE = useShake();
  const shP = useShake();
  const shP2 = useShake();
  const ov = useOverlay();
  const reg = mode === 'reg';
  let sc = 0;
  if (pw.length >= 8) sc++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) sc++;
  if (/[0-9]/.test(pw)) sc++;
  if (/[^A-Za-z0-9]/.test(pw)) sc++;
  // per accedere va bene anche il nickname; per registrarsi, il link e la password dimenticata serve l'email
  const nickOk = mode === 'login' && isNick(email);
  const idOk = mailOk(email) || nickOk;
  const eE = tried && !idOk ? (email ? (mode === 'login' ? 'Scrivi un’email o un nickname valido.' : 'Questa email non sembra giusta.') : mode === 'login' ? 'Scrivi la tua email o il tuo nickname.' : 'Scrivi la tua email.') : '';
  const noPw = mode === 'forgot' || mode === 'link';
  const eP = tried && !noPw ? (!pw ? 'Scrivi la password.' : reg ? passwordProblem(pw) && passwordProblem(pw) + '.' : '') : '';
  const eP2 = tried && reg && pw2 !== pw ? 'Le due password non coincidono.' : '';
  const pick = (m: 'reg' | 'login' | 'forgot' | 'link') => {
    setMode(m);
    setTried(false);
    setServer('');
  };
  const submit = async () => {
    setTried(true);
    setServer('');
    const bad = !idOk || (!noPw && (!pw || (reg && (!!passwordProblem(pw) || pw2 !== pw))));
    if (bad) {
      if (!idOk) shE.go();
      if (!noPw && (!pw || (reg && passwordProblem(pw)))) shP.go();
      if (reg && pw2 !== pw) shP2.go();
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await cloud.forgot(email);
        setMail('reset');
      } else if (mode === 'link') {
        await cloud.sendLink(email);
        setMail('magic');
      } else if (reg) await cloud.signUp(email, pw);
      else await cloud.signIn(email, pw);
    } catch (e) {
      // registrazione con conferma via email: l'account c'è, manca il clic sul link
      if (reg && /confermare l'email/i.test(errMsg(e))) setMail('verify');
      else setServer(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const eyeIcon = (
    <Pressable onPress={() => setEye((v) => !v)} hitSlop={6} style={[st.eye, { backgroundColor: c.soft }]} accessibilityRole="button" accessibilityLabel={eye ? 'Nascondi password' : 'Mostra password'}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6" />
        {eye ? null : <Path d="M4 4l16 16" />}
      </Svg>
    </Pressable>
  );
  const input = (v: string, set: (s: string) => void, ph: string, secure?: boolean, kind?: 'email') => (
    <TextInput
      value={v}
      onChangeText={set}
      placeholder={ph}
      placeholderTextColor={c.muted}
      secureTextEntry={secure && !eye}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType={kind === 'email' ? 'email-address' : 'default'}
      textContentType={kind === 'email' ? 'emailAddress' : secure ? (reg ? 'newPassword' : 'password') : undefined}
      style={[st.in, { color: c.ink }]}
    />
  );
  const codeIn = async () => {
    setBusy(true);
    setServer('');
    try {
      await cloud.signInCode(email, code.replace(/\D/g, ''));
    } catch (e) {
      ov.toast(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  if (mail)
    return (
      <View style={{ gap: 18 }}>
        <Pill label="Account" onBack={() => setMail(null)} led="#FFB800" />
        <Mail
          mode={mail}
          email={email}
          code={code}
          setCode={setCode}
          onCode={codeIn}
          busy={busy}
          onResend={() => (mail === 'reset' ? cloud.forgot(email) : mail === 'magic' ? cloud.sendLink(email) : cloud.resendSignup(email))}
          onAlt={() => {
            setMail(null);
            pick('login');
          }}
        />
      </View>
    );
  return (
    <View style={{ gap: 18 }}>
      <Pill label="Account" onBack={onBack} />
      <View style={{ gap: 6 }}>
        <Text style={[st.h2, { color: c.ink }]}>{mode === 'forgot' ? 'Password dimenticata' : mode === 'link' ? 'Entra senza password' : reg ? 'Crea il tuo account' : 'Bentornato, allenatore'}</Text>
        <Text style={[st.p, { color: c.muted }]}>
          {mode === 'forgot'
            ? 'Scrivi la tua email: ti mandiamo un link per sceglierne una nuova.'
            : mode === 'link'
              ? 'Scrivi l’email del tuo account: ti mandiamo un link per entrare, niente password da ricordare.'
              : reg ? 'Ti servono solo email e password. Il profilo lo prepariamo subito dopo.' : 'Accedi per ritrovare squadra, schede e lobby.'}
        </Text>
      </View>
      {!noPw ? (
        <View style={[st.tabs, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="tablist">
          {(['login', 'reg'] as const).map((m) => (
            <Pressable key={m} onPress={() => pick(m)} style={[st.tab, mode === m ? { backgroundColor: SHELL.pill } : null]} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}>
              <Text style={[st.tabT, { color: mode === m ? '#FFFFFF' : c.ink }]}>{m === 'login' ? 'Accedi' : 'Registrati'}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ gap: 14 }}>
        <FieldBox label={mode === 'login' ? 'EMAIL O NICKNAME' : 'EMAIL'} error={eE} shake={shE}>
          {input(email, setEmail, mode === 'login' ? 'nome@esempio.it o il tuo nickname' : 'nome@esempio.it', false, 'email')}
        </FieldBox>
        {!noPw ? (
          <FieldBox label="PASSWORD" error={eP} shake={shP}>
            {input(pw, setPw, reg ? 'Almeno 8 caratteri, lettere e numeri' : 'La tua password', true)}
            {eyeIcon}
          </FieldBox>
        ) : null}
        {reg ? (
          <>
            <View style={st.strRow} accessibilityLabel={'Sicurezza della password: ' + STR_TXT[sc]}>
              <View style={{ flexDirection: 'row', gap: 4, flex: 1 }}>
                {[0, 1, 2, 3].map((k) => (
                  <View key={k} style={[st.strSeg, { backgroundColor: k < sc ? STR_COL[sc - 1] : c.line }]} />
                ))}
              </View>
              <Text style={[st.mono, { color: c.muted }]}>{pw ? STR_TXT[sc].toUpperCase() : ' '}</Text>
            </View>
            <FieldBox label="RIPETI LA PASSWORD" error={eP2} shake={shP2}>
              {input(pw2, setPw2, '', true)}
            </FieldBox>
          </>
        ) : null}
        {mode === 'login' ? (
          <Pressable onPress={() => pick('forgot')} style={{ alignSelf: 'flex-end' }} hitSlop={8} accessibilityRole="button">
            <Text style={[st.forgot, { color: '#0B6F8F' }]}>Password dimenticata?</Text>
          </Pressable>
        ) : null}
      </View>
      {server ? <Text style={[st.err, { color: SHELL.red, fontSize: 14 }]}>{server}</Text> : null}
      <View style={{ flexDirection: 'row' }}>
        <Cta label={mode === 'forgot' ? 'Mandami il link' : mode === 'link' ? 'Mandami il link' : reg ? 'Crea l’account' : 'Accedi'} onPress={submit} busy={busy} />
      </View>
      {mode === 'login' ? (
        <>
          <View style={st.or}>
            <View style={[st.orL, { backgroundColor: c.line }]} />
            <Text style={[st.orT, { color: c.muted }]}>oppure</Text>
            <View style={[st.orL, { backgroundColor: c.line }]} />
          </View>
          <Pressable onPress={() => pick('link')} style={[st.mailBtn, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button">
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M3 6h18v12H3z M3 7l9 6 9-6" />
            </Svg>
            <Text style={[st.mailT, { color: c.ink }]}>Entra con un link via email</Text>
          </Pressable>
          <Text style={[st.small, { color: c.muted }]}>Niente password da ricordare: ti mandiamo un link e tocchi quello.</Text>
        </>
      ) : null}
      {noPw ? (
        <Pressable onPress={() => pick('login')} style={st.link} accessibilityRole="button">
          <Text style={[st.linkT, { color: c.ink }]}>Torna all’accesso</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------- 1.3 Primo profilo ---------- */

function Profile({ online, onDone }: { online: boolean; onDone: () => void }) {
  const c = useColors();
  const cloud = useCloud();
  const { t, upd } = useTrainer();
  const steps = online ? 4 : 3;
  const [step, setStep] = useState(0);
  const [name, setName] = useState(t.name || '');
  const [av, setAv] = useState<number>(t.avatar ?? 0);
  const [style, setStyle] = useState(0);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [joined, setJoined] = useState('');
  const shake = useShake();
  const slide = useRef(new Animated.Value(1)).current;
  const go = (n: number) => {
    setErr('');
    slide.setValue(0);
    setStep(n);
    Animated.timing(slide, { toValue: 1, duration: 320, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  };
  const nm = name.trim();
  const nickErr = online && nm ? nicknameProblem(nm) : '';
  const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
  const shownCode = cleanCode.length > 3 ? cleanCode.slice(0, 3) + '-' + cleanCode.slice(3) : cleanCode;
  const final = step === steps;

  const next = async () => {
    if (step === 0) {
      if (!nm || nickErr) {
        setErr(!nm ? 'Scrivi prima il tuo nome.' : nickErr + '.');
        shake.go();
        return;
      }
      upd((x) => (x.name = nm));
      if (online) {
        setBusy(true);
        try {
          await cloud.setNickname(nm);
        } catch (e) {
          setErr(errMsg(e));
          shake.go();
          setBusy(false);
          return;
        }
        setBusy(false);
      }
      return go(1);
    }
    if (step === 1) {
      upd((x) => {
        if (!x.photo) x.avatar = av;
      });
      return go(2);
    }
    if (step === 2) {
      upd((x) => {
        x.card = { ...(x.card ?? { col: 0, motif: 'Electric' }), col: STYLES[style].col, motif: STYLES[style].motif };
      });
      return go(3);
    }
    if (step === 3 && online) {
      if (cleanCode.length === 7) {
        setBusy(true);
        try {
          const n = await cloud.joinLobby(shownCode, t.id);
          setJoined(n);
        } catch (e) {
          setErr(errMsg(e));
          shake.go();
          setBusy(false);
          return;
        }
        setBusy(false);
      }
      return go(4);
    }
  };
  const finish = async () => {
    setBusy(true);
    try {
      if (online) await cloud.finishProfile(t.photo ? null : av);
    } catch {
      // senza rete: il profilo resta segnato su questo telefono, il server si aggiorna al prossimo accesso
    }
    setBusy(false);
    onDone();
  };
  const choosePhoto = async () => {
    try {
      const p = await pickPhoto(t.id);
      if (p) upd((x) => (x.photo = p));
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  const g = CARD_GRADS[STYLES[style].col];
  const face = t.photo ? <Avatar photo={t.photo} size={112} /> : <DrawnAvatar i={av} size={112} />;
  return (
    <View style={{ flex: 1, gap: 16 }}>
      <Pill label="Nuovo allenatore" led="#7A4FB5" sub={final ? 'FATTO' : step + 1 + ' / ' + steps} />
      <View style={st.dots}>
        {Array.from({ length: steps }, (_, i) => (
          <View key={i} style={[st.dot, { backgroundColor: i < step ? c.ink : i === step ? '#7A4FB5' : c.line, flex: i === step ? 2 : 1 }]} />
        ))}
      </View>
      <Animated.View style={{ gap: 16, opacity: slide, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }] }}>
        {step === 0 ? (
          <>
            <View style={st.rotoRow}>
              <Roto size={64} />
              <View style={{ flex: 1 }}>
                <View style={[st.say, { backgroundColor: c.surface }]}>
                  <Text style={[st.bubbleT, { color: c.ink }]}>Come ti chiami, allenatore? Lo scrivo sulla tua tessera.</Text>
                </View>
              </View>
            </View>
            <Animated.View style={shake.style}>
              <FieldBox label="NOME DELL’ALLENATORE" error={err}>
                <TextInput value={name} onChangeText={(v) => setName(v.slice(0, 18))} placeholder="Es. Rosso" placeholderTextColor={c.muted} style={[st.in, st.nameIn, { color: c.ink }]} autoFocus maxLength={18} />
                <Text style={[st.mono, { color: c.muted }]}>{name.length + '/18'}</Text>
              </FieldBox>
            </Animated.View>
            <Text style={[st.note, { color: c.muted, textAlign: 'left' }]}>
              {online ? 'Lo vedranno il Master e gli altri giocatori in lobby: da 3 a 18 caratteri, lettere, numeri, _ . -. Puoi cambiarlo quando vuoi dall’app Allenatore.' : 'Puoi cambiarlo quando vuoi dall’app Allenatore.'}
            </Text>
          </>
        ) : null}
        {step === 1 ? (
          <>
            <View style={{ gap: 4 }}>
              <Text style={[st.h2, { color: c.ink }]}>La tua foto</Text>
              <Text style={[st.p, { color: c.muted }]}>Una foto tua o un avatar disegnato.</Text>
            </View>
            <View style={{ alignItems: 'center' }}>{face}</View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Cta label={t.photo ? 'Cambia foto' : 'Scegli una foto'} onPress={choosePhoto} light />
              {t.photo ? <Cta label="Usa un avatar" onPress={() => upd((x) => delete x.photo)} light /> : null}
            </View>
            {err ? <Text style={[st.err, { color: SHELL.red }]}>{err}</Text> : null}
            <Text style={[st.lbl, { color: c.muted, textAlign: 'center' }]}>OPPURE UN AVATAR</Text>
            <View style={st.avRow}>
              {Array.from({ length: AVATARS }, (_, i) => (
                <Pressable
                  key={i}
                  onPress={() => {
                    setAv(i);
                    if (t.photo) upd((x) => delete x.photo);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: !t.photo && av === i }}
                  accessibilityLabel={'Avatar ' + (i + 1)}
                  style={[st.avPick, !t.photo && av === i ? { borderColor: '#7A4FB5', transform: [{ scale: 1.08 }] } : { borderColor: 'transparent' }]}
                >
                  <DrawnAvatar i={i} size={56} />
                </Pressable>
              ))}
            </View>
            <Text style={[st.note, { color: c.muted }]}>Le foto vengono ridotte e compresse in automatico, così non pesano.</Text>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <View style={{ gap: 4 }}>
              <Text style={[st.h2, { color: c.ink }]}>La tua tessera</Text>
              <Text style={[st.p, { color: c.muted }]}>Scegli uno stile per iniziare. Nell’app Allenatore la personalizzi come vuoi.</Text>
            </View>
            <View style={st.card}>
              <LinearGradient colors={[g[1], g[2]]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
              <Text style={st.cardK}>TESSERA ALLENATORE</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={st.cardFace}>{t.photo ? <Avatar photo={t.photo} size={72} /> : <DrawnAvatar i={av} size={72} />}</View>
                <View style={{ flex: 1 }}>
                  <Text style={st.cardN} numberOfLines={1}>
                    {nm || 'Allenatore'}
                  </Text>
                  <Text style={st.cardS}>STARTER</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <Text style={st.cardS}>MEDAGLIE</Text>
                {Array.from({ length: 8 }, (_, i) => (
                  <View key={i} style={st.badge} />
                ))}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {STYLES.map((s, i) => {
                const gg = CARD_GRADS[s.col];
                return (
                  <Pressable key={s.col} onPress={() => setStyle(i)} style={{ flex: 1, alignItems: 'center', gap: 6 }} accessibilityRole="radio" accessibilityState={{ selected: style === i }} accessibilityLabel={'Stile ' + gg[0]}>
                    <View style={[st.sw, style === i ? { borderColor: c.ink, transform: [{ translateY: -3 }] } : { borderColor: 'transparent' }]}>
                      <LinearGradient colors={[gg[1], gg[2]]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
                    </View>
                    <Text style={[st.swT, { color: c.ink }]}>{gg[0]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
        {step === 3 && online ? (
          <>
            <View style={{ gap: 4 }}>
              <Text style={[st.h2, { color: c.ink }]}>Hai un codice?</Text>
              <Text style={[st.p, { color: c.muted }]}>Se il tuo Master ti ha dato un codice, entri subito nella sua lobby. Altrimenti lo fai dopo dall’app Lobby.</Text>
            </View>
            <Animated.View style={[st.codeBox, shake.style]}>
              <View style={st.codeRow} pointerEvents="none">
                {Array.from({ length: 7 }, (_, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {i === 3 ? <Text style={st.codeDash}>-</Text> : null}
                    <View style={[st.codeCell, { borderColor: i === cleanCode.length ? SHELL.cyan : 'rgba(255,255,255,.08)' }]}>
                      <Text style={st.codeCh}>{cleanCode[i] || ''}</Text>
                    </View>
                  </View>
                ))}
              </View>
              <TextInput
                value={shownCode}
                onChangeText={setCode}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                style={st.codeIn}
                accessibilityLabel="Codice della lobby"
              />
            </Animated.View>
            <Text style={[st.note, { color: err ? SHELL.red : c.muted }]}>{err || (cleanCode.length === 7 ? 'Codice completo: alla fine entri nella lobby ' + shownCode + '.' : 'Il codice ha questa forma: ABC-1234. Puoi anche saltare.')}</Text>
          </>
        ) : null}
        {final ? (
          <View style={{ alignItems: 'center', gap: 14, marginTop: 10 }}>
            <Roto size={120} />
            <Text style={[st.h2, { color: c.ink, textAlign: 'center' }]}>{'Pronto, ' + (nm || 'allenatore') + '!'}</Text>
            <Text style={[st.p, { color: c.muted, textAlign: 'center' }]}>
              {joined ? 'Il profilo è salvato e sei nella lobby «' + joined + '».' : online ? 'Il profilo è salvato. La lobby la trovi nell’Hub quando il Master ti dà il codice.' : 'Il profilo è salvato su questo telefono. Puoi creare un account quando vuoi dalle Impostazioni.'}
            </Text>
          </View>
        ) : null}
      </Animated.View>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {step > 0 && !final ? (
          <Pressable onPress={() => go(step - 1)} style={[st.back, { width: 54, height: 54, borderRadius: 27, backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Passo precedente">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M15 6l-6 6 6 6" />
            </Svg>
          </Pressable>
        ) : null}
        {final ? (
          <Cta label="Accendi il dispositivo" onPress={finish} busy={busy} />
        ) : (
          <Cta
            label={step === 3 ? (cleanCode.length === 7 ? 'Entra e finisci' : 'Salta per ora') : step === 2 ? 'Mi piace così' : 'Avanti'}
            onPress={next}
            busy={busy}
            off={step === 0 && (!nm || !!nickErr)}
          />
        )}
      </View>
    </View>
  );
}

/* ---------- regia ---------- */

export function Welcome() {
  const c = useColors();
  const ins = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cloud = useCloud();
  const { ready, sheets } = useStore();
  const [seen, setSeen] = useState<boolean | null>(null);
  const [profileDone, setProfileDone] = useState<boolean | null>(null);
  const [stage, setStage] = useState<'hello' | 'auth' | 'local'>('hello');
  const [authMode, setAuthMode] = useState<'reg' | 'login'>('reg');
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Promise.all([AsyncStorage.getItem(SEEN), AsyncStorage.getItem(PROFILE)])
      .then(([a, b]) => {
        setSeen(a === '1');
        setProfileDone(b === '1');
      })
      .catch(() => {
        setSeen(true);
        setProfileDone(true);
      });
  }, []);
  const markSeen = () => {
    setSeen(true);
    AsyncStorage.setItem(SEEN, '1').catch(() => {});
  };
  const hello = seen === false && ready && !cloud.user && sheets.length === 0 && stage !== 'local';
  // primo profilo: dopo la registrazione (il server dice che non è fatto) o per chi usa l'app senza account
  const needProfile = profileDone === false && ((!!cloud.user && cloud.onboarded === false) || (stage === 'local' && !cloud.user));
  // chi aveva già schede o un account completo non vede né il Benvenuto né il primo profilo
  useEffect(() => {
    if (seen === false && ready && (sheets.length || (cloud.user && cloud.onboarded !== false))) markSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, ready, sheets.length, cloud.user, cloud.onboarded]);
  const show = hello || needProfile;
  useEffect(() => {
    if (!show) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 320, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [show, stage, needProfile, fade]);
  if (!show) return null;
  const done = () => {
    markSeen();
    setProfileDone(true);
    AsyncStorage.setItem(PROFILE, '1').catch(() => {});
  };
  const maxW = Math.min(width, 460);
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 60, backgroundColor: c.bg }]}>
      {!needProfile && stage !== 'auth' ? <HelloBg /> : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
          <Animated.View style={{ flex: 1, width: maxW, paddingHorizontal: 22, paddingTop: ins.top + 14, paddingBottom: ins.bottom + 22, opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
            {needProfile ? (
              <Profile online={!!cloud.user} onDone={done} />
            ) : stage === 'auth' ? (
              <Auth start={authMode} onBack={() => setStage('hello')} />
            ) : (
              <Hello
                onReg={() => {
                  setAuthMode('reg');
                  setStage('auth');
                }}
                onLogin={() => {
                  setAuthMode('login');
                  setStage('auth');
                }}
                onLocal={() => setStage('local')}
              />
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = StyleSheet.create({
  env: { width: 190, height: 150, alignItems: 'center', justifyContent: 'center' },
  envRing: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 2.5, opacity: 0.8, top: 18 },
  envDot: { position: 'absolute', right: 22, top: 12, width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: '#13202A', alignItems: 'center', justifyContent: 'center' },
  envDotT: { fontFamily: F.monoBold, fontSize: 14, color: '#FFFFFF' },
  mailChip: { height: 34, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  resend: { height: 52, borderRadius: 26, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  eye: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  forgot: { fontFamily: F.bodyBold, fontSize: 13.5 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -6 },
  orL: { flex: 1, height: 1 },
  orT: { fontFamily: F.body, fontSize: 12 },
  mailBtn: { height: 50, borderRadius: 25, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: -6 },
  mailT: { fontFamily: F.bodyBold, fontSize: 15 },
  small: { fontFamily: F.body, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: -8 },
  pillRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  back: { position: 'absolute', left: 0, width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingHorizontal: 16, borderRadius: 20 },
  led: { width: 9, height: 9, borderRadius: 5, backgroundColor: SHELL.led },
  pillT: { fontFamily: F.display, fontSize: 15, color: '#FFFFFF' },
  pillS: { fontFamily: F.mono, fontSize: 10.5, color: SHELL.pillSub },
  h1: { fontFamily: F.display, fontSize: 40, letterSpacing: -1 },
  h2: { fontFamily: F.display, fontSize: 26 },
  p: { fontFamily: F.body, fontSize: 15, lineHeight: 21 },
  mono: { fontFamily: F.mono, fontSize: 10.5 },
  ready: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, paddingTop: 4 },
  readyDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#3FD483', shadowColor: '#3FD483', shadowOpacity: 1, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } },
  monoS: { fontFamily: F.mono, fontSize: 10, marginTop: 2 },
  bubble: { marginLeft: 10, maxWidth: 230, alignSelf: 'flex-start', paddingVertical: 12, paddingHorizontal: 14, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomRightRadius: 18, borderBottomLeftRadius: 6, shadowColor: '#13202A', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  bubbleT: { fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  say: { paddingVertical: 12, paddingHorizontal: 14, borderTopLeftRadius: 6, borderTopRightRadius: 18, borderBottomRightRadius: 18, borderBottomLeftRadius: 18, shadowColor: '#13202A', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  nameIn: { fontFamily: F.display, fontSize: 21 },
  big: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  note: { fontFamily: F.body, fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  link: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  linkT: { fontFamily: F.bodyBold, fontSize: 14, textDecorationLine: 'underline' },
  cta: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  ctaT: { fontFamily: F.bodyBold, fontSize: 15.5 },
  lbl: { fontFamily: F.mono, fontSize: 10.5, letterSpacing: 0.5 },
  field: { height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 },
  in: { flex: 1, fontFamily: F.body, fontSize: 16, padding: 0, backgroundColor: 'transparent' },
  err: { fontFamily: F.bodySemi, fontSize: 12.5 },
  tabs: { flexDirection: 'row', borderRadius: 24, borderWidth: 1, padding: 4 },
  tab: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tabT: { fontFamily: F.bodyBold, fontSize: 14 },
  strRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -4 },
  strSeg: { flex: 1, height: 6, borderRadius: 3 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 6, borderRadius: 3 },
  rotoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  avPick: { borderWidth: 3, borderRadius: 34, padding: 2 },
  card: { borderRadius: 24, overflow: 'hidden', padding: 18, gap: 14, minHeight: 190 },
  cardK: { fontFamily: F.mono, fontSize: 10.5, color: 'rgba(255,255,255,0.85)', letterSpacing: 1 },
  cardFace: { borderRadius: 40, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' },
  cardN: { fontFamily: F.display, fontSize: 24, color: '#FFFFFF' },
  cardS: { fontFamily: F.mono, fontSize: 10, color: 'rgba(255,255,255,0.85)' },
  badge: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)' },
  sw: { width: '100%', height: 54, borderRadius: 16, overflow: 'hidden', borderWidth: 3 },
  swT: { fontFamily: F.bodyBold, fontSize: 12.5 },
  codeBox: { backgroundColor: SHELL.pill, borderRadius: 22, padding: 18, alignItems: 'center' },
  codeRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  codeCell: { width: 34, height: 44, borderRadius: 10, borderWidth: 2, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  codeCh: { fontFamily: F.monoBold, fontSize: 20, color: '#FFFFFF' },
  codeDash: { fontFamily: F.monoBold, fontSize: 20, color: SHELL.pillSub, marginHorizontal: 2 },
  codeIn: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0.01, color: 'transparent', fontSize: 20 },
});
