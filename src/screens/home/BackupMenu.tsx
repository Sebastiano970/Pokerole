// Menu: modalità Master, poi Esporta / Importa: una scheda per file (da passare agli altri giocatori) oppure tutte in un backup
import { useEffect, useState, useSyncExternalStore } from 'react';
import { allArtState, artSaved, downloadAllArt, onAllArt } from '../../ui/artCache';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { inkOn } from '../../ui/components/accent';
import { Image } from '../../ui/Img';
import { useCloud, useEncounters, useMySheets, useSettings } from '../../state/store';
import type { Sheet } from '../../core/types';
import { spByKey } from '../../core/db';
import { exportBackup, exportSheets, importBackup, importSheetFiles } from '../../core/backup';
import { SPRITES } from '../../data/images';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { SidePanel } from '../../ui/overlays/SidePanel';
import { useShellMaybe } from '../shell/ShellCtx';
import { Btn, Muted, useAccent } from '../../ui/kit';
import { IconCheck, IconChevron } from '../../ui/icons';
import { F } from '../../ui/theme';
import { CondChip } from '../sheet/CondChip';
import { CloudLogin, statusText } from './CloudSection';
import { LinearGradient } from 'expo-linear-gradient';
import { useNav } from '../../state/nav';
import { ThemeSwitch } from './ThemeSwitch';
import { Segmented } from '../../ui/components/Segmented';
import type { RollMode } from '../../state/settings';

type Action = 'expOne' | 'expAll' | 'impOne' | 'impAll';

/** riga del menu: titolo, spiegazione, freccia (se porta da qualche parte) */
/** telefono: scarica tutte le illustrazioni dei Pokémon per averle anche senza rete */
export function ArtRow() {
  const ov = useOverlay();
  const st8 = useSyncExternalStore(onAllArt, allArtState);
  const [info, setInfo] = useState(() => artSaved());
  useEffect(() => {
    if (!st8.running) setInfo(artSaved());
  }, [st8.running]);
  const full = info.saved >= info.total;
  const start = () =>
    ov.confirm(
      'Scaricare tutte le illustrazioni?',
      'Sono circa 25 MB: meglio con il Wi-Fi. Restano salvate sul telefono e le vedi anche senza rete. Ne hai già ' + info.saved + ' su ' + info.total + '.',
      'Scarica',
      async () => {
        const okAll = await downloadAllArt();
        ov.toast(okAll ? 'Illustrazioni salvate: ora le vedi anche senza rete' : 'Download interrotto: controlla la rete e riprova, quelle già salvate restano');
      },
    );
  return (
    <Row
      label="Illustrazioni senza rete"
      sub={st8.running ? 'Scarico… ' + Math.round((st8.done / Math.max(1, st8.total)) * 100) + '%' : full ? 'Tutte salvate sul telefono (' + info.total + ')' : info.saved + ' su ' + info.total + ' salvate: tocca per scaricarle tutte'}
      onPress={st8.running || full ? undefined : start}
    />
  );
}

function Row({ label, sub, onPress }: { label: string; sub: string; onPress?: () => void }) {
  const { c } = useSettings();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [st.mrow, { borderBottomColor: c.line, opacity: pressed ? 0.6 : 1 }]} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={{ flex: 1 }}>
        <Text style={[st.mT, { color: c.ink }]}>{label}</Text>
        <Text style={[st.mS, { color: c.muted }]}>{sub}</Text>
      </View>
      {onPress ? <IconChevron dir="right" size={18} color={c.muted} /> : null}
    </Pressable>
  );
}

/** scelta delle schede da esportare, ognuna nel suo file */
export function ExportPicker({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useSettings();
  const tint = useAccent();
  const ov = useOverlay();
  const mine = useMySheets();
  const enc = useEncounters();
  const sheets = [...mine, ...enc];
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const chosen = sheets.filter((s) => sel[s.id]);
  const only = (f: (s: Sheet) => boolean) => setSel(Object.fromEntries(sheets.filter(f).map((s) => [s.id, true])));
  const allOn = sheets.length > 0 && chosen.length === sheets.length;
  const teamOn = sheets.some((s) => s.team) && chosen.length === sheets.filter((s) => s.team).length && chosen.every((s) => s.team);
  const boxOn = sheets.some((s) => !s.team && !s.wild) && chosen.length === sheets.filter((s) => !s.team && !s.wild).length && chosen.every((s) => !s.team && !s.wild);

  const go = async () => {
    try {
      const n = await exportSheets(chosen);
      if (n == null) return;
      onClose();
      setSel({});
      ov.toast(n === 1 ? 'Scheda esportata' : n + ' schede esportate, una per file');
    } catch (e) {
      ov.toast('Esportazione non riuscita: ' + (e instanceof Error ? e.message : String(e)));
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Esporta scheda">
      <Muted style={{ marginBottom: 10 }}>
        Ogni Pokémon scelto va in un file a parte, così puoi mandare a ogni giocatore il suo. Con più schede scegli la cartella dove salvarle.
      </Muted>
      <View style={st.chips}>
        <CondChip label="Tutte" bg={tint} fg="#fff" on={allOn} onPress={() => (allOn ? setSel({}) : only(() => true))} />
        <CondChip label="Squadra" bg={tint} fg="#fff" on={teamOn} onPress={() => (teamOn ? setSel({}) : only((s) => !!s.team))} />
        <CondChip label="Box (anche i selvatici catturati)" bg={tint} fg="#fff" on={boxOn} onPress={() => (boxOn ? setSel({}) : only((s) => !s.team && !s.wild))} />
      </View>
      <View style={{ gap: 6, marginTop: 12 }}>
        {!sheets.length ? <Muted>Non hai ancora nessuna scheda.</Muted> : null}
        {sheets.map((s) => {
          const on = !!sel[s.id];
          const si = spByKey[s.sk];
          return (
            <Pressable
              key={s.id}
              onPress={() => setSel((x) => ({ ...x, [s.id]: !on }))}
              style={({ pressed }) => [st.row, { backgroundColor: pressed ? c.line : c.soft }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[st.box, { borderColor: on ? tint : c.line, backgroundColor: on ? tint : 'transparent' }]}>{on ? <IconCheck color={inkOn(tint)} size={14} /> : null}</View>
              {si != null ? <Image source={SPRITES[si]} style={{ width: 36, height: 36 }} contentFit="contain" /> : null}
              <View style={{ flex: 1 }}>
                <Text style={[st.rowT, { color: c.ink }]} numberOfLines={1}>{s.name || s.species}</Text>
                <Text style={[st.rowS, { color: c.muted }]} numberOfLines={1}>{(s.name !== s.species ? s.species + ' · ' : '') + (s.wild ? 'Incontro' : s.team ? 'Squadra' : 'Box')}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Btn
        kind="primary"
        label={chosen.length ? (chosen.length === 1 ? 'Esporta 1 scheda' : 'Esporta ' + chosen.length + ' schede, una per file') : 'Scegli almeno una scheda'}
        disabled={!chosen.length}
        onPress={go}
        style={{ marginTop: 14 }}
      />
    </BottomSheet>
  );
}

/** interruttore della modalità Master */
export function MasterRow({ onDone }: { onDone: () => void }) {
  const { c, master, setMaster } = useSettings();
  const ov = useOverlay();
  const flip = () => {
    if (master) {
      setMaster(false);
      onDone();
      ov.toast('Modalità giocatore: Selvatici e incontri sono nascosti');
      return;
    }
    onDone();
    setTimeout(
      () =>
        ov.confirm('Modalità Master', 'Vedrai anche il generatore dei Pokémon selvatici e gli incontri casuali. I giocatori non dovrebbero attivarla.', 'Sono il Master', () => {
          setMaster(true);
          ov.toast('Modalità Master attiva');
        }),
      320,
    );
  };
  return (
    <Pressable onPress={flip} style={({ pressed }) => [st.mRow, { backgroundColor: pressed ? c.line : c.soft }]} accessibilityRole="switch" accessibilityState={{ checked: master }}>
      <View style={{ flex: 1 }}>
        <Text style={[st.itemT, { color: c.ink }]}>Modalità Master</Text>
        <Text style={[st.itemS, { color: c.muted }]}>{master ? 'Attiva: vedi tutto, anche Selvatici e incontri' : 'Spenta: i giocatori non vedono Selvatici e incontri'}</Text>
      </View>
      <View style={[st.sw, { backgroundColor: master ? c.ink : c.line }]}>
        <View style={[st.knob, { backgroundColor: master ? c.bg : c.surface, alignSelf: master ? 'flex-end' : 'flex-start' }]} />
      </View>
    </Pressable>
  );
}

/** pannello delle impostazioni rapide (ingranaggio dell'Hub): account, tema, tiri, schede; da qui la pagina completa */
export function BackupMenu({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c, masterShown, rollMode, setRollMode } = useSettings();
  const ov = useOverlay();
  const sheets = useMySheets();
  const [picker, setPicker] = useState(false);
  const [login, setLogin] = useState(false);
  const cloud = useCloud();
  const nav = useNav();
  const sh = useShellMaybe();
  const [page, setPage] = useState<'main' | 'sheets'>('main');
  useEffect(() => {
    if (visible) setPage('main');
  }, [visible]);
  const who = cloud.nickname || cloud.user?.name || cloud.user?.email || '';
  const later = (fn: () => void) => {
    onClose();
    setTimeout(fn, 320);
  };
  const all = () => later(() => (sh ? sh.open('settings') : nav.push({ name: 'settings' })));

  const run = async (a: Action) => {
    onClose();
    try {
      if (a === 'expOne') {
        // il foglio di scelta si apre quando questo si è chiuso
        setTimeout(() => setPicker(true), 320);
      } else if (a === 'expAll') {
        if (!sheets.length) return ov.toast('Non hai ancora nessuna scheda da esportare');
        await exportBackup(sheets);
      } else if (a === 'impOne') {
        const r = await importSheetFiles();
        if (!r) return;
        ov.toast(
          (r.added === 1 ? '1 scheda importata' : r.added + ' schede importate') +
            (r.failed ? ' · ' + r.failed + (r.failed === 1 ? ' file non valido' : ' file non validi') : ''),
        );
      } else {
        const n = await importBackup();
        if (n != null) ov.toast(n + (n === 1 ? ' scheda importata' : ' schede importate'));
      }
    } catch (e) {
      ov.toast('Operazione non riuscita: ' + (e instanceof Error ? e.message : String(e)));
    }
  };

  return (
    <>
      <SidePanel visible={visible} onClose={onClose} title={page === 'main' ? 'Impostazioni' : 'Schede'}>
        {page !== 'main' ? (
          <Pressable onPress={() => setPage('main')} style={st.backRow} accessibilityRole="button" accessibilityLabel="Torna alle impostazioni">
            <IconChevron dir="left" size={18} color={c.ink} />
            <Text style={[st.itemT, { color: c.ink }]}>Impostazioni</Text>
          </Pressable>
        ) : null}
        {page === 'main' ? (
          <>
            {/* account: chi sei e stato della sincronizzazione */}
            <View style={[st.acc, { backgroundColor: c.surface }]}>
              <LinearGradient colors={['#7FE3D2', '#7B8CF7']} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={st.av}>
                <Text style={st.avT}>{(who || '?').slice(0, 1).toUpperCase()}</Text>
              </LinearGradient>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.itemT, { color: c.ink }]} numberOfLines={1}>{cloud.user ? who : 'Senza account'}</Text>
                <Text style={[st.itemS, { color: c.muted }]} numberOfLines={2}>{cloud.user ? statusText(cloud.status, cloud.last, cloud.error, cloud.live) : 'Le schede restano solo su questo dispositivo'}</Text>
              </View>
              <Pressable onPress={() => (cloud.user ? cloud.syncNow() : later(() => setLogin(true)))} style={[st.mini, { backgroundColor: c.soft }]} accessibilityRole="button">
                <Text style={[st.miniT, { color: c.ink }]}>{cloud.user ? 'Sincronizza' : 'Accedi'}</Text>
              </Pressable>
            </View>
            <View style={[st.box2, { backgroundColor: c.surface }]}>
              <View style={[st.mrow, { borderBottomColor: c.line }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[st.mT, { color: c.ink }]}>Tema</Text>
                  <Text style={[st.mS, { color: c.muted }]}>{c.dark ? 'Notte · tocca la capsula per il giorno' : 'Giorno · tocca la capsula per la notte'}</Text>
                </View>
                <ThemeSwitch />
              </View>
              <View style={[st.mrow, { borderBottomColor: c.line, flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
                <View>
                  <Text style={[st.mT, { color: c.ink }]}>Tiri</Text>
                  <Text style={[st.mS, { color: c.muted }]}>{rollMode === 'live' ? 'Dal vivo: si tirano i dadi veri al tavolo' : 'L’app tira e conta i successi'}</Text>
                </View>
                <Segmented<RollMode> items={[['app', 'Nell’app'], ['live', 'Dal vivo']]} value={rollMode} onChange={setRollMode} />
              </View>
              <Row label="Schede" sub="Esporta o importa le tue schede" onPress={() => setPage('sheets')} />
            </View>
            <Pressable onPress={all} style={({ pressed }) => [st.allRow, { backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 }]} accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={[st.itemT, { color: c.bg }]}>Tutte le impostazioni</Text>
                <Text style={[st.itemS, { color: c.bg, opacity: 0.75 }]}>Aspetto, movimento, suoni, dati e spazio, account</Text>
              </View>
              <IconChevron dir="right" size={18} color={c.bg} />
            </Pressable>
            {masterShown ? <MasterRow onDone={onClose} /> : null}
            {cloud.user ? (
              <Pressable
                onPress={() =>
                  ov.confirm('Uscire dall’account?', 'Le schede restano su questo dispositivo, ma le modifiche non verranno più salvate nel cloud.', 'Esci', () => {
                    cloud.signOut();
                    ov.toast('Sei uscito dall’account');
                  })
                }
                style={st.out}
                accessibilityRole="button"
              >
                <Text style={[st.outT, { color: c.danger }]}>Esci</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <View style={[st.box2, { backgroundColor: c.surface }]}>
            <Text style={[st.h, { color: c.ink, marginTop: 10 }]}>Esporta</Text>
            <Row label="Esporta scheda" sub="Scegli uno o più Pokémon: ognuno in un file a parte, da passare agli altri giocatori" onPress={() => run('expOne')} />
            <Row label="Esporta schede" sub="Tutte le schede in un solo file di backup" onPress={() => run('expAll')} />
            <Text style={[st.h, { color: c.ink, marginTop: 18 }]}>Importa</Text>
            <Row label="Importa scheda" sub="Uno o più file di schede singole (vanno bene anche i backup)" onPress={() => run('impOne')} />
            <Row label="Importa schede" sub="Un file di backup con tutte le schede" onPress={() => run('impAll')} />
          </View>
        )}
      </SidePanel>
      <ExportPicker visible={picker} onClose={() => setPicker(false)} />
      <CloudLogin visible={login} onClose={() => setLogin(false)} />
    </>
  );
}

const st = StyleSheet.create({
  h: { fontFamily: F.display, fontSize: 18, marginBottom: 6 },
  sep: { height: 1, marginVertical: 16 },
  acc: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 24, padding: 12 },
  av: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.bodyBold, fontSize: 18, color: '#FFFFFF' },
  mini: { height: 38, borderRadius: 19, paddingHorizontal: 14, justifyContent: 'center' },
  miniT: { fontFamily: F.bodyBold, fontSize: 13 },
  mrow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, paddingVertical: 8, borderBottomWidth: 1 },
  mT: { fontFamily: F.bodySemi, fontSize: 15.5 },
  mS: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, marginBottom: 6, alignSelf: 'flex-start' },
  out: { height: 50, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  box2: { borderRadius: 22, paddingHorizontal: 14, paddingBottom: 6 },
  allRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14 },
  outT: { fontFamily: F.bodyBold, fontSize: 15 },
  pref: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingLeft: 16, paddingRight: 12, paddingVertical: 10 },
  verRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12 },
  sw: { width: 46, height: 28, borderRadius: 14, padding: 3, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11 },
  itemWrap: { flexDirection: 'row', alignItems: 'stretch' },
  branch: { width: 26 },
  vline: { position: 'absolute', left: 9, top: 0, width: 2 },
  hline: { position: 'absolute', left: 9, right: 4, top: '50%', height: 2 },
  item: { flex: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginVertical: 4 },
  itemT: { fontFamily: F.bodyBold, fontSize: 16 },
  itemS: { fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 8 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  rowT: { fontFamily: F.bodyBold, fontSize: 15 },
  rowS: { fontFamily: F.body, fontSize: 12.5 },
});
