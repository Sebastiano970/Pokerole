// Chat della lobby (bozza L3): Gruppo «in personaggio» e «fuori gioco», chat private a due, gruppi segreti.
// Il Master narra (messaggi MASTER), e se la lobby lo permette legge anche le chat tra giocatori (i giocatori lo vedono).
// «+» per condividere un tiro di dadi o mostrare un Pokémon. La chat resta sul telefono e arriva in tempo reale.
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import Svg, { Path } from 'react-native-svg';
import { useCloud, useColors, useMySheets, useTrainer } from '../../state/store';
import { useOverlay } from '../../ui/overlay';
import { BottomSheet } from '../../ui/overlays/BottomSheet';
import { F } from '../../ui/theme';
import { FadeIn } from '../../ui/components/FadeIn';
import { Image } from '../../ui/Img';
import { SPRITES } from '../../data/images';
import { norm, P, pname, spByKey, speciesKey } from '../../core/db';
import { useNpcs } from '../../state/npcs';
import { monName, type Npc, NPC_ROLES } from '../../core/npc';
import { NpcFace } from '../master/Npc';
import { DrawnAvatar } from '../../ui/DrawnAvatar';
import { PF, storePhoto } from '../../core/photos';
import { RANKS, TYPE_IT } from '../../core/constants';
import { rollFree } from '../../core/dice';
import { FONTS, GRADS, lookOf } from '../../core/look';
import { hpMax } from '../../core/sheetRules';
import { Placed } from '../trainer/PhotoEditor';
import type { Photo } from '../../core/trainer';
import { convKey, diceHits, dmKey, dmPair, type Msg, type Speaker, speakerOf } from '../../core/chat';
import { useLobbyChat } from '../../state/chat';
import { useNav as useNavChat } from '../../state/nav';
import { useShellMaybe } from '../shell/ShellCtx';
import { LobbyCap } from './LobbyEntry';
import { ImageBanner, ImageGallery, ImageSend, ImageViewer, ImgBubble, imgId, isOpened, markOpened } from './ChatImages';
import { uploadImage } from '../../state/lobbyImages';

const INK = '#13202A';
const RED = '#D8402B';
const SCAN = '#1BA6CF';
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};

function Press({ onPress, style, children, label, disabled, role = 'button', selected }: { onPress: () => void; style?: object; children: React.ReactNode; label?: string; disabled?: boolean; role?: 'button' | 'tab' | 'checkbox' | 'radio'; selected?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: role === 'tab' ? selected : undefined, checked: role === 'checkbox' || role === 'radio' ? selected : undefined }}
      style={({ pressed }) => [style, pressed && !disabled ? { transform: [{ scale: 0.96 }] } : null]}
    >
      {children}
    </Pressable>
  );
}

/** pallino con l'iniziale e il colore della tessera di chi parla */
function Face({ s, size = 32 }: { s: Speaker | { n: string; c: string; p?: Photo }; size?: number }) {
  if (s.p)
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: 2, borderColor: s.c || SCAN, backgroundColor: '#FFFFFF' }}>
        <Placed p={s.p} d={size - 4} />
      </View>
    );
  if ('npc' in s && s.npc)
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: s.c || SCAN, alignItems: 'center', justifyContent: 'flex-end', borderWidth: 2, borderColor: '#FFFFFF' }}>
        <DrawnAvatar i={s.a ?? 0} size={size * 0.9} />
      </View>
    );
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: s.c || SCAN, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' }}>
      <Text style={{ fontFamily: F.display, fontSize: size * 0.42, color: '#FFFFFF' }}>{(s.n || '?').slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

/** di chi è l'immagine del profilo: l'NPC (se parla il Master come NPC), l'allenatore o la persona */
const picKey = (m: Msg) => {
  const w = m.extra?.who as { npc?: unknown } | undefined;
  return typeof w?.npc === 'string' && w.npc ? 'npc:' + w.npc : m.trainer_id || m.from_user;
};
/** foto degli NPC già mandate nel cloud in questa sessione */
const sentPics = new Set<string>();

/** un messaggio, nella forma del suo tipo */
function Bubble({ m, pic, me, gmLabel, nickOf, onImg }: { m: Msg; pic: Photo | null; me: boolean; gmLabel: string; nickOf: (u: string) => string; onImg: (m: Msg) => void }) {
  const c = useColors();
  const sp0: Speaker = speakerOf(m) ?? { n: nickOf(m.from_user), f: 0, c: SCAN, k: nickOf(m.from_user) };
  const sp: Speaker = { ...sp0, p: pic ?? undefined };
  const time = hhmm(m.created_at);
  if (m.kind === 'img') return <ImgBubble m={m} me={me} isNew={!me && !isOpened(m.id)} onOpen={() => onImg(m)} face={<Face s={{ n: sp.n, c: INK, p: sp.p }} />} />;
  if (m.kind === 'gm')
    return (
      <View style={[st.gm, { alignSelf: 'stretch' }]}>
        <View style={st.gmTag}>
          <View style={st.gmDot} />
          <Text style={st.gmTagT}>{gmLabel}</Text>
        </View>
        <Text style={st.gmT}>{m.body}</Text>
        <Text style={[st.time, { color: '#BFE9F7', alignSelf: 'flex-end' }]}>{time}</Text>
      </View>
    );
  if (m.kind === 'ooc')
    return (
      <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '84%', gap: 2 }}>
        <Text style={[st.mono, { color: c.muted, textAlign: me ? 'right' : 'left' }]}>FUORI GIOCO · {(sp.k || sp.n).toUpperCase()}</Text>
        <View style={[st.ooc, { backgroundColor: c.soft }]}>
          <Text style={[st.oocT, { color: c.ink }]}>{m.body}</Text>
        </View>
        <Text style={[st.time, { color: c.muted, textAlign: me ? 'right' : 'left' }]}>{time}</Text>
      </View>
    );
  if (m.kind === 'dice') {
    const d = (Array.isArray(m.extra?.dice) ? m.extra!.dice : []).filter((x): x is number => typeof x === 'number').slice(0, 10);
    const k = diceHits(d);
    return (
      <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', flexDirection: me ? 'row-reverse' : 'row', gap: 8, maxWidth: '88%' }}>
        <Face s={sp} />
        <View style={[st.dice, { backgroundColor: c.deep }]}>
          <Text style={[st.mono, { color: '#7FB6C9' }]}>{(sp.n + (m.body ? ' · ' + m.body : '')).toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            {d.map((v, i) => (
              <View key={i} style={[st.die, { backgroundColor: v >= 4 ? SCAN : '#2B4352' }]}>
                <Text style={st.dieT}>{v}</Text>
              </View>
            ))}
          </View>
          <Text style={st.diceR}>
            {k} {k === 1 ? 'successo' : 'successi'} su {d.length}
          </Text>
          <Text style={[st.time, { color: '#7FB6C9' }]}>{time}</Text>
        </View>
      </View>
    );
  }
  if (m.kind === 'mon') {
    const x = m.extra ?? {};
    const si = typeof x.sk === 'string' ? spByKey[x.sk] : undefined;
    return (
      <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', flexDirection: me ? 'row-reverse' : 'row', gap: 8, maxWidth: '88%' }}>
        <Face s={sp} />
        <View style={[st.mon, { backgroundColor: c.surface }]}>
          <Text style={[st.mono, { color: c.muted }]}>{(sp.k || sp.n).toUpperCase()} MOSTRA</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[st.monImg, { backgroundColor: c.soft }]}>{si != null && SPRITES[si] ? <Image source={SPRITES[si]} style={{ width: 56, height: 56 }} contentFit="contain" /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={[st.monN, { color: c.ink }]}>{m.body}</Text>
              <Text style={[st.small, { color: c.muted }]}>{typeof x.sub === 'string' ? x.sub : ''}</Text>
            </View>
          </View>
          <Text style={[st.time, { color: c.muted }]}>{time}</Text>
        </View>
      </View>
    );
  }
  // in personaggio
  const font = FONTS[sp.f]?.[1] ?? F.display;
  return (
    <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', flexDirection: me ? 'row-reverse' : 'row', gap: 8, maxWidth: '88%' }}>
      <Face s={sp} />
      <View style={{ flexShrink: 1, gap: 2 }}>
        {!me || sp.npc ? <Text style={{ fontFamily: font, fontSize: 15, color: c.ink, textAlign: me ? 'right' : 'left' }}>{sp.n}</Text> : null}
        <View style={[st.rp, me ? { backgroundColor: c.deep, borderBottomRightRadius: 6 } : { backgroundColor: c.surface, borderBottomLeftRadius: 6, borderLeftWidth: 4, borderLeftColor: sp.c }]}>
          <Text style={[st.rpT, { color: me ? '#FFFFFF' : c.ink }]}>{rich(m.body)}</Text>
        </View>
        <Text style={[st.time, { color: c.muted, textAlign: me ? 'right' : 'left' }]}>{time}</Text>
      </View>
    </View>
  );
}

/** *azioni tra asterischi* in corsivo */
function rich(t: string) {
  const parts = t.split(/(\*[^*]+\*)/g);
  return parts.map((p, i) =>
    /^\*[^*]+\*$/.test(p) ? (
      <Text key={i} style={{ fontStyle: 'italic', opacity: 0.8 }}>
        {p.slice(1, -1)}
      </Text>
    ) : (
      p
    ),
  );
}

type Conv = { key: string; title: string; role: string; to: string | null; thread: string | null; readonly: boolean; face: { n: string; c: string }; members: string[] };

/** `embedded`: dentro una pagina del PC (senza testata, sfondo del riquadro) */
export default function ChatScreen({ id, embedded, dmWith }: { id: string; embedded?: boolean; dmWith?: { id: string; n: number } | null }) {
  const c = useColors();
  const cloud = useCloud();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const tr = useTrainer();
  const mySheets = useMySheets();
  const chat = useLobbyChat(id);
  const lobby = cloud.lobbies.find((l) => l.id === id);
  const me = cloud.user?.id ?? '';
  const gm = lobby?.role === 'gm';
  const [tab, setTab] = useState<'group' | 'dm'>('group');
  const [open, setOpen] = useState<string | null>(null);
  const [mode, setMode] = useState<'rp' | 'ooc' | 'gm'>(gm ? 'gm' : 'rp');
  // il Master in personaggio: parla come se stesso (null) o come uno dei suoi NPC
  const [asNpc, setAsNpc] = useState<string | null>(null);
  const npcs = useNpcs(gm ? id : null).list ?? [];
  const npc = gm && asNpc ? (npcs.find((n) => n.id === asNpc) ?? null) : null;
  const [draft, setDraft] = useState('');
  const [plus, setPlus] = useState(false);
  const [sheet, setSheet] = useState<null | 'dice' | 'mon' | 'new' | 'img' | 'gallery'>(null);
  const [view, setView] = useState<number | null>(null);
  const [banner, setBanner] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const roster = useMemo(() => new Map((lobby?.members ?? []).map((m) => [m.id, m])), [lobby]);
  const nickOf = (u: string) => roster.get(u)?.name || (u === me ? cloud.nickname || 'Tu' : 'Giocatore');

  // chi parla: l'allenatore portato in questa lobby (il Master con il suo nickname)
  const here = tr.list.find((t) => t.lobby === id) ?? tr.t;
  const L = lookOf(here);
  const who = {
    n: gm ? cloud.nickname || 'Master' : here.name || 'Senza nome',
    f: gm ? 3 : L.font,
    c: L.bgMode === 'custom' || L.bgMode === 'solid' ? L.c1 : (GRADS[L.grad]?.[1] ?? SCAN),
    k: cloud.nickname || '',
    // immagine del profilo della chat (scheda allenatore): va con il messaggio, così la vedono tutti
    ...(!gm && here.chatPic?.uri.startsWith('pf:') ? { p: here.chatPic } : {}),
  };

  const convs: Conv[] = useMemo(() => {
    if (!lobby) return [];
    const out: Conv[] = [];
    const others = lobby.members.filter((m) => m.id !== me).sort((a, b) => (a.role === 'gm' ? -1 : b.role === 'gm' ? 1 : 0));
    for (const o of others)
      out.push({ key: dmKey(me, o.id), title: o.name || 'Giocatore', role: o.role === 'gm' ? 'MASTER' : 'GIOCATORE', to: o.id, thread: null, readonly: false, face: { n: o.name || '?', c: o.role === 'gm' ? INK : SCAN }, members: [o.id] });
    for (const t of chat.threads)
      out.push({
        key: 't:' + t.id,
        title: t.title || t.members.filter((u) => u !== me).map(nickOf).join(', ') || 'Gruppo segreto',
        role: t.mine ? 'GRUPPO SEGRETO' : 'GRUPPO SEGRETO · LO LEGGI TU',
        to: null,
        thread: t.id,
        readonly: !t.mine,
        face: { n: t.title || 'G', c: '#7A4FB0' },
        members: t.members,
      });
    // il Master che legge i privati vede anche le chat tra giocatori
    if (gm && lobby.gm_reads_private) {
      const keys = new Set(chat.msgs.filter((m) => m.to_user && m.from_user !== me && m.to_user !== me).map(convKey));
      for (const k of keys) {
        const [a, b] = dmPair(k);
        out.push({ key: k, title: nickOf(a) + ' e ' + nickOf(b), role: 'PRIVATA · LA LEGGI TU', to: null, thread: null, readonly: true, face: { n: nickOf(a), c: '#93A7B2' }, members: [a, b] });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobby, chat.threads, chat.msgs, me, gm]);

  // dal PC: «Scrivi» accanto a un giocatore apre la chat privata con lui
  useEffect(() => {
    if (!dmWith) return;
    setTab('dm');
    setOpen(dmKey(me, dmWith.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dmWith?.n]);

  const cur: Conv | null = tab === 'group' ? { key: 'g', title: lobby?.name ?? 'Gruppo', role: '', to: null, thread: null, readonly: false, face: { n: 'G', c: SCAN }, members: [] } : (convs.find((x) => x.key === open) ?? null);
  const list = useMemo(() => (cur ? chat.msgs.filter((m) => convKey(m) === cur.key) : []), [chat.msgs, cur?.key]);
  useEffect(() => {
    if (cur) chat.seen(cur.key);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.key, list.length]);

  // immagini della lobby (solo nel gruppo) e banner per quelle nuove che arrivano mentre la chat è aperta
  // come su WhatsApp: l'immagine del profilo è l'ultima che ognuno ha usato (vale anche per i suoi messaggi vecchi);
  // la mia è quella scelta adesso nella scheda allenatore
  const picBy = useMemo(() => {
    const out = new Map<string, Photo | null>();
    for (const m of chat.msgs) if (m.kind !== 'gm' && m.kind !== 'img') out.set(picKey(m), speakerOf(m)?.p ?? null);
    return out;
  }, [chat.msgs]);
  const picOf = (m: Msg) => (m.from_user === me && !gm ? (here.chatPic?.uri.startsWith('pf:') ? here.chatPic : null) : picBy.get(picKey(m)) ?? null);
  const imgs = useMemo(() => chat.msgs.filter((m) => m.kind === 'img' && convKey(m) === 'g' && imgId(m)), [chat.msgs]);
  const seenImg = useRef<number | null>(null);
  useEffect(() => {
    const last = imgs[imgs.length - 1];
    if (!last) return;
    if (seenImg.current == null) {
      seenImg.current = last.id;
      return;
    }
    if (last.id !== seenImg.current) {
      seenImg.current = last.id;
      if (last.from_user !== me && !isOpened(last.id)) setBanner(last);
    }
  }, [imgs, me]);
  const openImg = (m: Msg) => {
    const i = imgs.findIndex((x) => x.id === m.id);
    if (i < 0) return;
    markOpened(m.id);
    setBanner(null);
    setView(i);
  };

  if (!lobby)
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <LobbyCap sub="CHAT" />
        <Text style={[st.body, { color: c.muted, margin: 20 }]}>Non fai più parte di questa lobby.</Text>
      </View>
    );

  const dmUnread = convs.reduce((n, x) => n + (chat.unread[x.key] ?? 0), 0);
  /** chi parla quando il Master usa un NPC: nome, colore del ruolo, ritratto (la foto va nel cloud una volta sola) */
  const npcWho = async (n: Npc): Promise<Speaker> => {
    const w: Speaker = { n: n.data.name || 'NPC', f: 3, c: NPC_ROLES[n.data.role]?.[1] ?? SCAN, k: cloud.nickname || 'Master', npc: n.id, a: n.data.av % 6 };
    if (n.portrait?.startsWith('data:')) {
      try {
        const pid = await storePhoto(n.portrait);
        if (!sentPics.has(pid)) {
          await cloud.putPhoto(pid, n.portrait);
          sentPics.add(pid);
        }
        const f = n.data.pf;
        w.p = f ? { uri: PF + pid, ...f } : { uri: PF + pid, w: 600, h: 600, x: 0, y: 0, z: 1, r: 0 };
      } catch {
        // senza foto si vede il ritratto disegnato
      }
    }
    return w;
  };
  const send = async (kind: Msg['kind'], body: string, extra: Record<string, unknown> = {}) => {
    if (!cur || busy) return;
    setBusy(true);
    try {
      await chat.send({ kind, body, to: cur.to, thread: cur.thread, extra: { ...extra, who: npc && kind !== 'gm' ? await npcWho(npc) : who }, trainer: gm ? null : here.id });
      setDraft('');
      setPlus(false);
    } catch (e) {
      ov.toast(msg(e));
    } finally {
      setBusy(false);
    }
  };
  const sub =
    cur?.key === 'g'
      ? lobby.members.length + ' PERSONE · ' + (mode === 'ooc' ? 'FUORI GIOCO' : mode === 'gm' ? 'VOCE DEL MASTER' : 'IN PERSONAGGIO')
      : cur?.thread
        ? 'GRUPPO SEGRETO · ' + (cur.members.length + (cur.readonly ? 0 : cur.members.includes(me) ? 0 : 1)) + ' PERSONE'
        : cur?.readonly
          ? 'CHAT TRA GIOCATORI · LA LEGGI TU'
          : cur?.role === 'MASTER'
            ? 'CHAT PRIVATA CON IL MASTER'
            : lobby.gm_reads_private
              ? 'PRIVATA · IL MASTER PUÒ LEGGERE'
              : 'CHAT PRIVATA';
  const modes: ['rp' | 'ooc' | 'gm', string][] = gm
    ? [
        ['gm', 'Master'],
        ['rp', 'In personaggio'],
        ['ooc', 'Fuori gioco'],
      ]
    : [
        ['rp', 'In personaggio'],
        ['ooc', 'Fuori gioco'],
      ];
  const inThread = tab === 'group' || !!cur;

  return (
    <View style={{ flex: 1, backgroundColor: embedded ? 'transparent' : c.bg }}>
      {embedded ? null : <LobbyCap sub="CHAT" />}
      <View style={[st.tabs, { backgroundColor: c.surface }]} accessibilityRole="tablist">
        {(
          [
            ['group', 'Gruppo', chat.unread.g ?? 0],
            ['dm', 'Privati', dmUnread],
          ] as const
        ).map(([k, n, b]) => (
          <Press
            key={k}
            role="tab"
            selected={tab === k}
            onPress={() => {
              setTab(k);
              setOpen(null);
            }}
            style={[st.tab, tab === k ? { backgroundColor: c.deep } : null]}
          >
            <Text style={[st.tabT, { color: tab === k ? '#FFFFFF' : c.muted }]}>{n}</Text>
            {b && tab !== k ? (
              <View style={st.badge}>
                <Text style={st.badgeT}>{b}</Text>
              </View>
            ) : null}
          </Press>
        ))}
      </View>
      {!chat.ok ? (
        <View style={[st.card, { backgroundColor: c.surface, margin: 16 }]}>
          <Text style={[st.h3, { color: c.ink }]}>Chat non ancora attiva</Text>
          <Text style={[st.body, { color: c.muted }]}>Sul database manca la chat: va eseguito fase4c-chat.sql (o database.sql) su Supabase.</Text>
        </View>
      ) : inThread && cur ? (
        <>
          <View style={[st.head, { borderBottomColor: c.line }]}>
            {tab === 'dm' ? (
              <Press onPress={() => setOpen(null)} style={[st.back, { backgroundColor: c.soft }]} label="Torna ai privati">
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M15 6l-6 6 6 6" />
                </Svg>
              </Press>
            ) : null}
            <View style={{ flexDirection: 'row' }}>
              {(cur.key === 'g' ? lobby.members.slice(0, 4).map((m) => ({ n: m.name || '?', c: m.role === 'gm' ? c.deep : SCAN })) : [cur.face]).map((f, i) => (
                <View key={i} style={{ marginLeft: i ? -8 : 0 }}>
                  <Face s={f} size={30} />
                </View>
              ))}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[st.h3, { color: c.ink }]} numberOfLines={1}>
                {cur.title}
              </Text>
              <Text style={[st.mono, { color: c.muted }]} numberOfLines={1}>
                {sub}
              </Text>
            </View>
            {cur.key === 'g' && imgs.length ? (
              <Press onPress={() => setSheet('gallery')} style={[st.galB, { backgroundColor: c.soft }]} label={'Immagini della lobby: ' + imgs.length}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M4 5h16v14H4z M4 15l4-4 5 5 3-3 4 4 M15 9h.01" />
                </Svg>
                <Text style={[st.mono, { color: c.ink }]}>{imgs.length}</Text>
              </Press>
            ) : null}
          </View>
          <ScrollView ref={scroll} contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
            {list.length ? (
              list.map((m) => (
                <FadeIn key={m.id} dy={8}>
                  <Bubble m={m} pic={picOf(m)} me={m.from_user === me} gmLabel={cur.key === 'g' ? 'MASTER' : 'MASTER · SOLO PER TE'} nickOf={nickOf} onImg={openImg} />
                </FadeIn>
              ))
            ) : (
              <Text style={[st.body, { color: c.muted, textAlign: 'center', marginTop: 30 }]}>{chat.loaded ? 'Nessun messaggio: scrivi tu per primo.' : 'Carico la chat…'}</Text>
            )}
            <Text style={[st.mono, { color: c.muted, textAlign: 'center', marginTop: 8 }]}>SALVATA SUL TELEFONO · RESTA PER TUTTA LA CAMPAGNA</Text>
          </ScrollView>
          {cur.readonly ? (
            <View style={[st.ro, { backgroundColor: '#FFF4D6', marginBottom: (sh?.barH ?? 0) + (sh ? 38 : 8) }]}>
              <Text style={[st.body, { color: INK }]}>La leggi perché nella lobby hai acceso «Leggi le chat private». Non puoi scriverci.</Text>
            </View>
          ) : (
            <View style={[st.composer, { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: (sh?.barH ?? 0) + (sh ? 38 : 8) }]}>
              {plus ? (
                <FadeIn dy={8}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Press onPress={() => setSheet('dice')} style={[st.plusB, { backgroundColor: c.soft }]}>
                      <Text style={[st.plusT, { color: c.ink }]}>Tira e condividi</Text>
                    </Press>
                    {gm && cur.key === 'g' ? (
                      <Press onPress={() => setSheet('img')} style={[st.plusB, { backgroundColor: c.soft }]}>
                        <Text style={[st.plusT, { color: c.ink }]}>Mostra un’immagine</Text>
                      </Press>
                    ) : null}
                    {gm || mySheets.length ? (
                      <Press onPress={() => setSheet('mon')} style={[st.plusB, { backgroundColor: c.soft }]}>
                        <Text style={[st.plusT, { color: c.ink }]}>Mostra un Pokémon</Text>
                      </Press>
                    ) : null}
                  </View>
                </FadeIn>
              ) : null}
              <View style={[st.seg, { backgroundColor: c.soft }]}>
                {modes.map(([k, n]) => (
                  <Press key={k} role="radio" selected={mode === k} onPress={() => setMode(k)} style={[st.segB, mode === k ? { backgroundColor: c.surface } : null]}>
                    <Text style={[st.segT, { color: mode === k ? c.ink : c.muted }]}>{n}</Text>
                  </Press>
                ))}
              </View>
              {gm && mode === 'rp' ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
                  <Text style={[st.mono, { color: c.muted, marginRight: 2 }]}>PARLI COME</Text>
                  <Press role="radio" selected={!npc} onPress={() => setAsNpc(null)} label="Parla come Master" style={[st.asB, !npc ? { backgroundColor: c.ink, borderColor: c.ink } : { borderColor: c.line }]}>
                    <Text style={[st.asT, { color: !npc ? c.bg : c.ink }]}>{cloud.nickname || 'Master'}</Text>
                  </Press>
                  {npcs.map((n) => {
                    const on = npc?.id === n.id;
                    return (
                      <Press key={n.id} role="radio" selected={on} onPress={() => setAsNpc(n.id)} label={'Parla come ' + (n.data.name || 'NPC')} style={[st.asB, { paddingLeft: 3 }, on ? { backgroundColor: c.ink, borderColor: c.ink } : { borderColor: c.line }]}>
                        <NpcFace portrait={n.portrait} pf={n.data.pf} av={n.data.av} role={n.data.role} h={26} w={26} radius={13} />
                        <Text style={[st.asT, { color: on ? c.bg : c.ink }]} numberOfLines={1}>
                          {n.data.name || 'NPC'}
                        </Text>
                      </Press>
                    );
                  })}
                  {!npcs.length ? <Text style={[st.small, { color: c.muted }]}>Crea un NPC per parlare come lui</Text> : null}
                </ScrollView>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <Press onPress={() => setPlus((v) => !v)} style={[st.round, { backgroundColor: c.soft, transform: [{ rotate: plus ? '45deg' : '0deg' }] }]} label={plus ? 'Chiudi' : gm ? 'Tira i dadi, mostra un Pokémon o un’immagine' : 'Tira i dadi o mostra un Pokémon'}>
                  <Text style={[st.h3, { color: c.ink }]}>+</Text>
                </Press>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  maxLength={1000}
                  placeholder={mode === 'rp' ? 'Parla come ' + (npc ? npc.data.name || 'NPC' : who.n) + '… *azioni tra asterischi*' : mode === 'gm' ? 'Racconta cosa succede…' : 'Messaggio fuori gioco…'}
                  placeholderTextColor="#93A7B2"
                  style={[st.input, { backgroundColor: c.soft, color: c.ink, fontStyle: mode === 'ooc' ? 'italic' : 'normal' }]}
                  accessibilityLabel="Messaggio"
                />
                <Press onPress={() => draft.trim() && send(mode, draft.trim())} disabled={!draft.trim() || busy} style={[st.round, { backgroundColor: draft.trim() ? RED : '#B7C9D3' }]} label="Invia">
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M5 12h14 M13 6l6 6-6 6" />
                  </Svg>
                </Press>
              </View>
            </View>
          )}
        </>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: (sh?.barH ?? 0) + 30 }}>
          <View style={[st.priv, { backgroundColor: lobby.gm_reads_private ? '#FFF4D6' : c.surface }]}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={c.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d={lobby.gm_reads_private ? 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' : 'M6 10V8a6 6 0 0 1 12 0v2 M5 10h14v10H5z'} />
            </Svg>
            <Text style={[st.body, { color: lobby.gm_reads_private ? INK : c.ink, flex: 1 }]}>
              {lobby.gm_reads_private ? (gm ? 'Hai acceso «Leggi le chat private»: i giocatori lo sanno.' : 'In questa lobby il Master può leggere anche le chat tra giocatori.') : gm ? 'Le chat tra giocatori le leggono solo loro.' : 'Le chat tra giocatori le leggete solo voi: il Master non le vede.'}
            </Text>
          </View>
          {convs.map((x, i) => {
            const last = [...chat.msgs].reverse().find((m) => convKey(m) === x.key);
            const u = chat.unread[x.key] ?? 0;
            return (
              <FadeIn key={x.key} dy={8} delay={i * 30}>
                <Press onPress={() => setOpen(x.key)} style={[st.row, { backgroundColor: c.surface }]} label={'Apri la chat con ' + x.title}>
                  <Face s={x.face} size={42} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[st.rowT, { color: c.ink, flexShrink: 1 }]} numberOfLines={1}>
                        {x.title}
                      </Text>
                      <View style={[st.role, { backgroundColor: x.role === 'MASTER' ? c.deep : c.soft }]}>
                        <Text style={[st.roleT, { color: x.role === 'MASTER' ? '#FFFFFF' : c.muted }]}>{x.role}</Text>
                      </View>
                    </View>
                    <Text style={[st.small, { color: c.muted }]} numberOfLines={1}>
                      {last ? (last.from_user === me ? 'Tu: ' : '') + (last.kind === 'img' ? 'Immagine' + (last.body ? ': ' + last.body : '') : last.body || (last.kind === 'dice' ? 'Tiro condiviso' : 'Messaggio')) : 'Nessun messaggio, scrivi tu per primo.'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {last ? <Text style={[st.time, { color: c.muted }]}>{hhmm(last.created_at)}</Text> : null}
                    {u ? (
                      <View style={st.badge}>
                        <Text style={st.badgeT}>{u}</Text>
                      </View>
                    ) : null}
                  </View>
                </Press>
              </FadeIn>
            );
          })}
          <Press onPress={() => setSheet('new')} style={[st.newB, { borderColor: c.line }]}>
            <Text style={[st.rowT, { color: c.ink }]}>Nuova chat</Text>
            <Text style={[st.small, { color: c.muted }]}>Con una persona o un gruppo segreto</Text>
          </Press>
        </ScrollView>
      )}
      <DiceShare
        visible={sheet === 'dice'}
        onClose={() => setSheet(null)}
        onSend={(n, why) => {
          const r = rollFree(n);
          setSheet(null);
          send('dice', why, { dice: r.dice });
        }}
      />
      <MonShare
        gmLobby={gm && lobby ? lobby.id : null}
        visible={sheet === 'mon'}
        onClose={() => setSheet(null)}
        onSend={(s) => {
          setSheet(null);
          send('mon', s.name, { sk: s.sk, sub: s.sub });
        }}
      />
      <ImageSend
        visible={sheet === 'img'}
        players={lobby.members.filter((m) => m.role !== 'gm').length}
        onClose={() => setSheet(null)}
        onSend={async (p, cap) => {
          const img = await uploadImage(cloud, lobby.id, p.data);
          await chat.send({ kind: 'img', body: cap, extra: { img, w: p.w, h: p.h } });
          // l'avviso arriva anche a chi non ha la chat aperta
          cloud.sendNotice(lobby.id, 'ann', 'Il Master ha mandato un’immagine' + (cap ? ': ' + cap : ''), { img }, null).catch(() => {});
          setSheet(null);
          setPlus(false);
          ov.toast('Inviata a tutti · avviso mandato');
        }}
      />
      <ImageGallery
        visible={sheet === 'gallery'}
        list={imgs}
        onClose={() => setSheet(null)}
        onOpen={(m) => {
          setSheet(null);
          setTimeout(() => openImg(m), 300);
        }}
      />
      {view != null && imgs[view] ? <ImageViewer list={imgs} at={view} who={(nickOf(imgs[view].from_user) + ' · MASTER').toUpperCase()} onClose={() => setView(null)} onAt={(i) => (markOpened(imgs[i].id), setView(i))} /> : null}
      {banner && !gm ? <ImageBanner m={banner} who={(nickOf(banner.from_user) + ' · MASTER').toUpperCase()} onOpen={() => openImg(banner)} onClose={() => setBanner(null)} /> : null}
      <NewChat
        lobbyMembers={lobby.members.filter((m) => m.id !== me)}
        visible={sheet === 'new'}
        onClose={() => setSheet(null)}
        onPick={async (ids, title) => {
          setSheet(null);
          if (ids.length === 1) {
            setOpen(dmKey(me, ids[0]));
            return;
          }
          try {
            const th = await chat.createThread(title, ids);
            setOpen('t:' + th);
            ov.toast('Gruppo segreto creato');
          } catch (e) {
            ov.toast(msg(e));
          }
        }}
      />
    </View>
  );
}

function DiceShare({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (n: number, why: string) => void }) {
  const c = useColors();
  const [n, setN] = useState(4);
  const [why, setWhy] = useState('');
  useEffect(() => {
    if (visible) setWhy('');
  }, [visible]);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Tira e condividi">
      <View style={{ gap: 12 }}>
        <Text style={[st.body, { color: c.muted }]}>Il tiro arriva nella chat con i dadi e i successi: lo vedono tutti quelli della conversazione.</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <Press onPress={() => setN((x) => Math.max(1, x - 1))} style={[st.round, { backgroundColor: c.soft }]} label="Un dado in meno">
            <Text style={[st.h3, { color: c.ink }]}>−</Text>
          </Press>
          <Text style={[st.big, { color: c.ink }]}>{n} dadi</Text>
          <Press onPress={() => setN((x) => Math.min(10, x + 1))} style={[st.round, { backgroundColor: c.soft }]} label="Un dado in più">
            <Text style={[st.h3, { color: c.ink }]}>+</Text>
          </Press>
        </View>
        <TextInput value={why} onChangeText={setWhy} maxLength={60} placeholder="Per cosa? Es. Destrezza + Furtività" placeholderTextColor="#93A7B2" style={[st.field, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Per cosa tiri" />
        <Press onPress={() => onSend(n, why.trim())} style={[st.bigBtn, { backgroundColor: RED }]}>
          <Text style={[st.bigBtnT]}>Tira {n} dadi</Text>
        </Press>
      </View>
    </BottomSheet>
  );
}

function MonShare({ visible, gmLobby, onClose, onSend }: { visible: boolean; gmLobby: string | null; onClose: () => void; onSend: (s: { sk: string; name: string; sub: string }) => void }) {
  if (gmLobby) return <MonShareGm visible={visible} lobby={gmLobby} onClose={onClose} onSend={onSend} />;
  return <MonShareMine visible={visible} onClose={onClose} onSend={onSend} />;
}

/** una casella del Pokémon da mostrare */
function MonPick({ si, name, sub, onSend }: { si: number | undefined; name: string; sub: string; onSend: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onSend} style={[st.pick, { backgroundColor: c.soft }]} label={'Mostra ' + name + (sub ? ', ' + sub : '')}>
      {si != null && SPRITES[si] ? <Image source={SPRITES[si]} style={{ width: 54, height: 54 }} contentFit="contain" /> : null}
      <Text style={[st.small, { color: c.ink, fontFamily: F.bodyBold }]} numberOfLines={1}>
        {name}
      </Text>
    </Press>
  );
}

/** giocatore: i Pokémon delle sue schede */
function MonShareMine({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (s: { sk: string; name: string; sub: string }) => void }) {
  const c = useColors();
  const sheets = useMySheets();
  const list = [...sheets.filter((s) => s.team), ...sheets.filter((s) => !s.team)].filter((s) => !s.wild).slice(0, 30);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Mostra un Pokémon">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.length ? (
          list.map((s) => {
            const types = (s.types ?? []).map((t) => TYPE_IT[t] ?? t).join(' / ');
            const sub = RANKS[s.rank] + (types ? ' · ' + types : '') + ' · PS ' + s.hp + '/' + hpMax(s);
            return <MonPick key={s.id} si={spByKey[s.sk]} name={s.name} sub={sub} onSend={() => onSend({ sk: s.sk, name: s.name, sub })} />;
          })
        ) : (
          <Text style={[st.body, { color: c.muted }]}>Non hai ancora Pokémon da mostrare.</Text>
        )}
      </View>
    </BottomSheet>
  );
}

const typesOf = (i: number) => (P[i]?.t ?? []).map((t) => TYPE_IT[t] ?? t).join(' / ');

/** Master: i Pokémon dei suoi NPC e qualunque Pokémon del Pokédex (non le sue schede da giocatore) */
function MonShareGm({ visible, lobby, onClose, onSend }: { visible: boolean; lobby: string; onClose: () => void; onSend: (s: { sk: string; name: string; sub: string }) => void }) {
  const c = useColors();
  const { list } = useNpcs(visible ? lobby : null);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (visible) setQ('');
  }, [visible]);
  const npcMons = (list ?? []).flatMap((n) => n.data.team.map((m, k) => ({ key: n.id + ':' + k, sk: m.sk, rank: m.rank, who: n.data.name || 'NPC' }))).slice(0, 24);
  const nq = norm(q.trim());
  const dex = nq ? P.filter((p) => norm(pname(p)).includes(nq) || String(p.d) === nq).sort((a, b) => Number(!norm(a.n).startsWith(nq)) - Number(!norm(b.n).startsWith(nq))).slice(0, 24) : [];
  const Lab = ({ t }: { t: string }) => <Text style={[st.mono, { color: c.muted, marginTop: 6 }]}>{t}</Text>;
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Mostra un Pokémon">
      <View style={{ gap: 8 }}>
        <TextInput value={q} onChangeText={setQ} maxLength={30} placeholder="Cerca nel Pokédex: nome o numero" placeholderTextColor="#93A7B2" style={[st.field, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Cerca un Pokémon nel Pokédex" />
        {nq ? (
          <>
            <Lab t="DAL POKÉDEX" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {dex.length ? (
                dex.map((p) => <MonPick key={p.i} si={p.i} name={pname(p)} sub={typesOf(p.i)} onSend={() => onSend({ sk: speciesKey(p), name: pname(p), sub: typesOf(p.i) })} />)
              ) : (
                <Text style={[st.body, { color: c.muted }]}>Nessun Pokémon con questo nome.</Text>
              )}
            </View>
          </>
        ) : (
          <>
            <Lab t="POKÉMON DEI TUOI NPC" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {npcMons.length ? (
                npcMons.map((m) => {
                  const si = spByKey[m.sk];
                  const sub = RANKS[m.rank] + (si != null && typesOf(si) ? ' · ' + typesOf(si) : '') + ' · di ' + m.who;
                  return <MonPick key={m.key} si={si} name={monName(m.sk)} sub={sub} onSend={() => onSend({ sk: m.sk, name: monName(m.sk), sub })} />;
                })
              ) : (
                <Text style={[st.body, { color: c.muted }]}>{list == null ? 'Carico i tuoi NPC…' : 'I tuoi NPC non hanno ancora Pokémon. Cerca qui sopra per mostrarne uno qualsiasi del Pokédex.'}</Text>
              )}
            </View>
          </>
        )}
      </View>
    </BottomSheet>
  );
}

function NewChat({ lobbyMembers, visible, onClose, onPick }: { lobbyMembers: { id: string; role: string; name: string }[]; visible: boolean; onClose: () => void; onPick: (ids: string[], title: string) => void }) {
  const c = useColors();
  const [sel, setSel] = useState<string[]>([]);
  const [name, setName] = useState('');
  useEffect(() => {
    if (visible) {
      setSel([]);
      setName('');
    }
  }, [visible]);
  const many = sel.length > 1;
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Nuova chat">
      <View style={{ gap: 10 }}>
        <Text style={[st.body, { color: c.muted }]}>Scegli una persona per una chat a due, o più persone per un gruppo segreto.</Text>
        {lobbyMembers.map((m) => {
          const on = sel.includes(m.id);
          return (
            <Press key={m.id} role="checkbox" selected={on} onPress={() => setSel((x) => (on ? x.filter((y) => y !== m.id) : [...x, m.id]))} style={[st.row, { backgroundColor: on ? c.soft : c.surface, borderWidth: 2, borderColor: on ? c.ink : c.line }]}>
              <Face s={{ n: m.name || '?', c: m.role === 'gm' ? c.deep : SCAN }} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={[st.rowT, { color: c.ink }]}>{m.name || 'Giocatore'}</Text>
                <Text style={[st.mono, { color: c.muted }]}>{m.role === 'gm' ? 'MASTER' : 'GIOCATORE'}</Text>
              </View>
              <View style={[st.chk, { backgroundColor: on ? c.deep : 'transparent', borderColor: on ? c.deep : c.line }]}>{on ? <Text style={{ color: '#FFFFFF', fontFamily: F.bodyBold }}>✓</Text> : null}</View>
            </Press>
          );
        })}
        {many ? (
          <TextInput value={name} onChangeText={setName} maxLength={40} placeholder="Nome del gruppo (facoltativo)" placeholderTextColor="#93A7B2" style={[st.field, { backgroundColor: c.soft, color: c.ink }]} accessibilityLabel="Nome del gruppo" />
        ) : null}
        <Press onPress={() => sel.length && onPick(sel, name.trim())} disabled={!sel.length} style={[st.bigBtn, { backgroundColor: sel.length ? c.deep : '#B7C9D3' }]}>
          <Text style={st.bigBtnT}>{many ? 'Crea il gruppo segreto' : sel.length ? 'Apri la chat' : 'Scegli almeno una persona'}</Text>
        </Press>
      </View>
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  asB: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 180 },
  asT: { fontFamily: F.bodyBold, fontSize: 13 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22, marginHorizontal: 16, marginBottom: 8 },
  tab: { flex: 1, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  tabT: { fontFamily: F.bodyBold, fontSize: 14 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  badgeT: { fontFamily: F.monoBold, fontSize: 10.5, color: '#FFFFFF' },
  card: { borderRadius: 22, padding: 14, gap: 6 },
  h3: { fontFamily: F.display, fontSize: 16 },
  big: { fontFamily: F.display, fontSize: 24 },
  body: { fontFamily: F.body, fontSize: 13.5, lineHeight: 19 },
  small: { fontFamily: F.body, fontSize: 12.5 },
  mono: { fontFamily: F.monoBold, fontSize: 10, letterSpacing: 0.6 },
  time: { fontFamily: F.mono, fontSize: 9.5 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1 },
  back: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  gm: { borderRadius: 18, padding: 12, gap: 6, backgroundColor: '#0E7EA1', borderWidth: 1.5, borderColor: SCAN },
  gmTag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: RED, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  gmDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFD9D2' },
  gmTagT: { fontFamily: F.monoBold, fontSize: 9.5, color: '#FFFFFF', letterSpacing: 0.6 },
  gmT: { fontFamily: F.mono, fontSize: 13, lineHeight: 19, color: '#FFFFFF' },
  ooc: { borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 },
  oocT: { fontFamily: F.body, fontSize: 13.5, fontStyle: 'italic' },
  rp: { borderRadius: 18, paddingVertical: 10, paddingHorizontal: 13 },
  rpT: { fontFamily: F.body, fontSize: 14.5, lineHeight: 20 },
  dice: { borderRadius: 18, padding: 12, gap: 8, backgroundColor: INK },
  die: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dieT: { fontFamily: F.monoBold, fontSize: 15, color: '#FFFFFF' },
  diceR: { fontFamily: F.bodyBold, fontSize: 14, color: '#FFFFFF' },
  mon: { borderRadius: 18, padding: 12, gap: 6, minWidth: 220 },
  monImg: { width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  monN: { fontFamily: F.display, fontSize: 18 },
  ro: { marginHorizontal: 16, borderRadius: 16, padding: 12 },
  composer: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  seg: { flexDirection: 'row', borderRadius: 16, padding: 3 },
  segB: { flex: 1, height: 30, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segT: { fontFamily: F.bodyBold, fontSize: 12 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 42, maxHeight: 120, borderRadius: 21, paddingHorizontal: 14, paddingVertical: 10, fontFamily: F.body, fontSize: 15 },
  galB: { height: 36, paddingHorizontal: 10, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6 },
  plusB: { flexGrow: 1, height: 40, paddingHorizontal: 14, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  plusT: { fontFamily: F.bodyBold, fontSize: 13 },
  priv: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22 },
  rowT: { fontFamily: F.bodyBold, fontSize: 15 },
  role: { borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  roleT: { fontFamily: F.monoBold, fontSize: 9 },
  newB: { borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', padding: 14, alignItems: 'center', gap: 2 },
  field: { minHeight: 46, borderRadius: 14, paddingHorizontal: 12, fontFamily: F.body, fontSize: 15 },
  bigBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  bigBtnT: { fontFamily: F.bodyBold, fontSize: 15, color: '#FFFFFF' },
  pick: { width: '31%', flexGrow: 1, borderRadius: 18, padding: 8, alignItems: 'center', gap: 2 },
  chk: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});

/** riga «Chat» nella pagina della lobby (bozze L1 e L2): apre la chat, con i messaggi non letti */
export function ChatEntry({ lobby }: { lobby: string }) {
  const nav = useNavChat();
  const chat = useLobbyChat(lobby);
  return (
    <Press onPress={() => nav.push({ name: 'chat', id: lobby })} style={[st.row, { backgroundColor: '#13202A' }]} label="Apri la chat della lobby">
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#2E9E62', alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M4 5h16v11H9l-5 4z" />
        </Svg>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[st.rowT, { color: '#FFFFFF' }]}>Chat</Text>
        <Text style={[st.small, { color: '#9FB3BF' }]}>Gruppo in personaggio e chat private</Text>
      </View>
      {chat.total ? (
        <View style={st.badge}>
          <Text style={st.badgeT}>{chat.total}</Text>
        </View>
      ) : null}
    </Press>
  );
}
