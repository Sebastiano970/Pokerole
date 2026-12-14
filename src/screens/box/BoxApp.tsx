// App Box (fase 3.2–3.3): squadra in alto, Box da 30 posti sfogliabili, scheda selezionata in basso.
// Tocca un Pokémon per sceglierlo, poi un posto vuoto per spostarlo lì. Se il Box è pieno propone dove metterlo.
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { ScrollView } from '../../ui/scroll';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useColors, useMySheets, useSheetActions, useTrainer } from '../../state/store';
import { useNav } from '../../state/nav';
import { useOverlay, BottomSheet } from '../../ui/overlay';
import { Image } from '../../ui/Img';
import { ART, SPRITES } from '../../data/images';
import { spByKey } from '../../core/db';
import { RANKS, TYPE_IT, typeColor, typeInk } from '../../core/constants';
import { hpMax } from '../../core/rules';
import { BOX_SIZE, TEAM_MAX, boxLayout, boxName, freeIn, fullOptions, type Place } from '../../core/box';
import type { Sheet } from '../../core/types';
import { RankBall } from '../../ui/kit';
import { F } from '../../ui/theme';
import { Capsule } from '../shell/Capsule';
import { CrtBox } from '../../ui/CrtBox';
import { IconSearch } from '../../ui/icons';
import { useShellMaybe } from '../shell/ShellCtx';
import { thumbOf } from '../../ui/shiny';

function Mon({ s, size }: { s: Sheet; size: number }) {
  const si = spByKey[s.sk];
  return si != null ? <Image source={thumbOf(si, s.sh) || ART[si]} style={{ width: size, height: size }} contentFit="contain" recyclingKey={s.id + (s.sh ? '*' : '')} /> : null;
}

/** colore del tipo schiarito verso il bianco (sfondo tondo della squadra, come nella bozza) */
function tint(hex: string, k = 0.8) {
  const n = parseInt(hex.slice(1), 16);
  const m = (v: number) => Math.round(v + (255 - v) * k);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => m(v).toString(16).padStart(2, '0')).join('');
}

function Halo({ color, id }: { color: string; id: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.75" stopColor={color} />
          <Stop offset="1" stopColor={color} />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={50} fill={`url(#${id})`} />
    </Svg>
  );
}

function Arrow({ d, color }: { d: string; color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={d} />
    </Svg>
  );
}

export function BoxApp() {
  const c = useColors();
  const nav = useNav();
  const ov = useOverlay();
  const sh = useShellMaybe();
  const { width } = useWindowDimensions();
  const { t, upd } = useTrainer();
  const mine = useMySheets();
  const { updateSheet } = useSheetActions();
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [full, setFull] = useState<{ id: string; box: number } | null>(null);
  const [rename, setRename] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [find, setFind] = useState<string | null>(null);
  const team = useMemo(() => mine.filter((s) => s.team && !s.wild).slice(0, TEAM_MAX), [mine]);
  const L = useMemo(() => boxLayout(mine, t.boxes?.length ?? 1), [mine, t.boxes]);
  const nBox = L.boxes.length;
  const b = Math.min(cur, nBox - 1);
  const byId = useMemo(() => Object.fromEntries(mine.map((s) => [s.id, s])), [mine]);
  const selS = sel ? byId[sel] : null;
  const boxedTotal = Object.keys(L.at).length;
  const cell = Math.floor((Math.min(width, 520) - 32 - 20 - 5 * 6) / 6);
  const tcell = Math.floor((Math.min(width, 520) - 32 - 24 - 5 * 6) / 6);

  const putAt = (id: string, p: Place) => {
    updateSheet(id, (x) => {
      x.team = false;
      x.box = p.box;
      x.slot = p.slot;
    });
    setSel(null);
    setMsg((byId[id]?.name || 'Il Pokémon') + ' è nel ' + boxName(t.boxes, p.box) + '.');
  };
  // manda nel Box corrente; se è pieno chiede dove
  const toBox = (id: string, box = b) => {
    const k = L.boxes[box]?.indexOf(null) ?? -1;
    if (k >= 0) return putAt(id, { box, slot: k });
    setFull({ id, box });
  };
  const toTeam = (id: string) => {
    if (team.length >= TEAM_MAX) {
      ov.toast('La squadra è piena: metti prima un Pokémon nel Box');
      return;
    }
    updateSheet(id, (x) => (x.team = true));
    setSel(null);
    setMsg((byId[id]?.name || 'Il Pokémon') + ' è in squadra.');
  };
  const newBox = () => {
    const n = nBox;
    upd((x) => {
      const names = (x.boxes ?? []).slice();
      while (names.length < n) names.push('');
      names.push('');
      x.boxes = names;
    });
    return n;
  };
  const tapSlot = (k: number) => {
    const id = L.boxes[b][k];
    if (id) return setSel((v) => (v === id ? null : id));
    if (sel) putAt(sel, { box: b, slot: k });
  };

  const selWhere = selS ? (selS.team ? 'IN SQUADRA' : boxName(t.boxes, L.at[selS.id]?.box ?? 0).toUpperCase()) : '';
  const opts = full ? fullOptions(L, full.box).slice(0, 2) : [];
  const fullS = full ? byId[full.id] : null;
  const hint = msg || (boxedTotal ? 'Tocca un Pokémon per vederlo. In Squadra ne stanno al massimo ' + TEAM_MAX + ': gli altri restano qui, divisi in Box da ' + BOX_SIZE + '.' : 'Il Box è vuoto. Dalla squadra puoi mandare qui chi non porti con te.');
  const used = BOX_SIZE - freeIn(L.boxes, b);
  const found = find == null ? [] : mine.filter((s) => !s.wild && (s.team || L.at[s.id]) && (s.name + ' ' + s.sk).toLowerCase().includes(find.trim().toLowerCase())).slice(0, 40);

  return (
    <View style={{ flex: 1 }}>
      <Capsule
        title="Box"
        led="#FFB800"
        sub={boxedTotal + ' POKÉMON'}
        right={
          <Pressable onPress={() => setFind('')} style={[st.round, { backgroundColor: c.surface, borderColor: c.line }]} accessibilityRole="button" accessibilityLabel="Cerca nel Box">
            <IconSearch color={c.ink} size={18} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: (sh?.barH ?? 0) + (selS ? 200 : 150), gap: 12, alignItems: 'center' }}>
        <View style={[st.panel, { backgroundColor: c.surface, width: '100%', maxWidth: 520 }]}>
          <View style={st.rowH}>
            <Text style={[st.h, { color: c.ink }]}>Squadra</Text>
            <Text style={[st.mono, { color: c.muted }]}>{team.length + ' / ' + TEAM_MAX}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {Array.from({ length: TEAM_MAX }, (_, i) => {
              const s = team[i];
              return s ? (
                <Pressable key={s.id} onPress={() => setSel((v) => (v === s.id ? null : s.id))} style={[st.tSlot, { flex: 1, aspectRatio: 1, borderColor: sel === s.id ? c.ink : 'transparent' }]} accessibilityRole="button" accessibilityLabel={s.name + ' in squadra'}>
                  <Halo color={tint(typeColor(s.types[0]))} id={'bt' + i} />
                  <View style={{ position: 'relative', zIndex: 1 }}>
                    <Mon s={s} size={Math.round(tcell * 0.84)} />
                  </View>
                  <View style={[st.tb, { zIndex: 2 }]}>
                    <RankBall rank={RANKS[s.rank]} size={16} />
                  </View>
                </Pressable>
              ) : (
                <View key={'e' + i} style={[st.tSlot, { flex: 1, aspectRatio: 1, borderWidth: 1.5, borderColor: '#93A7B2', borderStyle: 'dashed' }]} accessibilityLabel="Posto libero">
                  <Text style={{ color: '#93A7B2', fontFamily: F.bodyBold, fontSize: 16 }}>+</Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={[st.switch, { width: '100%', maxWidth: 520 }]}>
          <Pressable onPress={() => setCur(Math.max(0, b - 1))} disabled={b === 0} style={[st.arrow, { backgroundColor: c.surface, borderColor: c.line, opacity: b === 0 ? 0.4 : 1 }]} accessibilityRole="button" accessibilityLabel="Box precedente">
            <Arrow d="M15 6l-6 6 6 6" color={c.ink} />
          </Pressable>
          <Pressable onPress={() => setRename(boxName(t.boxes, b))} style={st.boxPill} accessibilityRole="button" accessibilityLabel={'Rinomina ' + boxName(t.boxes, b)}>
            <Text style={st.boxN} numberOfLines={1}>
              {boxName(t.boxes, b)}
            </Text>
            <Text style={[st.boxS, { color: used >= BOX_SIZE ? '#FF8A78' : '#9FB3BF' }]}>{(t.boxes?.[b] ? 'BOX ' + (b + 1) + ' · ' : '') + used + '/' + BOX_SIZE + (used >= BOX_SIZE ? ' · PIENO' : '')}</Text>
          </Pressable>
          <Pressable
            onPress={() => (b < nBox - 1 ? setCur(b + 1) : setCur(newBox()))}
            style={[st.arrow, { backgroundColor: c.surface, borderColor: c.line }]}
            accessibilityRole="button"
            accessibilityLabel={b < nBox - 1 ? 'Box successivo' : 'Nuovo Box'}
          >
            <Arrow d={b < nBox - 1 ? 'M9 6l6 6-6 6' : 'M12 5v14 M5 12h14'} color={c.ink} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {L.boxes.map((_, i) => (
            <Pressable key={i} onPress={() => setCur(i)} hitSlop={6} accessibilityRole="button" accessibilityLabel={boxName(t.boxes, i)}>
              <View style={{ width: i === b ? 22 : 6, height: 6, borderRadius: 3, backgroundColor: i === b ? c.ink : '#B7D4E0' }} />
            </Pressable>
          ))}
        </View>

        <View style={[st.grid, { width: '100%', maxWidth: 520 }, c.dark && { backgroundColor: c.soft, borderColor: c.line }]}>
          <View style={st.gridLines} pointerEvents="none">
            {Array.from({ length: 120 }, (_, k) => (
              <View key={k} style={[st.gridLine, { top: k * 4 }]} />
            ))}
          </View>
          {L.boxes[b].map((id, k) => {
            const s = id ? byId[id] : null;
            const on = !!s && sel === s.id;
            return (
              <Pressable
                key={k}
                onPress={() => tapSlot(k)}
                style={[
                  st.slot,
                  { width: cell, height: cell },
                  s ? [st.slotOn, c.dark && { backgroundColor: c.surface, borderBottomColor: c.line }] : sel ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#2E9E62', backgroundColor: 'rgba(255,255,255,0.6)' } : [st.slotOff, c.dark && { backgroundColor: 'rgba(255,255,255,0.05)' }],
                  on && { borderWidth: 2, borderColor: c.ink },
                ]}
                accessibilityRole="button"
                accessibilityLabel={s ? s.name : sel ? 'Posto libero: sposta qui' : 'Posto libero'}
              >
                {s ? (
                  <>
                    <Mon s={s} size={Math.round(cell * 0.86)} />
                    <View style={st.rb}>
                      <RankBall rank={RANKS[s.rank]} size={13} />
                    </View>
                  </>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {!selS ? <CrtBox text={hint} style={[st.roto, { bottom: (sh?.barH ?? 0) + 34 }]} /> : null}

      {selS ? (
        <View style={[st.dock, { bottom: (sh?.barH ?? 0) + 10, backgroundColor: c.surface, shadowColor: c.shadow }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[st.dockArt, { backgroundColor: c.soft }]}>
              <Mon s={selS} size={56} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={[st.h, { color: c.ink, flexShrink: 1 }]} numberOfLines={1}>
                  {selS.name}
                </Text>
                <RankBall rank={RANKS[selS.rank]} size={16} />
              </View>
              <Text style={[st.mono, { color: c.muted }]}>{selWhere}</Text>
              <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                {selS.types.map((ty) => (
                  <View key={ty} style={[st.chip, { backgroundColor: typeColor(ty) }]}>
                    <Text style={[st.chipT, { color: typeInk(ty) }]}>{TYPE_IT[ty]}</Text>
                  </View>
                ))}
                <View style={[st.chip, { backgroundColor: c.soft }]}>
                  <Text style={[st.chipT, { color: c.ink }]}>{'PS ' + selS.hp + '/' + hpMax(selS)}</Text>
                </View>
              </View>
            </View>
            <Pressable onPress={() => setSel(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Chiudi">
              <Arrow d="M6 6l12 12 M18 6L6 18" color={c.muted} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => (selS.team ? toBox(selS.id) : toTeam(selS.id))} style={[st.btn, { backgroundColor: c.ink, flex: 1 }]} accessibilityRole="button">
              <Text style={[st.btnT, { color: c.bg }]}>{selS.team ? 'Metti nel ' + boxName(t.boxes, b) : 'Porta in squadra'}</Text>
            </Pressable>
            <Pressable onPress={() => nav.push({ name: 'sheet', id: selS.id })} style={[st.btn, { backgroundColor: c.soft, paddingHorizontal: 20 }]} accessibilityRole="button">
              <Text style={[st.btnT, { color: c.ink }]}>Scheda</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <BottomSheet visible={!!full} onClose={() => setFull(null)} title={full ? boxName(t.boxes, full.box) + ' è pieno' : ''}>
        {full && fullS ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={[st.dockArt, { backgroundColor: c.soft }]}>
                <Mon s={fullS} size={56} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.h, { color: c.ink }]}>{fullS.name + ' non ci sta!'}</Text>
                <Text style={[st.p, { color: c.muted }]}>{'Il ' + boxName(t.boxes, full.box) + ' ha 30 Pokémon su 30. Dove lo mettiamo?'}</Text>
              </View>
            </View>
            {opts.map((o) => (
              <Pressable
                key={o.box}
                onPress={() => {
                  putAt(full.id, { box: o.box, slot: L.boxes[o.box].indexOf(null) });
                  setCur(o.box);
                  setFull(null);
                }}
                style={[st.opt, { backgroundColor: c.soft }]}
                accessibilityRole="button"
              >
                <Text style={[st.optT, { color: c.ink }]}>{'Nel ' + boxName(t.boxes, o.box)}</Text>
                <Text style={[st.p, { color: c.muted }]}>{o.free === 1 ? '1 posto libero' : o.free + ' posti liberi'}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => {
                const nb = newBox();
                putAt(full.id, { box: nb, slot: 0 });
                setCur(nb);
                setFull(null);
              }}
              style={[st.opt, { backgroundColor: c.soft }]}
              accessibilityRole="button"
            >
              <Text style={[st.optT, { color: c.ink }]}>{'Crea il Box ' + (nBox + 1)}</Text>
              <Text style={[st.p, { color: c.muted }]}>Un Box nuovo, vuoto, da 30 posti</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setCur(full.box);
                setFull(null);
                setSel(null);
                setMsg('Scegli un Pokémon del ' + boxName(t.boxes, full.box) + ' da portare in squadra o in un altro Box: così si libera un posto.');
              }}
              style={[st.opt, { backgroundColor: c.soft }]}
              accessibilityRole="button"
            >
              <Text style={[st.optT, { color: c.ink }]}>Libera un posto</Text>
              <Text style={[st.p, { color: c.muted }]}>Sposta prima un altro Pokémon da questo Box</Text>
            </Pressable>
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet visible={find != null} onClose={() => setFind(null)} title="Cerca nel Box">
        <View style={{ gap: 10 }}>
          <View style={[st.findIn, { backgroundColor: c.soft }]}>
            <IconSearch color={c.muted} size={18} />
            <TextInput value={find ?? ''} onChangeText={setFind} autoFocus placeholder="Nome o specie" placeholderTextColor={c.muted} autoCorrect={false} style={[st.findT, { color: c.ink }]} accessibilityLabel="Cerca nel Box" />
          </View>
          {found.length ? (
            found.map((s) => {
              const at = L.at[s.id];
              return (
                <Pressable
                  key={s.id}
                  onPress={() => {
                    if (!s.team && at) setCur(at.box);
                    setSel(s.id);
                    setFind(null);
                  }}
                  style={[st.findRow, { backgroundColor: c.soft }]}
                  accessibilityRole="button"
                >
                  <Mon s={s} size={40} />
                  <Text style={[st.optT, { color: c.ink, flex: 1 }]} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={[st.mono, { color: c.muted }]}>{s.team ? 'SQUADRA' : boxName(t.boxes, at?.box ?? 0).toUpperCase()}</Text>
                </Pressable>
              );
            })
          ) : (
            <Text style={[st.p, { color: c.muted }]}>{find ? 'Nessun Pokémon con questo nome.' : 'Scrivi un nome per trovarlo.'}</Text>
          )}
        </View>
      </BottomSheet>

      <BottomSheet visible={rename != null} onClose={() => setRename(null)} title="Nome del Box">
        <View style={{ gap: 12 }}>
          <TextInput value={rename ?? ''} onChangeText={(v) => setRename(v.slice(0, 20))} autoFocus style={[st.in, { color: c.ink, backgroundColor: c.soft }]} accessibilityLabel="Nome del Box" />
          <Pressable
            onPress={() => {
              const v = (rename ?? '').trim();
              upd((x) => {
                const names = (x.boxes ?? []).slice();
                while (names.length <= b) names.push('');
                names[b] = v === 'Box ' + (b + 1) ? '' : v;
                x.boxes = names;
              });
              setRename(null);
            }}
            style={[st.btn, { backgroundColor: c.ink }]}
            accessibilityRole="button"
          >
            <Text style={[st.btnT, { color: c.bg }]}>Salva</Text>
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}

const st = StyleSheet.create({
  panel: { borderRadius: 22, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tb: { position: 'absolute', right: -2, bottom: -2 },
  boxPill: { flex: 1, height: 44, borderRadius: 22, backgroundColor: '#13202A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 12 },
  boxS: { fontFamily: F.mono, fontSize: 10 },
  gridLines: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 24, overflow: 'hidden' },
  gridLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(27,166,207,0.06)' },
  slotOn: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#B7D4E0' },
  slotOff: { backgroundColor: 'rgba(255,255,255,0.45)' },
  roto: { position: 'absolute', left: 16, right: 16, zIndex: 3 },
  findIn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 16, paddingHorizontal: 14 },
  findT: { flex: 1, fontFamily: F.body, fontSize: 16 },
  findRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  rowH: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  h: { fontFamily: F.display, fontSize: 16 },
  p: { fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  mono: { fontFamily: F.mono, fontSize: 10.5 },
  tSlot: { borderRadius: 999, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  rb: { position: 'absolute', right: 2, bottom: 2 },
  switch: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  boxN: { fontFamily: F.display, fontSize: 16, color: '#FFFFFF', flexShrink: 1 },
  grid: { borderRadius: 24, padding: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', backgroundColor: '#DCEBF1', borderWidth: 1.5, borderColor: '#B7D4E0' },
  slot: { borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dock: { position: 'absolute', left: 12, right: 12, borderRadius: 24, padding: 14, gap: 12, shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  dockArt: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  chipT: { fontFamily: F.bodyBold, fontSize: 11 },
  btn: { height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bodyBold, fontSize: 14.5 },
  opt: { borderRadius: 18, padding: 14, gap: 2 },
  optT: { fontFamily: F.bodyBold, fontSize: 15 },
  in: { height: 50, borderRadius: 16, paddingHorizontal: 14, fontFamily: F.body, fontSize: 16 },
});
