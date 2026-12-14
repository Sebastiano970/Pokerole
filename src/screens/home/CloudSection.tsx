// Menu ⋮: riga dell'account cloud, accesso / nuovo account, password dimenticata e cambio password
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCloud, useSettings } from '../../state/store';
import type { CloudStatus } from '../../state/cloud';
import { nicknameProblem, passwordProblem } from '../../core/cloud';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { LinearGradient } from 'expo-linear-gradient';
import { Btn, Field, Input, Muted, Segmented, RankBall } from '../../ui/kit';
import { F } from '../../ui/theme';
import { isNick } from '../../core/cloud';

const hhmm = (t: number) => {
  const d = new Date(t);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
export function statusText(s: CloudStatus, last: number | null, error: string, live: boolean) {
  if (s === 'sync') return 'Sincronizzazione in corso…';
  if (s === 'ok' && live) return 'Sincronizzato in tempo reale' + (last ? ' · ultimo salvataggio alle ' + hhmm(last) : '');
  if (s === 'offline') return 'Senza rete: le modifiche partono quando torna la connessione';
  if (s === 'outdated') return 'App da aggiornare: il cloud aspetta la versione nuova, intanto tutto resta qui';
  if (s === 'maintenance') return 'Server in manutenzione: le modifiche restano qui e partono dopo';
  if (s === 'error') return 'Problema: ' + error;
  return last ? 'Schede salvate nel cloud · ultimo controllo alle ' + hhmm(last) : 'Collegato';
}
const emailOk = (e: string) => /^\S+@\S+\.\S+$/.test(e.trim());

/** riga nel menu: accedi, oppure stato della sincronizzazione e gestione dell'account */

/** finestra di accesso / nuovo account / password dimenticata */
export function CloudLogin({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const cloud = useCloud();
  const ov = useOverlay();
  const { c } = useSettings();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const weak = mode === 'up' ? (name && nicknameProblem(name)) || (pass ? passwordProblem(pass) : '') : '';
  const ok = (emailOk(email) || (mode === 'in' && isNick(email))) && (mode === 'forgot' || (mode === 'in' ? pass.length > 0 : !passwordProblem(pass) && !nicknameProblem(name)));

  const go = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setErr('');
    try {
      if (mode === 'forgot') {
        await cloud.forgot(email);
        setSent(true);
        return;
      }
      if (mode === 'in') await cloud.signIn(email, pass);
      else await cloud.signUp(email, pass, name);
      setPass('');
      onClose();
      ov.toast(mode === 'in' ? 'Accesso fatto: sincronizzo le schede' : 'Account creato: le schede vanno nel cloud');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const switchTo = (m: 'in' | 'up' | 'forgot') => {
    setMode(m);
    setErr('');
    setSent(false);
  };

  const title = mode === 'in' ? 'Accedi' : mode === 'up' ? 'Crea account' : 'Password dimenticata';
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <LinearGradient colors={['#FFB3D1', '#C4A4F7', '#8CC4FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.banner}>
        <RankBall rank="Rookie" size={40} />
        <View style={{ flex: 1 }}>
          <Text style={st.bannerT}>Tallgrass</Text>
          <Text style={st.bannerS}>Con un account le schede sono su tutti i tuoi dispositivi e puoi entrare nelle lobby.</Text>
        </View>
      </LinearGradient>
      {mode === 'forgot' ? (
        <Muted>Scrivi l'email del tuo account: ti mandiamo un link per scegliere una nuova password. Il link si apre nel sito.</Muted>
      ) : (
        <Segmented
          items={[
            ['in', 'Ho già un account'],
            ['up', 'Nuovo account'],
          ]}
          value={mode}
          onChange={switchTo}
        />
      )}
      <View style={{ gap: 10, marginTop: 14 }}>
        {mode === 'up' ? (
          <Field label="Nickname (lo vedono il Master e gli altri giocatori)">
            <Input value={name} onChangeText={setName} placeholder="Es. Seba_99" autoCapitalize="none" autoComplete="username" maxLength={20} onSubmitEditing={go} />
          </Field>
        ) : null}
        <Field label={mode === 'in' ? 'Email o nickname' : 'Email'}>
          <Input value={email} onChangeText={setEmail} placeholder={mode === 'in' ? 'nome@esempio.it o nickname' : 'nome@esempio.it'} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={go} />
        </Field>
        {mode !== 'forgot' ? (
          <Field label="Password">
            <Input
              value={pass}
              onChangeText={setPass}
              placeholder={mode === 'up' ? 'Almeno 8 caratteri, con lettere e numeri' : 'La tua password'}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
              onSubmitEditing={go}
            />
          </Field>
        ) : null}
      </View>
      {weak ? <Text style={[st.hint, { color: c.muted }]}>{weak}</Text> : null}
      {err ? <Text style={st.err}>{err}</Text> : null}
      {sent ? (
        <Text style={[st.okT, { color: c.ink }]}>Fatto: se l'email è registrata, tra poco ti arriva il link (guarda anche nello spam). Il link vale una sola volta.</Text>
      ) : (
        <Btn
          kind="primary"
          label={busy ? 'Attendi…' : mode === 'in' ? 'Accedi' : mode === 'up' ? 'Crea account' : 'Mandami il link'}
          disabled={!ok || busy}
          onPress={go}
          style={{ marginTop: 14 }}
        />
      )}
      {mode === 'in' ? (
        <Pressable onPress={() => switchTo('forgot')} hitSlop={8} style={st.link} accessibilityRole="button">
          <Text style={[st.linkT, { color: c.ink }]}>Password dimenticata?</Text>
        </Pressable>
      ) : mode === 'forgot' ? (
        <Pressable onPress={() => switchTo('in')} hitSlop={8} style={st.link} accessibilityRole="button">
          <Text style={[st.linkT, { color: c.ink }]}>Torna all'accesso</Text>
        </Pressable>
      ) : null}
      {mode !== 'forgot' ? (
        <Muted style={{ marginTop: 10 }}>
          Le schede che hai già su questo dispositivo vengono unite a quelle del tuo account. L'app continua a funzionare anche senza rete.
        </Muted>
      ) : null}
    </BottomSheet>
  );
}

/** scelta della nuova password: dal menu (Cambia password) o arrivando dal link dell'email */
export function NewPassword({ visible, onClose, fromLink }: { visible: boolean; onClose: () => void; fromLink?: boolean }) {
  const cloud = useCloud();
  const ov = useOverlay();
  const { c } = useSettings();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!visible) {
      setA('');
      setB('');
      setErr('');
    }
  }, [visible]);
  const prob = a ? passwordProblem(a) : '';
  const same = b.length > 0 && a !== b ? 'Le due password non coincidono' : '';
  const ok = a.length > 0 && !prob && a === b;
  const go = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setErr('');
    try {
      await cloud.changePassword(a);
      onClose();
      ov.toast('Password cambiata');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={fromLink ? 'Scegli una nuova password' : 'Cambia password'}>
      {fromLink ? <Muted style={{ marginBottom: 10 }}>Sei entrato con il link dell'email. Scegli la nuova password per il tuo account.</Muted> : null}
      <View style={{ gap: 10 }}>
        <Field label="Nuova password">
          <Input value={a} onChangeText={setA} placeholder="Almeno 8 caratteri, con lettere e numeri" secureTextEntry autoCapitalize="none" autoComplete="new-password" onSubmitEditing={go} />
        </Field>
        <Field label="Ripeti la nuova password">
          <Input value={b} onChangeText={setB} placeholder="La stessa di sopra" secureTextEntry autoCapitalize="none" autoComplete="new-password" onSubmitEditing={go} />
        </Field>
      </View>
      {prob || same ? <Text style={[st.hint, { color: c.muted }]}>{prob || same}</Text> : null}
      {err ? <Text style={st.err}>{err}</Text> : null}
      <Btn kind="primary" label={busy ? 'Attendi…' : 'Salva la nuova password'} disabled={!ok || busy} onPress={go} style={{ marginTop: 14 }} />
    </BottomSheet>
  );
}

/** scelta del nickname: obbligatoria per chi non l'ha ancora (account vecchi), poi si cambia dal menu */
export function NickSheet({ visible, onClose, first }: { visible: boolean; onClose: () => void; first?: boolean }) {
  const cloud = useCloud();
  const ov = useOverlay();
  const { c } = useSettings();
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (visible) {
      setV(cloud.nickname || '');
      setErr('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const prob = v ? nicknameProblem(v) : '';
  const same = !!cloud.nickname && v.trim() === cloud.nickname;
  const ok = !!v.trim() && !prob && !same;
  const go = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setErr('');
    try {
      await cloud.setNickname(v);
      onClose();
      ov.toast('Il tuo nickname ora è ' + v.trim());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={first ? 'Scegli il tuo nickname' : 'Cambia nickname'}>
      <Muted style={{ marginBottom: 12 }}>
        {first
          ? 'È il nome con cui ti vedono il Master e gli altri giocatori nelle lobby. Deve essere unico; potrai cambiarlo quando vuoi dal menu.'
          : 'Il nuovo nickname compare subito nelle lobby. Deve essere unico.'}
      </Muted>
      <Field label="Nickname">
        <Input value={v} onChangeText={setV} placeholder="Es. Seba_99" autoCapitalize="none" autoComplete="username" maxLength={20} onSubmitEditing={go} />
      </Field>
      {prob ? <Text style={[st.hint, { color: c.muted }]}>{prob}</Text> : <Text style={[st.hint, { color: c.muted }]}>Da 3 a 20 caratteri: lettere, numeri, _ . -</Text>}
      {err ? <Text style={st.err}>{err}</Text> : null}
      <Btn kind="primary" label={busy ? 'Attendi…' : 'Salva il nickname'} disabled={!ok || busy} onPress={go} style={{ marginTop: 14 }} />
      {first ? (
        <Pressable onPress={onClose} hitSlop={8} style={st.link} accessibilityRole="button">
          <Text style={[st.linkT, { color: c.muted }]}>Più tardi</Text>
        </Pressable>
      ) : null}
    </BottomSheet>
  );
}

/** sempre montato: apre la nuova password quando si arriva dal link, e mostra gli avvisi del cloud */
export function CloudPrompts() {
  const cloud = useCloud();
  const ov = useOverlay();
  const { notice, clearNotice } = cloud;
  useEffect(() => {
    if (!notice) return;
    ov.toast(notice);
    clearNotice();
  }, [notice, clearNotice, ov]);
  // chi non ha ancora un nickname lo sceglie (una volta per avvio, se preme "Più tardi")
  const [later, setLater] = useState(false);
  const needNick = !!cloud.user && cloud.nickname === null && !later && !cloud.recovery;
  return (
    <>
      <NewPassword visible={cloud.recovery && !!cloud.user} onClose={cloud.endRecovery} fromLink />
      <NickSheet visible={needNick} onClose={() => setLater(true)} first />
    </>
  );
}

const st = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 24, padding: 14, marginBottom: 14 },
  bannerT: { fontFamily: F.displayBold, fontSize: 20, color: '#1B1A20' },
  bannerS: { fontFamily: F.bodySemi, fontSize: 12.5, lineHeight: 17, color: '#2E2550' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  t: { fontFamily: F.bodyBold, fontSize: 16 },
  s: { fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  go: { fontFamily: F.bodyBold, fontSize: 15 },
  dot: { width: 10, height: 10, borderRadius: 5, alignSelf: 'flex-start', marginTop: 7 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  err: { color: '#d0453a', fontFamily: F.bodySemi, fontSize: 14, marginTop: 10 },
  hint: { fontFamily: F.bodySemi, fontSize: 13, marginTop: 8 },
  okT: { fontFamily: F.bodySemi, fontSize: 14, lineHeight: 20, marginTop: 14 },
  link: { alignSelf: 'center', marginTop: 12, paddingVertical: 4 },
  linkT: { fontFamily: F.bodyBold, fontSize: 14, textDecorationLine: 'underline' },
});
