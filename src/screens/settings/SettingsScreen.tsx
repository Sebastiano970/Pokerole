// Impostazioni (fase 5, bozza Q2): Profilo, Aspetto, Movimento, Tiri, Suoni e vibrazione, Lobby e chat,
// Dati e spazio, Informazioni, Account. Ogni voce cambia davvero il comportamento dell'app.
import { openNews } from '../News';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useMySheets, useSettings, useTrainer } from '../../state/store';
import { useNav } from '../../state/nav';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { F, type Palette } from '../../ui/theme';
import { RANKS } from '../../core/constants';
import { AVATARS } from '../../core/trainer';
import { measureSpace, mb, type Space } from '../../core/space';
import { exportBackup, importBackup } from '../../core/backup';
import { playFanfare } from '../../audio/sound';
import { impact, ImpactStyle } from '../../ui/haptics';
import { clearArt } from '../../ui/artCache';
import { APP_VERSION, CAN_UPDATE, checkNow } from '../../core/update';
import { DrawnAvatar } from '../../ui/DrawnAvatar';
import { Roto } from '../../ui/Roto';
import { SHELLS } from '../../core/prefs';
import { Avatar } from '../trainer/PhotoEditor';
import { Capsule } from '../shell/Capsule';
import { useShellMaybe } from '../shell/ShellCtx';
import { Slider } from '../trainer/Studio';
import { ThemeSwitch } from '../home/ThemeSwitch';
import { LangSwitch } from '../home/LangSwitch';
import { ArtRow, MasterRow } from '../home/BackupMenu';
import { CloudLogin, NewPassword, NickSheet, statusText } from '../home/CloudSection';
import type { BootMode, MotionMode, RollMode } from '../../state/settings';

const RED = '#D8402B';
const GREEN = '#2E9E62';
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Switch({ on, c }: { on: boolean; c: Palette }) {
  const k = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(k, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [on, k]);
  return (
    <View style={[st.sw, { backgroundColor: on ? GREEN : c.line }]}>
      <Animated.View style={[st.swK, { transform: [{ translateX: k.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
    </View>
  );
}

function Seg<T extends string>({ c, items, value, onPick }: { c: Palette; items: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <View style={[st.seg, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]} accessibilityRole="radiogroup">
      {items.map(([k, n]) => (
        <Pressable key={k} onPress={() => onPick(k)} style={[st.segB, value === k ? { backgroundColor: c.ink } : null]} accessibilityRole="radio" accessibilityState={{ checked: value === k }}>
          <Text style={[st.segT, { color: value === k ? c.surface : c.ink }]}>{n}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const SEC_ICON: Record<string, string> = {"Aspetto": "M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1-.8-1.4-.8-2.4 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5z M7.5 11h.01 M10 7.5h.01 M15 7.5h.01", "Movimento": "M13 2L4 14h7l-1 8 9-12h-7z", "Tiri": "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8.5 8.5h.01 M15.5 15.5h.01 M12 12h.01", "Suoni e vibrazione": "M4 9v6h4l5 4V5L8 9z M16 9a4 4 0 0 1 0 6 M19 6a8 8 0 0 1 0 12", "Lobby e chat": "M4 5h16v11H8l-4 4z", "Dati e spazio": "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3", "Informazioni": "M12 8h.01 M11 12h1v5h1 M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "Account": "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 4-6 8-6s8 2 8 6"};

/** bozza Q2: riquadro bianco con l'icona in un quadratino e il titolo dentro */
function Section({ c, title, children }: { c: Palette; title: string; children: React.ReactNode }) {
  return (
    <View style={[st.card, { backgroundColor: c.surface }]}>
      <View style={st.secH}>
        <View style={[st.secI, { backgroundColor: c.dark ? c.soft : '#EEF5F8' }]}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d={SEC_ICON[title] || SEC_ICON.Informazioni} />
          </Svg>
        </View>
        <Text style={[st.h, { color: c.ink }]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function SwRow({ c, label, sub, on, onToggle, dim, last }: { c: Palette; label: string; sub?: string; on: boolean; onToggle: () => void; dim?: boolean; last?: boolean }) {
  return (
    <Pressable onPress={onToggle} style={[st.row, { opacity: dim ? 0.45 : 1, borderBottomColor: c.dark ? c.line : '#EEF5F8', borderBottomWidth: last ? 0 : 1 }]} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label}>
      <View style={{ flex: 1 }}>
        <Text style={[st.rowT, { color: c.ink }]}>{label}</Text>
        {sub ? <Text style={[st.rowS, { color: c.muted }]}>{sub}</Text> : null}
      </View>
      <Switch on={on} c={c} />
    </Pressable>
  );
}

function SegRow({ c, label, sub, children, last }: { c: Palette; label: string; sub?: string; children: React.ReactNode; last?: boolean }) {
  return (
    <View style={[st.row, { flexDirection: 'column', alignItems: 'stretch', gap: 8, borderBottomColor: c.dark ? c.line : '#EEF5F8', borderBottomWidth: last ? 0 : 1 }]}>
      <View>
        <Text style={[st.rowT, { color: c.ink }]}>{label}</Text>
        {sub ? <Text style={[st.rowS, { color: c.muted }]}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** scocca: il colore del guscio (tasto Hub, accensione) e di Roto; si vede subito nell'anteprima */
function ScoccaRow({ c, value, onPick }: { c: Palette; value: number; onPick: (i: number) => void }) {
  const cur = SHELLS[value] ?? SHELLS[0];
  return (
    <View style={[st.row, { gap: 12, borderBottomColor: c.dark ? c.line : '#EEF5F8', borderBottomWidth: 1 }]}>
      <View style={{ width: 64, flexShrink: 0, alignItems: 'center' }}>
        <Roto size={64} mood="happy" color={cur[2]} />
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <View>
          <Text style={[st.rowT, { color: c.ink }]}>Scocca</Text>
          <Text style={[st.rowS, { color: c.muted }]}>{cur[0]} · colora Roto, il tasto Hub e l’accensione</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SHELLS.map(([name, main, roto], i) => {
            const on = i === value;
            return (
              <Pressable
                key={name}
                onPress={() => onPick(i)}
                hitSlop={4}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={'Scocca ' + name}
                style={{ width: 30, height: 30, borderRadius: 15, padding: 3, borderWidth: 2, borderColor: on ? c.ink : 'transparent' }}
              >
                <LinearGradient colors={[roto, main]} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={{ flex: 1, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(0,0,0,0.18)' }} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function GoRow({ c, label, sub, onPress, danger, last }: { c: Palette; label: string; sub?: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, { borderBottomColor: c.dark ? c.line : '#EEF5F8', borderBottomWidth: last ? 0 : 1, opacity: pressed ? 0.6 : 1 }]} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ flex: 1 }}>
        <Text style={[st.rowT, { color: danger ? c.danger : c.ink }]}>{label}</Text>
        {sub ? <Text style={[st.rowS, { color: c.muted }]}>{sub}</Text> : null}
      </View>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.muted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M9 6l6 6-6 6" />
      </Svg>
    </Pressable>
  );
}

/** Modifica profilo: nickname e avatar disegnato */
function ProfileSheet({ visible, onClose, onNick }: { visible: boolean; onClose: () => void; onNick: () => void }) {
  const s = useSettings();
  const c = s.c;
  const cloud = useCloud();
  const tr = useTrainer();
  const ov = useOverlay();
  const pick = (i: number) => {
    tr.upd((x) => (x.avatar = i));
    if (cloud.user) cloud.finishProfile(i).catch(() => {});
    ov.toast('Avatar cambiato');
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Modifica profilo">
      <View style={{ gap: 12 }}>
        {cloud.user ? <GoRow c={c} label="Nickname" sub={(cloud.nickname || 'Non ancora scelto') + ' · il nome che vedono gli altri nelle lobby'} onPress={onNick} last /> : null}
        <Text style={[st.mono, { color: c.muted }]}>AVATAR DISEGNATO · SI VEDE QUANDO NON C’È LA FOTO</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {Array.from({ length: AVATARS }, (_, i) => (
            <Pressable key={i} onPress={() => pick(i)} style={[st.av, { borderColor: tr.t.avatar === i ? c.ink : 'transparent' }]} accessibilityRole="radio" accessibilityState={{ checked: tr.t.avatar === i }} accessibilityLabel={'Avatar ' + (i + 1)}>
              <DrawnAvatar i={i} size={56} />
            </Pressable>
          ))}
        </View>
        <Text style={[st.rowS, { color: c.muted }]}>La foto dell’allenatore si cambia dalla sua tessera o dallo Studio.</Text>
      </View>
    </BottomSheet>
  );
}

/** Crediti e licenze */
function Credits({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useSettings().c;
  const rows: [string, string][] = [
    ['Pokérole', 'Il gioco di ruolo Pokérole 3.0 è dei suoi autori (Pokérole Project): regole, mosse, abilità e tabelle vengono dal manuale. App fatta da fan, senza scopo di lucro.'],
    ['Pokémon', 'Pokémon e i loro nomi sono marchi di Nintendo, Creatures e GAME FREAK. Questa app non è ufficiale né approvata da loro.'],
    ['Sprite e illustrazioni', 'Immagini dei Pokémon dal progetto PokeAPI (dati e sprite), usate solo per giocare.'],
    ['Musica', 'Tema dell’evoluzione da Pokémon Diamante e Perla (© Nintendo / GAME FREAK), accorciato per le animazioni.'],
    ['Caratteri', 'Bricolage Grotesque, Instrument Sans, Instrument Serif, JetBrains Mono, Bungee e Caveat: licenza SIL Open Font License 1.1.'],
    ['Programmi', 'Expo e React Native (licenza MIT), Supabase per il cloud.'],
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Crediti e licenze">
      <View style={{ gap: 12 }}>
        {rows.map(([t, d]) => (
          <View key={t}>
            <Text style={[st.rowT, { color: c.ink }]}>{t}</Text>
            <Text style={[st.rowS, { color: c.muted }]}>{d}</Text>
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}

/** Elimina account: si scrive ELIMINA per confermare */
function DeleteSheet({ visible, onClose, done }: { visible: boolean; onClose: () => void; done: () => void }) {
  const c = useSettings().c;
  const cloud = useCloud();
  const ov = useOverlay();
  const [txt, setTxt] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setTxt('');
  }, [visible]);
  const ok = txt.trim().toUpperCase() === 'ELIMINA';
  const go = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      await cloud.deleteAccount();
      await cloud.signOut().catch(() => {});
      onClose();
      done();
      ov.toast('Account eliminato. Le schede restano solo su questo telefono.');
    } catch (e) {
      ov.toast(msg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Eliminare l’account?">
      <View style={{ gap: 12 }}>
        <Text style={[st.body, { color: c.ink }]}>Cancelli per sempre dal cloud profilo, allenatori, schede, foto, lobby di cui sei Master e messaggi. Non si può annullare.</Text>
        <Text style={[st.rowS, { color: c.muted }]}>Sul telefono le schede restano finché non disinstalli l’app.</Text>
        <Text style={[st.mono, { color: c.muted }]}>SCRIVI ELIMINA PER CONFERMARE</Text>
        <TextInput value={txt} onChangeText={setTxt} autoCapitalize="characters" autoCorrect={false} placeholder="ELIMINA" placeholderTextColor="#93A7B2" style={[st.input, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Scrivi ELIMINA per confermare" />
        <Pressable onPress={go} disabled={!ok || busy} style={[st.big, { backgroundColor: ok ? RED : '#B7C9D3' }]} accessibilityRole="button">
          <Text style={st.bigT}>{busy ? 'Elimino…' : 'Elimina per sempre'}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

export type SetPart = 'prof' | 'aspetto' | 'movimento' | 'tiri' | 'suoni' | 'lobby' | 'dati' | 'info' | 'account';
const ORDER: SetPart[] = ['prof', 'aspetto', 'movimento', 'tiri', 'suoni', 'lobby', 'dati', 'info', 'account'];

/** `cols`: su PC le sezioni stanno in colonne (bozza PCG10/PC10); `extras`: riquadri in più della pagina del PC */
export default function SettingsScreen({ root, cols, extras, wrap }: { root?: boolean; cols?: string[][]; extras?: Record<string, ReactNode>; wrap?: (k: string, n: ReactNode) => ReactNode }) {
  const s = useSettings();
  const c = s.c;
  const cloud = useCloud();
  const tr = useTrainer();
  const sheets = useMySheets();
  const nav = useNav();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const [space, setSpace] = useState<Space | null>(null);
  const [sheet, setSheet] = useState<null | 'profile' | 'nick' | 'pw' | 'login' | 'credits' | 'delete'>(null);
  // sul sito non ci sono file salvati sul telefono (illustrazioni): quelle voci non servono
  const native = typeof (globalThis as { document?: unknown }).document === 'undefined';
  const reload = () => {
    measureSpace().then(setSpace, () => {});
  };
  useEffect(reload, []);

  const t = tr.t;
  const who = cloud.nickname || cloud.user?.name || '';
  const total = space ? space.photos + space.art + space.sheets : 0;
  const bar = (n: number) => (total ? Math.max(n ? 2 : 0, (n / total) * 100) : 0);
  const photoFull = tr.list.every((x) => x.photoFull !== false);
  const later = (k: typeof sheet) => setTimeout(() => setSheet(k), 320);

  const parts: Record<SetPart, ReactNode> = {
    prof: (
                <LinearGradient colors={['#A685DD', '#7A4FB5', '#4E2F80']} locations={[0, 0.55, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={st.prof}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={st.profAv}>{t.photo ? <Avatar photo={t.photo} size={64} /> : <DrawnAvatar i={t.avatar ?? 0} size={64} />}</View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.name, { color: '#FFFFFF' }]} numberOfLines={1}>
                {cloud.user ? who || 'Senza nickname' : 'Senza account'}
              </Text>
              <Text style={st.profS} numberOfLines={1}>
                {cloud.user ? cloud.user.email : 'Le schede restano solo su questo telefono'}
              </Text>
              <View style={st.rank}>
                <Text style={[st.mono, { color: '#13202A' }]}>{RANKS[t.rank].toUpperCase()}</Text>
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setSheet('profile')} style={[st.btn, { backgroundColor: '#FFFFFF' }]} accessibilityRole="button">
              <Text style={[st.btnT, { color: '#13202A' }]}>Modifica profilo</Text>
            </Pressable>
            {cloud.user ? (
              <Pressable
                onPress={() =>
                  ov.confirm('Uscire dall’account?', 'Squadra e schede restano salvate nel cloud: le ritrovi quando rientri. Su questo telefono restano anche senza account.', 'Esci', () => {
                    cloud.signOut();
                    ov.toast('Sei uscito dall’account');
                  })
                }
                style={[st.btn, st.btnGhost]}
                accessibilityRole="button"
              >
                <Text style={[st.btnT, { color: '#FFFFFF' }]}>Esci</Text>
              </Pressable>
            ) : (
              <Pressable onPress={() => setSheet('login')} style={[st.btn, st.btnGhost]} accessibilityRole="button">
                <Text style={[st.btnT, { color: '#FFFFFF' }]}>Accedi</Text>
              </Pressable>
            )}
          </View>
        </LinearGradient>
    ),
    aspetto: (
        <Section c={c} title="Aspetto">
          <View style={[st.row, { borderBottomColor: c.line, borderBottomWidth: 1 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[st.rowT, { color: c.ink }]}>Tema</Text>
              <Text style={[st.rowS, { color: c.muted }]}>{c.dark ? 'Notte' : 'Giorno'} · tocca la capsula per cambiare</Text>
            </View>
            <ThemeSwitch />
          </View>
          <SwRow c={c} label="Automatico" sub={s.autoTheme ? 'Segue il telefono: notte quando è buio.' : 'Resta sul tema scelto.'} on={s.autoTheme} onToggle={() => s.setAutoTheme(!s.autoTheme)} />
          <ScoccaRow c={c} value={s.prefs.shell} onPick={(i) => s.setPref('shell', i)} />
          <SegRow c={c} label="Dimensione del testo" sub={s.prefs.text === 'small' ? 'Un po’ più piccolo: entra più roba.' : s.prefs.text === 'big' ? 'Più grande, in tutta l’app. Si somma a quella del telefono.' : 'Come la imposti sul telefono.'}>
            <Seg<'small' | 'normal' | 'big'> c={c} items={[['small', 'A−'], ['normal', 'Normale'], ['big', 'A+']]} value={s.prefs.text} onPick={(v) => s.setPref('text', v)} />
          </SegRow>
          <View style={[st.row]}>
            <View style={{ flex: 1 }}>
              <Text style={[st.rowT, { color: c.ink }]}>Lingua dei dati</Text>
              <Text style={[st.rowS, { color: c.muted }]}>Nomi di mosse e abilità</Text>
            </View>
            <LangSwitch />
          </View>
        </Section>
    ),
    movimento: (
        <Section c={c} title="Movimento">
          <SegRow c={c} label="Ingressi delle app" sub={s.motion === 'full' && s.motionNow === 'reduced' ? 'Il telefono chiede meno movimento: uso le ridotte.' : s.motion === 'reduced' ? 'Ridotte: solo una dissolvenza veloce.' : s.motion === 'off' ? 'Saltate: le app si aprono subito.' : 'Complete: ogni app ha il suo ingresso.'}>
            <Seg<MotionMode> c={c} items={[['full', 'Complete'], ['reduced', 'Ridotte'], ['off', 'Salta']]} value={s.motion} onPick={s.setMotion} />
          </SegRow>
          <SegRow c={c} label="Accensione del dispositivo">
            <Seg<BootMode> c={c} items={[['always', 'Sempre'], ['daily', '1 al giorno'], ['never', 'Mai']]} value={s.boot} onPick={s.setBoot} />
          </SegRow>
          <SwRow c={c} label="Tocca per saltare" sub="Un tocco chiude subito l’animazione d’ingresso." on={s.prefs.skip} onToggle={() => s.setPref('skip', !s.prefs.skip)} last />
        </Section>
    ),
    tiri: (
        <Section c={c} title="Tiri">
          <SegRow c={c} label="Come tiri i dadi" sub={s.rollMode === 'live' ? 'Tiri al tavolo: l’app non tira, ti dice solo quanti dadi tirare.' : 'L’app tira i dadi e conta i successi (4–6).'} last>
            <Seg<RollMode> c={c} items={[['app', 'Nell’app'], ['live', 'Dal vivo']]} value={s.rollMode} onPick={s.setRollMode} />
            <Text style={[st.rowS, { color: c.muted }]}>Vale per ogni tiro: Strumenti, mosse e cattura. Con «Dal vivo» la funzione dadi dell’app si spegne.</Text>
          </SegRow>
        </Section>
    ),
    suoni: (
        <Section c={c} title="Suoni e vibrazione">
          <SwRow c={c} label="Tutti i suoni" sub={s.prefs.sound ? 'Si regolano uno per uno qui sotto.' : 'Spenti tutti: le scelte qui sotto restano salvate.'} on={s.prefs.sound} onToggle={() => s.setPref('sound', !s.prefs.sound)} />
          <View style={[st.row, { gap: 10, opacity: s.prefs.sound ? 1 : 0.45, borderBottomColor: c.line, borderBottomWidth: 1 }]}>
            <View style={{ flex: 1 }}>
              <Slider label="Volume" value={s.prefs.vol} min={0} max={100} unit="%" onChange={(v) => s.setPref('vol', v)} />
            </View>
            <Pressable
              onPress={() => {
                if (!s.prefs.sound || !s.prefs.sAnim || !s.prefs.vol) return ov.toast('I suoni delle animazioni sono spenti');
                const snd = playFanfare();
                setTimeout(() => snd.stop(300), 2200);
              }}
              style={[st.try, { backgroundColor: c.soft }]}
              accessibilityRole="button"
              accessibilityLabel="Prova il volume"
            >
              <Text style={[st.btnT, { color: c.ink }]}>▶ Prova</Text>
            </Pressable>
          </View>
          <SwRow c={c} label="Animazioni" sub="Musica di cattura, evoluzione, salita di Rank e scambi." on={s.prefs.sAnim} dim={!s.prefs.sound} onToggle={() => s.setPref('sAnim', !s.prefs.sAnim)} />
          <SwRow c={c} label="Versi dei Pokémon" sub="Quando un Pokémon entra in lotta o si evolve." on={s.prefs.sCry} dim={!s.prefs.sound} onToggle={() => s.setPref('sCry', !s.prefs.sCry)} />
          <SwRow
            c={c}
            label="Vibrazione"
            sub="Funziona anche con i suoni spenti."
            on={s.prefs.vib}
            onToggle={() => {
              const v = !s.prefs.vib;
              s.setPref('vib', v);
              if (v) setTimeout(() => impact(ImpactStyle.Medium), 50);
            }}
            last
          />
        </Section>
    ),
    lobby: (
        <Section c={c} title="Lobby e chat">
          <SwRow
            c={c}
            label="Foto intera visibile"
            sub={photoFull ? 'Nelle lobby gli altri possono aprire la foto dei tuoi allenatori a tutto schermo.' : 'Gli altri vedono la foto solo nella tessera, non a tutto schermo.'}
            on={photoFull}
            onToggle={() => tr.replaceList(tr.list.map((x) => ({ ...x, photoFull: photoFull ? false : undefined })))}
            last
          />
        </Section>
    ),
    dati: (
        <Section c={c} title="Dati e spazio">
          <View style={[st.row, { flexDirection: 'column', alignItems: 'stretch', gap: 10, borderBottomColor: c.line, borderBottomWidth: 1 }]}>
            <View style={[st.bar, { backgroundColor: c.soft }]}>
              <View style={{ width: bar(space?.photos ?? 0) + '%' as `${number}%`, backgroundColor: RED }} />
              <View style={{ width: bar(space?.art ?? 0) + '%' as `${number}%`, backgroundColor: '#1BA6CF' }} />
              <View style={{ width: bar(space?.sheets ?? 0) + '%' as `${number}%`, backgroundColor: '#FFB800' }} />
            </View>
            {(
              [
                [RED, 'Foto', space?.photos],
                ['#1BA6CF', 'Illustrazioni sul telefono', space?.art],
                ['#FFB800', 'Schede, note e chat', space?.sheets],
              ] as const
            ).map(([col, n, v]) => (
              <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: col }} />
                <Text style={[st.rowS, { color: c.ink, flex: 1 }]}>{n}</Text>
                <Text style={[st.mono, { color: c.muted }]}>{v == null ? '…' : mb(v)}</Text>
              </View>
            ))}
          </View>
          <GoRow c={c} label="Connessione" sub="Cosa aspetta la rete e cosa funziona anche senza" onPress={() => nav.push({ name: 'net' })} />
          <SegRow c={c} label="Qualità delle foto" sub="Per le prossime foto. Leggera pesa circa la metà.">
            <Seg<'light' | 'normal'> c={c} items={[['light', 'Leggera'], ['normal', 'Normale']]} value={s.prefs.qual} onPick={(v) => s.setPref('qual', v)} />
          </SegRow>
          {native ? <ArtRow /> : null}
          {native ? (
            <GoRow
              c={c}
              label="Svuota la memoria delle illustrazioni"
              sub={space ? mb(space.art) + ' · si riscaricano da sole quando servono' : undefined}
              onPress={() =>
                !space?.art
                  ? ov.toast('La memoria è già vuota')
                  : ov.confirm('Svuotare la memoria?', 'Le illustrazioni dei Pokémon si cancellano dal telefono e si riscaricano quando servono (serve la rete).', 'Svuota', () => {
                      ov.toast(clearArt() ? 'Memoria svuotata' : 'Aspetta che finisca lo scaricamento');
                      reload();
                    })
              }
            />
          ) : null}
          <GoRow
            c={c}
            label="Connessione e modifiche in attesa"
            sub={cloud.user ? statusText(cloud.status, cloud.last, cloud.error, cloud.live) : 'Senza account: tutto resta su questo telefono'}
            onPress={() => (cloud.user ? (cloud.syncNow(), ov.toast('Sincronizzo…')) : setSheet('login'))}
          />
          <GoRow
            c={c}
            label="Esporta le mie schede"
            sub={sheets.length + (sheets.length === 1 ? ' scheda' : ' schede') + ' in un file da salvare o condividere'}
            onPress={() => (sheets.length ? exportBackup(sheets).catch((e) => ov.toast(msg(e))) : ov.toast('Non hai ancora nessuna scheda da esportare'))}
          />
          <GoRow
            c={c}
            label="Importa schede"
            sub="Da un file di backup"
            onPress={() =>
              importBackup().then(
                (n) => n != null && (ov.toast(n + (n === 1 ? ' scheda importata' : ' schede importate')), reload()),
                (e) => ov.toast(msg(e)),
              )
            }
            last
          />
        </Section>
    ),
    info: (
        <Section c={c} title="Informazioni">
          {CAN_UPDATE ? <GoRow c={c} label="Versione" sub={APP_VERSION + ' · tocca per cercare aggiornamenti'} onPress={checkNow} /> : <GoRow c={c} label="Versione" sub={APP_VERSION + ' · sul sito è sempre l’ultima'} onPress={() => ov.toast('Versione ' + APP_VERSION)} />}
          <GoRow c={c} label="Novità della 4.0" sub="Rivedi la guida di cosa è cambiato" onPress={openNews} />
          <GoRow c={c} label="Crediti e licenze" onPress={() => setSheet('credits')} last={!s.masterShown} />
          {s.masterShown ? (
            <View style={{ paddingVertical: 8 }}>
              <MasterRow onDone={() => {}} />
            </View>
          ) : null}
        </Section>
    ),
    account: (cloud.user ? (
          <Section c={c} title="Account">
            <GoRow
              c={c}
              label="Esci dall’account"
              sub={'Per cambiare account o uscire · ' + (cloud.user.email || '')}
              onPress={() =>
                ov.confirm('Uscire dall’account?', 'Squadra e schede restano salvate nel cloud: le ritrovi quando rientri. Su questo dispositivo restano anche senza account.', 'Esci', () => {
                  cloud.signOut();
                  ov.toast('Sei uscito dall’account');
                })
              }
            />
            <GoRow
              c={c}
              label="Esci da tutti i dispositivi"
              sub="Telefono, PC e browser: dovrai rientrare ovunque"
              onPress={() =>
                ov.confirm('Uscire da tutti i dispositivi?', 'Esci qui e su ogni telefono, PC o browser dove hai fatto l’accesso. I dati restano nel cloud.', 'Esci ovunque', () => {
                  cloud.signOut(true).then(
                    () => ov.toast('Sei uscito da tutti i dispositivi'),
                    () => ov.toast('Sei uscito da qui; gli altri dispositivi usciranno alla scadenza dell’accesso'),
                  );
                })
              }
            />
            <GoRow c={c} label="Cambia password" sub="Ti chiediamo quella nuova due volte" onPress={() => setSheet('pw')} />
            <GoRow c={c} label="Elimina account" sub="Cancella dal cloud tutto quello che è tuo" onPress={() => setSheet('delete')} danger last />
          </Section>
        ) : null),
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {cols ? null : <Capsule
        title="Impostazioni"
        left={
          <Pressable onPress={() => (root && sh ? sh.toHub() : nav.pop())} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Indietro">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M15 6l-6 6 6 6" />
            </Svg>
          </Pressable>
        }
      />}
      {cols ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 14, padding: 14 }}>
          {cols.map((col, i) => (
            <ScrollView key={i} style={{ flex: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: 20 }}>
              {col.map((k) => <Fragment key={k}>{wrap ? wrap(k, extras?.[k] ?? parts[k as SetPart]) : extras?.[k] ?? parts[k as SetPart]}</Fragment>)}
            </ScrollView>
          ))}
        </View>
      ) : (
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 14, gap: 12, paddingBottom: (sh?.barH ?? 0) + 40, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        {ORDER.map((k) => <Fragment key={k}>{parts[k]}</Fragment>)}
      </ScrollView>
      )}
      <ProfileSheet
        visible={sheet === 'profile'}
        onClose={() => setSheet(null)}
        onNick={() => {
          setSheet(null);
          later('nick');
        }}
      />
      <NickSheet visible={sheet === 'nick'} onClose={() => setSheet(null)} />
      <NewPassword visible={sheet === 'pw'} onClose={() => setSheet(null)} />
      <CloudLogin visible={sheet === 'login'} onClose={() => setSheet(null)} />
      <Credits visible={sheet === 'credits'} onClose={() => setSheet(null)} />
      <DeleteSheet visible={sheet === 'delete'} onClose={() => setSheet(null)} done={() => (root && sh ? sh.toHub() : nav.pop())} />
    </View>
  );
}

const st = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  h: { fontFamily: F.display, fontSize: 17 },
  card: { borderRadius: 24, paddingHorizontal: 16, paddingVertical: 14 },
  secH: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  secI: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  prof: { borderRadius: 24, padding: 16, gap: 14 },
  profAv: { borderRadius: 34, borderWidth: 3, borderColor: '#FFFFFF', overflow: 'hidden' },
  profS: { fontFamily: F.body, fontSize: 12.5, color: 'rgba(255,255,255,0.85)' },
  btnGhost: { backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
  name: { fontFamily: F.display, fontSize: 22 },
  rank: { alignSelf: 'flex-start', height: 22, borderRadius: 11, paddingHorizontal: 9, justifyContent: 'center', marginTop: 6, backgroundColor: '#F2C81E' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowT: { fontFamily: F.bodyBold, fontSize: 14.5 },
  rowS: { fontFamily: F.body, fontSize: 12, lineHeight: 16 },
  body: { fontFamily: F.body, fontSize: 14.5, lineHeight: 21 },
  mono: { fontFamily: F.monoBold, fontSize: 10.5, letterSpacing: 0.6 },
  sw: { width: 50, height: 30, borderRadius: 15, padding: 3 },
  swK: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  seg: { flexDirection: 'row', borderRadius: 21, padding: 3, gap: 3 },
  segB: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segT: { fontFamily: F.bodyBold, fontSize: 13 },
  btn: { flex: 1, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 13.5 },
  try: { height: 36, paddingHorizontal: 12, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bar: { height: 12, borderRadius: 6, overflow: 'hidden', flexDirection: 'row' },
  av: { borderRadius: 34, borderWidth: 3, padding: 2 },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontFamily: F.monoBold, fontSize: 18, letterSpacing: 2 },
  big: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  bigT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
});
