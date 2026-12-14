// Lobby · ingresso (bozze L0 e X4): le tue lobby, le richieste d'ingresso, «Entra con un codice» con anteprima
// della lobby e scelta dell'allenatore, «Crea una lobby» con posti e approvazione. Se la lobby è chiusa,
// piena o va approvata, si chiede di entrare e la risposta del Master arriva in tempo reale.
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useColors, useMySheets, useTrainer } from '../../state/store';
import type { Lobby, LobbyPeek } from '../../state/cloud';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { F, type Palette as Colors } from '../../ui/theme';
import { FONTS, GRADS, lookInk, lookOf } from '../../core/look';
import { RANKS } from '../../core/constants';
import { Roto } from '../../ui/Roto';
import { FadeIn } from '../../ui/components/FadeIn';
import { copyText, pasteText } from '../../ui/clip';
import { fullCode, tidyCode } from '../../core/lobbyCode';
import { Capsule } from '../shell/Capsule';
import { useMasterLobby, usePlayerLobby, useRole } from '../../state/lobbyRows';
import { SlashCtx } from '../desk/pc/pcTheme';
import { BottomSheet } from '../../ui/overlays/BottomSheet';

const INK = '#13202A';
const MUTED = '#4D5C67';
const SCAN = '#1BA6CF';
const RED = '#D8402B';
const GREEN = '#2E9E62';
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** pallino che pulsa (collegato, richiesta in attesa) */
export function PulseDot({ color, size = 9 }: { color: string; size?: number }) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const l = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 0.35, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(a, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    l.start();
    return () => l.stop();
  }, [a]);
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: a }} />;
}

/** tasto che si schiaccia un po' al tocco */
function Press({
  onPress,
  style,
  children,
  label,
  disabled,
  role = 'button',
  selected,
}: {
  onPress: () => void;
  style?: object;
  children: React.ReactNode;
  label?: string;
  disabled?: boolean;
  role?: 'button' | 'tab' | 'radio' | 'switch';
  selected?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected, checked: role === 'switch' || role === 'radio' ? selected : undefined }}
      style={({ pressed }) => [style, pressed && !disabled ? { transform: [{ scale: 0.96 }] } : null]}
    >
      {children}
    </Pressable>
  );
}

const Mono = ({ children, color = MUTED, size = 10.5 }: { children: React.ReactNode; color?: string; size?: number }) => (
  <Text style={{ fontFamily: F.monoBold, fontSize: size, letterSpacing: 0.6, color }}>{children}</Text>
);

/** caselle del codice con il campo invisibile sopra (si scrive, si incolla) */
function CodeBoxes({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const st = useSt();
  const raw = value.replace('-', '');
  const cells = Array.from({ length: 7 }, (_, i) => raw[i] ?? '');
  const box = (ch: string, i: number) => (
    <View key={i} style={[st.cell, { borderColor: ch ? SCAN : i === raw.length ? 'rgba(127,227,255,0.55)' : 'rgba(127,227,255,0.18)' }]}>
      <Text style={st.cellT}>{ch}</Text>
    </View>
  );
  return (
    <View>
      <View style={st.cells} pointerEvents="none">
        {cells.slice(0, 3).map(box)}
        <Text style={st.dash}>-</Text>
        {cells.slice(3).map((ch, i) => box(ch, i + 3))}
      </View>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(tidyCode(v))}
        onSubmitEditing={onSubmit}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={8}
        accessibilityLabel="Codice della lobby"
        style={st.hidden}
      />
    </View>
  );
}

/** tessere degli allenatori da portare (con i colori della loro tessera) */
function BringPick({ value, onPick }: { value: string | null; onPick: (id: string) => void }) {
  const { list } = useTrainer();
  const sheets = useMySheets();
  const c = useColors();
  const st = useSt();
  return (
    <View style={st.grid}>
      {list.map((t) => {
        const L = lookOf(t);
        const on = t.id === value;
        const g = GRADS[L.grad] ?? GRADS[0];
        const cols: [string, string] = L.bgMode === 'custom' ? [L.c1, L.c2] : L.bgMode === 'solid' ? [L.c1, L.c1] : [g[1], g[2]];
        const ink = lookInk(L);
        const n = sheets.filter((s) => s.owner === t.id && s.team).length;
        return (
          <Press key={t.id} onPress={() => onPick(t.id)} role="radio" selected={on} label={'Porta ' + (t.name || 'Senza nome')} style={[st.tile, { borderWidth: on ? 3 : 0, borderColor: c.ink }]}>
            <LinearGradient colors={cols} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={{ position: 'relative' }}>
              <Text style={{ fontFamily: FONTS[L.font]?.[1] ?? F.display, fontSize: 20, color: ink }} numberOfLines={1}>
                {t.name || 'Senza nome'}
              </Text>
              <Text style={{ fontFamily: F.bodySemi, fontSize: 11.5, color: ink, opacity: 0.85 }} numberOfLines={1}>
                {RANKS[t.rank]} · {n === 1 ? '1 Pokémon' : n + ' Pokémon'}
              </Text>
            </View>
            {on ? (
              <View style={st.tick}>
                <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M5 12l5 5 9-10" />
                </Svg>
              </View>
            ) : null}
          </Press>
        );
      })}
    </View>
  );
}

/** lobby chiusa (bozza X4): Roto col lucchetto, richiesta d'ingresso, altro codice */
function Locked({ code, peek, onAsk, busy, onOther }: { code: string; peek: LobbyPeek; onAsk: () => void; busy: boolean; onOther: () => void }) {
  const st = useSt();
  const c = useColors();
  const ov = useOverlay();
  const sent = peek.request === 'pending';
  return (
    <View style={{ gap: 14 }}>
      <FadeIn dy={8}>
        <View style={st.lockArt}>
          <Roto size={120} mood="sleep" />
          <View style={st.lockBadge}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
            </Svg>
          </View>
        </View>
      </FadeIn>
      <FadeIn dy={8} delay={60}>
        <Text style={st.bigH}>Lobby chiusa</Text>
        <Text style={st.bigP}>
          La lobby <Text style={{ fontFamily: F.monoBold, color: INK }}>{code}</Text> esiste, ma il Master non accetta nuovi ingressi in questo momento.
        </Text>
      </FadeIn>
      {sent ? (
        <FadeIn dy={8}>
          <View style={st.wait}>
            <PulseDot color="#F2C81E" />
            <Text style={st.waitT}>Richiesta inviata{peek.master ? ' a ' + peek.master : ''}. Ti avviso quando risponde.</Text>
          </View>
        </FadeIn>
      ) : null}
      <Press
        onPress={() => (sent ? ov.toast('Hai già chiesto: aspetta la risposta.') : onAsk())}
        disabled={busy}
        style={[st.bigBtn, { backgroundColor: sent || busy ? '#93A7B2' : c.deep }]}
        label={sent ? 'Richiesta in attesa' : 'Chiedi di entrare'}
      >
        <Text style={st.bigBtnT}>{sent ? 'Richiesta in attesa…' : busy ? 'Attendi…' : peek.request === 'declined' ? 'Chiedi di nuovo' : 'Chiedi di entrare'}</Text>
      </Press>
      <Press onPress={onOther} style={[st.bigBtn, st.outBtn]}>
        <Text style={[st.bigBtnT, { color: c.ink }]}>Usa un altro codice</Text>
      </Press>
    </View>
  );
}

/** «Entra con un codice»: anteprima, allenatore da portare, entra o chiedi */
export function JoinPanel({ onDone, initial = '' }: { onDone?: (l: { id: string; name: string }) => void; initial?: string }) {
  const st = useSt();
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const nav = useNav();
  const { t } = useTrainer();
  const [code, setCode] = useState(tidyCode(initial));
  const [who, setWho] = useState<string | null>(t.id);
  const [peek, setPeek] = useState<LobbyPeek | null>(null);
  // 'no' = codice sbagliato; 'old' = il database non ha l'anteprima (si entra alla vecchia maniera)
  const [state, setState] = useState<'' | 'cerca' | 'no' | 'old'>('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ok = fullCode(code);
  const seq = useRef(0);

  const look = (k: string) => {
    const my = ++seq.current;
    setState('cerca');
    setErr('');
    cloud.peekLobby(k).then(
      (p) => {
        if (my !== seq.current) return;
        setPeek(p);
        setState('');
      },
      (e) => {
        if (my !== seq.current) return;
        setPeek(null);
        setState(/codice.*non valido/i.test(msg(e)) ? 'no' : /peek_lobby|function|404/i.test(msg(e)) ? 'old' : '');
        if (!/codice.*non valido|peek_lobby|function|404/i.test(msg(e))) setErr(msg(e));
      },
    );
  };
  useEffect(() => {
    setPeek(null);
    setErr('');
    if (!ok) {
      seq.current++;
      setState('');
      return;
    }
    const tm = setTimeout(() => look(code), 300);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const reset = () => {
    setCode('');
    setPeek(null);
    setState('');
  };
  const enter = async () => {
    if (!ok || !who || busy) return;
    setBusy(true);
    setErr('');
    try {
      const name = await cloud.joinLobby(code, who);
      ov.toast('Sei entrato in «' + name + '»');
      const l = cloud.lobbies.find((x) => x.name === name);
      reset();
      onDone?.({ id: peek?.id ?? l?.id ?? '', name });
    } catch (e) {
      // le regole sono cambiate nel frattempo: si rilegge l'anteprima
      if (/lobby chiusa|approvazione|lobby è piena/i.test(msg(e))) look(code);
      else setErr(msg(e));
    } finally {
      setBusy(false);
    }
  };
  const ask = async () => {
    if (!ok || !who || busy) return;
    setBusy(true);
    setErr('');
    try {
      const p = await cloud.requestJoin(code, who);
      setPeek(p);
      if (p.member) {
        ov.toast('Sei entrato in «' + p.name + '»');
        reset();
        onDone?.({ id: p.id, name: p.name });
      } else ov.toast('Richiesta inviata' + (p.master ? ' a ' + p.master : ''));
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  };
  const paste = async () => {
    const v = tidyCode(await pasteText());
    if (v) setCode(v);
    else ov.toast('Negli appunti non c’è un codice');
  };

  const full = !!peek && !peek.member && peek.players >= peek.max_players;
  const bringName = useTrainerName(who);
  const head = (
    <View>
      <Mono>CODICE DEL MASTER</Mono>
      <Text style={st.h2}>Entra con un codice</Text>
    </View>
  );

  if (peek && !peek.member && peek.locked)
    return (
      <View style={[st.card, { gap: 12 }]}>
        <Locked code={code} peek={peek} busy={busy} onAsk={ask} onOther={reset} />
        {err ? <Text style={st.err}>{err}</Text> : null}
      </View>
    );

  return (
    <View style={[st.card, { gap: 12 }]}>
      {head}
      <CodeBoxes value={code} onChange={setCode} onSubmit={() => (peek && !peek.require_approval ? enter() : undefined)} />
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Press onPress={paste} style={st.softBtn} label="Incolla il codice">
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M9 4h6v3H9z M8 5.5H6v15h12v-15h-2" />
          </Svg>
          <Text style={st.softBtnT}>Incolla</Text>
        </Press>
        {code ? (
          <Press onPress={reset} style={st.softBtn} label="Cancella il codice">
            <Text style={st.softBtnT}>Cancella</Text>
          </Press>
        ) : null}
      </View>
      {state === 'cerca' ? <Text style={st.hint}>Cerco la lobby…</Text> : null}
      {!code ? <Text style={st.hint}>Sono tre lettere e quattro cifre: te le dà il Master.</Text> : null}
      {state === 'no' ? (
        <FadeIn dy={8}>
          <Text style={[st.hint, { color: '#9E1F2D' }]}>Bzz… nessuna lobby con questo codice. Controlla le lettere o chiedi al Master un codice nuovo.</Text>
        </FadeIn>
      ) : null}
      {peek && peek.member ? (
        <FadeIn dy={8}>
          <View style={{ gap: 10 }}>
            <View style={st.found}>
              <PulseDot color={GREEN} size={10} />
              <Text style={st.foundT}>
                <Text style={{ fontFamily: F.bodyBold }}>{peek.name}</Text> · ci sei già
              </Text>
            </View>
            <Press
              onPress={() => (reset(), nav.push({ name: cloud.lobbies.find((l) => l.id === peek.id)?.role === 'gm' ? 'lobby' : 'plobby', id: peek.id }))}
              style={[st.bigBtn, { backgroundColor: c.deep }]}
            >
              <Text style={st.bigBtnT}>Apri la lobby</Text>
            </Press>
          </View>
        </FadeIn>
      ) : null}
      {peek && !peek.member && full ? (
        <FadeIn dy={8}>
          <View style={[st.found, { backgroundColor: '#FDE5E1' }]}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: RED }} />
            <Text style={st.foundT}>
              <Text style={{ fontFamily: F.bodyBold }}>{peek.name}</Text> è piena: {peek.players} giocatori su {peek.max_players}. Chiedi al Master di aggiungere un posto.
            </Text>
          </View>
        </FadeIn>
      ) : null}
      {(peek && !peek.member && !full) || state === 'old' ? (
        <FadeIn dy={8}>
          <View style={{ gap: 10 }}>
            {peek ? (
              <View style={st.found}>
                <PulseDot color={GREEN} size={10} />
                <Text style={st.foundT}>
                  <Text style={{ fontFamily: F.bodyBold }}>{peek.name}</Text>
                  {peek.master ? ' · Master ' + peek.master : ''} · {peek.players === 1 ? '1 giocatore' : peek.players + ' giocatori'}
                </Text>
              </View>
            ) : null}
            <Mono>QUALE ALLENATORE PORTI?</Mono>
            <BringPick value={who} onPick={setWho} />
            {peek?.require_approval ? (
              <>
                {peek.request === 'pending' ? (
                  <View style={st.wait}>
                    <PulseDot color="#F2C81E" />
                    <Text style={st.waitT}>Richiesta inviata{peek.master ? ' a ' + peek.master : ''}. Ti avviso quando risponde.</Text>
                  </View>
                ) : (
                  <Text style={st.hint}>Il Master approva chi entra: gli arriva la tua richiesta.</Text>
                )}
                <Press
                  onPress={() => (peek.request === 'pending' ? ov.toast('Hai già chiesto: aspetta la risposta.') : ask())}
                  disabled={busy || !who}
                  style={[st.bigBtn, { backgroundColor: peek.request === 'pending' || busy ? '#93A7B2' : c.deep }]}
                >
                  <Text style={st.bigBtnT}>{peek.request === 'pending' ? 'Richiesta in attesa…' : busy ? 'Attendi…' : 'Chiedi di entrare con ' + bringName}</Text>
                </Press>
              </>
            ) : (
              <Press onPress={enter} disabled={busy || !who} style={[st.bigBtn, { backgroundColor: RED, boxShadow: '0 8px 18px rgba(216,64,43,0.3)' }]} label={'Entra con ' + bringName}>
                <Text style={st.bigBtnT}>{busy ? 'Attendi…' : 'Entra con ' + bringName}</Text>
              </Press>
            )}
          </View>
        </FadeIn>
      ) : null}
      {err ? <Text style={st.err}>{err}</Text> : null}
    </View>
  );
}

function useTrainerName(id: string | null) {
  const { list } = useTrainer();
  return list.find((x) => x.id === id)?.name || 'Senza nome';
}

const MAXP = [2, 3, 4, 5, 6, 8];

/** «Crea una lobby» (per il Master): nome, posti, approvazione, poi il codice */
export function CreatePanel({ onOpen }: { onOpen: (l: Lobby) => void }) {
  const st = useSt();
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const [name, setName] = useState('');
  const [maxp, setMaxp] = useState(6);
  const [approve, setApprove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Lobby | null>(null);
  const [err, setErr] = useState('');
  const knob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(knob, { toValue: approve ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [approve, knob]);
  const go = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      const l = await cloud.createLobby(name, { max_players: maxp, require_approval: approve });
      setMade(l);
      setName('');
    } catch (e) {
      setErr(msg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[st.card, { gap: 12 }]}>
      <View>
        <Mono>PER IL MASTER</Mono>
        <Text style={st.h2}>Crea una lobby</Text>
      </View>
      <View style={{ gap: 4 }}>
        <Mono size={10}>NOME DELLA CAMPAGNA</Mono>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Es. Notte a Smeraldopoli"
          placeholderTextColor="#93A7B2"
          maxLength={40}
          onSubmitEditing={go}
          style={st.input}
          accessibilityLabel="Nome della campagna"
        />
      </View>
      <Mono size={10}>QUANTI GIOCATORI AL MASSIMO</Mono>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {MAXP.map((n) => (
          <Press key={n} onPress={() => setMaxp(n)} role="radio" selected={maxp === n} style={[st.num, { backgroundColor: maxp === n ? c.ink : c.soft }]}>
            <Text style={[st.numT, { color: maxp === n ? c.bg : c.ink }]}>{n}</Text>
          </Press>
        ))}
      </View>
      <Press onPress={() => setApprove((v) => !v)} role="switch" selected={approve} style={st.switchRow} label="Approva tu chi entra">
        <View style={[st.sw, { backgroundColor: approve ? GREEN : '#C8D6DD' }]}>
          <Animated.View style={[st.swK, { transform: [{ translateX: knob.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] }]} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.bodySemi, fontSize: 13.5, color: c.ink }}>Approva tu chi entra</Text>
          <Text style={{ fontFamily: F.body, fontSize: 12, color: c.muted }}>Senza il tuo sì, il codice da solo non basta.</Text>
        </View>
      </Press>
      <Press onPress={go} disabled={!name.trim() || busy} style={[st.bigBtn, { backgroundColor: name.trim() && !busy ? c.deep : '#93A7B2' }]}>
        <Text style={st.bigBtnT}>{busy ? 'Attendi…' : 'Crea e genera il codice'}</Text>
      </Press>
      {made ? (
        <FadeIn dy={10}>
          <View style={[st.made, { backgroundColor: c.deep }]}>
            <View style={{ flex: 1 }}>
              <Mono color="#7FB6C9" size={10}>
                CODICE · {made.name.toUpperCase()}
              </Mono>
              <Text style={st.madeCode} selectable>
                {made.code}
              </Text>
            </View>
            <Press onPress={async () => ov.toast((await copyText(made.code)) ? 'Codice copiato' : 'Tieni premuto il codice per copiarlo')} style={st.madeBtn} label="Copia il codice">
              <Text style={st.madeBtnT}>Copia</Text>
            </Press>
            <Press onPress={() => onOpen(made)} style={[st.madeBtn, { backgroundColor: SCAN }]}>
              <Text style={st.madeBtnT}>Apri il pannello ›</Text>
            </Press>
          </View>
        </FadeIn>
      ) : null}
      {err ? <Text style={st.err}>{err}</Text> : null}
    </View>
  );
}

/** icona della lobby nell'elenco */
function LobbyIcon({ gm, wait }: { gm?: boolean; wait?: 'pending' | 'declined' }) {
  const st = useSt();
  const bg = wait === 'declined' ? '#E9B4AB' : wait ? '#93A7B2' : gm ? '#FFB800' : GREEN;
  const d =
    wait === 'declined'
      ? 'M7 7l10 10 M17 7L7 17'
      : wait
        ? 'M7 4h10 M7 20h10 M8 4c0 5 8 5 8 8s-8 3-8 8 M16 4c0 5-8 5-8 8'
        : gm
          ? 'M4 18h16 M5 18l-1-10 5 4 3-7 3 7 5-4-1 10'
          : 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8 M4 21c0-4 4-6 8-6s8 2 8 6';
  return (
    <View style={[st.icon, { backgroundColor: bg }]}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={gm && !wait ? INK : '#FFFFFF'} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={d} />
      </Svg>
    </View>
  );
}

/** le tue lobby e le richieste d'ingresso in attesa */
export function LobbyList() {
  const st = useSt();
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const { list } = useTrainer();
  const [, pickGm] = useMasterLobby();
  const [, pickPl] = usePlayerLobby();
  const rows = cloud.lobbies;
  const reqs = cloud.myRequests;
  if (!rows.length && !reqs.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.h2}>Le tue lobby</Text>
      {rows.map((l, i) => {
        const gm = l.role === 'gm';
        const players = l.members.filter((m) => m.role !== 'gm').length;
        const mine = list.filter((t) => t.lobby === l.id);
        const master = l.members.find((m) => m.role === 'gm')?.name || '—';
        const sub = gm
          ? 'Sei il Master · ' + (players === 1 ? '1 giocatore' : players + ' giocatori') + ' · codice ' + l.code
          : (mine.length ? mine.map((t) => t.name || 'Senza nome').join(', ') + ' (in gioco)' : 'Nessun allenatore') + ' · Master: ' + master;
        return (
          <FadeIn key={l.id} dy={10} delay={i * 40}>
            <Press
              onPress={() => {
                // aprendola diventa anche la lobby attiva (Plancia del Master, Incontri del giocatore)
                (gm ? pickGm : pickPl)(l.id);
                nav.push({ name: gm ? 'lobby' : 'plobby', id: l.id });
              }}
              style={st.row}
              label={'Apri ' + l.name}
            >
              <LobbyIcon gm={gm} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.rowT} numberOfLines={1}>
                  {l.name}
                </Text>
                <Text style={st.rowS} numberOfLines={2}>
                  {sub}
                </Text>
              </View>
              {gm ? (
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <View style={[st.badge, { backgroundColor: c.deep }]}>
                    <Text style={st.badgeT}>MASTER</Text>
                  </View>
                  {l.requests.length ? (
                    <View style={[st.badge, { backgroundColor: RED }]}>
                      <Text style={st.badgeT}>{l.requests.length === 1 ? '1 RICHIESTA' : l.requests.length + ' RICHIESTE'}</Text>
                    </View>
                  ) : null}
                </View>
              ) : cloud.live ? (
                <PulseDot color={GREEN} />
              ) : (
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: '#93A7B2' }} />
              )}
            </Press>
          </FadeIn>
        );
      })}
      <RequestRows />
    </View>
  );
}

/** le mie richieste d'ingresso: in attesa (si possono annullare) o rifiutate (si tolgono) */
export function RequestRows() {
  const st = useSt();
  const cloud = useCloud();
  const ov = useOverlay();
  const reqs = cloud.myRequests;
  return (
    <>
      {reqs.map((r) => (
        <FadeIn key={'r' + r.lobby} dy={10}>
          <View style={st.row}>
            <LobbyIcon wait={r.status === 'declined' ? 'declined' : 'pending'} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.rowT} numberOfLines={1}>
                {r.name}
              </Text>
              <Text style={st.rowS} numberOfLines={2}>
                {r.status === 'declined' ? 'Il Master non ti ha fatto entrare' : 'Richiesta inviata' + (r.master ? ' a ' + r.master : '') + ' · in attesa'}
              </Text>
            </View>
            <Press
              onPress={() =>
                cloud.dropRequest(r.lobby).then(
                  () => ov.toast(r.status === 'declined' ? 'Tolta' : 'Richiesta annullata'),
                  (e) => ov.toast(msg(e)),
                )
              }
              style={st.smallBtn}
              label={r.status === 'declined' ? 'Togli dalla lista' : 'Annulla la richiesta'}
            >
              <Text style={st.smallBtnT}>{r.status === 'declined' ? 'Togli' : 'Annulla'}</Text>
            </Press>
          </View>
        </FadeIn>
      ))}
    </>
  );
}

/** Lobby · ingresso: elenco, poi Entra / Crea */
export function LobbyHome() {
  const st = useSt();
  const c = useColors();
  const cloud = useCloud();
  const nav = useNav();
  const [mode, setMode] = useState<'join' | 'create'>('join');
  useEffect(() => {
    cloud.refreshRequests().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const modes = useMemo(
    () =>
      [
        ['join', 'Entra'],
        ['create', 'Crea'],
      ] as const,
    [],
  );
  if (!cloud.lobbyReady)
    return (
      <View style={st.card}>
        <Text style={st.h2}>Lobby non ancora attive</Text>
        <Text style={st.hint}>Sul database mancano le funzioni delle lobby: va eseguito database.sql su Supabase.</Text>
      </View>
    );
  return (
    <View style={{ gap: 12 }}>
      <LobbyList />
      <View style={st.tabs} accessibilityRole="tablist">
        {modes.map(([k, n]) => (
          <Press key={k} onPress={() => setMode(k)} role="tab" selected={mode === k} style={[st.tab, mode === k ? { backgroundColor: c.ink } : null]}>
            <Text style={[st.tabT, { color: mode === k ? c.bg : c.ink }]}>{n}</Text>
          </Press>
        ))}
      </View>
      <FadeIn key={mode} dy={10}>
        {mode === 'join' ? <JoinPanel onDone={(l) => l.id && nav.push({ name: 'plobby', id: l.id })} /> : <CreatePanel onOpen={(l) => nav.push({ name: 'lobby', id: l.id })} />}
      </FadeIn>
    </View>
  );
}

const mk = (c: Colors) =>
  StyleSheet.create({
    card: { backgroundColor: c.surface, borderRadius: 24, padding: 14 },
    h2: { fontFamily: F.display, fontSize: 19, color: c.ink, marginTop: 2 },
    hint: { fontFamily: F.body, fontSize: 13, lineHeight: 18, color: c.muted },
    err: { fontFamily: F.bodySemi, fontSize: 13.5, color: '#9E1F2D' },
    cells: { flexDirection: 'row', gap: 5, alignItems: 'center' },
    cell: { flex: 1, height: 56, borderRadius: 14, backgroundColor: INK, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    cellT: { fontFamily: F.monoBold, fontSize: 24, color: '#BFF0FF', textShadowColor: 'rgba(127,227,255,0.7)', textShadowRadius: 10 },
    dash: { fontFamily: F.monoBold, fontSize: 22, color: c.muted, marginHorizontal: 1 },
    hidden: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: 0, fontSize: 16, color: 'transparent' },
    softBtn: { flex: 1, height: 40, borderRadius: 20, backgroundColor: c.soft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    softBtnT: { fontFamily: F.bodyBold, fontSize: 13, color: c.ink },
    found: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, backgroundColor: '#DFF5E8' },
    foundT: { flex: 1, fontFamily: F.body, fontSize: 13.5, color: '#13202A', lineHeight: 18 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: { width: '48.6%', flexGrow: 1, height: 82, borderRadius: 20, overflow: 'hidden', paddingVertical: 10, paddingHorizontal: 12, justifyContent: 'flex-end' },
    tick: { position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
    bigBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    bigBtnT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
    outBtn: { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.ink },
    wait: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#FFF4D6' },
    waitT: { flex: 1, fontFamily: F.body, fontSize: 13.5, color: INK, lineHeight: 18 },
    lockArt: { alignSelf: 'center', width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
    lockBadge: {
      position: 'absolute',
      right: 6,
      bottom: 16,
      width: 46,
      height: 46,
      borderRadius: 14,
      backgroundColor: INK,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 4,
      borderColor: c.surface,
    },
    bigH: { fontFamily: F.display, fontSize: 27, color: c.ink, textAlign: 'center' },
    bigP: { fontFamily: F.body, fontSize: 14.5, color: c.muted, lineHeight: 21, textAlign: 'center', marginTop: 6, maxWidth: 310, alignSelf: 'center' },
    input: { height: 48, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.soft, fontFamily: F.body, fontSize: 15, color: c.ink },
    num: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    numT: { fontFamily: F.bodyBold, fontSize: 14 },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    sw: { width: 46, height: 28, borderRadius: 14, padding: 3 },
    swK: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
    made: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 18, backgroundColor: INK, flexWrap: 'wrap' },
    madeCode: { fontFamily: F.monoBold, fontSize: 24, color: '#BFF0FF', letterSpacing: 3 },
    madeBtn: { height: 36, borderRadius: 18, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
    madeBtnT: { fontFamily: F.bodyBold, fontSize: 13, color: '#FFFFFF' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22, backgroundColor: c.surface },
    rowT: { fontFamily: F.bodyBold, fontSize: 15, color: c.ink },
    rowS: { fontFamily: F.body, fontSize: 12, color: c.muted, marginTop: 1 },
    icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    badge: { height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
    badgeT: { fontFamily: F.monoBold, fontSize: 10, color: '#FFFFFF' },
    smallBtn: { height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' },
    smallBtnT: { fontFamily: F.bodyBold, fontSize: 12.5, color: c.ink },
    tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22, backgroundColor: c.surface },
    tab: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    tabT: { fontFamily: F.bodyBold, fontSize: 14 },
  });
/** stili con i colori del tema (chiaro o scuro) */
function useSt() {
  const c = useColors();
  return useMemo(() => mk(c), [c]);
}

/** testata delle pagine della lobby: capsula «Lobby · MASTER/GIOCATORE» con il tasto per tornare indietro */
export function LobbyCap({ sub }: { sub: string }) {
  const c = useColors();
  const nav = useNav();
  return (
    <Capsule
      title="Lobby"
      sub={sub}
      led={sub === 'MASTER' ? '#FFB800' : '#3FD483'}
      left={
        <Pressable
          onPress={() => nav.pop()}
          style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}
          accessibilityRole="button"
          accessibilityLabel="Indietro"
        >
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M15 6l-6 6 6 6" />
          </Svg>
        </Pressable>
      }
    />
  );
}

/** dentro la lobby da giocatore: «Vuoi fare il Master?» crea una lobby tua (resti anche giocatore qui) o passa al ruolo di Master */
export function BecomeMaster({ compact }: { compact?: boolean }) {
  const c = useColors();
  const nav = useNav();
  const role = useRole();
  const pcMode = useContext(SlashCtx) != null;
  const [open, setOpen] = useState(false);
  const onOpen = (l: Lobby) => {
    setOpen(false);
    role.setMaster(true);
    // sul telefono apri subito la lobby nuova; sul PC il binario passa da solo alle pagine del Master
    if (!pcMode) nav.push({ name: 'lobby', id: l.id });
  };
  return (
    <View style={[bm.card, { backgroundColor: c.surface, borderColor: c.line }, compact && { padding: 14 }]}>
      <Text style={[bm.h, { color: c.ink }]}>Vuoi fare il Master?</Text>
      <Text style={[bm.p, { color: c.muted }]}>
        {role.canMaster
          ? 'Hai già una lobby tua: passa al ruolo di Master per guidarla. Torni giocatore quando vuoi dal selettore Master / Giocatore.'
          : 'Crea una lobby tua per guidare un altro gruppo. Resti anche giocatore qui e passi da un ruolo all’altro dal selettore Master / Giocatore.'}
      </Text>
      <Pressable
        onPress={() => (role.canMaster ? role.setMaster(true) : setOpen(true))}
        style={(ps) => [bm.btn, { backgroundColor: c.ink, opacity: (ps as { hovered?: boolean }).hovered ? 0.88 : 1 }]}
        accessibilityRole="button"
      >
        <Text style={[bm.btnT, { color: c.bg }]}>{role.canMaster ? 'Passa a Master' : 'Crea una lobby'}</Text>
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Crea una lobby">
        <View style={{ paddingHorizontal: 16, paddingBottom: 20 }}>
          <CreatePanel onOpen={onOpen} />
        </View>
      </BottomSheet>
    </View>
  );
}
const bm = StyleSheet.create({
  card: { borderRadius: 20, padding: 18, gap: 8, borderWidth: 1 },
  h: { fontFamily: F.display, fontSize: 18 },
  p: { fontFamily: F.body, fontSize: 13, lineHeight: 19 },
  btn: { height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  btnT: { fontFamily: F.bodyBold, fontSize: 14 },
});
