// Appunti privati della lobby: ognuno (giocatori e Master) ha i suoi, e li vede solo lui.
// Si salvano subito sul dispositivo e, con l'account, anche nel cloud (tabella «notes», vedi supabase/appunti.sql),
// così li ritrovi su telefono e sito. Se il cloud non risponde restano comunque sul dispositivo.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCloud, useColors } from '../../state/store';
import { F } from '../../ui/theme';

const MAX = 20000;
const key = (lobby: string) => 'pokerole-appunti-' + lobby;
type Local = { body: string; at: number };

export function LobbyNotes({ lobby, gm }: { lobby: string; gm?: boolean }) {
  const c = useColors();
  const { rpc, user } = useCloud();
  const [body, setBody] = useState('');
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'local'>('');
  const typed = useRef(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);

  // apertura: prima la copia sul dispositivo, poi quella del cloud se è più recente
  useEffect(() => {
    let alive = true;
    typed.current = false;
    (async () => {
      let local: Local | null = null;
      try {
        const raw = await AsyncStorage.getItem(key(lobby));
        local = raw ? (JSON.parse(raw) as Local) : null;
      } catch {}
      if (alive && local && !typed.current) setBody(local.body);
      if (!user) return;
      try {
        const r = (await rpc('my_note', { l: lobby })) as { body?: string; at?: string } | null;
        const at = r?.at ? Date.parse(r.at) : 0;
        if (alive && r && !typed.current && at > (local?.at ?? 0)) {
          setBody(r.body ?? '');
          AsyncStorage.setItem(key(lobby), JSON.stringify({ body: r.body ?? '', at })).catch(() => {});
        }
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [lobby, rpc, user]);

  const save = (v: string) => {
    const at = Date.now();
    AsyncStorage.setItem(key(lobby), JSON.stringify({ body: v, at })).catch(() => {});
    if (!user) return setState('local');
    rpc('save_note', { l: lobby, txt: v }).then(
      () => setState('saved'),
      () => setState('local'),
    );
  };
  const change = (v: string) => {
    typed.current = true;
    const x = v.slice(0, MAX);
    setBody(x);
    setState('saving');
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => save(x), 900);
  };
  // uscendo dalla pagina si salva subito quello che manca
  const last = useRef({ body, pending: false, save });
  last.current = { body, pending: state === 'saving', save };
  useEffect(
    () => () => {
      if (t.current) clearTimeout(t.current);
      if (last.current.pending) last.current.save(last.current.body);
    },
    [],
  );

  const status = state === 'saving' ? 'Salvataggio…' : state === 'saved' ? 'Salvati' : state === 'local' ? 'Salvati su questo dispositivo' : '';
  return (
    <View style={[st.card, { backgroundColor: c.surface }]}>
      <View style={st.head}>
        <Text style={[st.h, { color: c.ink }]}>I tuoi appunti</Text>
        <Text style={[st.s, { color: c.muted }]}>{status}</Text>
      </View>
      <Text style={[st.s, { color: c.muted, marginBottom: 10 }]}>
        {gm ? 'Li vedi solo tu: i giocatori non li leggono.' : 'Li vedi solo tu: né il Master né gli altri giocatori li leggono.'}
      </Text>
      <TextInput
        value={body}
        onChangeText={change}
        multiline
        placeholder={gm ? 'Trama, segreti, cosa è successo nell’ultima sessione…' : 'Indizi, nomi, cose da ricordare…'}
        placeholderTextColor={c.muted}
        accessibilityLabel="I tuoi appunti privati"
        style={[st.in, { backgroundColor: c.soft, color: c.ink }]}
        textAlignVertical="top"
      />
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 26, padding: 16 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 2 },
  h: { fontFamily: F.display, fontSize: 18 },
  s: { fontFamily: F.body, fontSize: 12.5 },
  in: { minHeight: 140, borderRadius: 18, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontFamily: F.body, fontSize: 15, lineHeight: 21 },
});
